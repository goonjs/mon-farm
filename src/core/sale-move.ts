/**
 * Moving the weighing to a point (v2 sale flow, E04-S05/S06, mockup pages
 * 6, 8c, 12): what to ask, what closes on its own, and whether the empty
 * scale is checked first. Pure folds of the sale log and master data.
 */

import { openBasketIn, stdNetOfLog, tapperChangeClosures, type OpenBasket } from './bridge';
import type { BasketPair, MasterState, SaleSettings } from './master';
import { compareEvents } from './order';
import { pointGateNeeded } from './scale-check';
import type { NumberingMode, SaleEvent, SaleState, ZeroCheckMode } from './types';

export interface MovePlan {
  /** The same tapper's open short basket weighed elsewhere: ask fill / part / next (D-57). */
  readonly ask: OpenBasket | null;
  /** Another tapper's open baskets: closed short without asking (SALE-12). */
  readonly closes: readonly string[];
  /** Check the empty scale before weighing here (SALE-6, D-76). */
  readonly gate: boolean;
}

/**
 * THE question asked when weighing moves to `pointId`: the same tapper's short
 * basket still open at another point → ask fill / part / next (D-57). Every
 * screen that decides this (picker, counter, resume after reload) calls this
 * and nothing else (`move-question-guard.test.ts`). Only numbering per tapper
 * shares a basket between points; per point each point keeps its own (D-46).
 */
export function moveQuestion(
  events: readonly SaleEvent[],
  master: MasterState,
  day: string,
  pointId: string,
  mode: NumberingMode,
): OpenBasket | null {
  if (mode !== 'per-tapper') return null;
  const open = openBasketIn(events, master, day, pointId, mode, stdNetOfLog(events));
  return open && open.pointId !== pointId ? open : null;
}

export function planMove(
  events: readonly SaleEvent[],
  state: SaleState,
  master: MasterState,
  day: string,
  pointId: string,
  mode: NumberingMode,
  zeroCheck: ZeroCheckMode,
): MovePlan {
  const farmId = master.points.find((p) => p.id === pointId)?.propertyId ?? '';
  const std = stdNetOfLog(events);
  return {
    ask: moveQuestion(events, master, day, pointId, mode),
    closes: tapperChangeClosures(events, master, day, pointId, mode, std),
    gate: pointGateNeeded(state, events, pointId, farmId, zeroCheck),
  };
}

/**
 * The net + basket pair a point new to the sale is weighed with: the one
 * picked at the start (`pairId`, or the sale's `pair_set`), else the sale's last point's, else the
 * group default (MD-7).
 */
export function pairForNewPoint(events: readonly SaleEvent[], settings: SaleSettings, pairId?: string | null): BasketPair {
  const picked = pairId ? settings.pairs.find((p) => p.pairId === pairId) : undefined;
  if (picked) return picked;
  let last: BasketPair | null = null;
  for (const e of [...events].sort(compareEvents)) {
    if (e.kind !== 'sys') continue;
    if (e.payload.t === 'pile_added') last = { pairId: '', netG: e.payload.stdNetG, basketG: e.payload.tareG };
    // The pair picked at the start, kept in the log so a reload keeps it (review #10).
    if (e.payload.t === 'pair_set') last = { pairId: '', netG: e.payload.netG, basketG: e.payload.basketG };
  }
  return last ?? settings.pairs.find((p) => p.isDefault) ?? settings.pairs[0];
}
