import { describe, expect, it } from 'vitest';

import { LogBuilder } from './fixtures';
import { MASTER_SCOPE, projectMaster } from './master';
import { projectSale } from './project';
import { moveQuestion, planMove } from './sale-move';
import type { MasterPayload, SaleEvent } from './types';

const DAY = '2026-10-03';
const master = () => {
  const payloads: MasterPayload[] = [
    { t: 'property_added', propertyId: 'fA', name: 'A', crop: 'rubber' },
    { t: 'point_added', pointId: 'p1', propertyId: 'fA', name: 'p1' },
    { t: 'point_added', pointId: 'p2', propertyId: 'fA', name: 'p2' },
    { t: 'point_added', pointId: 'p3', propertyId: 'fA', name: 'p3' },
    { t: 'tapper_assigned', assignmentId: 'a1', pointId: 'p1', tapperId: 'red' },
    { t: 'tapper_assigned', assignmentId: 'a2', pointId: 'p2', tapperId: 'red' },
    { t: 'tapper_assigned', assignmentId: 'a3', pointId: 'p3', tapperId: 'nat' },
  ];
  return projectMaster(payloads.map((payload, i) => ({ id: `m${i}`, saleId: MASTER_SCOPE, seq: i + 1, deviceSeq: i + 1, ts: 0, mono: 0, actor: { userId: 'u', deviceId: 'd' }, source: 'app', kind: 'master', payload })) as SaleEvent[]);
};
const base = () => {
  const b = new LogBuilder('s');
  b.sys({ t: 'zone_added', zoneId: 'fA', name: 'A' });
  for (const p of ['p1', 'p2', 'p3']) {
    b.sys({ t: 'pile_added', pileId: p, zoneId: 'fA', name: p, tareG: 2_000, stdNetG: 50_000 });
    b.sys({ t: 'ready', pileId: p });
  }
  return b;
};
const q = (ev: readonly SaleEvent[], to: string) => moveQuestion(ev, master(), DAY, to, 'per-tapper');

describe('moveQuestion — what to ask when the position changes (one function, every caller)', () => {
  it.each<[string, () => SaleEvent[], string, number | null]>([
    ['partial, then move to the same tapper\'s next point', () => base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).build(), 'p2', 2],
    ['full, then move: nothing to ask', () => base().acceptAt('p1', 1).acceptAt('p1', 2).build(), 'p2', null],
    ['the first point, nothing counted yet', () => base().build(), 'p1', null],
    ['moving "to" the point the short basket is at (the last point): waits there, no question', () => base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).build(), 'p1', null],
    ['another tapper\'s point: closes without asking', () => base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).build(), 'p3', null],
    ['backfilled full baskets earlier in the day, then a live partial', () => base().backfillAt('p2', 1).backfillAt('p2', 2).backfillAt('p2', 3).acceptAt('p1', 4).shortAt('p1', 5, 37_000).build(), 'p2', 5],
    ['a backfilled point total at the same point below the live partial', () => base().backfillAt('p1', 1).backfillAt('p1', 2).acceptAt('p1', 3).shortAt('p1', 4, 37_000).build(), 'p2', 4],
    ['a short topped up to full: nothing left to ask', () => { const root = base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).build().at(-1)!.id; return base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).partAt(root, 'p1', 2, 15_000).build(); }, 'p2', null],
    ['undo of the partial: the question goes away', () => { const t = base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).build().at(-1)!.id; return base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).undo('p1', t).build(); }, 'p2', null],
    ['soft-deleted partial: the question goes away', () => { const t = base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).build().at(-1)!.id; return base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).remove(t).build(); }, 'p2', null],
    ['soft-deleted, then restored: the question comes back', () => { const t = base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).build().at(-1)!.id; return base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).remove(t).restore(t).build(); }, 'p2', 2],
    ['sale closed after the partial: the function still answers (screens leave a closed sale before asking)', () => base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).sys({ t: 'sale_closed' }).build(), 'p2', 2],
  ])('%s', (_name, log, to, basketNo) => {
    const ev = log();
    expect(q(ev, to)?.basketNo ?? null).toBe(basketNo);
    // after a reload the log is read back in any order, and a second device may replay events: same answer
    expect(q([...ev].reverse(), to)?.basketNo ?? null).toBe(basketNo);
    expect(q([...ev, ...ev], to)?.basketNo ?? null).toBe(basketNo);
    // planMove is the same decision, not a copy
    expect(planMove(ev, projectSale(ev, 's'), master(), DAY, to, 'per-tapper', 'skip').ask?.basketNo ?? null).toBe(basketNo);
  });

  it('two devices both recorded a short #2 at p1 offline, then synced: both are open, the later number wins, same answer in any order', () => {
    const a = base().acceptAt('p1', 1);
    const dev1 = a.fork('dev-1').shortAt('p1', 2, 37_000);
    const dev2 = a.fork('dev-2').shortAt('p1', 2, 30_000);
    const merged = [...dev1.build(), ...dev2.build().filter((e) => !dev1.build().some((x) => x.id === e.id))];
    const ask = q(merged, 'p2');
    expect(ask?.basketNo).toBe(2);
    // pinned: the first in fold order (dev-1's 35 kg); a conflict never merges the two readings
    expect(ask?.haveG).toBe(35_000);
    expect(q([...merged].reverse(), 'p2')).toEqual(ask);
    expect(q([...merged, ...merged], 'p2')).toEqual(ask);
  });

  it('numbering per point: each point keeps its own open basket, so moving never asks', () => {
    const ev = base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).build();
    expect(moveQuestion(ev, master(), DAY, 'p2', 'per-point')).toBeNull();
  });

  it('KNOWN, by design (backfill never inserts): a live partial, then a backfill at the same tapper\'s other point, closes the partial — no question', () => {
    const ev = base().acceptAt('p1', 1).shortAt('p1', 2, 37_000).backfillAt('p2', 3).backfillAt('p2', 4).build();
    expect(q(ev, 'p2')).toBeNull();
  });
});
