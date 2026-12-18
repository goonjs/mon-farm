import { resolve } from 'node:path';

import type { BrowserContext } from '@playwright/test';

import { expect, test, type Page } from './test';

import { FIXTURE_GROUP_ID, LogBuilder, readyPile, setUpSale } from '../src/core/fixtures';
import type { FinanceEvent } from '../src/core/finance/types';
import type { BuiltinRole, MasterPayload } from '../src/core/types';
import { evidence, seedEvents, seedFinance, seedMaster, splashEvidence, watchSplash } from './fixtures';
import { smallTargets, textFit } from './text-fit';
import { BASE_URL, E2E_USER, preloadAccount, signedIn } from './session';

/**
 * The splash and the v2 home as drawn (e03-v2-splash-home): flow-v1 screens
 * 1 and 3, farm v1.1.0 screens 1 and 25. The home reads sales, farm data
 * and money from the local log, and shows them with the network gone.
 * Screenshots and mockup-vs-build pairs at 412×915 go to docs/ only with
 * UPDATE_SCREENSHOTS=1.
 */

const SHOTS = 'docs/ux/screenshots/ui-v2/home';
const MOCKUPS = resolve(__dirname, '../docs/ux/mockups');

test.beforeEach(() => test.skip(test.info().project.name !== 'phone-portrait', 'the home is portrait-first'));
test.use({ viewport: { width: 412, height: 915 } });

const shot = (page: Page, name: string, fullPage = false) => evidence(page, `${SHOTS}/${name}.png`, { fullPage });

/** A sale on `day` (Bangkok morning) with `n` baskets of 50 kg; `closed` finishes it. */
function sale(id: string, day: string, n: number, closed: boolean) {
  const b = setUpSale(new LogBuilder(id));
  readyPile(b, 'p1');
  for (let i = 0; i < n; i++) b.accept('p1');
  if (closed) b.sys({ t: 'sale_closed' });
  const events = b.build();
  // The builder's clock starts at a fixed instant; move the sale to its day.
  const shift = Date.parse(`${day}T07:00:00+07:00`) - events[0].ts;
  return events.map((e) => ({ ...e, ts: e.ts + shift }));
}

const person = (personId: string, name: string, roles: BuiltinRole[]): MasterPayload => ({ t: 'person_added', personId, name, roles, otherRoles: [] });

/** One expense paid by a person, so the farm owes it back (E11-S02). */
async function seedOwed(page: Page, name: string, satang: number) {
  const e: FinanceEvent = {
    id: `e2e-owed-${satang}`,
    groupId: FIXTURE_GROUP_ID,
    deviceSeq: 1,
    ts: Date.now(),
    actor: { userId: 'pre-login', deviceId: 'dev-seed' },
    source: 'app',
    targetId: `e2e-expense-${satang}`,
    baseEventId: null,
    payload: {
      t: 'expense_created',
      fields: { amountSatang: satang, date: '2026-09-01', stage: 'actual', categoryId: null, propertyId: null, item: '', note: '', payer: { id: 'p-somwang', name } },
    },
  };
  await seedFinance(page, [e]);
}

test('/ → splash → home: as drawn, empty, then live rows from the local log, offline', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  const splash = await watchSplash(page);
  await page.goto('/');
  expect(await splash()).toContain('FarmMate');
  await splashEvidence(page, `${SHOTS}/00-splash.png`);
  await expect(page).toHaveURL(/\/v2\/?$/);
  const home = page.getByTestId('v2-home');
  await expect(home).toBeVisible();
  await expect(page.getByTestId('home-to-know')).toContainText('ยังไม่มีเรื่องที่ต้องรู้หรือจัดการ');
  await shot(page, '01-home-empty');

  await page.getByTestId('open-menu').click();
  await expect(page.getByTestId('nav-farm')).toContainText('สวนและจุดชั่ง');
  await shot(page, '02-menu');
  await page.keyboard.press('Escape');

  // No sale is open: เริ่มการขาย shows the start form.
  await page.getByTestId('home-sale-start').click();
  await expect(page).toHaveURL(/\/v2\/sale\/start\/?$/);
  await expect(page.getByTestId('sale-start')).toBeVisible();
  await page.goBack();

  // The local log is what the home reads: seed it, reload (the static host
  // needs the network for that), then use the home with the network gone.
  await seedEvents(page, [...sale('e2e-old', '2026-09-18', 42, true), ...sale('e2e-now', '2026-10-09', 3, false)]);
  await seedMaster(page, [person('p-daeng', 'แดง', ['tapper']), person('p-nat', 'นัด', ['tapper']), person('p-somwang', 'อาจารย์สมหวัง', ['manager'])]);
  await seedOwed(page, 'อาจารย์สมหวัง', 120_000);
  await page.reload();
  await context.setOffline(true);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('nav-sales').click();
  await page.goBack();

  await expect(page.getByTestId('home-open-sale')).toContainText('9 ต.ค. 2569 · 150 กก.');
  await expect(page.getByTestId('home-open-sale')).toContainText('กำลังชั่ง');
  await expect(page.getByTestId('home-latest-sale')).toContainText('18 ก.ย. 2569 · 2,100 กก.');
  await expect(page.getByTestId('home-latest-sale')).toContainText('ปิดแล้ว');
  await expect(page.getByTestId('home-owed-amount')).toHaveText('฿\u00a01,200');
  await expect(page.getByTestId('home-owed-amount')).toHaveAttribute('aria-label', '1,200.00 บาท');
  await expect(page.getByTestId('home-owed')).toContainText('อาจารย์สมหวัง');
  // E16-S05 HM-3: money owed back is its own row; the payables row counts the shop only.
  await expect(page.getByTestId('home-payables')).toHaveCount(0);
  await expect(page.getByTestId('mod-workers')).toContainText('2');
  // E16-S05 HM-4 (owner 2026-11-16): garden care is a short tile beside รายการที่ต้องจ่าย, each half the row.
  const width = async (id: string) => (await page.getByTestId(id).boundingBox())!.width;
  expect(Math.abs((await width('mod-care')) - (await width('mod-payables')))).toBeLessThan(2);
  // HM-4 (owner 2026-11-16): stock and tappers are two short tiles on one row.
  expect(Math.abs((await width('mod-stock')) - (await width('mod-workers')))).toBeLessThan(2);
  const top = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
  expect(Math.abs((await top('mod-stock')) - (await top('mod-workers')))).toBeLessThan(2);
  await shot(page, '03-home-live', true);

  // The sale rows open the sale itself: the open one where it was weighing,
  // the latest (closed) one at its payment.
  await page.getByTestId('home-open-sale').click();
  await expect(page).toHaveURL(/\/v2\/sale\/e2e-now\/counter\?point=p1$/);
  await page.goBack();
  await page.getByTestId('home-latest-sale').click();
  await expect(page).toHaveURL(/\/v2\/sale\/e2e-old\/payment\/?$/);
  await page.goBack();

  // With a sale still open, เริ่มการขาย asks first (E04-V2 OS-2): its card resumes it where it was
  // weighing instead of starting another; the sale list hangs off the home too.
  await page.getByTestId('home-sale-start').click();
  await expect(page.getByTestId('sale-ask-title')).toHaveText('การขายที่ยังไม่ปิด 1 รายการ');
  await page.getByTestId('sale-ask-e2e-now').click();
  await expect(page).toHaveURL(/\/v2\/sale\/e2e-now\/counter\?point=p1$/);
  await expect(page.getByTestId('sale-start')).toHaveCount(0);
  await page.goBack();
  await page.getByTestId('home-sales').click();
  await expect(page).toHaveURL(/\/v2\/sales\/?$/);
  await page.goBack();
  // ข้อมูลคนงาน opens คน on its tappers only (v1.1.0 screen 26) ...
  await page.getByTestId('mod-workers').click();
  const list = page.getByTestId('people-list').filter({ visible: true });
  await expect(list).toContainText('แดง');
  await expect(list).not.toContainText('อาจารย์สมหวัง');
  // ... and still does when that address is loaded directly.
  await context.setOffline(false);
  await page.reload();
  await expect(page).toHaveURL(/\/v2\/people\/?\?filter=tapper$/);
  await expect(list).toContainText('แดง');
  await expect(list).not.toContainText('อาจารย์สมหวัง');

  expect(errors).toEqual([]);
});

/**
 * Mockup beside build, same width: the mockup screen (status bar hidden)
 * on the left, the web build on the right.
 */
test('mockup vs build, side by side', async ({ page, browser }) => {
  // Evidence only: it reads the mockup files, so it must not gate CI on them.
  test.skip(process.env.UPDATE_SCREENSHOTS !== '1', 'writes comparison images on request only');
  const mock = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  await mock.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  async function mockShot(file: string, selector: string, height: number | null) {
    await mock.goto('file://' + resolve(MOCKUPS, file));
    const scr = mock.locator(selector).first();
    await scr.evaluate((el, h) => {
      const ph = el.closest('.phone') as HTMLElement;
      const fig = el.closest('figure') as HTMLElement;
      Object.assign(fig.style, { width: '432px', minWidth: '432px', maxWidth: 'none', flex: 'none' });
      Object.assign(ph.style, { width: '432px', padding: '10px', height: h ? `${h + 20}px` : 'auto' });
      Object.assign((el as HTMLElement).style, { width: '412px', borderRadius: '0' });
      const sb = el.querySelector('.sbar') as HTMLElement | null;
      if (sb) sb.style.display = 'none';
    }, height);
    return (await scr.screenshot()).toString('base64');
  }
  async function pair(name: string, left: string, right: string) {
    const cmp = await browser.newPage({ viewport: { width: 860, height: 915 } });
    await cmp.setContent(
      `<body style="margin:0;display:flex;gap:16px;padding:8px;background:#888;align-items:flex-start;font:13px sans-serif">` +
        `<figure style="margin:0"><figcaption>mockup</figcaption><img src="data:image/png;base64,${left}" width="412"></figure>` +
        `<figure style="margin:0"><figcaption>build</figcaption><img src="data:image/png;base64,${right}" width="412"></figure></body>`,
    );
    await evidence(cmp, `${SHOTS}/${name}.png`, { fullPage: true });
    await cmp.close();
  }
  const app = async (fullPage = false) => (await page.screenshot({ fullPage })).toString('base64');

  await page.goto('/');
  await expect(page.getByTestId('splash')).toBeVisible();
  const splash = await app();
  await pair('cmp-splash', await mockShot('flow-v1.html', '.screen[aria-label="หน้าเข้าสู่ระบบ"]', 915), splash);

  await expect(page.getByTestId('v2-home')).toBeVisible();
  await expect(page.getByTestId('home-to-know')).toBeVisible();
  await pair('cmp-home-v1', await mockShot('flow-v1.html', '.screen[aria-label^="หน้าแรก วันนี้"]', null), await app(true));
  await pair('cmp-home-v110', await mockShot('flow-farm-v1.1.0.html', '#s25 .screen', 915), await app());
  await page.getByTestId('open-menu').click();
  await expect(page.getByTestId('drawer')).toBeVisible();
  await pair('cmp-menu-v110', await mockShot('flow-farm-v1.1.0.html', '#s1 .screen', 915), await app());
  await mock.close();
});

/** E16-S05 HM-4/HM-5 (owner 2026-11-16): the "ไปที่" grid, short tiles in pairs, fits at 320/360 with text M and L. */
for (const width of [320, 360]) {
  for (const size of ['m', 'l'] as const) {
    test(`ไปที่ grid: pairs on one row, nothing cut, targets ≥ 48, at ${width} px text ${size.toUpperCase()}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript((s) => localStorage.setItem('mon-farm:text-size', s), size);
      await page.goto('/v2');
      await seedMaster(page, [person('p-daeng', 'แดง', ['tapper']), person('p-nat', 'นัด', ['tapper'])]);
      await page.reload();
      await expect(page.getByTestId('mod-workers')).toContainText('2');
      await page.getByTestId('home-go-to').scrollIntoViewIfNeeded();
      const box = async (id: string) => (await page.getByTestId(id).boundingBox())!;
      for (const [a, b] of [['mod-payables', 'mod-care'], ['mod-stock', 'mod-workers']]) {
        const [ba, bb] = [await box(a), await box(b)];
        expect(Math.abs(ba.y - bb.y)).toBeLessThan(2);
        expect(Math.abs(ba.width - bb.width)).toBeLessThan(2);
      }
      for (const id of ['mod-reports', 'mod-weather', 'mod-payables', 'mod-care', 'mod-expenses', 'mod-order', 'mod-stock', 'mod-workers']) {
        expect((await box(id)).height).toBeGreaterThanOrEqual(48);
      }
      await expect(page.getByTestId('mod-stock')).toContainText('รายการ stock');
      await expect(page.getByTestId('mod-workers')).toContainText('คนกรีดยาง');
      expect(await textFit(page)).toEqual([]);
      await evidence(page, `docs/ux/screenshots/v2/home-care/owner-${width}-${size}-goto.png`);
    });
  }
}

test.describe('E15-S08 · the unclosed-sale row while clearing', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a payee ticked: the row says กำลังเคลียร์เงิน, with the calculator tile, offline (CL-1)', async ({ page, context }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    // Today's sale (Bangkok), a pile still counting: no page writes pile_closed (E15-S07 HE-1).
    const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
    await seedEvents(page, sale('e2e-clear', today, 3, false));
    const tick: FinanceEvent = {
      id: 'e2e-tick-1',
      groupId: FIXTURE_GROUP_ID,
      deviceSeq: 1,
      ts: Date.now(),
      actor: { userId: 'pre-login', deviceId: 'dev-seed' },
      source: 'app',
      targetId: 'payment-e2e-clear-owner',
      baseEventId: null,
      payload: { t: 'payment_mark_set', saleId: 'e2e-clear', payee: 'owner', done: true, amountSatang: 100 },
    };
    await seedFinance(page, [tick]);
    await context.setOffline(true);
    await page.goto('/v2');
    const row = page.getByTestId('home-open-sale').filter({ visible: true });
    await expect(page.getByTestId('home-sale-start-badge').filter({ visible: true })).toHaveAttribute('aria-label', 'รอเคลียร์เงิน');
    await row.scrollIntoViewIfNeeded();
    // Taken before the label checks, so the same test shows the old build too (SHOT_NAME=before).
    await evidence(page, `docs/ux/screenshots/v2/e15-s08/${process.env.SHOT_NAME ?? 'after'}-clearing.png`);
    await expect(row).toContainText('กำลังเคลียร์เงิน');
    await expect(row).not.toContainText('กำลังชั่ง');
    // Owner 2026-11-21 (`home-clearing-reason-line`): the reason line follows the clearing phase too.
    await expect(row).toContainText('เคลียร์เงินอยู่ · จ่ายให้ครบแล้วกดปิดการขาย');
    await expect(row).not.toContainText('ชั่งอยู่');
    expect(errors).toEqual([]);
  });
});

// ── E01-S29 สอนใช้แอป (mockup docs/ux/mockups/flow-tutorial.html) ─────────────
//
// - TU-1: a fresh browser that never opened "วิธีใช้" goes offline, reloads, and every picture of the page
//   still loads — the app hands the pictures to the service worker when it first opens, not when read.
// - TU-2, TU-8: the one-time "ดูวิธีใช้ไหม" on the home, and the ☰ row; evidence beside the mockup.
// - TU-6: nothing cut and every target ≥ 48 at 320/360 × S/M/L, light and dark.
// - `HELP_PICTURES=1`: walks a real sale and writes the five pictures into assets/help/ (TU-11: the pictures
//   are screenshots of the real build). Run it again whenever those sale screens change.

const HELP_SHOTS = 'docs/ux/screenshots/e01-s29';
const helpOn = (page: Page) => (id: string) => page.getByTestId(id).filter({ visible: true });

const HELP_FARM: MasterPayload[] = [
  person('red', 'แดง', ['tapper']),
  person('mgr', 'อ.สมหวัง', ['manager']),
  { t: 'buyer_added', buyerId: 'buyer-a', name: 'คนรับซื้อยาง ก' },
  { t: 'property_added', propertyId: 'fa', name: 'จันทเขลม', crop: 'rubber' },
  { t: 'point_added', pointId: 'a1', propertyId: 'fa', name: 'จุด 1' },
  { t: 'tapper_assigned', assignmentId: 's1', pointId: 'a1', tapperId: 'red' },
];

async function helpHold(page: Page, id = 'hold') {
  const box = (await helpOn(page)(id).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1_000);
  await page.mouse.up();
}

/** Every visible <img> has loaded (a broken or missing picture has no natural width). */
const picturesLoaded = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('img')].filter((i) => i.offsetParent !== null).map((i) => i.complete && i.naturalWidth > 0));

/** URLs the service worker keeps under /assets/help/. */
const keptHelpPictures = (page: Page) =>
  page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat().filter((u) => u.includes('/help/')).length);

test.describe('E01-S29 วิธีใช้', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('TU-1: a browser that never opened วิธีใช้ has every picture offline after a reload', async ({ page, context }) => {
    const failed: string[] = [];
    page.on('requestfailed', (r) => failed.push(r.url()));
    await page.goto('/v2/');
    await expect(helpOn(page)('v2-home')).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    });
    // Handed to the worker at start, with nobody opening the page.
    await expect.poll(() => keptHelpPictures(page)).toBe(5);
    await context.setOffline(true);
    await page.reload();
    await helpOn(page)('open-menu').click();
    await helpOn(page)('nav-help').click();
    await expect(helpOn(page)('help')).toBeVisible();
    for (let i = 1; i <= 5; i++) {
      await helpOn(page)(`help-topic-${i}`).click();
      await expect(helpOn(page)(`help-picture-${i}`)).toBeVisible();
      await expect.poll(() => picturesLoaded(page)).toEqual([true]);
    }
    expect(failed.filter((u) => u.includes('/help/'))).toEqual([]);
  });

  test('TU-2, TU-8: asked once on the home; ดู opens วิธีใช้; then never again; the ☰ row', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('mon-farm:help-ask', 'ask');
        sessionStorage.setItem('seeded', '1');
      }
    });
    await page.goto('/v2/');
    await expect(helpOn(page)('help-ask')).toBeVisible();
    await evidence(page, `${HELP_SHOTS}/1-home-ask-360.png`);
    await helpOn(page)('help-ask-view').click();
    await expect(helpOn(page)('help')).toBeVisible();
    await evidence(page, `${HELP_SHOTS}/3-help-360.png`);
    await helpOn(page)('help-topic-2').click();
    await expect(helpOn(page)('help-picture-2')).toBeVisible();
    await expect.poll(() => picturesLoaded(page)).toEqual([true]);
    // A tall phone, as the mockup draws screen 4, so the whole open topic shows in one picture.
    await page.setViewportSize({ width: 360, height: 1100 });
    await evidence(page, `${HELP_SHOTS}/4-help-open-360.png`);
    await page.setViewportSize({ width: 360, height: 740 });
    await helpOn(page)('v2-back').click();
    // Answered: the home does not ask again, even after a reload.
    await page.reload();
    await expect(helpOn(page)('v2-home')).toBeVisible();
    await expect(helpOn(page)('help-ask')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('mon-farm:help-ask'))).toBe('view');
    await helpOn(page)('open-menu').click();
    await helpOn(page)('nav-help').scrollIntoViewIfNeeded();
    await expect(helpOn(page)('nav-help')).toBeInViewport();
    await evidence(page, `${HELP_SHOTS}/2-menu-360.png`);
  });

  for (const width of [320, 360]) {
    for (const size of ['s', 'm', 'l'] as const) {
      for (const scheme of ['light', 'dark'] as const) {
        test(`TU-6: nothing cut, targets ≥ 48 — ${width} px, text ${size.toUpperCase()}, ${scheme}`, async ({ page }) => {
          // Every case is checked; pictures are kept for the smallest phone at L and the common phone at M.
          const keep = (width === 320 && size === 'l') || (width === 360 && size === 'm');
          const shot = (name: string) => (keep ? evidence(page, `${HELP_SHOTS}/${name}-${width}-${size}-${scheme}.png`) : Promise.resolve());
          await page.setViewportSize({ width, height: 740 });
          await page.addInitScript((s) => {
            localStorage.setItem('mon-farm:text-size', s);
            localStorage.setItem('mon-farm:help-ask', 'ask');
          }, size);
          // The screen theme lives in memory (เครื่องนี้ → ธีมหน้าจอ): set it there, then move inside the app only.
          await page.goto('/v2/device');
          await helpOn(page)(`device-theme-${scheme}`).click();
          await helpOn(page)('v2-back').click();
          await expect(helpOn(page)('help-ask')).toBeVisible();
          expect(await textFit(page)).toEqual([]);
          expect((await smallTargets(page)).filter((t) => t.startsWith('help-'))).toEqual([]);
          await shot('home-ask');
          await helpOn(page)('open-menu').click();
          await helpOn(page)('nav-help').scrollIntoViewIfNeeded();
          expect(await textFit(page)).toEqual([]);
          await shot('menu');
          await helpOn(page)('nav-help').click();
          for (let i = 1; i <= 5; i++) {
            await helpOn(page)(`help-topic-${i}`).click();
            await expect(helpOn(page)(`help-picture-${i}`)).toBeVisible();
            expect(await textFit(page), `topic ${i}`).toEqual([]);
            expect(await smallTargets(page)).toEqual([]);
            // The picture fits inside the screen.
            const pic = (await helpOn(page)(`help-picture-${i}`).boundingBox())!;
            expect(pic.x).toBeGreaterThanOrEqual(0);
            expect(pic.x + pic.width).toBeLessThanOrEqual(width);
          }
          await helpOn(page)('help-topic-2').click();
          await helpOn(page)('help-picture-2').scrollIntoViewIfNeeded();
          await shot('help-open');
        });
      }
    }
  }

  // TU-6 on the smallest phone, frame by frame: a topic's picture must never be drawn wider than its column, not
  // even for the one frame before the column is measured. The check runs in a MutationObserver, as the picture is
  // put on the page and before any layout callback, so a too-wide first draw is caught every time, not only when the
  // TU-6 textFit above happens to land on that frame (that made TU-6 at 320 px fail now and then).
  test('TU-6: at 320 px, an opened picture is never drawn past the screen, even before it is measured', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.addInitScript(() => localStorage.setItem('mon-farm:help-ask', 'ask'));
    await page.goto('/v2/help');
    await expect(helpOn(page)('help-topic-1')).toBeVisible();
    for (let i = 1; i <= 5; i++) {
      await page.evaluate((n) => {
        const w = window as unknown as { widest: number; seen: boolean; watch?: MutationObserver };
        w.widest = 0;
        w.seen = false;
        w.watch?.disconnect();
        const check = () => {
          const pic = [...document.querySelectorAll<HTMLElement>(`[data-testid="help-picture-${n}"]`)].find((e) => e.offsetParent);
          if (!pic) return;
          w.seen = true;
          w.widest = Math.max(w.widest, pic.getBoundingClientRect().right);
        };
        w.watch = new MutationObserver(check);
        w.watch.observe(document.body, { childList: true, subtree: true, attributes: true });
      }, i);
      await helpOn(page)(`help-topic-${i}`).click();
      await expect(helpOn(page)(`help-picture-${i}`)).toBeVisible();
      const { widest, seen } = await page.evaluate(() => {
        const w = window as unknown as { widest: number; seen: boolean };
        return { widest: w.widest, seen: w.seen };
      });
      expect(seen, `topic ${i}: the picture was watched`).toBe(true);
      expect(widest, `topic ${i}: the picture's right edge at its widest`).toBeLessThanOrEqual(320);
    }
  });

  test.describe('help pictures from the real app (HELP_PICTURES=1)', () => {
    test.skip(process.env.HELP_PICTURES !== '1', 'writes assets/help/; run on purpose when the sale screens change');
    // 1.5× keeps the five pictures small in the app (about 75 kB each) and still sharp on a phone.
    test.use({ account: signedIn, viewport: { width: 360, height: 740 }, deviceScaleFactor: 1.5 });

    test('walk a sale and keep five pictures', async ({ page, context }) => {
      test.setTimeout(90_000);
      const id = helpOn(page);
      const out = (n: string) => `assets/help/${n}.png`;
      await seedMaster(page, HELP_FARM);
      await page.evaluate(() => localStorage.setItem('mon-farm:hold-ms', '500'));
      await page.goto('/v2');
      await context.setOffline(true);

      await id('home-sale-start').click();
      await expect(id('sale-start')).toBeVisible();
      await id('start-buyer').click();
      await id('start-buyer-buyer-a').click();
      await page.screenshot({ path: out('1-start') });
      await id('start-next').click();
      await id('pick-farm-fa').click();
      await id('pick-point-a1').click();
      await id('start-weigh').click();

      await expect(id('counter')).toBeVisible();
      for (let i = 0; i < 3; i++) await helpHold(page);
      await expect(id('current-no')).toHaveText(/เข่งถัดไป 4$/);
      await page.screenshot({ path: out('2-counter') });

      await id('tool-short').click();
      await expect(id('short-sheet')).toBeVisible();
      await page.screenshot({ path: out('3-short') });
      await id('short-cancel').click();

      await helpHold(page, 'tool-undo');
      await expect(id('current-no')).toHaveText(/เข่งถัดไป 3$/);
      await page.screenshot({ path: out('4-undo') });
      await helpHold(page);

      await id('counter-menu').click();
      await id('menu-finish').click();
      await id('check-price').click();
      for (const k of '50') await id(`check-price-pad-key-${k}`).click();
      await id('check-price-done').click();
      await id('check-price-save').click();
      await id('check-match').click();
      await id('to-settlement').click();
      await expect(id('co-summary')).toBeVisible();
      await id('co-debt-none').click();
      await id('co-owed-none').click();
      await id('co-confirm').click();
      await expect(id('payment')).toBeVisible();
      await page.screenshot({ path: out('5-payment') });
    });
  });
});

/**
 * E03-S09 home cover scene — the script tests left by the M1 sweep (owner rule 2026-11-30: test by script).
 * The clock is pinned in Bangkok, so the picture's hour is known; the hour is read from where the sun is drawn.
 */
test.describe('E03-S09 · the home cover scene', () => {
  test.use({ timezoneId: 'Asia/Bangkok' });

  const cover = (page: Page) => page.getByTestId('home-cover').filter({ visible: true });
  /** Where the sun is drawn (x in the scene), or null when it is under the horizon (night). */
  const sunX = async (page: Page) => {
    const sun = page.locator('[data-testid="cover-sun"]');
    return (await sun.count()) ? Number(await sun.first().getAttribute('cx')) : null;
  };
  const scrollTop = (page: Page) => page.getByTestId('v2-home').evaluate((el) => el.scrollTop);

  /** A finger on the cover's middle, moved by (dx, dy) in 10 steps — real touch events, as on a phone. */
  async function swipe(page: Page, dx: number, dy: number) {
    const cdp = await page.context().newCDPSession(page);
    const b = (await cover(page).boundingBox())!;
    const [x0, y0] = [b.x + b.width / 2, b.y + b.height / 2];
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await send('touchStart', x0, y0);
    for (let i = 1; i <= 10; i++) {
      await send('touchMove', x0 + (dx * i) / 10, y0 + (dy * i) / 10);
      await page.waitForTimeout(16);
    }
    await send('touchEnd', x0 + dx, y0 + dy);
    await page.waitForTimeout(400);
    await cdp.detach();
  }

  // CS-3: a short screen, so the home has something to scroll.
  test('CS-3: an up/down swipe on the cover scrolls the page; a sideways one moves the time, not the page', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    await page.clock.install({ time: new Date('2026-12-02T12:00:00+07:00') });
    await page.goto('/v2');
    await expect(cover(page)).toBeVisible();
    const noon = (await sunX(page))!;
    expect(noon).toBeGreaterThan(0);

    // Sideways first, on a still page, and a little diagonal as a real thumb is (review of PR 328 N1): 40 px ≈ 2.7 h
    // earlier, the sun still up and further left (120 px would reach the night, no sun drawn); 12 px of it upward.
    await swipe(page, -40, -12);
    expect(await scrollTop(page), 'a sideways drag does not scroll the page').toBe(0);
    const earlier = (await sunX(page))!;
    expect(earlier, 'the sun follows the finger to the left').toBeLessThan(noon - 20);
    // Taken right after the sideways swipe (review N4): the moved sun on a page that did not scroll.
    await evidence(page, `${SHOTS}/cover-scene/cs3-after-sideways.png`);

    await swipe(page, 0, -200);
    expect(await scrollTop(page), 'the page scrolled under an upward swipe on the cover').toBeGreaterThan(100);
    expect(await sunX(page), 'an up/down swipe leaves the time alone').toBe(earlier);
  });

  // CS-8: text S, M, L at 390×844, at the six times the story drew; nothing cut, nothing past the edge, no text on the picture.
  const TIMES = [['1-morning', '07:00'], ['2-late-morning', '10:00'], ['3-noon', '12:00'], ['4-afternoon', '15:00'], ['5-evening', '17:30'], ['6-night', '20:00']] as const;
  for (const size of ['s', 'm', 'l'] as const) {
    test(`CS-8: text ${size.toUpperCase()} at 390×844, six times of day — nothing cut, nothing over the picture`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript((s) => localStorage.setItem('mon-farm:text-size', s), size);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      const suns: (number | null)[] = [];
      const sunY: number[] = [];
      for (const [name, hhmm] of TIMES) {
        await page.clock.install({ time: new Date(`2026-12-02T${hhmm}:00+07:00`) });
        await page.goto('/v2');
        await expect(cover(page)).toBeVisible();
        await expect(page.getByTestId('home-cover-classic')).toHaveCount(0);
        suns.push(await sunX(page));
        sunY.push(Number(await page.locator('[data-testid="cover-sun"]').first().getAttribute('cy')));
        const box = (await cover(page).boundingBox())!;
        expect(box.height, `${name}: 148 tall`).toBe(148);
        expect(box.x >= 0 && box.x + box.width <= 390, `${name}: inside the screen`).toBe(true);
        expect(await textFit(page), `${name} at ${size}`).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scroll`).toBe(true);
        // Any element with its own text whose box overlaps the picture.
        const over = await page.evaluate(() => {
          const c = [...document.querySelectorAll('[data-testid="home-cover"]')].find((e) => (e as HTMLElement).offsetParent) as HTMLElement;
          const r = c.getBoundingClientRect();
          return [...document.querySelectorAll<HTMLElement>('body *')]
            .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
            .filter((e) => {
              const b = e.getBoundingClientRect();
              return b.width > 0 && b.height > 0 && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top;
            })
            .map((e) => (e.textContent ?? '').trim().slice(0, 24));
        });
        expect(over, `${name} at ${size}: no text on the picture`).toEqual([]);
        if (size === 'm') await evidence(page, `${SHOTS}/cover-scene/cs8-${name}.png`);
      }
      await evidence(page, `${SHOTS}/cover-scene/cs8-text-${size}-night.png`);
      // The picture really followed each pinned time: the sun moves left to right through the day, and at 20:00 it
      // is lower than at any daytime hour (set; the night sky shows the moon).
      const day = suns.slice(0, 5) as number[];
      expect(day.every((x, i) => typeof x === 'number' && (i === 0 || x > day[i - 1])), `sun x by time: ${JSON.stringify(suns)}`).toBe(true);
      expect(Math.max(...sunY.slice(0, 5)), `sun y by time: ${JSON.stringify(sunY)}`).toBeLessThan(sunY[5]);
      expect(errors).toEqual([]);
    });
  }
});

/**
 * E15-S06 HT-1 bug (owner answer E15-q-prep-back-after-sale-deleted, 2026-12-02: "…ตอนนี้เตรียมเขียนกรอกแค่ 1-2 ช่อง
 * ก็จะขึ้นติ๊กถูกและสีเขียวเหมือนเตรียมครบแล้ว"). A full prep, a sale that used it, then a new prep with only the date:
 * offline at 390×844 the เตรียมขาย tile is yellow with 2 left, not green ✓. SHOT_DIR=<folder> saves the picture.
 */
test.describe('E15-S06 prep tile after a sale', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a new prep with only the date shows yellow with 2 left, offline', async ({ page, context }) => {
    const t0 = Date.now() - 3 * 3_600_000;
    const fin = (n: number, ts: number, patch: Record<string, unknown>): FinanceEvent => ({
      id: `e2e-prep-${n}`, groupId: FIXTURE_GROUP_ID, deviceSeq: n, ts, actor: { userId: 'pre-login', deviceId: 'dev-seed' },
      source: 'app', targetId: 'sale-prep', baseEventId: null, payload: { t: 'sale_prep_set', patch } as FinanceEvent['payload'],
    });
    const b = setUpSale(new LogBuilder('e2e-used-prep', 'dev-seed'));
    readyPile(b, 'p1').accept('p1');
    await seedEvents(page, b.build().map((e) => ({ ...e, ts: t0 + 60_000 })));
    const later = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    await seedFinance(page, [
      fin(1, t0, { buyerId: 'b1', buyerName: 'คนรับซื้อยาง ก', priceSatangPerKg: 4_850, date: later }),
      fin(2, t0 + 3_600_000, { date: later }),
    ]);
    await page.goto('/v2');
    await context.setOffline(true);
    const tile = page.getByTestId('home-prepare-badge').filter({ visible: true });
    await expect(page.getByTestId('home-prepare').filter({ visible: true })).toBeVisible();
    await page.waitForTimeout(500);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/home-prep-tile.png` });
    await expect(tile).toHaveAttribute('aria-label', 'เหลือ 2 ข้อ');
    expect(await textFit(page), 'home: nothing cut or sticking out').toEqual([]);
  });
});

/**
 * E01-S07 REL-3 on the real web build: the test sites carry a thin
 * "preview version" strip at the top of every page; the real site has none.
 * The strip is decided from the address the page was opened at, so these
 * tests open the same local build at each site's real address: the browser
 * asks for https://<site>.web.app/… and the request is answered from the
 * local server. Screenshots go to docs/ only with UPDATE_SCREENSHOTS=1.
 */

const REL_SHOTS = 'docs/ux/screenshots/e01-s07';
const DEV = 'https://mon-farm-dev.web.app';
const CHANNEL = 'https://mon-farm-dev--pr-12-ab12cd34.web.app';
const PROD = 'https://mon-farm-prod.web.app';

test.describe('E01-S07 REL-3 preview strip', () => {
  // The service worker would fetch around the routing below.
  test.use({ serviceWorkers: 'block' });

  /** Serves `origin` from the local build, signed in to one farm group there. */
  async function openAs(context: BrowserContext, origin: string) {
    await preloadAccount(context, signedIn, origin);
    await context.route(`${origin}/**`, async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({ url: `${BASE_URL}${url.pathname}${url.search}` });
      await route.fulfill({ response });
    });
  }

  const banner = (page: Page) => page.getByTestId('preview-banner');

  for (const width of [390, 320]) {
    test(`the dev site shows "preview version" on top of the home at ${width} px`, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 844 });
      await openAs(context, DEV);
      await page.goto(`${DEV}/v2`);
      await expect(page.getByTestId('v2-home')).toBeVisible();
      await expect(banner(page)).toHaveText('preview version');
      // The very top of the page, above the app bar, full width.
      const box = (await banner(page).boundingBox())!;
      expect(box.y).toBe(0);
      expect(box.width).toBe(width);
      // Not clipped at 320 px: the words fit inside the strip.
      expect(await textFit(page)).toEqual([]);
      await evidence(page, `${REL_SHOTS}/after-dev-home-${width}.png`);
    });
  }

  test('a preview channel shows the strip on every page', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAs(context, CHANNEL);
    await page.goto(`${CHANNEL}/v2/device`);
    await expect(banner(page)).toHaveText('preview version');
    await evidence(page, `${REL_SHOTS}/after-channel-device-390.png`);
  });

  test('the real site has no strip', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAs(context, PROD);
    await page.goto(`${PROD}/v2`);
    await expect(page.getByTestId('v2-home')).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
    await evidence(page, `${REL_SHOTS}/after-prod-home-390.png`);
  });
});

// E02-S04 PSL-1/PSL-2 (mockup e02-spec P1, G1): two groups → the app asks which, every time; the ☰ menu names the
// group in use and goes back to the picker. Pictures go to docs/ only with UPDATE_SCREENSHOTS=1 (390×844).
test.describe('two groups on the device', () => {
  // E02-q-show-email: the signed-in address is shown in the menu and on the picker.
  const signedInUser = { ...E2E_USER, email: 'somchai@gmail.com' };
  const longEmailUser = { ...E2E_USER, email: 'somchai.farm.owner.with.a.really.long.name1234567890@averyveryverylongexampledomainname.com' };
  test.use({
    viewport: { width: 390, height: 844 },
    account: {
      user: signedInUser,
      memberships: [
        { groupId: 'g-1-old', userId: E2E_USER.userId, name: 'สวนครอบครัว', role: 'owner' },
        { groupId: 'g-2-new', userId: E2E_USER.userId, name: 'สวนบ้านน้อง', role: 'owner' },
      ],
    },
  });
  const PICK = 'docs/ux/screenshots/e02-s04';

  test('the picker asks, a tap opens the group, ☰ names it and switches back (offline)', async ({ page, context }) => {
    await page.goto('/v2');
    await context.setOffline(true);
    await expect(page.getByTestId('group-pick')).toBeVisible();
    await expect(page.getByTestId('v2-home')).toHaveCount(0);
    // Newest first when none was used yet (no server asked on this device).
    const rows = await page.locator('[data-testid^="group-pick-g-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(rows).toEqual(['group-pick-g-2-new', 'group-pick-g-1-old']);
    await expect(page.getByTestId('group-pick-email')).toHaveText('ล็อกอินเป็น somchai@gmail.com');
    expect(await textFit(page), 'picker: nothing cut or sticking out').toEqual([]);
    await evidence(page, `${PICK}/after-p1-picker.png`);

    await page.getByTestId('group-pick-g-1-old').click();
    await expect(page.getByTestId('v2-home')).toBeVisible();
    await page.getByTestId('open-menu').click();
    await expect(page.getByTestId('nav-group')).toContainText('สวนครอบครัว');
    await expect(page.getByTestId('nav-group-switch')).toContainText('มี 2 กลุ่ม');
    await expect(page.getByTestId('nav-group-email')).toHaveText('ล็อกอินเป็น somchai@gmail.com');
    expect(await textFit(page), 'menu: nothing cut or sticking out').toEqual([]);
    await evidence(page, `${PICK}/after-g1-menu.png`);

    await page.getByTestId('nav-group-switch').click();
    await expect(page.getByTestId('group-pick')).toBeVisible();
    // The group used last is on top and says so.
    await expect(page.locator('[data-testid^="group-pick-g-"]').first()).toContainText('ใช้ล่าสุด');
    await expect(page.locator('[data-testid^="group-pick-g-"]').first()).toContainText('สวนครอบครัว');
    await page.getByTestId('group-pick-g-2-new').click();
    await expect(page.getByTestId('v2-home')).toBeVisible();
  });

  // Review nit on PR #362: an address with no break points must wrap, not stick out (no-clipping rule).
  test.describe('a long email', () => {
    test.use({
      account: {
        user: longEmailUser,
        memberships: [
          { groupId: 'g-1-old', userId: E2E_USER.userId, name: 'สวนครอบครัว', role: 'owner' },
          { groupId: 'g-2-new', userId: E2E_USER.userId, name: 'สวนบ้านน้อง', role: 'owner' },
        ],
      },
    });

    test('wraps on a narrow screen: picker and menu (offline)', async ({ page, context }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto('/v2');
      await context.setOffline(true);
      await expect(page.getByTestId('group-pick-email')).toBeVisible();
      expect(await textFit(page), 'picker with a long email: nothing cut or sticking out').toEqual([]);
      await page.getByTestId('group-pick-g-1-old').click();
      await page.getByTestId('open-menu').click();
      await expect(page.getByTestId('nav-group-email')).toBeVisible();
      expect(await textFit(page), 'menu with a long email: nothing cut or sticking out').toEqual([]);
    });
  });
});
