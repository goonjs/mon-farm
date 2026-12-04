import { describe, expect, it } from 'vitest';

import { LogBuilder } from '../fixtures';
import { MASTER_SCOPE, projectMaster } from '../master';
import { settlePoints } from '../point-settle';
import { projectSale } from '../project';
import type { MasterPayload, SaleEvent } from '../types';
import { OWNER_PAYEE, paymentMarkPayload, paymentTarget } from './payments';
import { unpaidPiles } from './sale-unpaid';
import type { FinanceEvent, FinancePayload } from './types';

/**
 * E15-S06 HT-2/HT-6 · "กองเงินที่ต้องจ่าย": how many piles of money of a sale are not ticked paid yet. Counted the
 * way the payment page lists them (each tapper's cash, each cash repayment, the owner's transfer), from the
 * recorded ticks. A point sale with two tappers (แดง at p1, นัด at p2) settles two tappers and the owner: three
 * piles. (Until E03-S06 this used the pile worked example, whose zone contracts named the two tappers.)
 */

const DAY = '2026-10-03';
const masterPayloads: MasterPayload[] = [
  { t: 'person_added', personId: 'red', name: 'แดง', roles: ['tapper'], otherRoles: [] },
  { t: 'person_added', personId: 'nat', name: 'นัด', roles: ['tapper'], otherRoles: [] },
  { t: 'property_added', propertyId: 'fA', name: 'จันทเขลม', crop: 'rubber' },
  { t: 'point_added', pointId: 'p1', propertyId: 'fA', name: 'p1' },
  { t: 'point_added', pointId: 'p2', propertyId: 'fA', name: 'p2' },
  { t: 'tapper_assigned', assignmentId: 'a-p1', pointId: 'p1', tapperId: 'red' },
  { t: 'tapper_assigned', assignmentId: 'a-p2', pointId: 'p2', tapperId: 'nat' },
];
const master = projectMaster(
  masterPayloads.map(
    (payload, i): SaleEvent => ({
      id: `m${i}`, groupId: 'group-1', saleId: MASTER_SCOPE, seq: i + 1, deviceSeq: i + 1, ts: 0, mono: 0,
      actor: { userId: 'u', deviceId: 'd' }, source: 'app', kind: 'master', payload,
    }),
  ),
);
const events = new LogBuilder('sale-1')
  .sys({ t: 'sale_started', farmName: 'จันทเขลม', buyer: 'ล้ง', manager: 'สมชาย', workerLead: '', where: 'farm', day: DAY })
  .sys({ t: 'price_set', satangPerKg: 4850, indexRef: '' })
  .acceptAt('p1', 1).acceptAt('p1', 2).acceptAt('p1', 3)
  .acceptAt('p2', 4)
  .build();
const state = projectSale(events, 'sale-1');
const settled = settlePoints(events, state, master, DAY);
const shareOf = (id: string) => settled.perWorker.find((w) => w.personId === id)!.workerSatang;
const RED = shareOf('red');
const NAT = shareOf('nat');
const OWNER = settled.ownerSatang;

let n = 0;
function fin(targetId: string, payload: FinancePayload): FinanceEvent {
  n += 1;
  return { id: `f${String(n).padStart(4, '0')}`, groupId: 'g', deviceSeq: n, ts: n, actor: { userId: 'u', deviceId: 'd' }, source: 'app', targetId, baseEventId: null, payload };
}
const tick = (payee: string, amount: number, done = true) => fin(paymentTarget('sale-1', payee), paymentMarkPayload('sale-1', payee, done, amount));

const count = (finEvents: readonly FinanceEvent[]) => unpaidPiles({ events, state, fin: finEvents, master, deviceId: 'd', counts: () => true });

describe('unpaidPiles', () => {
  it('nothing ticked: every pile is still to pay (two tappers and the owner)', () => {
    expect(count([])).toBe(3);
  });

  it('each tick takes one off; all ticked: none left', () => {
    const one = tick('red', RED);
    const two = tick('nat', NAT);
    expect(count([one])).toBe(2);
    expect(count([one, two])).toBe(1);
    expect(count([one, two, tick(OWNER_PAYEE, OWNER)])).toBe(0);
  });

  it('an un-tick puts the pile back (going back, HT-4)', () => {
    const first = tick('red', RED);
    const undone = { ...tick('red', RED, false), baseEventId: first.id };
    expect(count([first, undone])).toBe(3);
  });

  it('a sale with no recorded price settles nothing, so no pile is waiting', () => {
    const noPrice = events.filter((e) => !(e.kind === 'sys' && e.payload.t === 'price_set'));
    expect(unpaidPiles({ events: noPrice, state: projectSale(noPrice, 'sale-1'), fin: [], master, deviceId: 'd', counts: () => true })).toBe(0);
  });
});
