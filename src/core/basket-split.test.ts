import { describe, expect, it } from 'vitest';

import { applySplit, splitPlan, splitSource } from './basket-split';
import { LogBuilder } from './fixtures';
import { MASTER_SCOPE, projectMaster } from './master';
import { projectSale } from './project';
import { runningTotals } from './basket-history';
import { moveQuestion } from './sale-move';
import { basketList, saleRollup } from './sale-points';
import type { MasterPayload, SaleEvent } from './types';

const DAY = '2026-10-03';
const master = () => {
  const payloads: MasterPayload[] = [
    { t: 'property_added', propertyId: 'fA', name: 'A', crop: 'rubber' },
    { t: 'point_added', pointId: 'p1', propertyId: 'fA', name: 'จุด A' },
    { t: 'point_added', pointId: 'p2', propertyId: 'fA', name: 'จุด B' },
    { t: 'point_added', pointId: 'p3', propertyId: 'fA', name: 'จุด C' },
    { t: 'tapper_assigned', assignmentId: 'a1', pointId: 'p1', tapperId: 'red' },
    { t: 'tapper_assigned', assignmentId: 'a2', pointId: 'p2', tapperId: 'red' },
    { t: 'point_added', pointId: 'p4', propertyId: 'fA', name: 'จุด D' },
    { t: 'tapper_assigned', assignmentId: 'a3', pointId: 'p3', tapperId: 'nat' },
    { t: 'tapper_assigned', assignmentId: 'a4', pointId: 'p4', tapperId: 'red' },
  ];
  return projectMaster(payloads.map((payload, i) => ({ id: `m${i}`, saleId: MASTER_SCOPE, seq: i + 1, deviceSeq: i + 1, ts: 0, mono: 0, actor: { userId: 'u', deviceId: 'd' }, source: 'app', kind: 'master', payload })) as SaleEvent[]);
};
const base = (stdA = 50_000) => {
  const b = new LogBuilder('s');
  b.sys({ t: 'zone_added', zoneId: 'fA', name: 'A' });
  for (const p of ['p1', 'p2', 'p3', 'p4']) {
    b.sys({ t: 'pile_added', pileId: p, zoneId: 'fA', name: p, tareG: 2_000, stdNetG: p === 'p1' ? stdA : 50_000 });
    b.sys({ t: 'ready', pileId: p });
  }
  return b;
};
/** red: 1..20 full at A (p1), then basket 21 (netG) and 22 at B (p2). Returns the log and the id of 21. */
const sale = (netG = 50_000, stdA = 50_000) => {
  const b = base(stdA);
  for (let n = 1; n <= 20; n++) b.acceptAt('p1', n);
  const log21 = b.acceptAt('p2', 21, netG).build();
  const id21 = log21.at(-1)!.id;
  b.acceptAt('p2', 22);
  return { events: b.build(), id21, b };
};
const plan = (ev: readonly SaleEvent[], id: string, keptG: number, mode: 'per-tapper' | 'per-point' = 'per-tapper') => splitPlan(ev, projectSale(ev, 's'), master(), DAY, mode, id, keptG);
const apply = (b: LogBuilder, r: ReturnType<typeof plan>) => {
  if (!r.ok) throw new Error('plan');
  applySplit(r, (w) => b.push(w as unknown as Record<string, unknown>));
  return b.build();
};
const total = (ev: readonly SaleEvent[]) => saleRollup(ev, master(), DAY);

describe('splitSource — which baskets can be split, and where A is', () => {
  it('the first full basket at B after A: A is the same tapper\'s previous point', () => {
    const { events, id21 } = sale();
    const r = splitSource(events, projectSale(events, 's'), master(), DAY, 'per-tapper', id21);
    expect(r).toMatchObject({ ok: true, source: { aPointId: 'p1', bPointId: 'p2', basketNo: 21, netG: 50_000 } });
  });
  it.each<[string, () => { events: SaleEvent[]; id: string; mode?: 'per-point' }, string]>([
    ['basket 22 follows 21 at the same point', () => { const s = sale(); return { events: s.events, id: s.events.at(-1)!.id }; }, 'same-point'],
    ['the tapper\'s first basket has no point before it', () => { const b = base(); const id = b.acceptAt('p1', 1).build().at(-1)!.id; return { events: b.build(), id }; }, 'first-basket'],
    ['a short basket', () => { const b = base().acceptAt('p1', 1); const id = b.shortAt('p2', 2, 37_000).build().at(-1)!.id; return { events: b.build(), id }; }, 'not-eligible'],
    ['a voided basket', () => { const s = sale(); s.b.void('p2', s.id21); return { events: s.b.build(), id: s.id21 }; }, 'not-eligible'],
    ['numbering per point', () => { const s = sale(); return { events: s.events, id: s.id21, mode: 'per-point' }; }, 'numbering'],
    ['unknown id', () => ({ events: sale().events, id: 'nope' }), 'not-eligible'],
    ['A and B belong to different tappers', () => { const b = base(); for (let n = 1; n <= 3; n++) b.acceptAt('p3', n); const id = b.acceptAt('p2', 4).build().at(-1)!.id; return { events: b.build(), id }; }, 'first-basket'],
  ])('refused: %s', (_n, mk, reason) => {
    const { events, id, mode } = mk();
    const r = splitSource(events, projectSale(events, 's'), master(), DAY, mode ?? 'per-tapper', id);
    expect(r).toEqual({ ok: false, reason });
  });
  it('the original weighs less than A\'s standard: refused', () => {
    const { events, id21 } = sale(49_000);
    expect(splitSource(events, projectSale(events, 's'), master(), DAY, 'per-tapper', id21)).toEqual({ ok: false, reason: 'below-standard' });
  });
});

/** The owner's real sale (2026-12-18, tapper แดง): 34 at point 1, 35–36 backfilled at point 2, 51–52 live at point 1 then undone. */
const ownerSale = () => {
  const b = base();
  for (let n = 1; n <= 34; n++) b.acceptAt('p1', n);
  const id35 = b.backfillAt('p2', 35).build().at(-1)!.id;
  b.backfillAt('p2', 36);
  const id51 = b.acceptAt('p1', 51).build().at(-1)!.id;
  const id52 = b.acceptAt('p1', 52).build().at(-1)!.id;
  b.undo('p1', id52).undo('p1', id51);
  return { b, events: b.build(), id35 };
};

describe('the owner\'s real sale: backfilled 35 after 34, with undone 51–52 and more than two points', () => {
  it('35 is splittable and A is point 1 (basket 34\'s point), whatever the undone baskets say', () => {
    const { events, id35 } = ownerSale();
    expect(splitSource(events, projectSale(events, 's'), master(), DAY, 'per-tapper', id35)).toMatchObject({ ok: true, source: { aPointId: 'p1', bPointId: 'p2', basketNo: 35 } });
  });
  it('still works with a fourth point of the same tapper in the log (basket 34 at point 4)', () => {
    const b = base();
    for (let n = 1; n <= 33; n++) b.acceptAt('p1', n);
    b.acceptAt('p4', 34);
    const id35 = b.backfillAt('p2', 35).build().at(-1)!.id;
    const ev = b.build();
    expect(splitSource(ev, projectSale(ev, 's'), master(), DAY, 'per-tapper', id35)).toMatchObject({ ok: true, source: { aPointId: 'p4', bPointId: 'p2' } });
  });
  it('a backfilled original: the short at A stays labelled บันทึกย้อนหลัง, totals unchanged, group full, replays the same', () => {
    const { events, id35, b } = ownerSale();
    const r = plan(events, id35, 35_000);
    expect(r).toMatchObject({ ok: true, restG: 15_000 });
    const after = apply(b, r);
    expect(total(after).sale).toEqual(total(events).sale);
    const rows = basketList(after).filter((x) => x.status === 'live');
    expect(rows.find((x) => x.basketNo === 35)).toMatchObject({ pointId: 'p1', netG: 50_000, partsG: [35_000, 15_000], short: false, backfill: true });
    expect(rows.find((x) => x.basketNo === 36)).toMatchObject({ pointId: 'p2' });
    expect(rows.slice(0, 2).map((x) => x.basketNo)).toEqual([36, 35]);
    // not closed or opened by the later baskets (movedPast): nothing to ask when moving on
    expect(moveQuestion(after, master(), DAY, 'p4', 'per-tapper')).toBeNull();
    const norm = (ev: readonly SaleEvent[]) => JSON.stringify([total(ev).sale, basketList(ev).map((x) => [x.basketNo, x.pointId, x.netG, x.status])]);
    expect(norm([...after].reverse())).toBe(norm(after));
  });
});

describe('splitPlan — void + short at A + top-up at B, nothing else', () => {
  it('35 kg at A: the rest 15 kg is the top-up, same number, total unchanged', () => {
    const { events, id21, b } = sale();
    const r = plan(events, id21, 35_000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.keptG).toBe(35_000);
    expect(r.restG).toBe(15_000);
    expect(r.writes.map((w) => w.kind)).toEqual(['correction', 'short', 'accept']);
    expect(r.writes[0]).toMatchObject({ mode: 'void', reason: 'split', targetId: id21, pileId: 'p2' });
    expect(r.writes[1]).toMatchObject({ pointId: 'p1', pileId: 'p1', basketNo: 21, editOf: id21 });
    expect(r.writes[2]).toMatchObject({ pointId: 'p2', basketNo: 21, netG: 15_000 });
    const after = apply(b, r);
    expect(total(after).sale).toEqual(total(events).sale);
    expect(total(after).byTapper.get('red')).toEqual(total(events).byTapper.get('red'));
    // 22 is untouched; 21 is one joined basket (35 + 15) rooted at A
    const rows = basketList(after).filter((x) => x.status === 'live');
    expect(rows.find((x) => x.basketNo === 22)).toMatchObject({ pointId: 'p2', netG: 50_000 });
    expect(rows.find((x) => x.basketNo === 21)).toMatchObject({ pointId: 'p1', netG: 50_000, partsG: [35_000, 15_000], partPoints: ['p1', 'p2'], short: false });
  });

  it('with a scale skew the short basket is recorded as a reading: net = reading − basket − skew', () => {
    const { events, id21 } = sale();
    const r = splitPlan(events, projectSale(events, 's'), master(), DAY, 'per-tapper', id21, 35_000, 1_000);
    expect(r).toMatchObject({ ok: true, restG: 15_000 });
    if (!r.ok) return;
    expect(r.writes[1]).toMatchObject({ readingG: 38_000, tareG: 2_000, skewG: 1_000 });
  });

  it('50.3 kg basket with 50.1 kg at A is allowed (the top-up is 0.2 kg), full because 50.3 ≥ A\'s 50', () => {
    const { events, id21, b } = sale(50_300);
    const r = plan(events, id21, 50_100);
    expect(r).toMatchObject({ ok: true, restG: 200 });
    if (!r.ok) return;
    const after = apply(b, r);
    expect(total(after).sale).toEqual(total(events).sale);
    expect(basketList(after).find((x) => x.basketNo === 21 && x.status === 'live')).toMatchObject({ netG: 50_300, short: false });
  });

  it.each([[0], [-1], [50_000], [60_000], [35_500.5]])('refuses %s g at A', (kept) => {
    const { events, id21 } = sale();
    expect(plan(events, id21, kept)).toEqual({ ok: false, reason: 'bad-kg' });
  });

  it('a late short at A is not closed by the later baskets (movedPast): the group is full, never open', () => {
    const { events, id21, b } = sale();
    const r = plan(events, id21, 35_000);
    if (!r.ok) throw new Error('plan');
    const after = apply(b, r);
    expect(moveQuestion(after, master(), DAY, 'p3', 'per-tapper')).toBeNull();
    expect(moveQuestion(after, master(), DAY, 'p2', 'per-tapper')).toBeNull();
  });

  it('the A row is not an edit of B in the list labels: the replaced original is hidden, the group shows once', () => {
    const { events, id21, b } = sale();
    const r = plan(events, id21, 35_000);
    if (!r.ok) throw new Error('plan');
    const rows = basketList(apply(b, r));
    expect(rows.filter((x) => x.basketNo === 21 && x.status !== 'undone')).toHaveLength(1);
  });

  it('the list keeps basket order after a split: 22 above 21, running totals 21 = 1,050 and 22 = 1,100, 22 the newest', () => {
    const { events, id21, b } = sale();
    const r = plan(events, id21, 35_000);
    const rows = basketList(apply(b, r)).filter((x) => x.status === 'live');
    expect(rows.slice(0, 3).map((x) => x.basketNo)).toEqual([22, 21, 20]);
    const totals = runningTotals(rows);
    expect(totals.get(rows[0].id)).toBe(1_100_000);
    expect(totals.get(rows[1].id)).toBe(1_050_000);
  });

  it('replay: reversed and duplicated logs give the same totals and rows', () => {
    const { events, id21, b } = sale();
    const r = plan(events, id21, 35_000);
    if (!r.ok) throw new Error('plan');
    const after = apply(b, r);
    const norm = (ev: readonly SaleEvent[]) => JSON.stringify([total(ev).sale, basketList(ev).map((x) => [x.basketNo, x.pointId, x.netG, x.status])]);
    expect(norm([...after].reverse())).toBe(norm(after));
    // a second device replaying the same events: the store keeps one copy per event id
    const once = (ev: readonly SaleEvent[]) => [...new Map(ev.map((e) => [e.id, e])).values()];
    expect(norm(once([...after, ...after]))).toBe(norm(after));
  });

  it('works on a completed sale and after clearing started (the plan only reads the baskets)', () => {
    const { events, id21, b } = sale();
    b.sys({ t: 'sale_status_set', status: 'completed' });
    const done = b.build();
    const r = plan(done, id21, 35_000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const after = apply(b, r);
    expect(total(after).sale).toEqual(total(events).sale);
  });

  it('after a split the next basket (22, at B) is refused: 21 was last weighed at B (its top-up)', () => {
    const { events, id21, b } = sale();
    const r = plan(events, id21, 35_000);
    const after = apply(b, r);
    const id22 = events.at(-1)!.id;
    expect(splitSource(after, projectSale(after, 's'), master(), DAY, 'per-tapper', id22)).toEqual({ ok: false, reason: 'same-point' });
  });

  it('split twice is refused: the original is voided', () => {
    const { events, id21, b } = sale();
    const r = plan(events, id21, 35_000);
    if (!r.ok) throw new Error('plan');
    expect(plan(apply(b, r), id21, 20_000)).toEqual({ ok: false, reason: 'not-eligible' });
  });
});
