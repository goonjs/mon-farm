import { describe, expect, it } from 'vitest';

import { LogBuilder } from './fixtures';
import { MASTER_SCOPE, projectMaster } from './master';
import { assignFromAllowed, earliestAssignDay, lastClosedSaleDayAtPoint, lastClosedSaleDayForTapper } from './point-closed';
import { projectSale } from './project';
import type { MasterPayload, SaleEvent } from './types';

/** A point sale: started on `day` (or on its start event's Bangkok day), a basket at each point. */
function pointSale(id: string, points: string[], end: 'completed' | 'closed' | 'cancelled' | 'open', day?: string) {
  const b = new LogBuilder(id).sys({
    t: 'sale_started',
    farmName: 'สวน',
    buyer: 'ล้ง',
    manager: 'สมชาย',
    workerLead: '',
    where: 'farm',
    ...(day ? { day } : {}),
  });
  b.sys({ t: 'price_set', satangPerKg: 4_850, indexRef: '' });
  points.forEach((p, i) => b.acceptAt(p, i + 1));
  if (end === 'completed') b.sys({ t: 'sale_status_set', status: 'completed' });
  if (end === 'closed') b.sys({ t: 'sale_closed' });
  if (end === 'cancelled') b.sys({ t: 'sale_closed' }).sys({ t: 'sale_status_set', status: 'cancelled' });
  return b;
}

const log = (events: SaleEvent[], id: string) => ({ events, state: projectSale(events, id) });
const sale = (b: LogBuilder, id: string) => log(b.build(), id);

describe('lastClosedSaleDayAtPoint (E03-S05, owner E03-q-backdate-closed-sale 2026-12-01)', () => {
  it('reads the latest completed or closed sale that weighed at the point, on its picked day', () => {
    const sales = [
      sale(pointSale('s1', ['p1'], 'completed', '2026-11-10'), 's1'),
      sale(pointSale('s2', ['p1', 'p2'], 'closed', '2026-11-20'), 's2'),
      sale(pointSale('s3', ['p2'], 'completed', '2026-11-25'), 's3'),
    ];
    expect(lastClosedSaleDayAtPoint(sales, 'p1')).toBe('2026-11-20');
    expect(lastClosedSaleDayAtPoint(sales, 'p2')).toBe('2026-11-25');
    expect(lastClosedSaleDayAtPoint(sales, 'p9')).toBeNull();
  });

  it('ignores an open, a cancelled and a deleted sale', () => {
    const deleted = pointSale('s4', ['p1'], 'completed', '2026-11-28');
    deleted.remove('s4');
    const sales = [
      sale(pointSale('s1', ['p1'], 'open', '2026-11-26'), 's1'),
      sale(pointSale('s2', ['p1'], 'cancelled', '2026-11-27'), 's2'),
      sale(deleted, 's4'),
    ];
    expect(sales[2].state.deleted).toBe(true);
    expect(lastClosedSaleDayAtPoint(sales, 'p1')).toBeNull();
  });

  it('a sale whose only basket at the point was undone did not weigh there', () => {
    const b = pointSale('s1', ['p1', 'p2'], 'open', '2026-11-20');
    const first = b.build().find((e) => e.kind === 'accept' && e.pointId === 'p1')!;
    b.undo('p1', first.id).sys({ t: 'sale_status_set', status: 'completed' });
    expect(lastClosedSaleDayAtPoint([sale(b, 's1')], 'p1')).toBeNull();
    expect(lastClosedSaleDayAtPoint([sale(b, 's1')], 'p2')).toBe('2026-11-20');
  });

  it('with no picked day, uses the Bangkok day of the start', () => {
    const events = pointSale('s1', ['p1'], 'completed').build();
    const started = Date.UTC(2026, 10, 14, 20); // 15 Nov 03:00 in Bangkok
    const shifted = events.map((e) => ({ ...e, ts: started }));
    expect(lastClosedSaleDayAtPoint([log(shifted, 's1')], 'p1')).toBe('2026-11-15');
  });

  it('a start must be after that day; with no closed sale any day will do', () => {
    expect(earliestAssignDay(null)).toBeNull();
    expect(earliestAssignDay('2026-11-20')).toBe('2026-11-21');
    expect(assignFromAllowed('2026-11-20', '2026-11-20')).toBe(false);
    expect(assignFromAllowed('2026-11-21', '2026-11-20')).toBe(true);
    expect(assignFromAllowed('2020-01-01', null)).toBe(true);
    // A blank start covers all of the past, so it is never allowed after a closed sale.
    expect(assignFromAllowed(null, '2026-11-20')).toBe(false);
    expect(assignFromAllowed(null, null)).toBe(true);
  });
});

/** p1 → แดง until 19 Nov, นัด from 20 Nov; p2 → นัด. */
function farm() {
  const payloads: MasterPayload[] = [
    { t: 'tapper_assigned', assignmentId: 'a1', pointId: 'p1', tapperId: 'red' },
    { t: 'tapper_assigned', assignmentId: 'a2', pointId: 'p1', tapperId: 'nat', from: '2026-11-20' },
    { t: 'tapper_assigned', assignmentId: 'a3', pointId: 'p2', tapperId: 'nat' },
  ];
  return projectMaster(
    payloads.map((payload, i) => ({
      id: `m${i}`, groupId: 'group-1', saleId: MASTER_SCOPE, seq: i + 1, deviceSeq: i + 1, ts: 0, mono: 0,
      actor: { userId: 'u', deviceId: 'd' }, source: 'app', kind: 'master', payload,
    }) as SaleEvent),
  );
}

describe('lastClosedSaleDayForTapper (E03-S06, owner E03-q-share-backdate-gap 2026-12-02)', () => {
  it('counts a closed point sale where the tapper owned a weighed point on the sale day', () => {
    const sales = [
      sale(pointSale('s1', ['p1'], 'completed', '2026-11-10'), 's1'),
      sale(pointSale('s2', ['p1'], 'completed', '2026-11-25'), 's2'),
      sale(pointSale('s3', ['p2'], 'closed', '2026-11-28'), 's3'),
    ];
    // แดง owned p1 on 10 Nov only; on 25 Nov p1 was นัด's.
    expect(lastClosedSaleDayForTapper(sales, farm(), 'red')).toBe('2026-11-10');
    expect(lastClosedSaleDayForTapper(sales, farm(), 'nat')).toBe('2026-11-28');
    expect(lastClosedSaleDayForTapper(sales, farm(), 'nobody')).toBeNull();
  });

  it('ignores open, cancelled and deleted sales', () => {
    const deleted = pointSale('s4', ['p2'], 'completed', '2026-11-29');
    deleted.remove('s4');
    const sales = [
      sale(pointSale('s1', ['p2'], 'open', '2026-11-26'), 's1'),
      sale(pointSale('s2', ['p2'], 'cancelled', '2026-11-27'), 's2'),
      sale(deleted, 's4'),
    ];
    expect(lastClosedSaleDayForTapper(sales, farm(), 'nat')).toBeNull();
  });
});
