import { describe, expect, it } from 'vitest';

import { LogBuilder } from '../fixtures';
import { MASTER_SCOPE, projectMaster } from '../master';
import { settlePoints } from '../point-settle';
import { projectSale } from '../project';
import type { MasterPayload, SaleEvent } from '../types';
import { OWNER_PAYEE, paymentMarkPayload, paymentTarget } from './payments';
import { atPaymentPayload, atPaymentTarget, reachedPayment, saleHistory } from './sale-history';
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
