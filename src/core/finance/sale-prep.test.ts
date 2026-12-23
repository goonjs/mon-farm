import { describe, expect, it } from 'vitest';

import { homePrep, newFertDebts, prepLeft, SALE_PREP_TARGET, salePrep, type PrepDebtInput } from './sale-prep';
import type { FinanceEvent, FinancePayload } from './types';

/**
 * E15-S01 · the sale prep checklist (owner 2026-11-17 "ก · ก · โอเค ทำตามนี้"). One prep at a time,
 * written as field patches so two phones that set different rows both keep theirs.
 */

let n = 0;
function ev(payload: FinancePayload, opts: { device?: string; ts?: number } = {}): FinanceEvent {
  n += 1;
  return {
    id: `p${String(n).padStart(5, '0')}`,
    groupId: 'group-1',
    deviceSeq: n,
    ts: opts.ts ?? n,
    actor: { userId: 'u', deviceId: opts.device ?? 'dev-a' },
    source: 'app',
    targetId: SALE_PREP_TARGET,
    baseEventId: null,
    payload,
  };
}
const set = (patch: Extract<FinancePayload, { t: 'sale_prep_set' }>['patch'], opts?: { device?: string; ts?: number }) => ev({ t: 'sale_prep_set', patch }, opts);

describe('salePrep — the one prep, field by field (PREP-2..5, PREP-8)', () => {
  it('is null before anything is set', () => {
    expect(salePrep([])).toBeNull();
  });

  it('keeps each field from its latest write, whichever phone wrote it', () => {
    const p = salePrep([
      set({ buyerId: 'b1', buyerName: 'คนรับซื้อยาง ก' }, { device: 'a', ts: 10 }),
      set({ date: '2026-11-21' }, { device: 'b', ts: 11 }),
      set({ priceSatangPerKg: 5250 }, { device: 'a', ts: 12 }),
      set({ time: '08:00' }, { device: 'b', ts: 13 }),
    ]);
    expect(p).toEqual({ buyerId: 'b1', buyerName: 'คนรับซื้อยาง ก', date: '2026-11-21', time: '08:00', priceSatangPerKg: 5250, updatedTs: 13 });
  });

  it('a later write of one field replaces only that field; null clears it', () => {
    const p = salePrep([set({ date: '2026-11-21', time: '08:00' }), set({ priceSatangPerKg: 5250 }), set({ time: null })]);
    expect(p).toMatchObject({ date: '2026-11-21', time: null, priceSatangPerKg: 5250 });
  });

  it('cancelling ends the prep; a write after it starts a new one from nothing', () => {
    const events = [set({ buyerId: 'b1', buyerName: 'ก', date: '2026-11-21' }), set({ cancelled: true })];
    expect(salePrep(events)).toBeNull();
    expect(salePrep([...events, set({ priceSatangPerKg: 4800 })])).toMatchObject({ buyerId: null, date: null, priceSatangPerKg: 4800 });
  });

  it('folds the same in any log order: two phones with the same events show the same prep (review B1)', () => {
    const a = set({ priceSatangPerKg: 5000 }, { device: 'a', ts: 10 });
    const b = set({ priceSatangPerKg: 5500 }, { device: 'b', ts: 11 });
    expect(salePrep([a, b])).toEqual(salePrep([b, a]));
    expect(salePrep([b, a])?.priceSatangPerKg).toBe(5500);
    const cancel = set({ cancelled: true }, { device: 'a', ts: 20 });
    const later = set({ date: '2026-11-21' }, { device: 'b', ts: 21 });
    expect(salePrep([later, cancel])).toEqual(salePrep([cancel, later]));
    expect(salePrep([later, cancel])).toMatchObject({ date: '2026-11-21', buyerId: null });
  });

  it('a sale started after the prep uses it up: the next write starts from nothing (review B2)', () => {
    const old = [set({ buyerId: 'b1', buyerName: 'ก', date: '2026-11-10', priceSatangPerKg: 5000 }, { ts: 100 })];
    // A sale started at ts 200: the old prep is gone.
    expect(salePrep(old, 200)).toBeNull();
    const next = salePrep([...old, set({ date: '2026-11-20' }, { ts: 300 })], 200);
    expect(next).toEqual({ buyerId: null, buyerName: '', date: '2026-11-20', time: null, priceSatangPerKg: null, updatedTs: 300 });
    // With no later sale the prep goes on as before.
    expect(salePrep([...old, set({ date: '2026-11-20' }, { ts: 300 })], 50)).toMatchObject({ buyerId: 'b1', priceSatangPerKg: 5000 });
  });

  it('ignores other events', () => {
    expect(salePrep([ev({ t: 'category_added', name: 'x' })])).toBeNull();
  });
});

describe('PS-8 — the sale that used a prep was deleted (E15-S02, owner 2026-12-02)', () => {
  const TODAY = '2026-12-10';
  /** Noon in Bangkok on that day. */
  const at = (day: string) => Date.parse(`${day}T05:00:00Z`);
  const written = at('2026-12-09');
  /** The sale that used the prep started an hour after it, then was deleted: no live sale is left. */
  const HOUR = 3_600_000;
  const gone = (today = TODAY) => ({ sales: [{ startTs: written + HOUR, deletedTs: written + 2 * HOUR }], today });
  const prepared = (date: string | null, ts = written) => [set({ buyerId: 'b1', buyerName: 'ก', date, priceSatangPerKg: 5000 }, { ts })];

  it('comes back while its day is today or later', () => {
    expect(salePrep(prepared(TODAY), null, gone())).toMatchObject({ buyerId: 'b1', priceSatangPerKg: 5000 });
    expect(salePrep(prepared('2026-12-12'), null, gone())).toMatchObject({ buyerId: 'b1' });
  });

  it('stays used once its day has passed, so an old price cannot reach the next sale', () => {
    expect(salePrep(prepared('2026-12-09'), null, gone())).toBeNull();
    expect(homePrep(prepared('2026-12-09'), null, gone())).toBeNull();
  });

  it('with no day, goes by the Bangkok day it was last written (HT-5)', () => {
    expect(salePrep(prepared(null), null, gone('2026-12-09'))).toMatchObject({ buyerId: 'b1' });
    expect(salePrep(prepared(null), null, gone())).toBeNull();
  });

  it('a past-day prep no sale used is left as it was (PS-3 q1)', () => {
    expect(salePrep(prepared('2026-12-09'), null, { sales: [{ startTs: written - 1, deletedTs: written }], today: TODAY })).toMatchObject({ buyerId: 'b1' });
  });

  it('a write after it expired starts from nothing; a write while it was back keeps the other rows', () => {
    const late = [...prepared('2026-12-09'), set({ date: '2026-12-15' }, { ts: at(TODAY) })];
    expect(salePrep(late, null, gone())).toEqual({ buyerId: null, buyerName: '', date: '2026-12-15', time: null, priceSatangPerKg: null, updatedTs: at(TODAY) });
    const inTime = [...prepared('2026-12-12'), set({ time: '08:00' }, { ts: at(TODAY) })];
    expect(salePrep(inTime, null, gone())).toMatchObject({ buyerId: 'b1', priceSatangPerKg: 5000, time: '08:00' });
  });

  it('a second deleted sale does not bring the first expired price back', () => {
    const second = [...prepared('2026-12-09'), set({ date: TODAY }, { ts: at(TODAY) })];
    const deleted = { sales: [...gone().sales, { startTs: at(TODAY) + HOUR, deletedTs: at(TODAY) + 2 * HOUR }], today: TODAY };
    expect(salePrep(second, null, deleted)).toMatchObject({ buyerId: null, date: TODAY, priceSatangPerKg: null });
  });

  it('a prep written while that sale was still open does not inherit the used one', () => {
    const events = [...prepared('2026-12-09'), set({ buyerId: 'b2', buyerName: 'ข', date: '2026-12-15' }, { ts: written + 2 * HOUR })];
    const deleted = { sales: [{ startTs: written + HOUR, deletedTs: at(TODAY) }], today: TODAY };
    expect(salePrep(events, null, deleted)).toMatchObject({ buyerId: 'b2', date: '2026-12-15', priceSatangPerKg: null });
  });

  it('home agrees with the prep page: a write since the last live sale is never filled from before it', () => {
    const live = written + HOUR;
    const events = [...prepared('2026-12-15'), set({ buyerId: 'b2', buyerName: 'ข' }, { ts: live + HOUR })];
    const deleted = { sales: [{ startTs: live + 2 * HOUR, deletedTs: live + 3 * HOUR }], today: TODAY };
    expect(salePrep(events, live, deleted)).toBeNull();
    expect(homePrep(events, live, deleted)).toBeNull();
    // Nothing written since that sale: home still reads the prep it used (E15-S06 HT-1).
    expect(homePrep(prepared('2026-12-15'), live, deleted)).toMatchObject({ buyerId: 'b1' });
  });

  it('a live sale started after the prep still uses it up', () => {
    expect(salePrep(prepared('2026-12-12'), written + 7_200_000, gone())).toBeNull();
  });
});

describe('prepLeft — how many of the 4 rows are still open (PREP-1, PREP-6)', () => {
  const full = { buyerId: 'b1', buyerName: 'ก', date: '2026-11-21', time: null, priceSatangPerKg: 5250, updatedTs: 1 };
  it('counts buyer, date and price as set, and fertilizer as done when nothing is left to split', () => {
    expect(prepLeft(full, 0)).toBe(0);
    expect(prepLeft(full, 2)).toBe(1);
    expect(prepLeft({ ...full, buyerId: null, priceSatangPerKg: null }, 1)).toBe(3);
  });
  it('the time is optional and never counts', () => {
    expect(prepLeft({ ...full, time: null }, 0)).toBe(0);
  });
});

describe('newFertDebts — new fertilizer debt per tapper since the last sale (PREP-7)', () => {
  const d = (wid: string, name: string, amountSatang: number, date: string, deleted = false): PrepDebtInput => ({ worker: { id: wid, name }, amountSatang, date, deleted });
  it('sums the live lumps per tapper after the last sale day, largest first', () => {
    const out = newFertDebts(
      [d('red', 'แดง', 200_000, '2026-11-15'), d('nat', 'นัด', 160_000, '2026-11-14'), d('red', 'แดง', 120_000, '2026-11-16'), d('red', 'แดง', 999_00, '2026-11-01'), d('nat', 'นัด', 50_000, '2026-11-16', true)],
      '2026-11-10',
    );
    expect(out).toEqual([
      { worker: { id: 'red', name: 'แดง' }, satang: 320_000 },
      { worker: { id: 'nat', name: 'นัด' }, satang: 160_000 },
    ]);
  });
  it('with no sale yet, every live lump counts', () => {
    expect(newFertDebts([d('red', 'แดง', 100, '2020-01-01')], null)).toEqual([{ worker: { id: 'red', name: 'แดง' }, satang: 100 }]);
  });
  it('a lump on the sale day itself was there before the sale', () => {
    expect(newFertDebts([d('red', 'แดง', 100, '2026-11-10')], '2026-11-10')).toEqual([]);
  });
});

// E15-S06 HT-1 bug (owner answer E15-q-prep-back-after-sale-deleted 2026-12-02: "…ตอนนี้เตรียมเขียนกรอกแค่ 1-2 ช่องก็จะขึ้นติ๊กถูกและสีเขียวเหมือนเตรียมครบแล้ว").
describe('homePrep — the prep the home tile reads (E15-S06 HT-1)', () => {
  const full = [
    set({ buyerId: 'b1', buyerName: 'ก' }, { ts: 10 }),
    set({ date: '2026-11-20' }, { ts: 11 }),
    set({ priceSatangPerKg: 4_850 }, { ts: 12 }),
  ];

  it('after a sale used the old prep, a new prep starts empty: only the date → 2 left, not done', () => {
    const events = [...full, set({ date: '2026-12-05' }, { ts: 30 })];
    const p = homePrep(events, 20);
    expect(p).toMatchObject({ buyerId: null, date: '2026-12-05', priceSatangPerKg: null });
    expect(prepLeft(p, 0)).toBe(2);
  });

  it('with nothing written since the sale, it is still the prep that sale used (HT-1: P2 stays through today\'s sale)', () => {
    expect(homePrep(full, 20)).toMatchObject({ buyerId: 'b1', date: '2026-11-20', priceSatangPerKg: 4_850 });
    expect(homePrep(full, null)).toMatchObject({ buyerId: 'b1' });
  });
});
