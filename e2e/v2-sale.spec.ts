import { expect, test, type Page } from './test';

import type { MasterPayload } from '../src/core/types';
import { FIXTURE_GROUP_ID, LogBuilder } from '../src/core/fixtures';
import type { FinanceEvent, FinancePayload } from '../src/core/finance/types';
import { evidence, seedEvents, seedFinance, seedMaster } from './fixtures';
import { smallTargets, textFit } from './text-fit';

/**
 * The v2 sale flow in the real web build, offline (sale mockup v1.1.0
 * sections 1–4): start a sale, pick a point, check the empty scale, count,
 * a short basket, switch point and fill it up, reload and find it all still
 * there, then check with the buyer, the close-out summary (E05-S11), the
 * cash step and pay — plus
 * the catch-up guard (E04-S19; its own flow is in v2-catch-up.spec.ts). Everything is read back from the local event log.
 * Screenshots at 412×915 are evidence for the owner beside the mockup
 * (written to docs/ only with UPDATE_SCREENSHOTS=1).
 */

const SHOTS = 'docs/ux/screenshots/ui-v2/sale';

test.beforeEach(() => test.skip(test.info().project.name !== 'phone-portrait', 'the sale flow is portrait-first'));
test.use({ viewport: { width: 412, height: 915 } });

test('one open sale: เริ่มการขาย goes back to it; the ⋯ menu adds the price, shows the info and deletes it (owner 2026-10-11)', async ({ page }) => {
  const id = on(page);
  await seedMaster(page, FARM);
  await page.goto('/v2');
  await id('home-sale-start').click();
  await id('start-buyer').click();
  await id('start-buyer-buyer-a').click();
  await id('start-next').click();
  await expect(id('pick')).toBeVisible();

  // The agreed price, added from the menu of the point picker.
  await id('pick-menu').click();
  await expect(id('menu-price')).toContainText('ใส่ราคาที่ตกลง');
  await id('menu-price').click();
  await fieldPad(page, 'option-price', '52.50');
  await expect(id('option-price-display')).toContainText('52.50');
  await shot(page, '20-option-price');
  await id('option-price-done').click();
  await id('pick-menu').click();
  await expect(id('menu-price')).toContainText('52.50');
  await id('menu-info').click();
  await expect(id('info-buyer')).toContainText('คนรับซื้อยาง ก');
  await expect(id('info-price')).toContainText('52.50');
  await shot(page, '21-sale-info');
  await id('info-done').click();

  // Home → เริ่มการขาย with a sale still open asks first (E04-V2 OS-2, mockup A1); its card goes on with it.
  await page.goto('/v2');
  await id('home-sale-start').click();
  await expect(id('sale-ask-title')).toHaveText('การขายที่ยังไม่ปิด 1 รายการ');
  await expect(id('sale-ask-or')).toHaveText('หรือ');
  await expect(id('sale-ask-new')).toContainText('เปิดการขายใหม่');
  await expect(id('sale-ask-new')).toHaveCSS('border-top-style', 'dashed'); // AddRow, not a filled button
  expect(await textFit(page), 'ask page: nothing cut or sticking out').toEqual([]);
  await evidence(page, 'docs/ux/screenshots/e04-os2/after-a1.png');
  await page.locator('[data-testid^="sale-ask-sale-"]').first().click();
  await expect(id('pick')).toBeVisible();
  await expect(id('sale-start')).toHaveCount(0);
  // E05-S06: a sale still being weighed is not in the past-sales report.
  await page.goto('/v2/reports');
  await expect(id('sales')).toBeVisible();
  await expect(id('sale-rows')).toHaveCount(0);

  // A stray open sale can be deleted; then เริ่มการขาย starts a new one.
  await page.goto('/v2');
  await id('home-open-sale').click();
  await id('pick-menu').click();
  await id('menu-delete').click();
  await shot(page, '22-delete-sale');
  await id('delete-confirm').click();
  await expect(id('v2-home')).toBeVisible();
  await id('home-sale-start').click();
  await expect(id('sale-start')).toBeVisible();
});

/** A finance event as the finance port hands it out (seeded with `seedFinance`). */
const finEvent = (n: number, ts: number, targetId: string, payload: FinancePayload): FinanceEvent => ({
  id: `e2e-fin-${n}`,
  groupId: FIXTURE_GROUP_ID,
  deviceSeq: n,
  ts,
  actor: { userId: 'pre-login', deviceId: 'dev-seed' },
  source: 'app',
  targetId,
  baseEventId: null,
  payload,
});
const FARM_PAYER = { id: 'farm', name: 'เงินสวน' };
const RED = { id: 'red', name: 'แดง' };
const NAT = { id: 'nat', name: 'นัด' };
const loan = (worker: typeof RED, amountSatang: number, date: string): FinancePayload => ({ t: 'debt_added', fields: { worker, kind: 'loan', amountSatang, date, note: '', lender: FARM_PAYER, fertilizer: null, carriedForward: false } });
const fert = (worker: typeof RED, amountSatang: number, date: string): FinancePayload => ({
  t: 'debt_added',
  fields: { worker, kind: 'fertilizer', amountSatang, date, note: '', lender: null, fertilizer: { totalSatang: amountSatang * 2, workerPct: 50 }, carriedForward: false },
});
const owesNat = (amountSatang: number, date: string): FinancePayload => ({ t: 'expense_created', fields: { amountSatang, date, stage: 'actual', categoryId: null, propertyId: null, item: 'ค่าปุ๋ย', note: '', payer: NAT } });
/** Keys on a field's app number pad (E01-S20): `<field>-pad-key-<k>`; the first key replaces the value. */
async function fieldPad(page: Page, field: string, keys: string) {
  for (const k of keys) await on(page)(`${field}-pad-key-${k}`).click();
}

/** Clear the close-out number pad, then type. */
async function padType(page: Page, digits: string) {
  for (let i = 0; i < 10; i++) await on(page)('co-pad-key-back').click();
  for (const d of digits) await on(page)(`co-pad-key-${d}`).click();
}

test('close-out: netting the money the farm owes back against a debt (E06-S04)', async ({ page }) => {
  const id = on(page);
  await seedMaster(page, FARM);
  // นัด: two full baskets at จุด 4 (share ฿2,625 at 52.50), owes the farm ฿3,000, and the farm owes นัด ฿640.
  const b = new LogBuilder('sale-net');
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
  b.sys({ t: 'pile_added', pileId: 'a4', zoneId: 'fa', name: 'a4', tareG: 2_000, stdNetG: 50_000 });
  b.acceptAt('a4', 1).acceptAt('a4', 2);
  const now = Date.now();
  await seedEvents(page, b.build().map((e) => ({ ...e, ts: now })));
  await seedFinance(page, [finEvent(1, now, 'debt-nat', loan(NAT, 300_000, '2026-09-01')), finEvent(2, now, 'exp-nat', owesNat(64_000, '2026-09-28'))]);
  await page.goto('/v2/sale/sale-net/settlement');
  await expect(id('co-summary')).toBeVisible();
  // the proposal never nets by itself (D-60)
  await expect(id('co-deduct-nat')).toContainText('−2,625.00');
  await expect(id('co-net-nat')).toHaveCount(0);
  await id('co-deduct-nat').click();
  await id('co-net-link').click();
  await expect(id('co-net-on')).toBeVisible();
  await shot(page, '23-netting');
  await id('co-deduct-ok').click();
  // ↗ the farm repays นัด by netting; the deduct ✓ counts as checking his debt and the owed card (A22, CO-26)
  await expect(id('co-net-nat')).toContainText('หักกลบ');
  await expect(id('co-tally')).toContainText('ตรงถึงสตางค์');

  // ── ดูที่มา (was เทียบยอด, page 18a): ② the debt moves add up to 0, with the ↗ netting pair ──
  await id('co-sources-open').click();
  await expect(id('co-src-debt')).toContainText('หนี้ลด = สวนได้คืน');
  await expect(id('co-src-debt')).toContainText('หักกลบ');
  await expect(id('co-src-paid')).toContainText('5,250.00');
  await shot(page, '18a-tally', true);
  await id('co-sources-sheet-scrim').click({ position: { x: 10, y: 10 } });
  await id('co-cash-card').click();
  await id('cop-ok').click();
  await id('co-confirm').click();
  await expect(id('payment')).toBeVisible();
  await expect(id('pay-tally')).toContainText('ยอดตรงกันแล้ว');
});

test('back from the payment page keeps what was chosen on the summary: ไม่หัก and the checked cards (owner 2026-11-04)', async ({ page }) => {
  const id = on(page);
  await seedMaster(page, FARM);
  // แดง and นัด both owe; the farm owes นัด 640, so both cards must be checked before ยืนยันยอด.
  const b = new LogBuilder('sale-back');
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
  for (const p of ['a1', 'a4']) b.sys({ t: 'pile_added', pileId: p, zoneId: 'fa', name: p, tareG: 2_000, stdNetG: 50_000 });
  for (let n = 1; n <= 3; n++) b.acceptAt('a1', n);
  for (let n = 1; n <= 2; n++) b.acceptAt('a4', n);
  const now = Date.now();
  await seedEvents(page, b.build().map((e) => ({ ...e, ts: now })));
  await seedFinance(page, [finEvent(1, now, 'debt-red', loan(RED, 200_000, '2026-09-01')), finEvent(2, now, 'debt-nat', loan(NAT, 300_000, '2026-09-01')), finEvent(3, now, 'exp-nat', owesNat(64_000, '2026-09-28'))]);
  await page.goto('/v2/sale/sale-back/settlement');
  await expect(id('co-summary')).toBeVisible();
  // นัด: ไม่หัก (0) — nothing is recorded for him at confirm.
  await id('co-deduct-nat').click();
  await id('co-quick-none').click();
  await id('co-deduct-ok').click();
  await expect(id('co-deduct-nat')).toContainText('0.00');
  await id('co-debt-open').click();
  await id('co-debt-ok').click();
  await id('co-owed-open').click();
  await id('co-owed-ok').click();
  await expect(id('co-confirm')).toBeEnabled();
  await id('co-confirm').click();
  await expect(id('payment')).toBeVisible();

  // ← back to step 2: นัด is still 0, both cards still checked, ยืนยันยอด still open.
  await page.getByTestId('screen-header').filter({ visible: true }).getByRole('button').first().click();
  await expect(id('co-summary')).toBeVisible();
  await expect(id('co-deduct-nat')).toContainText('0.00');
  await expect(id('co-deduct-nat')).not.toContainText('−');
  await expect(id('co-debt-badge')).toHaveCount(0);
  await expect(id('co-confirm')).toBeEnabled();

  // Step 3 opens the buyer sheet too (owner 2026-11-04); after a reload (the draft is gone) it still shows
  // what was recorded: นัด's whole share in cash, no repayment for him.
  await id('co-confirm').click();
  await expect(id('payment')).toBeVisible();
  await page.reload();
  await expect(id('payment')).toBeVisible();
  await id('pay-buyer-view').click();
  await expect(id('buyer-view')).toBeVisible();
  await expect(id('bv-cash-nat')).toContainText('2,625.00');
  await expect(id('bv-repay-nat')).toHaveCount(0);
  await shot(page, 'pay-buyer-view');
  await id('bv-back').click();
  await expect(id('payment')).toBeVisible();
});

test('a sale for an earlier day takes part of a later-dated debt as separate cash (E05-S10)', async ({ page }) => {
  const id = on(page);
  await seedMaster(page, FARM);
  // The owner's case (2026-10-27): the sale is dated 13 Oct, นัด's fertilizer debt 27 Oct and recorded first.
  const b = new LogBuilder('sale-13');
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
  b.sys({ t: 'pile_added', pileId: 'a4', zoneId: 'fa', name: 'a4', tareG: 2_000, stdNetG: 50_000 });
  b.acceptAt('a4', 1).acceptAt('a4', 2);
  const day = Date.parse('2026-10-13T08:00:00+07:00');
  await seedEvents(page, b.build().map((e) => ({ ...e, ts: day })));
  await seedFinance(page, [finEvent(1, Date.now(), 'debt-nat', fert(NAT, 150_000, '2026-10-27'))]);
  await page.goto('/v2/sale/sale-13/settlement');
  await expect(id('co-summary')).toBeVisible();
  await id('co-deduct-nat').click();
  await padType(page, '500');
  // 1,500 − 500: what the sale did not take is still owed, not 0.
  await expect(id('co-res-left')).toContainText('1,000.00');
  await shot(page, '17-debt-left-e05s10');
  await id('co-deduct-ok').click();
  await id('co-owed-none').click();
  await id('co-cash-card').click();
  await id('cop-route-nat-buyer-split').click();
  await expect(id('cop-split-nat')).toContainText('เงินสดคืนหนี้นัด');
  await expect(id('cop-split-nat')).toContainText('500.00');
  await shot(page, '17-cash-today-e05s10');
  await id('cop-ok').click();
  await id('co-confirm').click();

  // The farm ticks that it got the separate cash.
  await expect(id('payment')).toBeVisible();
  await expect(id('tick-debt-cash-nat')).toContainText('รับเงินสดคืนหนี้แล้ว · นัด');
  await expect(id('tick-amt-debt-cash-nat')).toContainText('500.00');
  await id('tick-debt-cash-nat').click();
  await expect(id('tick-debt-cash-nat')).toHaveAttribute('aria-checked', 'true');
  await shot(page, '19-payment-debt-cash-e05s10', true);
  // Back on the summary: 1,000 still owed.
  await page.goto('/v2/sale/sale-13/settlement');
  await id('co-debt-open').click();
  await expect(id('co-debt-row-nat')).toContainText('คงเหลืออีก 1,000.00');
});

test.describe('the story example at 390×844 (E05-S11)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('2 tappers with debt: debt ถูกต้อง → owed ไว้ก่อน ถูกต้อง → ยืนยันยอด → pay → close', async ({ page }) => {
    const id = on(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await seedMaster(page, FARM);
    // ขาย 28,875.00 at 52.50: แดง 350 kg (share 9,187.50), นัด 200 kg (share 5,250.00).
    const b = new LogBuilder('sale-story');
    b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
    b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
    for (const p of ['a1', 'a4']) b.sys({ t: 'pile_added', pileId: p, zoneId: 'fa', name: p, tareG: 2_000, stdNetG: 50_000 });
    for (let n = 1; n <= 7; n++) b.acceptAt('a1', n);
    for (let n = 1; n <= 4; n++) b.acceptAt('a4', n);
    const now = Date.now();
    await seedEvents(page, b.build().map((e) => ({ ...e, ts: now })));
    await seedFinance(page, [
      finEvent(1, now, 'd-red-1', loan(RED, 600_000, '2026-09-01')),
      finEvent(2, now, 'd-red-2', fert(RED, 579_000, '2026-09-28')),
      finEvent(3, now, 'd-red-3', fert(RED, 400_000, '2026-10-05')),
      finEvent(4, now, 'plan-red', { t: 'debt_plan_set', worker: RED, perSaleSatang: 325_000 }),
      finEvent(5, now, 'd-nat-1', fert(NAT, 735_000, '2026-10-05')),
      finEvent(6, now, 'd-nat-2', loan(NAT, 100_000, '2026-10-20')),
      finEvent(7, now, 'exp-nat', owesNat(64_000, '2026-10-25')),
    ]);
    await page.goto('/v2/sale/sale-story/settlement');
    await expect(id('co-summary')).toBeVisible();
    await expect(id('co-cash-red')).toHaveText('5,938.00');
    await expect(id('co-cash-nat')).toHaveText('0.00');
    await expect(id('co-tally')).toContainText('ตรงถึงสตางค์');
    // How tall the page is against the screen (CO-1: 2 tappers ≤ 1.0 screen), for the report.
    const height = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).overflowY === 'auto' || getComputedStyle(d).overflowY === 'scroll').map((d) => d.scrollHeight / d.clientHeight)));
    test.info().annotations.push({ type: 'summary-screens', description: height.toFixed(2) });
    await shot(page, 'co-01-summary');

    let taps = 0;
    const tap = async (testId: string) => {
      await id(testId).click();
      taps += 1;
    };
    await tap('co-debt-open');
    await tap('co-debt-ok');
    await tap('co-owed-open');
    await expect(id('co-owed-hold-nat')).toBeVisible();
    await tap('co-owed-ok');
    // ไว้ก่อน is the default (CO-26)
    await expect(id('co-owed-card')).toContainText('ไว้ก่อน');
    // The cash step is not a gate (A3): its first-time defaults (โอนรวม + ให้คนกรีด) stand, shown on the cash card.
    await expect(id('co-cash-card')).toContainText('โอนรวม');
    await expect(id('co-confirm')).toContainText('ยืนยันยอด · ไปจ่ายเงิน');
    await tap('co-confirm');
    await expect(id('payment')).toBeVisible();
    const toPay = taps;
    await expect(id('tick-amt-red')).toContainText('5,938.00');
    await expect(id('pay-info-nat')).toContainText('นัดไม่มีเงินสดต้องจ่ายวันนี้');
    await expect(id('tick-amt-owner')).toContainText('22,937.00');
    await expect(id('pay-tally')).toContainText('ยอดตรงกันแล้ว');
    await shot(page, 'co-09-payment');
    await tap('close-sale');
    // E15-S07 HE-3: closing lands on the home; the list still says closed.
    await expect(id('home-sale-start')).toBeVisible();
    await page.goto('/v2/reports');
    await expect(id('sale-rows')).toContainText('ปิดแล้ว');
    test.info().annotations.push({ type: 'taps', description: `${toPay} to pay, ${taps} with close` });
    console.log(`E05-S11 story example: ${toPay} taps to the pay page (${taps} with close), summary ${height.toFixed(2)} screens`);
    // story target: summary → pay page in ≤ 7 taps
    expect(toPay).toBeLessThanOrEqual(7);
    expect(errors).toEqual([]);
  });
});

const on = (page: Page) => (id: string) => page.getByTestId(id).filter({ visible: true });
const shot = (page: Page, name: string, fullPage = false) => evidence(page, `${SHOTS}/${name}.png`, { fullPage });

/** The mockup's farm: แดง taps จันทเขลม จุด 1–3, นัด taps จันทเขลม จุด 4 and คลองพลู จุด 1. */
const FARM: MasterPayload[] = [
  { t: 'person_added', personId: 'red', name: 'แดง', roles: ['tapper'], otherRoles: [] },
  { t: 'person_added', personId: 'nat', name: 'นัด', roles: ['tapper'], otherRoles: [] },
  { t: 'person_added', personId: 'mgr', name: 'อ.สมหวัง', roles: ['manager'], otherRoles: [] },
  { t: 'buyer_added', buyerId: 'buyer-a', name: 'คนรับซื้อยาง ก (ตัวอย่าง)' },
  { t: 'property_added', propertyId: 'fa', name: 'จันทเขลม', crop: 'rubber' },
  { t: 'property_added', propertyId: 'fb', name: 'คลองพลู', crop: 'rubber' },
  { t: 'area_recorded', propertyId: 'fa', entryId: 'ar1', centiRai: 12_500, effective: '2020-01-01' },
  { t: 'area_recorded', propertyId: 'fb', entryId: 'ar2', centiRai: 3_000, effective: '2020-01-01' },
  { t: 'point_added', pointId: 'a1', propertyId: 'fa', name: 'จุด 1' },
  { t: 'point_added', pointId: 'a2', propertyId: 'fa', name: 'จุด 2' },
  { t: 'point_added', pointId: 'a3', propertyId: 'fa', name: 'จุด 3' },
  { t: 'point_added', pointId: 'a4', propertyId: 'fa', name: 'จุด 4' },
  { t: 'point_added', pointId: 'b1', propertyId: 'fb', name: 'จุด 1' },
  { t: 'tapper_assigned', assignmentId: 's1', pointId: 'a1', tapperId: 'red' },
  { t: 'tapper_assigned', assignmentId: 's2', pointId: 'a2', tapperId: 'red' },
  { t: 'tapper_assigned', assignmentId: 's3', pointId: 'a3', tapperId: 'red' },
  { t: 'tapper_assigned', assignmentId: 's4', pointId: 'a4', tapperId: 'nat' },
  { t: 'tapper_assigned', assignmentId: 's5', pointId: 'b1', tapperId: 'nat' },
];

async function hold(page: Page, id = 'hold') {
  const box = (await on(page)(id).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1_000);
  await page.mouse.up();
}

test('start → point → empty scale → count → short → switch and fill → reload keeps it, offline', async ({ page, context }) => {
  // The whole sale, close-out included (E05-S11), runs ~30 s on a loaded machine: the default limit made it flaky.
  test.setTimeout(60_000);
  const id = on(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await seedMaster(page, FARM);
  // This device's hold time, pinned so a 1 s hold always clears it with room to spare.
  await page.evaluate(() => localStorage.setItem('mon-farm:hold-ms', '500'));
  await page.goto('/v2');
  await context.setOffline(true);

  // ── เริ่มการขาย (page 5), from the home ──
  await id('home-sale-start').click();
  await expect(id('sale-start')).toBeVisible();
  await id('start-buyer').click();
  await id('start-buyer-buyer-a').click();
  await expect(id('start-buyer')).toContainText('คนรับซื้อยาง ก');
  await expect(id('start-manager')).toContainText('อ.สมหวัง');
  await shot(page, '05-start', true);
  await id('start-next').click();

  // ── เลือกจุดชั่ง (page 6) ──
  await expect(id('pick')).toBeVisible();
  await id('pick-farm-fa').click();
  await expect(id('pick-tapper-red')).toContainText('3 จุด');
  await shot(page, '06-point');
  await id('pick-point-a1').click();

  // ── ก่อนชั่ง (page 7) ──
  await expect(id('zero-tare')).toBeVisible();
  await expect(id('expect-kg')).toContainText('52');
  await shot(page, '07-zero-tare');
  await id('start-weigh').click();

  // ── นับเข่ง (page 8) ──
  await expect(id('counter')).toBeVisible();
  for (let i = 0; i < 3; i++) await hold(page);
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 4$/);
  await expect(id('fig-done')).toContainText('3');
  await expect(id('fig-kg')).toContainText('150');
  await shot(page, '08-counter');

  // ── เข่งไม่เต็ม (pages 10, 11) ──
  await id('tool-short').click();
  await expect(id('short-sheet')).toBeVisible();
  await expect(id('reading-scale-value')).toHaveText('37');
  await expect(id('reading-net-value')).toHaveText('35');
  await shot(page, '10-short');
  // The dial mode (device setting, E04-S16) follows the net rubber when asked, then back to typing.
  await id('short-cancel').click();
  await page.evaluate(() => localStorage.setItem('mon-farm:weigh-mode', 'dial'));
  await id('tool-short').click();
  await id('basis-net').click();
  await expect(id('reading')).toContainText('35');
  await shot(page, '10b-short-dial-net');
  await id('basis-scale').click();
  await expect(id('reading')).toContainText('37');
  await id('short-cancel').click();
  await page.evaluate(() => localStorage.removeItem('mon-farm:weigh-mode'));
  await id('tool-short').click();
  await expect(id('reading-scale-value')).toHaveText('37');
  await id('short-save').click();
  await expect(id('open-card')).toContainText('เข่ง 4 · 35 / 50 กก.');
  await shot(page, '11-open-short');

  // ── เปลี่ยนจุด → จุด 2 ของคนกรีดยางคนเดิม (page 12) ──
  await id('switch-point').click();
  await id('pick-point-a2').click();
  await expect(id('fill-sheet')).toContainText('เข่ง 4 ยังไม่เต็ม');
  // E04-S21: choose, then confirm — fill up is chosen first.
  await expect(id('fill-full').getByTestId('fill-steps')).toBeVisible();
  await expect(id('fill-go')).toContainText('เติมเข่ง 4');
  await shot(page, '12-switch-same-tapper');
  await id('fill-go').click();
  await expect(id('zero-tare')).toBeVisible();
  await id('start-weigh').click();

  // ── เติมให้เต็มเข่งที่จุดใหม่ (page 13): the guide, the reading in the hold, what comes after ──
  await expect(id('fill-title')).toContainText('เติมให้เต็มเข่ง 4');
  await expect(id('should-read')).toContainText('52');
  await expect(id('fill-after')).toContainText('ต่อไปเข่ง 5');
  await shot(page, '13-fill');
  await hold(page);
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 5$/);

  // ── back after a switch never opens the old point's counter (review #3) ──
  await page.goBack();
  await expect(page).not.toHaveURL(/point=a1/);
  await expect(id('point-place')).toHaveCount(0);
  await page.goForward();
  await expect(id('point-place')).toContainText('จันทเขลม · จุด 2');
  await expect(id('fig-kg')).toContainText('200');

  // ── reload (the page needs the network; the data does not) ──
  await context.setOffline(false);
  await page.reload();
  await context.setOffline(true);
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 5$/);
  await expect(id('fig-kg')).toContainText('200');
  await expect(id('point-place')).toContainText('จันทเขลม · จุด 2');

  // ── รายการเข่ง (page 8d): every basket so far, the time to the second ──
  await id('tool-history').click();
  await expect(id('history')).toBeVisible();
  await expect(id('hist-summary')).toContainText('รวม 200 กก.');
  await expect(page.locator('[data-testid^="hist-row-"]').first()).toContainText(/\d\d:\d\d:\d\d/);
  await shot(page, '8d-history');
  await id('v2-back').click();
  await expect(id('counter')).toBeVisible();

  // ── ย้อนกลับ is a hold: a tap does nothing, a full hold gives the number back ──
  await id('tool-undo').click();
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 5$/);
  await hold(page, 'tool-undo');
  // The fill is pending again, so the guide stands in for the count card (E04-S21 FS-7).
  await expect(id('fill-title')).toContainText('เติมให้เต็มเข่ง 4');
  await expect(id('current-no')).toHaveCount(0);
  await expect(id('undo-notice')).toContainText('ยกเลิกส่วนที่เติมของเข่ง 4 แล้ว');
  await hold(page);
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 5$/);
  await expect(id('count-notice')).toContainText('บันทึกเข่ง 4');

  // ── the list says what was done: the basket taken back stays, marked, out of the totals ──
  await id('tool-history').click();
  await expect(page.getByText(/ถูกย้อนกลับ \d\d:\d\d:\d\d/)).toHaveCount(1);
  await expect(id('hist-numbers-ok')).toBeVisible();
  await expect(id('hist-summary')).toContainText('รวม 200 กก.');
  await shot(page, '8e-history-undone');
  await id('v2-back').click();
  await expect(id('counter')).toBeVisible();

  // ── โหมดสาธารณะ (page 9): in the ⋯ menu ──
  await id('counter-menu').click();
  await id('menu-public').click();
  await expect(id('public-no')).toHaveText('5');
  await shot(page, '09-public');
  await id('public-exit').click();
  await expect(id('counter')).toBeVisible();

  // ── บันทึกย้อนหลัง: open at any time (E04-S26 AT-1, was BF-8). แดง has baskets and still gets the flow. ──
  await id('counter-menu').click();
  await id('menu-backfill').click();
  await expect(id('cu-blocked')).toHaveCount(0);
  await expect(id('cu-order')).toBeVisible();
  await page.goBack();
  await expect(id('counter')).toBeVisible();
  // So แดง counts จุด 3 live instead: three full baskets.
  await id('switch-point').click();
  await id('pick-point-a3').click();
  await id('start-weigh').click();
  await expect(id('point-place')).toContainText('จันทเขลม · จุด 3');
  await hold(page);
  await hold(page);
  await hold(page);

  // ── นัด at จันทเขลม จุด 4: another tapper, nothing asked ──
  await id('switch-point').click();
  await id('pick-tapper-nat').click();
  await id('pick-point-a4').click();
  await id('start-weigh').click();
  await expect(id('point-tapper')).toContainText('นัด');
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 1$/);
  await hold(page);
  await hold(page);
  await expect(id('fig-kg')).toContainText('100');

  // ── ชั่งครบแล้ว → ตรวจยอด (page 16): the price first, then one tap ──
  await id('counter-menu').click();
  await shot(page, '08m-menu');
  await id('menu-finish').click();
  await expect(id('check')).toBeVisible();
  await id('check-price').click();
  await fieldPad(page, 'check-price', '48.50');
  await id('check-price-done').click();
  await id('check-price-save').click();
  await expect(id('check-total')).toContainText('21,825.00');
  await expect(id('check-weight')).toContainText('450 กก.');
  // E05-S12: each tapper's own money, full baht with 2 decimals, in the tapper card
  await expect(id('check-tapper-money-red')).toHaveText(/^฿[\d,]+\.\d{2}$/);
  await expect(id('check-tapper-money-nat')).toHaveText(/^฿[\d,]+\.\d{2}$/);
  await shot(page, '16-check');
  await id('check-match').click();
  await expect(id('check-status')).toContainText('ตรงกัน');
  await id('to-settlement').click();

  // ── สรุปจ่ายเงิน (E05-S11): no debt recorded, the farm owes no one — both cards ask ──
  await expect(id('co-summary')).toBeVisible();
  await expect(id('co-worker-red')).toContainText('ส่วนแบ่ง 8,487.50');
  await expect(id('co-worker-nat')).toContainText('ส่วนแบ่ง 2,425.00');
  await expect(id('co-cash-red')).toHaveText('8,488.00');
  await expect(id('co-confirm')).toContainText('ตอบการ์ดด้านบนทั้ง 2 ใบก่อน');
  await id('co-debt-none').click();
  await id('co-owed-none').click();
  await expect(id('co-tally')).toContainText('ตรงถึงสตางค์');
  await shot(page, '17-settlement');
  // ── จัดเงินสด (CO-19): the fraction is rounded to the tapper, first time ──
  await id('co-cash-card').click();
  await expect(id('cop-cash')).toBeVisible();
  await expect(id('cop-round-worker')).toHaveAttribute('aria-checked', 'true');
  await expect(id('cop-transfer')).toContainText('10,912.00');
  await expect(id('cop-total')).toContainText('21,825.00');
  await shot(page, '18-rounding');
  await id('cop-ok').click();
  await expect(id('co-summary')).toBeVisible();
  await id('co-confirm').click();

  // ── จ่ายเงิน · ปิดการขาย (CO-10): ticks survive a reload; then close ──
  await expect(id('payment')).toBeVisible();
  await expect(id('tick-amt-red')).toContainText('8,488.00');
  await id('tick-red').click();
  await expect(id('tick-red')).toHaveAttribute('aria-checked', 'true');
  await id('tick-owner').click();
  // The tick shows once its write has landed: reload only after that, or the reload can cut the write (flaky in CI).
  await expect(id('tick-owner')).toHaveAttribute('aria-checked', 'true');
  await context.setOffline(false);
  await page.reload();
  await context.setOffline(true);
  await expect(id('tick-red')).toHaveAttribute('aria-checked', 'true');
  await expect(id('pay-tally')).toContainText('ยอดตรงกันแล้ว');
  await shot(page, '19-payment');
  // ── E05-S05 UP-1: unticking the tapper's cash asks first; ปิด keeps it, ยกเลิกจ่าย unticks ──
  await id('tick-red').click();
  await expect(id('unpay-sheet')).toBeVisible();
  await expect(id('unpay-paid')).toContainText('จ่ายไปแล้ว');
  await expect(id('unpay-new-why')).toHaveCount(0); // no new amount, no diff (owner 2026-12-06)
  expect(await textFit(page), 'unpay sheet: nothing cut or sticking out').toEqual([]);
  await evidence(page, 'docs/ux/screenshots/e05-up1/after-u2-sheet.png');
  await id('unpay-close').click();
  await expect(id('unpay-sheet')).toHaveCount(0);
  await expect(id('tick-red')).toHaveAttribute('aria-checked', 'true');
  await id('tick-red').click();
  // Owner 2026-12-06: un-paying keeps a reason; confirm waits for one. อื่นๆ is free text.
  await expect(id('unpay-confirm')).toBeDisabled();
  await id('unpay-reason-other').click();
  await expect(id('unpay-reason-text')).toBeVisible();
  expect(await textFit(page), 'unpay sheet with the typed reason: nothing cut').toEqual([]);
  await id('unpay-reason-count').click();
  await expect(id('unpay-reason-text')).toHaveCount(0);
  await id('unpay-confirm').click();
  await expect(id('tick-red')).toHaveAttribute('aria-checked', 'false');
  await evidence(page, 'docs/ux/screenshots/e05-up1/after-u5-unticked.png');
  await id('tick-red').click();
  await expect(id('tick-red')).toHaveAttribute('aria-checked', 'true');
  await id('close-sale').click();

  // ── E15-S07 HE-3: closing lands on the home, even after a reload on the pay page ──
  await expect(id('home-sale-start')).toBeVisible();
  await expect(page).toHaveURL(/\/v2$/);
  await expect(id('home-sale-start-badge')).toHaveAttribute('aria-label', 'เงินค้าง 1 กอง');
  // ── back after closing finds no live counter (review #2) ──
  // However far back the browser goes, every page of the closed sale is read-only.
  // (Online for this: going back past the earlier reload loads that document again.)
  await context.setOffline(false);
  for (let i = 0; i < 6; i++) {
    await page.goBack();
    await page.waitForLoadState();
    await page.waitForTimeout(400);
    await expect(id('hold')).toHaveCount(0);
  }
  // ── การขายทั้งหมด (page 4) ──
  await page.goto('/v2/reports');
  await expect(id('sales')).toBeVisible();
  await expect(id('sale-rows')).toContainText('450 กก.');
  await expect(id('sale-rows')).toContainText('ปิดแล้ว');
  await shot(page, '04-sales');

  expect(errors).toEqual([]);
});

test('back to a point already weighed: straight to its counter, the count goes on (owner 2026-10-10)', async ({ page, context }) => {
  const id = on(page);
  await seedMaster(page, FARM);
  await page.evaluate(() => localStorage.setItem('mon-farm:hold-ms', '500'));
  await page.goto('/v2');
  await context.setOffline(true);
  await id('home-sale-start').click();
  await id('start-next').click();
  await id('pick-farm-fa').click();
  await id('pick-point-a1').click();
  // The empty scale reads +1: accept the skew, so every move checks a new point (D-76).
  await id('zero-not0').click();
  await id('choose-skew').click();
  await id('start-weigh').click();
  for (let i = 0; i < 3; i++) await hold(page);
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 4$/);

  // จุด 2 is new to the sale: its empty scale is checked.
  await id('switch-point').click();
  await id('pick-point-a2').click();
  await expect(id('zero-tare')).toBeVisible();
  await id('zero-zero').click();
  await id('start-weigh').click();
  await expect(id('point-place')).toContainText('จุด 2');

  // Back to จุด 1: no check, its counter at once, and the count goes on.
  await id('switch-point').click();
  await id('pick-point-a1').click();
  await expect(id('point-place')).toContainText('จันทเขลม · จุด 1');
  await expect(id('zero-tare')).toHaveCount(0);
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 4$/);
  await hold(page);
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 5$/);
});

test('last point: one full-width review button, no next-point tile (E04-S18)', async ({ page }) => {
  const id = on(page);
  await seedMaster(page, FARM);
  const b = new LogBuilder('sale-last');
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
  b.sys({ t: 'zone_added', zoneId: 'fa', name: 'จันทเขลม' });
  b.sys({ t: 'zone_added', zoneId: 'fb', name: 'คลองพลู' });
  for (const p of ['a1', 'a2', 'a3', 'a4', 'b1']) {
    b.sys({ t: 'pile_added', pileId: p, zoneId: p.startsWith('a') ? 'fa' : 'fb', name: p, tareG: 2_000, stdNetG: 50_000 });
    b.sys({ t: 'zero_check', pileId: p, ok: true, readingG: 0 });
    b.sys({ t: 'tare_confirmed', pileId: p, tareG: 2_000 });
    b.sys({ t: 'ready', pileId: p });
    b.acceptAt(p, 1).acceptAt(p, 2);
  }
  b.shortAt('a1', 3, 24_000);
  const now = Date.now();
  await seedEvents(page, b.build().map((e) => ({ ...e, ts: now })));
  await page.goto('/v2/sale/sale-last/counter?point=a1');
  await expect(id('open-card')).toContainText('เข่ง 3 · 22 / 50 กก.');
  await expect(id('next-point')).toHaveCount(0);
  await expect(id('to-summary')).toContainText('ชั่งครบแล้ว → ตรวจยอด');
  const wide = await id('to-summary').boundingBox();
  expect(wide!.width).toBeGreaterThan(300);
  await shot(page, '11b-last-point');
});

/**
 * E04-S21 (owner 2026-11-17 "ก · ก · โอเค ทำตามนี้"): the fill-up sheet and the counter's guide at phone widths and
 * text sizes. Nothing cut, every target at least 48, and the counter in fill state keeps the hold in view.
 */
for (const width of [320, 360]) {
  for (const size of ['m', 'l'] as const) {
    test(`E04-S21 fill sheet and guide fit at ${width} px text ${size.toUpperCase()} (offline)`, async ({ page, context }) => {
      test.setTimeout(60_000);
      const id = on(page);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript((s) => localStorage.setItem('mon-farm:text-size', s), size);
      await seedMaster(page, FARM);
      await page.evaluate(() => localStorage.setItem('mon-farm:hold-ms', '500'));
      await page.goto('/v2');
      await context.setOffline(true);
      await id('home-sale-start').click();
      await id('start-next').click();
      await id('pick-farm-fa').click();
      await id('pick-point-a1').click();
      await id('start-weigh').click();
      await hold(page);
      await id('tool-short').click();
      await id('short-save').click();
      await id('switch-point').click();
      await id('pick-point-a2').click();

      // The sheet: each way, then the chosen one's steps; the confirm button reachable.
      await expect(id('fill-sheet')).toBeVisible();
      expect(await textFit(page)).toEqual([]);
      expect(await smallTargets(page)).toEqual([]);
      await id('fill-part').click();
      expect(await textFit(page)).toEqual([]);
      await id('fill-full').click();
      await id('fill-go').click();
      await id('start-weigh').click();

      // The counter in fill state: the guide and the hold on one screen.
      await expect(id('fill-guide')).toBeVisible();
      expect(await textFit(page)).toEqual([]);
      expect(await smallTargets(page)).toEqual([]);
      await expect(id('hold')).toBeInViewport({ ratio: 1 });
      if (width === 320 && size === 'l') await shot(page, '13-fill-320-l');
      await hold(page);
      await expect(id('current-no')).toHaveText(/เข่งถัดไป 3$/);
      expect(errors).toEqual([]);
    });
  }
}

test('E04-S21 weigh apart: 35 stays in the basket at จุด 1, 15 is weighed now, the scale must read 17 (offline)', async ({ page, context }) => {
  const id = on(page);
  await page.setViewportSize({ width: 360, height: 844 });
  await seedMaster(page, FARM);
  await page.evaluate(() => localStorage.setItem('mon-farm:hold-ms', '500'));
  await page.goto('/v2');
  await context.setOffline(true);
  await id('home-sale-start').click();
  await id('start-next').click();
  await id('pick-farm-fa').click();
  await id('pick-point-a1').click();
  await id('start-weigh').click();
  await hold(page);
  await id('tool-short').click();
  await id('short-save').click();
  await id('switch-point').click();
  await id('pick-point-a2').click();
  await id('fill-part').click();
  await expect(id('fill-go')).toContainText('ชั่งส่วนที่เติม');
  await id('fill-go').click();
  await id('start-weigh').click();
  await expect(id('fill-title')).toContainText('ชั่งแยกส่วนที่เติม · เข่ง 2');
  await expect(id('basket-bar')).toContainText('อยู่ในเข่งที่ จันทเขลม · จุด 1');
  await expect(id('should-read')).toContainText('17');
  expect(await textFit(page)).toEqual([]);
  await expect(id('hold')).toBeInViewport({ ratio: 1 });
  await shot(page, '13a-fill-part');
});

// ── E04-S24 ──
/**
 * E04-S24 เปลี่ยนวิธีเติมเข่งก่อนกดค้าง, on the real web build (owner 2026-11-17 e04-s24-ac
 * "ก · โอเคทั้ง 3 ข้อ ทำตาม mockup (แนะนำ)"). แดง's basket 2 is short (35 kg) at จุด 1 and the
 * counter at จุด 2 is filling it up (`?fill=full`), nothing held yet.
 * FX-1..FX-3: the row under the hold opens the same 3-way sheet with the way in use marked, and
 * choosing another goes straight back to the counter with it. FX-7: nothing cut at 320/360/390 × M/L.
 * Screenshots are evidence (docs/ only with UPDATE_SCREENSHOTS=1).
 */

const FX_SHOTS = 'docs/ux/screenshots/e04-s24/after';

const FX_FARM: MasterPayload[] = [
  { t: 'person_added', personId: 'red', name: 'แดง', roles: ['tapper'], otherRoles: [] },
  { t: 'buyer_added', buyerId: 'buyer-a', name: 'คนรับซื้อยาง ก (ตัวอย่าง)' },
  { t: 'property_added', propertyId: 'fa', name: 'จันทเขลม', crop: 'rubber' },
  { t: 'area_recorded', propertyId: 'fa', entryId: 'ar1', centiRai: 12_500, effective: '2020-01-01' },
  { t: 'point_added', pointId: 'a1', propertyId: 'fa', name: 'จุด 1' },
  { t: 'point_added', pointId: 'a2', propertyId: 'fa', name: 'จุด 2' },
  { t: 'tapper_assigned', assignmentId: 's1', pointId: 'a1', tapperId: 'red' },
  { t: 'tapper_assigned', assignmentId: 's2', pointId: 'a2', tapperId: 'red' },
];

const fxReady = (b: LogBuilder, p: string) => {
  b.sys({ t: 'pile_added', pileId: p, zoneId: 'fa', name: p, tareG: 2_000, stdNetG: 50_000 });
  b.sys({ t: 'zero_check', pileId: p, ok: true, readingG: 0 });
  b.sys({ t: 'tare_confirmed', pileId: p, tareG: 2_000 });
  b.sys({ t: 'ready', pileId: p });
};

async function fxSeed(page: Page, size: 'm' | 'l') {
  await seedMaster(page, FX_FARM);
  const now = Date.now();
  const b = new LogBuilder('sale-fx');
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
  b.sys({ t: 'zone_added', zoneId: 'fa', name: 'จันทเขลม' });
  fxReady(b, 'a1');
  b.acceptAt('a1', 1);
  b.shortAt('a1', 2, 37_000);
  fxReady(b, 'a2');
  await seedEvents(page, b.build().map((e) => ({ ...e, ts: now })));
  await page.evaluate((s) => localStorage.setItem('mon-farm:text-size', s), size);
}

const counterUrl = (fill: string) => `/v2/sale/sale-fx/counter?point=a2&fill=${fill}`;

test('FX-1..FX-3, FX-8: change the way from the row under the hold, straight back to the counter, and back again; then the hold counts it (offline)', async ({ page, context }) => {
  const id = (t: string) => page.getByTestId(t).filter({ visible: true });
  await fxSeed(page, 'm');
  await page.evaluate(() => localStorage.setItem('mon-farm:hold-ms', '500'));
  await page.goto(counterUrl('full'));
  await context.setOffline(true);
  await expect(id('fill-title')).toHaveText(/^วิธีที่ 1 · เติมให้เต็มเข่ง 2/);
  await expect(id('fill-change')).toContainText('เปลี่ยนวิธีเติม');
  await id('fill-change').click();
  await expect(id('fill-sheet')).toContainText('เข่ง 2 ยังไม่เต็ม — เลือก 1 ใน 3 วิธี');
  await expect(id('fill-full')).toContainText('✓ ใช้อยู่ตอนนี้');
  await expect(id('fill-go')).toContainText('ใช้วิธีที่ 1');
  await id('fill-part').click();
  await expect(id('fill-go')).toContainText('ใช้วิธีที่ 2');
  await id('fill-go').click();
  await expect(page).toHaveURL(/counter\?point=a2&fill=part/);
  await expect(id('fill-title')).toHaveText(/^วิธีที่ 2 · ชั่งแยกส่วนที่เติม · เข่ง 2/);
  await expect(id('should-read')).toContainText('17');
  // Back goes to where the counter came from, not to the sheet (the picker was dismissed).
  await id('fill-change').click();
  await expect(id('fill-part')).toContainText('✓ ใช้อยู่ตอนนี้');
  await id('fill-full').click();
  await id('fill-go').click();
  await expect(id('fill-title')).toHaveText(/^วิธีที่ 1 · เติมให้เต็มเข่ง 2/);
  await expect(id('should-read')).toContainText('52');
  // FX-4: the hold counts basket 2 the way chosen last, and the row goes.
  await hold(page);
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 3$/);
  await expect(id('fill-change')).toHaveCount(0);
});

for (const width of [320, 360, 390]) {
  for (const size of ['m', 'l'] as const) {
    test.describe(`${width} wide at ${size.toUpperCase()}`, () => {
      test.use({ viewport: { width, height: 844 } });
      test('FX-7: the row under the hold, and the sheet: nothing cut, every target ≥ 48', async ({ page }) => {
        const id = (t: string) => page.getByTestId(t).filter({ visible: true });
        await fxSeed(page, size);
        await page.goto(counterUrl('full'));
        await expect(id('fill-change')).toBeVisible();
        // Owner fill-change-row 2026-11-17 "ก · ก · ย้ายแถวไปใต้ปุ่มกดค้าง (แนะนำ)": the row is under the hold, and
        // the hold stays fully in view at every width and size (E04-S21).
        await expect(id('hold')).toBeInViewport({ ratio: 1 });
        const row = await id('fill-change').boundingBox();
        const holdBox = await id('hold').boundingBox();
        expect(row!.height).toBeGreaterThanOrEqual(48);
        expect(row!.y).toBeGreaterThanOrEqual(holdBox!.y + holdBox!.height);
        expect(await textFit(page)).toEqual([]);
        if (width === 360) await evidence(page, `${FX_SHOTS}/${size}-360-counter.png`);
        await id('fill-change').click();
        await expect(id('fill-sheet')).toBeVisible();
        expect(await textFit(page)).toEqual([]);
        expect(await smallTargets(page)).toEqual([]);
        if (width === 360) await evidence(page, `${FX_SHOTS}/${size}-360-sheet.png`);
      });
    });
  }
}

/**
 * E15-S07: the sale day ends on the home (owner 2026-11-21 09:01 "ข · ข · ตกลง AC · ทั้งเขียวและเหลืองคงสีจนจบวัน").
 * Walked from the home as a worker does, offline, with nothing seeded but the farm: no `pile_closed` is written by any
 * page, so the calculator must not wait for one (HE-1). Closing lands on the home (HE-3), and back from there never
 * reaches a live counter. The other HE-3 case, a reload on the pay page before closing, is the long sale test above.
 */
test('E15-S07 prep → start → count → summary → tick → close lands on home: scale, calculator, S4, then S5 (offline)', async ({ page, context }) => {
  test.setTimeout(60_000);
  const id = on(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await seedMaster(page, FARM);
  await page.evaluate(() => localStorage.setItem('mon-farm:hold-ms', '500'));
  await page.goto('/v2');
  await context.setOffline(true);
  const homeShots = 'docs/ux/screenshots/v2/e15-s07';
  /** The home as another tab sees it now, from the same local log (online only to load the page). */
  const homeBadge = async (label: string, name: string) => {
    await context.setOffline(false);
    const home = await context.newPage();
    await home.setViewportSize({ width: 412, height: 915 });
    await home.goto('/v2');
    await context.setOffline(true);
    await expect(on(home)('home-sale-start-badge')).toHaveAttribute('aria-label', label);
    await evidence(home, `${homeShots}/${name}.png`);
    await home.close();
  };

  // ── เตรียมขาย: the buyer only, so the prep tile stays yellow all day (the owner kept it as it is) ──
  await id('home-prepare').click();
  await id('prep-buyer').click();
  await id('prep-buyer-buyer-a').click();
  await id('prep-done').click();
  const prepBefore = await id('home-prepare-badge').getAttribute('aria-label');

  // ── start → count two baskets ──
  await id('home-sale-start').click();
  await expect(id('start-buyer')).toContainText('คนรับซื้อยาง ก');
  await id('start-next').click();
  await id('pick-farm-fa').click();
  await id('pick-point-a1').click();
  await id('start-weigh').click();
  await expect(id('counter')).toBeVisible();
  await hold(page);
  await hold(page);
  await expect(id('current-no')).toHaveText(/เข่งถัดไป 3$/);

  // ── check → summary: still the scale (nothing written for clearing yet) ──
  await id('counter-menu').click();
  await id('menu-finish').click();
  await id('check-price').click();
  await fieldPad(page, 'check-price', '50');
  await id('check-price-done').click();
  await id('check-price-save').click();
  await id('check-match').click();
  await id('to-settlement').click();
  await expect(id('co-summary')).toBeVisible();
  await homeBadge('กำลังนับ', '1-summary-scale');

  // ── one tick: the calculator, though the pile is still "counting" (HE-1) ──
  await id('co-debt-none').click();
  await id('co-owed-none').click();
  await id('co-confirm').click();
  await expect(id('payment')).toBeVisible();
  await id('tick-red').click();
  await expect(id('tick-red')).toHaveAttribute('aria-checked', 'true');
  await homeBadge('รอเคลียร์เงิน', '2-tick-calculator');

  // ── close: straight to the home, red 1 = the owner's transfer not ticked (HE-3) ──
  await id('close-sale').click();
  await expect(id('home-sale-start')).toBeVisible();
  await expect(page).toHaveURL(/\/v2$/);
  await expect(id('home-sale-start-badge')).toHaveAttribute('aria-label', 'เงินค้าง 1 กอง');
  expect(await id('home-prepare-badge').getAttribute('aria-label')).toBe(prepBefore);
  await evidence(page, `${homeShots}/3-closed-s4.png`);

  // ── back from the home never reaches a live counter (review #2) ──
  await context.setOffline(false);
  for (let i = 0; i < 6; i++) {
    await page.goBack();
    await page.waitForLoadState();
    await page.waitForTimeout(400);
    await expect(id('hold')).toHaveCount(0);
  }

  // ── S4 opens the pay page; ticking the rest makes it ✓ (S5) ──
  await page.goto('/v2');
  await context.setOffline(true);
  await id('home-sale-start').click();
  await expect(id('payment')).toBeVisible();
  await id('tick-owner').click();
  await expect(id('tick-owner')).toHaveAttribute('aria-checked', 'true');
  await homeBadge('เคลียร์เงินครบแล้ว', '4-cleared-s5');
  expect(errors).toEqual([]);
});

// ── E04-S25: a topped-up basket is 1 full basket on the check page ──────────
//
// 390×844, offline: a short basket topped up until full is 1 full basket on
// the check page (ตรวจยอด). The top card's basket count equals the tapper cards
// added up, and "เข่งไม่เต็ม (N เข่ง)" has exactly N rows under it whose kg add
// up to its kg (TB-4, TB-5).

const TU_SHOTS = 'docs/ux/screenshots/e04-s25';

test.describe('E04-S25', () => {
  test.use({ viewport: { width: 390, height: 844 } });

const TU_FARM: MasterPayload[] = [
  { t: 'person_added', personId: 'red', name: 'แดง', roles: ['tapper'], otherRoles: [] },
  { t: 'person_added', personId: 'nat', name: 'นัด', roles: ['tapper'], otherRoles: [] },
  { t: 'property_added', propertyId: 'fa', name: 'จันทเขลม', crop: 'rubber' },
  { t: 'point_added', pointId: 'a1', propertyId: 'fa', name: 'จุด 1' },
  { t: 'point_added', pointId: 'a2', propertyId: 'fa', name: 'จุด 2' },
  { t: 'point_added', pointId: 'a4', propertyId: 'fa', name: 'จุด 4' },
  { t: 'tapper_assigned', assignmentId: 's1', pointId: 'a1', tapperId: 'red' },
  { t: 'tapper_assigned', assignmentId: 's2', pointId: 'a2', tapperId: 'red' },
  { t: 'tapper_assigned', assignmentId: 's4', pointId: 'a4', tapperId: 'nat' },
];

const tuReady = (b: LogBuilder, p: string) => {
  b.sys({ t: 'pile_added', pileId: p, zoneId: 'fa', name: p, tareG: 2_000, stdNetG: 50_000 });
  b.sys({ t: 'zero_check', pileId: p, ok: true, readingG: 0 });
  b.sys({ t: 'tare_confirmed', pileId: p, tareG: 2_000 });
  b.sys({ t: 'ready', pileId: p });
};

/** The owner's case, small: 2 short baskets topped up to full (one at another point), 2 really short. */
function topUpSale() {
  const b = new LogBuilder('sale-tu');
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
  b.sys({ t: 'zone_added', zoneId: 'fa', name: 'จันทเขลม' });
  for (const p of ['a1', 'a2', 'a4']) tuReady(b, p);
  b.acceptAt('a1', 1).acceptAt('a1', 2);
  b.shortAt('a1', 3, 22_000);
  b.partAt(b.build().at(-1)!.id, 'a1', 3, 30_000);
  b.shortAt('a1', 4, 27_000);
  b.partAt(b.build().at(-1)!.id, 'a2', 4, 25_000);
  b.shortAt('a1', 5, 14_000);
  b.sys({ t: 'basket_closed', basketId: b.build().at(-1)!.id, reason: 'scrap' });
  b.acceptAt('a4', 1);
  b.shortAt('a4', 2, 22_000);
  const nat2 = b.build().at(-1)!.id;
  b.shortPartAt(nat2, 'a4', 2, 14_000);
  b.sys({ t: 'basket_closed', basketId: nat2, reason: 'scrap' });
  return b.build();
}

const tuNum = (s: string | null) => Number(/(\d[\d,]*(?:\.\d+)?)/.exec(s ?? '')?.[1].replace(/,/g, '') ?? NaN);

async function tuTexts(page: Page, prefix: string) {
  return page.locator(`[data-testid^="${prefix}"]`).filter({ visible: true }).allTextContents();
}

  test('E04-S25 check page: top card count = tapper cards, short line N = N rows, kg agree (offline)', async ({ page, context }) => {
  await seedMaster(page, TU_FARM);
  const now = Date.now();
  await seedEvents(page, topUpSale().map((e) => ({ ...e, ts: now })));
  await context.setOffline(true);
  await page.goto('/v2/sale/sale-tu/check');
  const id = (x: string) => page.getByTestId(x).filter({ visible: true });
  await expect(id('check-card')).toBeVisible();

  // Top card: 7 baskets (5 full + 2 short), short 2 baskets 44 kg; weight 294 kg unchanged.
  await expect(id('check-baskets')).toContainText('7');
  await expect(id('check-short')).toContainText('2');
  await expect(id('check-short')).toContainText('44');
  await expect(id('check-weight')).toContainText('294');
  const rows = id('check-short-row');
  await expect(rows).toHaveCount(2);
  const rowKg = (await rows.allTextContents()).map((s) => tuNum(s.split('·').at(-1) ?? s)).reduce((a, b) => a + b, 0);
  expect(rowKg).toBe(44);

  // Tapper cards: full N + short N over every point adds up to the top card's count.
  const full = (await tuTexts(page, 'check-full-')).map((s) => tuNum(s));
  const short = (await tuTexts(page, 'check-short-a')).map((s) => tuNum(s));
  expect(full.reduce((a, b) => a + b, 0) + short.reduce((a, b) => a + b, 0)).toBe(7);
  expect(short.reduce((a, b) => a + b, 0)).toBe(2);

  await evidence(page, `${TU_SHOTS}/check-after.png`, { fullPage: true });
});

/** E04-S11 PC: the top-up sale's points, priced on two phones from "no price yet" — 52.50 and 53.00. */
function conflictSale(id: string, closed: boolean) {
  const b = new LogBuilder(id);
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'zone_added', zoneId: 'fa', name: 'จันทเขลม' });
  for (const p of ['a1', 'a4']) tuReady(b, p);
  b.acceptAt('a1', 1).acceptAt('a1', 2).acceptAt('a4', 1);
  const other = b.fork('dev-B');
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '', base: null });
  if (closed) b.sys({ t: 'sale_status_set', status: 'completed' });
  other.sys({ t: 'price_set', satangPerKg: 5300, indexRef: '', base: null });
  return [...new Map([...b.build(), ...other.build()].map((e) => [e.id, e])).values()];
}

test('E04-S11 PC: two prices from two phones → ราคาขัดกัน on check and pay; pick one, offline (C1–C4)', async ({ page, context }) => {
  await seedMaster(page, TU_FARM);
  const now = Date.now();
  await seedEvents(page, [...conflictSale('sale-pc', false), ...conflictSale('sale-pc-done', true)].map((e) => ({ ...e, ts: now })));
  await context.setOffline(true);
  const id = (x: string) => page.getByTestId(x).filter({ visible: true });
  const shots = 'docs/ux/screenshots/e04-s11-pc';

  // C4: a closed sale whose second price came late: no tick, no close.
  await page.goto('/v2/sale/sale-pc-done/payment');
  await expect(id('pay-price-conflict')).toContainText('ราคาขัดกัน');
  await expect(id('pc-blocked')).toBeDisabled();
  expect(await textFit(page), 'C4: nothing cut').toEqual([]);
  await evidence(page, `${shots}/after-c4-pay.png`);

  // C1: the check page.
  await page.goto('/v2/sale/sale-pc/check');
  await expect(id('check-price-conflict')).toHaveText('ราคาขัดกัน');
  await expect(id('check-total')).toHaveText('รอเลือกราคา');
  await expect(id('check-match')).toHaveCount(0);
  expect(await textFit(page), 'C1: nothing cut').toEqual([]);
  await evidence(page, `${shots}/after-c1-check.png`);

  // C2 → C2b: nothing picked, then one tap picks.
  await id('pc-open').click();
  await expect(id('pc-use')).toHaveText('เลือกราคาก่อน');
  await page.locator('[data-testid^="pc-price-"]').filter({ hasText: '52.50' }).click();
  await expect(id('pc-use')).toHaveText('ใช้ ฿52.50 / กก.');
  expect(await textFit(page), 'C2b: nothing cut').toEqual([]);
  await evidence(page, `${shots}/after-c2b-sheet.png`);
  // The tiles sit side by side: at the 320 px floor nothing is cut either.
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await textFit(page), 'C2b at 320: nothing cut').toEqual([]);
  await evidence(page, `${shots}/after-c2b-sheet-320.png`);
  await page.setViewportSize({ width: 412, height: 915 });

  // C3: one price, offline; it survives a reload.
  await id('pc-use').click();
  await expect(id('check-price-conflict')).toHaveCount(0);
  await expect(id('check-match')).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await context.setOffline(true);
  await expect(id('check-price-conflict')).toHaveCount(0);
  await expect(id('check-total')).toContainText('7,875.00');
  await evidence(page, `${shots}/after-c3-check.png`);
});
});

/**
 * E04-S27 (owner 2026-12-18): a basket counted full at จุด 2 was short at จุด 1 — split it from the basket list.
 * 20 full at จุด 1, then 21 and 22 full at จุด 2 (both แดง). Screens at 390 and 320; the sale also works finished and
 * with money being cleared (confirm first).
 */
async function seedSplitSale(page: Page, saleId: string, opts: { completed?: boolean; clearing?: boolean; backfilled?: boolean } = {}) {
  await seedMaster(page, FARM);
  const b = new LogBuilder(saleId);
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
  b.sys({ t: 'zone_added', zoneId: 'fa', name: 'จันทเขลม' });
  for (const p of ['a1', 'a2']) {
    b.sys({ t: 'pile_added', pileId: p, zoneId: 'fa', name: p, tareG: 2_000, stdNetG: 50_000 });
    b.sys({ t: 'zero_check', pileId: p, ok: true, readingG: 0 });
    b.sys({ t: 'tare_confirmed', pileId: p, tareG: 2_000 });
    b.sys({ t: 'ready', pileId: p });
  }
  for (let n = 1; n <= 20; n++) b.acceptAt('a1', n);
  if (opts.backfilled) b.backfillAt('a2', 21);
  else b.acceptAt('a2', 21);
  const id21 = b.build().at(-1)!.id;
  if (opts.backfilled) b.backfillAt('a2', 22);
  else b.acceptAt('a2', 22);
  const id22 = b.build().at(-1)!.id;
  if (opts.completed) b.sys({ t: 'sale_status_set', status: 'completed' });
  const now = Date.now();
  await seedEvents(page, b.build().map((e) => ({ ...e, ts: now })));
  if (opts.clearing) {
    const tick: FinanceEvent = {
      id: `tick-${saleId}`,
      groupId: FIXTURE_GROUP_ID,
      deviceSeq: 1,
      ts: now,
      actor: { userId: 'pre-login', deviceId: 'dev-seed' },
      source: 'app',
      targetId: `payment-${saleId}-owner`,
      baseEventId: null,
      payload: { t: 'payment_mark_set', saleId, payee: 'owner', done: true, amountSatang: 100 },
    };
    await seedFinance(page, [tick]);
  }
  return { id21, id22 };
}

test.describe('E04-S27 split a full basket between two points', () => {
  test('list → row sheet → kg at A → joined basket, total unchanged (offline), 390 and 320', async ({ page, context }) => {
    const id = on(page);
    const { id21 } = await seedSplitSale(page, 'sale-split');
    await page.goto('/v2/sale/sale-split/history');
    await context.setOffline(true);
    const sum = await id('hist-summary').innerText();
    await expect(id(`hist-row-${id21}`)).toBeVisible();
    await shot(page, '../../e04-s27/build/before-history');
    await id(`hist-row-${id21}`).click();
    await expect(id('split-row-sheet')).toContainText('เข่ง 21');
    await shot(page, '../../e04-s27/build/1-row-sheet');
    expect(await textFit(page)).toEqual([]);
    await id('split-open').click();
    await expect(id('split-a')).toContainText('จุด 1');
    // The net rubber is typed first (owner 2026-12-19); the scale reading (basket 2 kg) follows — same entry as the short-basket tool.
    for (const k of '35') await id(`reading-pad-key-${k}`).click();
    await expect(id('reading-scale-value')).toHaveText('37');
    await expect(id('split-sum')).toContainText('เข่ง 21 ไม่เต็ม 35');
    await expect(id('split-sum')).toContainText('เติม 15');
    await shot(page, '../../e04-s27/build/2-split');
    expect(await textFit(page)).toEqual([]);
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await textFit(page)).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    await id('split-go').click();
    await expect(id('history')).toBeVisible();
    expect(await id('hist-summary').innerText()).toBe(sum);
    await expect(page.locator('[data-testid^="hist-joined-tag-"]').filter({ visible: true })).toHaveCount(1);
    await expect(id('hist-equation')).toContainText('50');
    await shot(page, '../../e04-s27/build/3-after-history');
    expect(await textFit(page)).toEqual([]);
  });

  test('refusals: the basket after it (same point) and a first basket have no way in', async ({ page }) => {
    const id = on(page);
    const { id22 } = await seedSplitSale(page, 'sale-split2');
    await page.goto('/v2/sale/sale-split2/history');
    await expect(id(`hist-row-${id22}`)).toBeVisible();
    // only basket 21 opens a sheet: 22 follows it at the same point, 1..20 are at the first point (and 1 has nothing before it)
    await expect(page.locator('[data-testid^="hist-row-"][role="button"]').filter({ visible: true })).toHaveCount(1);
    await expect(page.getByTestId(`hist-row-${id22}`).filter({ visible: true })).not.toHaveAttribute('role', 'button');
  });

  test('the check page (ตรวจยอด) shows the split basket with its two parts', async ({ page }) => {
    const id = on(page);
    const { id21 } = await seedSplitSale(page, 'sale-split5');
    await page.goto(`/v2/sale/sale-split5/split?basket=${id21}`);
    for (const k of '35') await id(`reading-pad-key-${k}`).click();
    await id('split-go').click();
    await expect(id('history')).toBeVisible();
    await page.goto('/v2/sale/sale-split5/check');
    await expect(id('check-card')).toBeVisible();
    await shot(page, '../../e04-s27/build/5-check-before');
    await expect(id('check-joined-row')).toContainText('จุด 1 · 35 กก. + จุด 2 · 15 กก.');
    await expect(id('check-joined')).toContainText('1');
    await shot(page, '../../e04-s27/build/6-check-after');
    expect(await textFit(page)).toEqual([]);
  });

  test('a basket entered afterwards (บันทึกย้อนหลัง) splits too, and stays labelled so (owner basket 35)', async ({ page }) => {
    const id = on(page);
    const { id21 } = await seedSplitSale(page, 'sale-split4', { backfilled: true });
    await page.goto('/v2/sale/sale-split4/history');
    await id(`hist-row-${id21}`).click();
    await id('split-open').click();
    for (const k of '35') await id(`reading-pad-key-${k}`).click();
    await id('split-go').click();
    await expect(id('history')).toBeVisible();
    await expect(page.locator('[data-testid^="hist-joined-tag-"]').filter({ visible: true })).toHaveCount(1);
    await expect(page.getByText('บันทึกย้อนหลัง').filter({ visible: true }).first()).toBeVisible();
  });

  test('a finished sale still splits; once money is being cleared it asks to confirm first', async ({ page }) => {
    const id = on(page);
    const { id21 } = await seedSplitSale(page, 'sale-split3', { completed: true, clearing: true });
    await page.goto(`/v2/sale/sale-split3/split?basket=${id21}`);
    await id('reading-net').click();
    for (const k of '35') await id(`reading-pad-key-${k}`).click();
    await expect(id('split-sum')).toContainText('เติม 15');
    await id('split-go').click();
    await expect(id('split-confirm')).toContainText('คิดเงินแล้ว');
    await shot(page, '../../e04-s27/build/4-confirm');
    expect(await textFit(page)).toEqual([]);
    await id('split-confirm-back').click();
    await expect(id('split')).toBeVisible();
    await id('split-go').click();
    await id('split-confirm-go').click();
    await expect(id('history')).toBeVisible();
  });
});

/**
 * E05-S06 · the past-sales report: only sales that got to the payment page or closed, one page of information
 * per sale, cancelled apart, deleted behind a link with restore (SH-1..SH-6). Offline, on the real web build.
 */
const HS_SHOTS = 'docs/ux/screenshots/e05-s06/after';

async function hsSeed(page: Page, size: 's' | 'm' | 'l') {
  await seedMaster(page, FARM);
  const sale = (id: string, day: string, price: number | null = 5250) => {
    const b = new LogBuilder(id);
    b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm', day });
    if (price !== null) b.sys({ t: 'price_set', satangPerKg: price, indexRef: '' });
    for (let n = 1; n <= 7; n++) b.acceptAt('a1', n);
    for (let n = 1; n <= 4; n++) b.acceptAt('a4', n);
    return b;
  };
  const logs = [
    sale('hs-waiting', '2026-11-30'),
    sale('hs-closed', '2026-11-22').sys({ t: 'sale_status_set', status: 'completed' }),
    sale('hs-noprice', '2026-11-15', null),
    sale('hs-paid', '2026-11-12').sys({ t: 'sale_status_set', status: 'completed' }),
    sale('hs-cancelled', '2026-11-08').sys({ t: 'sale_status_set', status: 'cancelled' }),
    sale('hs-weighing', '2026-11-05'),
  ].map((b) => b.build());
  const gone = sale('hs-gone', '2026-11-02').build();
  logs.push([...gone, { ...gone[0], id: 'hs-gone-del', seq: 99, deviceSeq: 99, kind: 'delete', targetId: 'hs-gone' } as (typeof gone)[number]]);
  const at = Date.parse('2026-11-30T00:42:00Z');
  for (const events of logs) await seedEvents(page, events.map((e) => ({ ...e, ts: at })));
  const fin = (n: number, targetId: string, payload: FinancePayload, device = 'dev-seed'): FinanceEvent => ({
    id: `hs-f${n}`,
    groupId: FIXTURE_GROUP_ID,
    deviceSeq: n,
    ts: at + n * 60_000,
    actor: { userId: 'pre-login', deviceId: device },
    source: 'app',
    targetId,
    baseEventId: null,
    payload,
  });
  const atPay = (n: number, saleId: string) => fin(n, `sale-at-payment-${saleId}`, { t: 'sale_at_payment', saleId });
  const mark = (n: number, saleId: string, payee: string, done: boolean, amountSatang: number, device?: string) =>
    fin(n, `payment-${saleId}-${payee}`, { t: 'payment_mark_set', saleId, payee, done, amountSatang }, device);
  await seedFinance(page, [
    atPay(1, 'hs-waiting'),
    atPay(2, 'hs-noprice'),
    mark(3, 'hs-closed', 'red', true, 918_750),
    // Ticked on one phone, unticked on another: "ขัดกัน".
    mark(4, 'hs-waiting', 'nat', true, 525_000),
    mark(5, 'hs-waiting', 'nat', false, 525_000, 'dev-other'),
    mark(6, 'hs-waiting', 'red', true, 918_750),
    mark(7, 'hs-paid', 'red', true, 918_750),
    mark(8, 'hs-paid', 'nat', true, 525_000),
    mark(9, 'hs-paid', 'owner', true, 1_443_750),
  ]);
  await page.evaluate((s) => localStorage.setItem('mon-farm:text-size', s), size);
}

for (const width of [320, 360, 390]) {
  for (const size of ['s', 'm', 'l'] as const) {
    test.describe(`E05-S06 ${width} wide at ${size.toUpperCase()}`, () => {
      test.use({ viewport: { width, height: 844 } });
      test('SH-5: the list, one sale and the deleted sales: nothing cut, every target ≥ 48', async ({ page }) => {
        const id = on(page);
        await hsSeed(page, size);
        const check = async (name: string) => {
          await page.waitForTimeout(300);
          expect(await textFit(page), `${name}: nothing cut`).toEqual([]);
          expect(await smallTargets(page), `${name}: targets`).toEqual([]);
          if (width !== 360 || size !== 'm') return;
          // The page scrolls inside itself: a tall window shows all of it.
          const tall = name === 'info' || name === 'info-paid' || name === 'info-open';
          if (tall) await page.setViewportSize({ width, height: 2400 });
          await evidence(page, `${HS_SHOTS}/${name}.png`);
          if (tall) await page.setViewportSize({ width, height: 844 });
        };
        await page.goto('/v2/reports');
        await expect(id('sale-row-hs-closed')).toBeVisible();
        await expect(id('sale-status-hs-waiting')).toHaveAttribute('aria-label', 'รอปิดยอด');
        await expect(id('sale-conflict-hs-waiting')).toBeVisible();
        await expect(id('sale-row-hs-weighing')).toHaveCount(0);
        await check('list');
        await page.goto('/v2/sale/hs-closed/info');
        await expect(id('info-total')).toContainText('28,875.00');
        await expect(id('info-status-card')).toContainText('จ่าย/รับเงินแล้ว 1/3');
        await check('info');
        await page.goto('/v2/sale/hs-paid/info');
        await expect(id('info-status-card')).toContainText('จ่าย/รับเงินครบ 3/3');
        await check('info-paid');
        await id('info-menu').click();
        await expect(id('info-edit-pay')).toBeVisible();
        await check('info-menu');
        await page.goto('/v2/sale/hs-waiting/info');
        await expect(id('info-status-card')).toContainText('ยังไม่ปิดการขาย');
        await check('info-open');
        await page.goto('/v2/deleted-sales');
        await expect(id('deleted-row-hs-gone')).toBeVisible();
        await check('deleted');
        await id('deleted-row-hs-gone').click();
        await expect(id('restore-sheet')).toBeVisible();
        await check('restore');
      });
    });
  }
}

test('E05-S06 SH-3, SH-4: home tile → report → one sale → payment; restore a deleted sale (offline)', async ({ page, context }) => {
  const id = on(page);
  await hsSeed(page, 'm');
  await page.goto('/v2');
  await context.setOffline(true);
  await id('mod-reports').click();
  await expect(id('sale-cancelled')).toContainText('ยกเลิก');
  await id('sale-row-hs-closed').click();
  await expect(id('info-status-card')).toContainText('จ่าย/รับเงินแล้ว 1/3');
  await id('info-status-card').click();
  await expect(id('payment')).toBeVisible();
  await expect(id('tick-owner')).toBeVisible();
  await page.goBack();
  await page.goBack();
  await id('deleted-sales-link').click();
  await id('deleted-row-hs-gone').click();
  await id('restore-confirm').click();
  await expect(id('deleted-row-hs-gone')).toHaveCount(0);
});
