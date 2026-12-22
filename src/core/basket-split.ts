/**
 * Splitting a full basket between two points (E04-S27, owner 2026-12-18): basket
 * N was weighed full at point B, but at point A it was really short. The list
 * entry "แก้เป็นเข่งไม่เต็ม" turns it into a short basket at A (what the owner
 * types) plus a top-up at B (what is left of the original weight), keeping the
 * number and the total.
 *
 * Pure, and made only of events that already exist: a `void` of the original
 * (reason `split`), a `short` at A (`editOf` the original; `backfill` when the original was entered afterwards, so the list still says so) and an `accept` at B
 * that is `partOf` that short. No projection or schema change.
 */

import { stdNetOfLog } from './bridge';
import { liveBaskets } from './live';
import { tapperOn, type MasterState } from './master';
import { compareEvents } from './order';
import type { AcceptEvent, NumberingMode, SaleEvent, SaleState } from './types';

export type SplitRefusal = 'numbering' | 'not-eligible' | 'first-basket' | 'same-point' | 'other-tapper' | 'below-standard' | 'bad-kg';

export interface SplitSource {
  readonly original: AcceptEvent;
  readonly basketNo: number;
  readonly aPointId: string;
  readonly bPointId: string;
  /** The original basket's weight: what A and B must add up to. */
  readonly netG: number;
  /** A's basket weight and standard — the short basket at A is weighed with these. */
  readonly aTareG: number;
  readonly aStdG: number;
}

/** What the app appends, in order. The same shapes `append` takes. */
export type SplitWrite =
  | { readonly kind: 'correction'; readonly pileId: string; readonly targetId: string; readonly mode: 'void'; readonly reason: 'split' }
  | { readonly kind: 'short'; readonly pileId: string; readonly pointId: string; readonly basketNo: number; readonly readingG: number; readonly tareG: number; readonly skewG?: number; readonly backfill?: true; readonly editOf: string }
  | { readonly kind: 'accept'; readonly pileId: string; readonly pointId: string; readonly basketNo: number; readonly input: 'edit'; readonly netG: number; readonly tareG: number; readonly partOf?: string };

export type SplitSourceResult = { readonly ok: true; readonly source: SplitSource } | { readonly ok: false; readonly reason: SplitRefusal };
export type SplitPlanResult =
  | { readonly ok: true; readonly source: SplitSource; readonly keptG: number; readonly restG: number; readonly writes: readonly SplitWrite[] }
  | { readonly ok: false; readonly reason: SplitRefusal };

const no = (reason: SplitRefusal): SplitSourceResult => ({ ok: false, reason });

/**
 * Whether basket `basketId` can be split, and between which points. Only inside
 * one tapper's own number sequence (owner Q2): A is the point of the tapper's live
 * basket numbered N−1 (voided and undone ones skipped, time order ignored, any number
 * of points), and it must differ from B.
 */
export function splitSource(
  events: readonly SaleEvent[],
  state: SaleState,
  master: MasterState,
  day: string,
  mode: NumberingMode,
  basketId: string,
): SplitSourceResult {
  if (mode !== 'per-tapper') return no('numbering');
  const live = liveBaskets(events);
  const original = live.find((b) => b.id === basketId);
  // A whole basket (live or entered afterwards): not a short one or a top-up part.
  if (!original || original.kind !== 'accept' || original.partOf || !original.pointId || original.basketNo === undefined) return no('not-eligible');
  const bPointId = original.pointId;
  const tapper = tapperOn(master, bPointId, day);
  if (!tapper) return no('not-eligible');
  const before = live
    .filter((b) => !b.partOf && b.pointId && b.basketNo !== undefined && b.basketNo < original.basketNo! && tapperOn(master, b.pointId, day) === tapper)
    .sort((x, y) => y.basketNo! - x.basketNo!)[0];
  if (!before) return no('first-basket');
  // A basket made of parts was last weighed where its latest part is (after a split, 21's top-up is at B).
  const last = live
    .filter((b) => b.basketNo === before.basketNo && b.pointId && tapperOn(master, b.pointId, day) === tapper)
    .sort(compareEvents)
    .at(-1)!;
  const aPointId = last.partOf ? last.pointId! : before.pointId!;
  if (aPointId === bPointId) return no('same-point');
  if (tapperOn(master, aPointId, day) !== tapper) return no('other-tapper');
  const pile = state.piles.find((p) => p.id === aPointId);
  if (!pile) return no('not-eligible');
  const aStdG = stdNetOfLog(events)(aPointId);
  // The group is "full" when its parts reach A's standard; a lighter original could never be full.
  if (!Number.isFinite(aStdG) || original.netG < aStdG) return no('below-standard');
  return { ok: true, source: { original, basketNo: original.basketNo!, aPointId, bPointId, netG: original.netG, aTareG: pile.tareG, aStdG } };
}

/** The events that split the basket with `keptG` grams of rubber at A; the rest is the top-up at B. */
export function splitPlan(
  events: readonly SaleEvent[],
  state: SaleState,
  master: MasterState,
  day: string,
  mode: NumberingMode,
  basketId: string,
  keptG: number,
  /** The sale's scale skew (D-75): the scale reads net + basket + skew. */
  skewG = 0,
): SplitPlanResult {
  const r = splitSource(events, state, master, day, mode, basketId);
  if (!r.ok) return r;
  const { source } = r;
  if (!Number.isInteger(keptG) || keptG <= 0 || keptG >= source.netG) return { ok: false, reason: 'bad-kg' };
  const restG = source.netG - keptG;
  return {
    ok: true,
    source,
    keptG,
    restG,
    writes: [
      { kind: 'correction', pileId: source.original.pileId, targetId: source.original.id, mode: 'void', reason: 'split' },
      { kind: 'short', pileId: source.aPointId, pointId: source.aPointId, basketNo: source.basketNo, readingG: keptG + source.aTareG + skewG, tareG: source.aTareG, ...(skewG ? { skewG } : {}), ...(source.original.input === 'backfill' ? { backfill: true as const } : {}), editOf: source.original.id },
      { kind: 'accept', pileId: source.bPointId, pointId: source.bPointId, basketNo: source.basketNo, input: 'edit', netG: restG, tareG: source.original.tareG },
    ],
  };
}

/**
 * Writes the plan through `append` (which returns the new event's id): the void,
 * the short at A, then the top-up at B naming that short as its first part.
 */
export function applySplit(plan: Extract<SplitPlanResult, { ok: true }>, append: (w: SplitWrite) => string): void {
  const [voided, short, part] = plan.writes;
  append(voided);
  const shortId = append(short);
  append({ ...part, partOf: shortId } as SplitWrite);
}
