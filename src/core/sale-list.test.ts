import { describe, expect, it } from 'vitest';

import { LogBuilder } from './fixtures';
import { MASTER_SCOPE, projectMaster } from './master';
import { currentPoint, openSalesAtPoint, saleDay, saleListRows } from './sale-list';
import type { MasterPayload, SaleEvent } from './types';

function master() {
  const payloads: MasterPayload[] = [
    { t: 'person_added', personId: 'red', name: 'แดง', roles: ['tapper'], otherRoles: [] },
    { t: 'person_added', personId: 'nat', name: 'นัด', roles: ['tapper'], otherRoles: [] },
    { t: 'property_added', propertyId: 'fA', name: 'จันทเขลม', crop: 'rubber' },
    { t: 'point_added', pointId: 'p1', propertyId: 'fA', name: 'จุด 1' },
    { t: 'point_added', pointId: 'p4', propertyId: 'fA', name: 'จุด 4' },
    { t: 'point_added', pointId: 'p9', propertyId: 'fA', name: 'จุด 9' },
    { t: 'tapper_assigned', assignmentId: 'a1', pointId: 'p1', tapperId: 'red' },
    { t: 'tapper_assigned', assignmentId: 'a4', pointId: 'p4', tapperId: 'nat' },
  ];
  return projectMaster(
    payloads.map((payload, i) => ({
      id: `m${i}`,
      saleId: MASTER_SCOPE,
      seq: i + 1,
      deviceSeq: i + 1,
      ts: 0,
      mono: 0,
      actor: { userId: 'u', deviceId: 'd' },
      source: 'app',
      kind: 'master',
      payload,
    })) as SaleEvent[],
  );
}

const started = (b: LogBuilder, buyer: string) =>
  b.sys({ t: 'sale_started', farmName: '', buyer, manager: '', workerLead: '', where: 'farm' });

/** LogBuilder stamps ts from a counter; pin the start time for the day. */
const at = (events: SaleEvent[], ts: number) => events.map((e) => ({ ...e, ts }));

describe('saleListRows — the sale list (mockup 4, D-78)', () => {
  it('newest first, with each tapper\'s kg adding up to the row total', () => {
    const a = new LogBuilder('sale-a');
    started(a, 'คนรับซื้อยาง ก');
    a.acceptAt('p1', 1).acceptAt('p1', 2).acceptAt('p4', 1);
    const b = new LogBuilder('sale-b');
    started(b, 'คนรับซื้อยาง ข');
    b.acceptAt('p4', 1);
    b.sys({ t: 'sale_status_set', status: 'completed' });
    const rows = saleListRows(
      [
        { id: 'sale-b', events: at(b.build(), Date.UTC(2026, 8, 4)) },
        { id: 'sale-a', events: at(a.build(), Date.UTC(2026, 8, 18)) },
      ],
      master(),
    );
    expect(rows.map((r) => r.id)).toEqual(['sale-a', 'sale-b']);
    expect(rows[0]).toMatchObject({ buyer: 'คนรับซื้อยาง ก', baskets: 3, netG: 150_000, closed: false });
    expect(rows[0].tappers).toEqual([
      { id: 'red', name: 'แดง', netG: 100_000 },
      { id: 'nat', name: 'นัด', netG: 50_000 },
    ]);
    expect(rows[1].closed).toBe(true);
  });

  it('leaves out deleted sales and sales never started', () => {
    const a = new LogBuilder('sale-a');
    started(a, 'x');
    a.remove('sale-a');
    const rows = saleListRows([{ id: 'sale-a', events: a.build() }, { id: 'sale-z', events: [] }], master());
    expect(rows).toEqual([]);
  });

  it('baskets at a point with no tapper show apart, never dropped (D-63)', () => {
    const a = new LogBuilder('sale-a');
    started(a, 'x');
    a.acceptAt('p9', 1);
    const [row] = saleListRows([{ id: 'sale-a', events: a.build() }], master());
    expect(row.netG).toBe(50_000);
    expect(row.unassignedG).toBe(50_000);
  });
});

describe('currentPoint — where a sale was last weighing', () => {
  it('is the point of the last basket or point step, in fold order', () => {
    const a = new LogBuilder('sale-a');
    a.sys({ t: 'pile_added', pileId: 'p1', zoneId: 'fA', name: 'p1', tareG: 2_000, stdNetG: 50_000 });
    expect(currentPoint(a.build())).toBe('p1');
    a.acceptAt('p4', 1);
    expect(currentPoint(a.build())).toBe('p4');
    a.sys({ t: 'ready', pileId: 'p1' });
    expect(currentPoint(a.build())).toBe('p1');
  });

  it('is null for a sale with no point yet', () => {
    expect(currentPoint(new LogBuilder('s').build())).toBeNull();
  });
});

/**
 * E03-S03 (D-65, owner Q22 2026-10-03): before a point is deleted, the farm page names the open sales weighing at it —
 * each of them must pick a new point before weighing on.
 */
describe('openSalesAtPoint — open sales weighing at a point now', () => {
  const sale = (id: string, build: (b: LogBuilder) => void) => {
    const b = new LogBuilder(id);
    started(b, 'ล้ง');
    build(b);
    return { id, events: b.build() };
  };

  it('lists an open sale whose current point it is, not one that moved on', () => {
    const atP1 = sale('s-p1', (b) => b.acceptAt('p1', 1));
    const movedOn = sale('s-moved', (b) => b.acceptAt('p1', 1).acceptAt('p4', 1));
    const stepAtP1 = sale('s-step', (b) => b.acceptAt('p4', 1).sys({ t: 'ready', pileId: 'p1' }));
    expect(openSalesAtPoint([atP1, movedOn, stepAtP1], 'p1')).toEqual(['s-p1', 's-step']);
    expect(openSalesAtPoint([atP1, movedOn, stepAtP1], 'p4')).toEqual(['s-moved']);
  });

  it('leaves out closed, cancelled and deleted sales, and a sale with no point yet', () => {
    const closed = sale('s-closed', (b) => b.acceptAt('p1', 1).sys({ t: 'sale_status_set', status: 'completed' }));
    const cancelled = sale('s-cancel', (b) => b.acceptAt('p1', 1).sys({ t: 'sale_status_set', status: 'cancelled' }));
    const deleted = sale('s-del', (b) => b.acceptAt('p1', 1).remove('s-del'));
    const none = sale('s-none', () => undefined);
    expect(openSalesAtPoint([closed, cancelled, deleted, none], 'p1')).toEqual([]);
  });
});

describe('saleDay', () => {
  it('is the Bangkok day the sale started', () => {
    expect(saleDay(Date.UTC(2026, 9, 2, 18), 0)).toBe('2026-10-03');
    expect(saleDay(null, Date.UTC(2026, 9, 5, 1))).toBe('2026-10-05');
  });

  it('is the day picked at the start when there is one (E04-S19 BF-9); old sales keep their start day', () => {
    expect(saleDay(Date.UTC(2026, 10, 16, 3), 0, '2026-11-13')).toBe('2026-11-13');
    expect(saleDay(Date.UTC(2026, 10, 16, 3), 0, null)).toBe('2026-11-16');
  });

  it('a sale list row carries the picked day', () => {
    const b = new LogBuilder('s-day');
    b.sys({ t: 'sale_started', farmName: '', buyer: 'ล้ง', manager: '', workerLead: '', where: 'farm', day: '2026-11-13' });
    const [row] = saleListRows([{ id: 's-day', events: at(b.build(), Date.UTC(2026, 10, 16, 3)) }], master());
    expect(row.day).toBe('2026-11-13');
  });
});
