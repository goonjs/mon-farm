import { describe, expect, it } from 'vitest';

import { LogBuilder } from '../fixtures';
import { MASTER_SCOPE, projectMaster } from '../master';
import { settlePoints } from '../point-settle';
import { projectSale } from '../project';
import type { MasterPayload, SaleEvent } from '../types';
import { OWNER_PAYEE, paymentMarkPayload, paymentTarget } from './payments';
import { saleListRows } from '../sale-list';
import { atPaymentPayload, atPaymentTarget, farmRows, monthGroups, reachedPayment, saleHistory } from './sale-history';
import type { FinanceEvent, FinancePayload } from './types';

/** E05-S06 SH-1/SH-3/SH-4 · which sales the history lists, and what each row says. */

const DAY = '2026-11-03';
const masterPayloads: MasterPayload[] = [
  { t: 'person_added', personId: 'red', name: 'แดง', roles: ['tapper'], otherRoles: [] },
  { t: 'property_added', propertyId: 'fA', name: 'จันทเขลม', crop: 'rubber' },
  { t: 'point_added', pointId: 'p1', propertyId: 'fA', name: 'p1' },
  { t: 'tapper_assigned', assignmentId: 'a-p1', pointId: 'p1', tapperId: 'red' },
];
const master = projectMaster(
  masterPayloads.map(
    (payload, i): SaleEvent => ({
      id: `m${i}`, groupId: 'group-1', saleId: MASTER_SCOPE, seq: i + 1, deviceSeq: i + 1, ts: 0, mono: 0,
      actor: { userId: 'u', deviceId: 'd' }, source: 'app', kind: 'master', payload,
    }),
  ),
);

function sale(id: string, day = DAY, price: number | null = 5000) {
  const b = new LogBuilder(id).sys({ t: 'sale_started', farmName: 'จันทเขลม', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm', day });
  if (price !== null) b.sys({ t: 'price_set', satangPerKg: price, indexRef: '' });
  return b.acceptAt('p1', 1).acceptAt('p1', 2);
}
const log = (id: string, b: LogBuilder) => ({ id, events: b.build() });

let n = 0;
function fin(targetId: string, payload: FinancePayload, base: string | null = null): FinanceEvent {
  n += 1;
  return { id: `f${String(n).padStart(4, '0')}`, groupId: 'g', deviceSeq: n, ts: n, actor: { userId: 'u', deviceId: 'd' }, source: 'app', targetId, baseEventId: base, payload };
}
const reached = (saleId: string) => fin(atPaymentTarget(saleId), atPaymentPayload(saleId));
const tick = (saleId: string, payee: string, amount: number) => fin(paymentTarget(saleId, payee), paymentMarkPayload(saleId, payee, true, amount));
const history = (sales: { id: string; events: readonly SaleEvent[] }[], f: readonly FinanceEvent[] = []) =>
  saleHistory({ sales, master, fin: f, deviceId: 'd', counts: () => true });

const amounts = (id: string, b: LogBuilder) => {
  const events = b.build();
  return settlePoints(events, projectSale(events, id), master, DAY);
};

describe('reachedPayment', () => {
  it('an open sale still weighing is not listed; the at-payment record lists it', () => {
    const s = log('s1', sale('s1'));
    expect(history([s]).rows).toEqual([]);
    expect(history([s], [reached('s1')]).rows.map((r) => r.id)).toEqual(['s1']);
  });

  it('old sales count as reached once ticked, rounded or with a debt line', () => {
    const state = projectSale(sale('s1').build(), 's1');
    expect(reachedPayment(state, [tick('s1', 'red', 1)])).toBe(true);
    expect(reachedPayment(state, [fin('sale-rounding-s1', { t: 'sale_rounding_set', saleId: 's1', mode: 'none' })])).toBe(true);
    expect(
      reachedPayment(state, [fin('dp', { t: 'debt_payment_recorded', fields: { worker: { id: 'red', name: 'แดง' }, creditor: { id: 'farm', name: '' }, amountSatang: 1, date: DAY, note: '', method: 'cash-from-share', saleId: 's1' } })]),
    ).toBe(true);
    expect(reachedPayment(state, [tick('other', 'red', 1)])).toBe(false);
  });

  it('a closed sale is listed with nothing on the finance log', () => {
    const s = log('s1', sale('s1').sys({ t: 'sale_status_set', status: 'completed' }));
    expect(history([s]).rows[0]).toMatchObject({ id: 's1', status: 'closed' });
  });
});

describe('saleHistory rows', () => {
  it('waiting: the settled amount and how many piles are ticked', () => {
    const b = sale('s1');
    const settled = amounts('s1', b);
    const red = settled.perWorker[0].workerSatang;
    const row = history([log('s1', b)], [reached('s1'), tick('s1', 'red', red)]).rows[0];
    expect(row).toMatchObject({ status: 'waiting', amountSatang: settled.grossSatang, paid: { done: 1, total: 2 }, matched: false, conflict: false, baskets: 2 });
    const all = history([log('s1', b)], [reached('s1'), tick('s1', 'red', red), tick('s1', OWNER_PAYEE, settled.ownerSatang)]).rows[0];
    expect(all.paid).toEqual({ done: 2, total: 2 });
  });

  it('a tick at an old amount is not counted as paid (review 1)', () => {
    const b = sale('s1');
    const s = amounts('s1', b);
    const f = [reached('s1'), tick('s1', 'red', s.perWorker[0].workerSatang - 100), tick('s1', OWNER_PAYEE, s.ownerSatang)];
    expect(history([log('s1', b)], f).rows[0].paid).toEqual({ done: 1, total: 2 });
  });

  it('a conflict on a payee with no row on the payment page is not flagged (review 3)', () => {
    const b = sale('s1');
    const on = tick('s1', 'gone-tapper', 100);
    const off = fin(paymentTarget('s1', 'gone-tapper'), paymentMarkPayload('s1', 'gone-tapper', false, 100));
    expect(history([log('s1', b)], [reached('s1'), on, off]).rows[0].conflict).toBe(false);
  });

  it('no price: listed with no amount and no pile', () => {
    const row = history([log('s1', sale('s1', DAY, null))], [reached('s1')]).rows[0];
    expect(row).toMatchObject({ amountSatang: null, paid: null, priced: false });
  });

  it('matched when the buyer check holds; conflicting ticks are flagged', () => {
    const b = sale('s1');
    const s = amounts('s1', b);
    const basis = { netG: s.totals.netG, satangPerKg: s.satangPerKg, grossSatang: s.grossSatang, baskets: s.totals.baskets };
    const check = fin('buyer-check-s1', { t: 'buyer_check_set', saleId: 's1', status: 'total', basis, buyer: null, reason: '' });
    expect(history([log('s1', b)], [reached('s1'), check]).rows[0].matched).toBe(true);
    const red = s.perWorker[0].workerSatang;
    const on = tick('s1', 'red', red);
    const off = fin(paymentTarget('s1', 'red'), paymentMarkPayload('s1', 'red', false, red));
    expect(history([log('s1', b)], [reached('s1'), on, off]).rows[0].conflict).toBe(true);
  });

  it('a log that never started a sale (the finance scope) is no row, listed or deleted', () => {
    const scope = { id: 'farm-finance', events: new LogBuilder('farm-finance').sys({ t: 'sale_status_set', status: 'completed' }).build() };
    expect(history([scope])).toEqual({ rows: [], cancelled: [], deleted: [] });
  });

  it('newest first; cancelled apart, deleted apart even while weighing', () => {
    const a = log('a', sale('a', '2026-11-01'));
    const b = log('b', sale('b', '2026-11-08'));
    const c = log('c', sale('c').sys({ t: 'sale_status_set', status: 'cancelled' }));
    const weighing = sale('w');
    weighing.build();
    const del = new LogBuilder('w').sys({ t: 'sale_started', farmName: '', buyer: 'x', manager: '', workerLead: '', where: 'farm', day: DAY }).acceptAt('p1', 1);
    const deleted = { id: 'w', events: [...del.build(), { ...del.build()[0], id: 'w-del', seq: 99, deviceSeq: 99, ts: 1_790_000_000_000, kind: 'delete', targetId: 'w' } as SaleEvent] };
    const h = history([a, b, c, deleted], [reached('a'), reached('b')]);
    expect(h.rows.map((r) => r.id)).toEqual(['b', 'a']);
    expect(h.cancelled.map((r) => r.id)).toEqual(['c']);
    expect(h.deleted.map((r) => [r.id, r.deletedTs, r.reached])).toEqual([['w', 1_790_000_000_000, false]]);
  });
});

/** E13-S08 BD-2/3/5/6 · month lines, the farm's part and the figures of one farm. */
const two = projectMaster(
  (
    [
      ...masterPayloads,
      { t: 'property_added', propertyId: 'fB', name: 'คลองพลู', crop: 'rubber' },
      { t: 'point_added', pointId: 'p2', propertyId: 'fB', name: 'p2' },
      { t: 'tapper_assigned', assignmentId: 'a-p2', pointId: 'p2', tapperId: 'red' },
    ] satisfies MasterPayload[]
  ).map(
    (payload, i): SaleEvent => ({
      id: `n${i}`, groupId: 'group-1', saleId: MASTER_SCOPE, seq: i + 1, deviceSeq: i + 1, ts: 0, mono: 0,
      actor: { userId: 'u', deviceId: 'd' }, source: 'app', kind: 'master', payload,
    }),
  ),
);
const twoHistory = (sales: { id: string; events: readonly SaleEvent[] }[], f: readonly FinanceEvent[] = []) =>
  saleHistory({ sales, master: two, fin: f, deviceId: 'd', counts: () => true });
/** One tapper weighing at both farms: 50,000 g at fA and 33,333 g at fB, so the split has a remainder. */
const both = (id: string, day = DAY, price: number | null = 5001) => {
  const b = new LogBuilder(id).sys({ t: 'sale_started', farmName: '', buyer: 'x', manager: '', workerLead: '', where: 'farm', day });
  if (price !== null) b.sys({ t: 'price_set', satangPerKg: price, indexRef: '' });
  return b.acceptAt('p1', 1).acceptAt('p2', 2, 33_333);
};
const closed = (b: LogBuilder) => b.sys({ t: 'sale_status_set', status: 'completed' });

describe('farm part and one farm’s figures (E13-S08)', () => {
  it('the owner’s part comes from the same settlement as the amount, before rounding', () => {
    const b = closed(both('s1'));
    const events = b.build();
    const s = settlePoints(events, projectSale(events, 's1'), two, DAY);
    const row = twoHistory([log('s1', b)]).rows[0];
    expect(row.amountSatang).toBe(s.grossSatang);
    expect(row.ownerSatang).toBe(s.ownerSatang);
  });

  it('two farms add up to the whole sale to the satang and the gram', () => {
    const rows = twoHistory([log('s1', closed(both('s1')))]).rows;
    const [a] = farmRows(rows, 'fA');
    const [b] = farmRows(rows, 'fB');
    expect(a.netG + b.netG).toBe(rows[0].netG);
    expect(a.baskets + b.baskets).toBe(rows[0].baskets);
    expect(a.amountSatang! + b.amountSatang!).toBe(rows[0].amountSatang);
    expect(a.ownerSatang! + b.ownerSatang!).toBe(rows[0].ownerSatang);
    expect(a.netG).toBe(50_000);
    expect(b.tappers).toEqual([{ id: 'red', name: 'แดง', netG: 33_333 }]);
  });

  it('a sale with nothing of the farm is not listed for it', () => {
    const rows = twoHistory([log('s1', closed(sale('s1')))]).rows;
    expect(farmRows(rows, 'fB')).toEqual([]);
    expect(farmRows(rows, 'fA')).toHaveLength(1);
  });

  it('an older pile sale: its zones are the farms', () => {
    const b = new LogBuilder('old').sys({ t: 'sale_started', farmName: '', buyer: 'x', manager: '', workerLead: '', where: 'farm', day: DAY });
    b.sys({ t: 'price_set', satangPerKg: 5000, indexRef: '' }).sys({ t: 'split_set', ownerPct: 50 });
    for (const [farm, pile] of [['fA', 'x1'], ['fB', 'x2']]) {
      b.sys({ t: 'zone_added', zoneId: farm, name: farm }).sys({ t: 'pile_added', pileId: pile, zoneId: farm, name: pile, tareG: 2000, stdNetG: 50_000 }).accept(pile);
    }
    const [row] = twoHistory([log('old', closed(b))]).rows;
    expect(farmRows([row], 'fB')[0]).toMatchObject({ netG: 50_000, baskets: 1, amountSatang: 250_000, ownerSatang: 125_000 });
    expect(row.amountSatang).toBe(500_000);
    // The row, and so the month's line, weighs the same baskets its money is for (review B1).
    expect(row).toMatchObject({ netG: 100_000, baskets: 2 });
    expect(monthGroups([row])[0].sum).toMatchObject({ netG: 100_000, amountSatang: 500_000 });
  });

  it('no price: the farm’s weight stands, with no money', () => {
    const rows = twoHistory([log('s1', both('s1', DAY, null))], [reached('s1')]).rows;
    expect(farmRows(rows, 'fB')[0]).toMatchObject({ netG: 33_333, amountSatang: null, ownerSatang: null });
  });
});

describe('monthGroups (E13-S08)', () => {
  it('groups by the sale day’s month, across years, and sums only closed sales', () => {
    const sales = [
      log('a', closed(sale('a', '2027-01-01'))),
      log('b', closed(sale('b', '2026-12-31'))),
      log('c', sale('c', '2026-12-05')),
    ];
    const rows = history(sales, [reached('c')]).rows;
    const groups = monthGroups(rows);
    expect(groups.map((g) => [g.month, g.rows.map((r) => r.id)])).toEqual([['2027-01', ['a']], ['2026-12', ['b', 'c']]]);
    const b = rows.find((r) => r.id === 'b')!;
    expect(groups[1].sum).toEqual({ sales: 1, netG: b.netG, amountSatang: b.amountSatang, ownerSatang: b.ownerSatang });
  });

  it('a month with no closed sale has no sum', () => {
    expect(monthGroups(history([log('s1', sale('s1'))], [reached('s1')]).rows)[0].sum).toBeNull();
  });

  it('a closed sale with no amount leaves the month with count and weight only', () => {
    const rows = history([log('a', closed(sale('a'))), log('b', closed(sale('b', DAY, null)))]).rows;
    expect(monthGroups(rows)[0].sum).toEqual({ sales: 2, netG: 200_000, amountSatang: null, ownerSatang: null });
  });

  it('the month lines’ weight is the closed rows of the sale list (BD-6)', () => {
    const sales = ['2026-10-01', '2026-10-30', '2026-11-02', '2026-11-20'].map((day, i) => log(`s${i}`, i === 2 ? sale(`s${i}`, day) : closed(sale(`s${i}`, day))));
    const summed = monthGroups(history(sales, [reached('s2')]).rows).reduce((n, g) => n + (g.sum?.netG ?? 0), 0);
    const listed = saleListRows(sales, master).filter((r) => r.closed).reduce((n, r) => n + r.netG, 0);
    expect(summed).toBe(listed);
  });
});
