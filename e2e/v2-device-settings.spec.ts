import app from '../app.json';
import { expect, test, type Page } from './test';

import { evidence } from './fixtures';
import { smallTargets, textFit } from './text-fit';

/**
 * E01-S19 DS-2 on the real web build: every device setting on the device
 * screen survives a reload, under the localStorage keys it always used, and a
 * value saved before the update is read as it was. Android (DS-3) needs a
 * device or emulator and is not covered here.
 */

test.beforeEach(() => test.skip(test.info().project.name !== 'phone-portrait', 'the device screen is portrait-first'));
test.use({ viewport: { width: 412, height: 915 } });

const checked = (page: Page, id: string) => expect(page.getByTestId(id)).toHaveAttribute('aria-checked', 'true');

test('device settings survive a reload under the same keys', async ({ page }) => {
  await page.goto('/v2/device');
  await page.getByTestId('device-count-mode-tap').click();
  await page.getByTestId('device-weigh-mode-dial').click();
  await page.getByTestId('device-speech-off').click();
  await page.getByTestId('device-era-ce').click();
  await page.getByTestId('device-language-en').click();
  await checked(page, 'device-language-en');

  await page.reload();
  for (const id of ['device-count-mode-tap', 'device-weigh-mode-dial', 'device-speech-off', 'device-era-ce', 'device-language-en']) {
    await checked(page, id);
  }
  const stored = await page.evaluate(() =>
    Object.fromEntries(
      ['mon-farm:count-mode', 'mon-farm:weigh-mode', 'mon-farm:speech-on', 'mon-farm:era', 'mon-farm:locale'].map((k) => [k, localStorage.getItem(k)]),
    ),
  );
  expect(stored).toEqual({
    'mon-farm:count-mode': 'tap',
    'mon-farm:weigh-mode': 'dial',
    'mon-farm:speech-on': 'false',
    'mon-farm:era': 'ce',
    'mon-farm:locale': 'en',
  });
  await evidence(page, 'docs/ux/screenshots/e01-s19/web-after-reload.png');
});

test('a hold time saved before the update is still read', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('mon-farm:hold-ms', '900');
      sessionStorage.setItem('seeded', '1');
    }
  });
  await page.goto('/v2/device');
  await expect(page.getByText('0.9', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('0.9', { exact: true })).toBeVisible();
});

test.describe('E01-S31 reload badge and the version line', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  /**
   * E01-S31 (reload badge) + the E01-S19 version line, on the real web build. The page learns the newest
   * version from the `app-version` meta of the site's own `/` (fetched with `?version-check`, no-store);
   * here that one request is answered with a chosen version, so every state of the mockup can be drawn.
   * Pictures (UPDATE_SCREENSHOTS=1): docs/ux/screenshots/e01-s31/build/, one per mockup screen.
   */
  const SHOTS = 'docs/ux/screenshots/e01-s31/build';
  const CURRENT = app.expo.version;
  const [maj, min, patch] = CURRENT.split('.').map(Number);
  const NEXT = `${maj}.${min}.${patch + 1}`;

  /** Answers the version check with `version` (null: the request fails, as with no net). */
  async function webHas(page: Page, version: string | null) {
    // On the context: the request goes through the app's service worker, which page.route does not see.
    const isCheck = (url: URL) => url.searchParams.has('version-check');
    await page.context().unrouteAll({ behavior: 'ignoreErrors' });
    await page.context().route(isCheck, (route) =>
      version === null
        ? route.abort('internetdisconnected')
        : route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><html><head><meta name="app-version" content="${version}"/></head><body></body></html>` }),
    );
  }

  test('the static page carries this build\'s version for other tabs to read', async ({ page }) => {
    const res = await page.request.get('/');
    expect(await res.text()).toContain(`<meta name="app-version" content="${CURRENT}"`);
  });

  test('home: no row while this is the newest (RL-2)', async ({ page }) => {
    await webHas(page, CURRENT);
    await page.goto('/v2');
    await expect(page.getByTestId('v2-home')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByTestId('home-update')).toHaveCount(0);
  });

  test('home: a newer version shows one row under the cover; a tap reloads at once (RL-1, RL-3)', async ({ page }) => {
    await webHas(page, NEXT);
    await page.goto('/v2');
    const row = page.getByTestId('home-update');
    await expect(row).toContainText(`มีรุ่นใหม่ ${NEXT}`);
    await expect(row).toContainText(`แตะเพื่อโหลดหน้าใหม่ · ตอนนี้ ${CURRENT}`);
    // Under the cover, above the action tiles (mockup A).
    const [cover, rowBox, tiles] = await Promise.all([page.getByTestId('home-cover').boundingBox(), row.boundingBox(), page.getByTestId('home-prepare').boundingBox()]);
    expect(rowBox!.y).toBeGreaterThan(cover!.y + cover!.height - 1);
    expect(rowBox!.y + rowBox!.height).toBeLessThan(tiles!.y + 1);
    expect(rowBox!.height).toBeGreaterThanOrEqual(48);
    expect(await textFit(page)).toEqual([]);
    await evidence(page, `${SHOTS}/a-home-new-version.png`);

    const reloaded = page.waitForEvent('load');
    await row.click();
    await reloaded;
    await expect(page.getByTestId('v2-home')).toBeVisible();
    // The page came back on the same build here, so it only clears the note (no message).
    expect((await page.evaluate(() => localStorage.getItem('mon-farm:reload-from'))) ?? '').toBe('');
    await expect(page.getByTestId('just-updated')).toHaveCount(0);
  });

  test('after a reload onto another version: "เป็นรุ่น <n> แล้ว", once (RL-3, mockup F)', async ({ page }) => {
    await webHas(page, CURRENT);
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('mon-farm:reload-from', '0.0.1');
        sessionStorage.setItem('seeded', '1');
      }
    });
    await page.goto('/v2');
    await expect(page.getByTestId('just-updated')).toContainText(`เป็นรุ่น ${CURRENT} แล้ว`);
    await expect(page.getByTestId('home-update')).toHaveCount(0);
    await evidence(page, `${SHOTS}/f-after-reload.png`);
    await page.reload();
    await expect(page.getByTestId('v2-home')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByTestId('just-updated')).toHaveCount(0);
  });

  test('no row away from home, e.g. while starting a sale (RL-2)', async ({ page }) => {
    await webHas(page, NEXT);
    await page.goto('/v2/sale/start');
    await expect(page.getByTestId('sale-start')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByTestId('home-update')).toHaveCount(0);
  });

  test('a failed check shows nothing (RL-5)', async ({ page }) => {
    await webHas(page, null);
    await page.goto('/v2');
    await expect(page.getByTestId('v2-home')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByTestId('home-update')).toHaveCount(0);
  });

  test('device page "รุ่นแอป" card: newest, newer, offline never checked, offline after a newer one (RL-4, RL-5)', async ({ page, context }) => {
    // C: newest.
    await webHas(page, CURRENT);
    await page.goto('/v2/device');
    const line = page.getByTestId('device-version-line');
    const button = page.getByTestId('device-reload');
    await expect(line).toHaveText(`v${CURRENT}`);
    await expect(button).toHaveText('โหลดหน้าใหม่');
    // The card is the first one on the page (top card, S19-Q3).
    const [card, theme] = await Promise.all([page.getByTestId('device-version').boundingBox(), page.getByTestId('device-theme').boundingBox()]);
    expect(card!.y).toBeLessThan(theme!.y);
    expect(await smallTargets(page)).toEqual([]);
    expect(await textFit(page)).toEqual([]);
    await evidence(page, `${SHOTS}/c-device-newest.png`);

    // E: offline, the check never found anything: "v<n>" only, the button shut and saying why.
    await context.setOffline(true);
    await expect(button).toHaveText('ต่อเน็ตก่อนจึงโหลดใหม่ได้');
    await expect(line).toHaveText(`v${CURRENT}`);
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(await textFit(page)).toEqual([]);
    await evidence(page, `${SHOTS}/e-device-offline.png`);
    await context.setOffline(false);

    // D: a newer version.
    await webHas(page, NEXT);
    await page.reload();
    await expect(line).toHaveText(`v${CURRENT} (พร้อมให้อัพเดท v${NEXT})`);
    await expect(button).toHaveText('โหลดหน้าใหม่');
    expect(await textFit(page)).toEqual([]);
    await evidence(page, `${SHOTS}/d-device-newer.png`);

    // G: offline after that check: the line keeps the newer version.
    await context.setOffline(true);
    await expect(button).toHaveText('ต่อเน็ตก่อนจึงโหลดใหม่ได้');
    await expect(line).toHaveText(`v${CURRENT} (พร้อมให้อัพเดท v${NEXT})`);
    expect(await textFit(page)).toEqual([]);
    await evidence(page, `${SHOTS}/g-device-offline-newer.png`);
    await context.setOffline(false);
  });

  /** RL-8: nothing cut off or sticking out, at 320 and 390 px, text S/M/L, both themes; targets ≥ 48. */
  for (const width of [320, 390]) {
    for (const size of ['s', 'm', 'l'] as const) {
      test(`fits at ${width} px text ${size.toUpperCase()}: home row and device card, light and dark (RL-8)`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.addInitScript((s) => localStorage.setItem('mon-farm:text-size', s), size);
        await webHas(page, NEXT);
        await page.goto('/v2');
        await expect(page.getByTestId('home-update')).toBeVisible();
        expect(await textFit(page)).toEqual([]);
        await page.goto('/v2/device');
        await expect(page.getByTestId('device-version-line')).toContainText('พร้อมให้อัพเดท');
        expect(await textFit(page)).toEqual([]);
        expect(await smallTargets(page)).toEqual([]);
        await page.getByTestId('device-theme').getByText('มืด').click();
        expect(await textFit(page)).toEqual([]);
        if (width === 390 && size === 'm') await evidence(page, `${SHOTS}/d-device-newer-dark.png`);
      });
    }
  }
});
