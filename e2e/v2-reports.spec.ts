import { expect, test, type Page } from './test';

import { LogBuilder } from '../src/core/fixtures';
import type { FinanceEvent } from '../src/core/finance/types';
import type { MasterPayload } from '../src/core/types';
import { evidence, seedEvents, seedFinance, seedMaster } from './fixtures';
import { multiplyFonts, smallTargets, textFit } from './text-fit';
import { tileSpill } from './tile-spill';

/**
 * E13-S08 · the sales report by date in the real web build, offline: the view tiles, each month's line, the farm
 * picker and the empty state (mockup e13-spec.html §E13-S08). Screenshots are evidence (written to docs/ only with
 * UPDATE_SCREENSHOTS=1).
 */

const SHOTS = 'docs/ux/screenshots/v2/reports';

test.beforeEach(() => test.skip(test.info().project.name !== 'phone-portrait', 'portrait-first'));
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

const FARM: MasterPayload[] = [
  { t: 'person_added', personId: 'red', name: 'แดง', roles: ['tapper'], otherRoles: [] },
  { t: 'person_added', personId: 'nat', name: 'นัด', roles: ['tapper'], otherRoles: [] },
  { t: 'buyer_added', buyerId: 'buyer-a', name: 'คนรับซื้อยาง ก' },
  { t: 'property_added', propertyId: 'fa', name: 'จันทเขลม', crop: 'rubber' },
  { t: 'property_added', propertyId: 'fb', name: 'คลองพลู', crop: 'rubber' },
  { t: 'point_added', pointId: 'a1', propertyId: 'fa', name: 'จุด 1' },
  { t: 'point_added', pointId: 'a4', propertyId: 'fa', name: 'จุด 4' },
  { t: 'point_added', pointId: 'b1', propertyId: 'fb', name: 'จุด 1' },
  { t: 'tapper_assigned', assignmentId: 's1', pointId: 'a1', tapperId: 'red' },
  { t: 'tapper_assigned', assignmentId: 's4', pointId: 'a4', tapperId: 'nat' },
  { t: 'tapper_assigned', assignmentId: 's5', pointId: 'b1', tapperId: 'nat' },
];

const on = (page: Page) => (id: string) => page.getByTestId(id).filter({ visible: true });
const shot = (page: Page, name: string) => evidence(page, `${SHOTS}/${name}.png`);

function sale(id: string, day: string, points: readonly [string, number][], closed: boolean) {
  const b = new LogBuilder(id);
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm', day });
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
  for (const [point, n] of points) for (let i = 1; i <= n; i++) b.acceptAt(point, i);
  if (closed) b.sys({ t: 'sale_status_set', status: 'completed' });
  return b.build();
}

async function seed(page: Page) {
  await seedMaster(page, FARM);
  const events = [
    ...sale('r-wait', '2026-11-30', [['a1', 7], ['b1', 4]], false),
    ...sale('r-nov', '2026-11-22', [['a1', 7], ['b1', 4]], true),
    ...sale('r-oct', '2026-10-29', [['a4', 6]], true),
  ];
  await seedEvents(page, events);
  const waiting: FinanceEvent = { id: 'r-fin-1', groupId: 'group-1', deviceSeq: 1, ts: 1, actor: { userId: 'u', deviceId: 'd' }, source: 'app', targetId: 'sale-at-payment-r-wait', baseEventId: null, payload: { t: 'sale_at_payment', saleId: 'r-wait' } };
  await seedFinance(page, [waiting]);
}

async function fits(page: Page, name: string) {
  expect(await textFit(page), `${name}: nothing cut or past the screen`).toEqual([]);
  expect(await tileSpill(page), `${name}: every tile holds its text`).toEqual([]);
  expect(await smallTargets(page), `${name}: targets ≥ 48`).toEqual([]);
}

/** A tall window for the picture only: the list scrolls inside the screen, so a full-page shot would stop at it. */
async function tallShot(page: Page, name: string) {
  await page.setViewportSize({ width: 390, height: 1500 });
  await shot(page, name);
  await page.setViewportSize({ width: 390, height: 844 });
}

test('month lines, one farm’s figures, the other views and the way into a sale', async ({ page }) => {
  const id = on(page);
  await seed(page);
  await page.goto('/v2/reports');
  await expect(id('reports-view-date')).toBeVisible();
  await expect(id('month-name-2026-11')).toHaveText('พ.ย. 2569');
  await expect(id('month-sum-2026-11')).toContainText('Σ ปิดแล้ว 1 ครั้ง · 550 กก.');
  await expect(id('month-owner-2026-11')).toContainText('ส่วนของสวน');
  await expect(id('month-sum-2026-10')).toContainText('300 กก.');
  await fits(page, 'list');
  await tallShot(page, 'bd-1-table');

  await id('reports-farm').click();
  await expect(id('reports-farm-all')).toBeVisible();
  await fits(page, 'picker');
  await shot(page, 'bd-5-farm-picker');
  await id('reports-farm-fb').click();
  await expect(id('sale-kg-r-nov')).toHaveText('200 กก.');
  await expect(id('month-sum-2026-11')).toContainText('200 กก.');
  await expect(id('month-2026-10')).toHaveCount(0);
  await tallShot(page, 'bd-5-one-farm');

  await id('reports-view-range').click();
  await expect(id('reports-building')).toContainText('กำลังสร้าง');
  await id('reports-view-date').click();

  await id('sale-row-r-nov').click();
  await expect(page).toHaveURL(/\/v2\/sale\/r-nov\/info$/);
  await page.goBack();
  await expect(id('reports-farm')).toContainText('คลองพลู');

  await id('reports-yield').click();
  await expect(page).toHaveURL(/\/v2\/yield$/);
  await expect(id('v2-building')).toBeVisible();
});

test('no sale yet: the tiles, the yield row and the way to start one', async ({ page }) => {
  const id = on(page);
  await seedMaster(page, FARM);
  await page.goto('/v2/reports');
  await expect(id('sales-start')).toBeVisible();
  await expect(id('reports-yield')).toBeVisible();
  await expect(id('reports-farm')).toHaveCount(0);
  await fits(page, 'empty');
  await shot(page, 'bd-7-empty');
});

test('the largest text: nothing cut or past the screen (BD-8)', async ({ page }) => {
  const id = on(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('mon-farm:text-size', 'l'));
  await page.goto('/v2/reports');
  await expect(id('month-sum-2026-10')).toBeVisible();
  await fits(page, 'large');
  await tallShot(page, 'bd-8-large-text');
  await multiplyFonts(page, 1.3 / 1.125);
  expect(await textFit(page), 'x130').toEqual([]);
});
