/**
 * E15-S01 · the sale prep checklist (เตรียมการขาย, owner 2026-11-17 "ก · ก · โอเค ทำตามนี้"):
 * who buys, which day (and an optional time), the agreed price, and fertilizer split to the tappers.
 * A help to prepare, never a gate (PREP-9). Pure core: no react, no clock.
 */

import { todayIso as farmToday } from '../master';
import type { FinanceEvent, Payer, SalePrepPatch } from './types';

/** The one prep's record (PREP-8: one at a time). */
export const SALE_PREP_TARGET = 'sale-prep';

export interface SalePrep {
  readonly buyerId: string | null;
  readonly buyerName: string;
  readonly date: string | null;
  readonly time: string | null;
  readonly priceSatangPerKg: number | null;
  /** Wall clock of the last write, display only: a sale started after it has used this prep. */
  readonly updatedTs: number;
}

const EMPTY: Omit<SalePrep, 'updatedTs'> = { buyerId: null, buyerName: '', date: null, time: null, priceSatangPerKg: null };

/** One order every phone agrees on, whatever order the log arrived in (review of PR 201 B1): time, then who, then id. */
const byWrite = (a: FinanceEvent, b: FinanceEvent) =>
  a.ts - b.ts || (a.actor.deviceId < b.actor.deviceId ? -1 : a.actor.deviceId > b.actor.deviceId ? 1 : 0) || a.deviceSeq - b.deviceSeq || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** A sale that was started and then deleted: the wall clock of both. */
export interface DeletedSale {
  readonly startTs: number;
  readonly deletedTs: number;
}

/** E15-S02 PS-8 · the deleted sales and the farm's day now. */
export interface DeletedSales {
  readonly sales: readonly DeletedSale[];
  readonly today: string;
}

/** The day a prep is for: its own, or (undated) the Bangkok day it was last written (E15-S06 HT-5). */
export const prepDayOf = (p: SalePrep): string => p.date ?? farmToday(p.updatedTs);

/**
 * The current prep, or null when there is none (never set, cancelled, or used by a sale). Patches apply in
 * write order, each replacing only the fields it carries, so writes of different rows from two phones both
 * stay. A sale started at `lastSaleTs` uses up the prep written before it: the next write starts from nothing
 * (review of PR 201 B2), so the last sale's buyer and price are never ticked for the next one.
 *
 * E15-S02 PS-8: a deleted sale gives the prep it used back only while the prep's day has not passed. A write made
 * while that sale was still there, or after the day had passed, starts from nothing.
 */
export function salePrep(events: readonly FinanceEvent[], lastSaleTs: number | null = null, deleted: DeletedSales | null = null): SalePrep | null {
  let cur: SalePrep | null = null;
  const used = (p: SalePrep | null) => p !== null && lastSaleTs !== null && lastSaleTs > p.updatedTs;
  /** Some since-deleted sale started after this prep was written and before `by`, and `dead` holds for it. */
  const takenByDeleted = (p: SalePrep | null, by: number, dead: (s: DeletedSale) => boolean) =>
    p !== null && (deleted?.sales.some((s) => s.startTs > p.updatedTs && s.startTs < by && dead(s)) ?? false);
  for (const e of events.filter((x) => x.payload.t === 'sale_prep_set').sort(byWrite)) {
    if (e.payload.t !== 'sale_prep_set') continue;
    const patch: SalePrepPatch = e.payload.patch;
    if (used(cur) && e.ts > lastSaleTs!) cur = null;
    if (takenByDeleted(cur, e.ts, (s) => e.ts < s.deletedTs || prepDayOf(cur!) < farmToday(e.ts))) cur = null;
    if (patch.cancelled) {
      cur = null;
      continue;
    }
    const base: SalePrep = cur ?? { ...EMPTY, updatedTs: e.ts };
    cur = {
      buyerId: patch.buyerId !== undefined ? patch.buyerId : base.buyerId,
      buyerName: patch.buyerName !== undefined ? patch.buyerName : base.buyerName,
      date: patch.date !== undefined ? patch.date : base.date,
      time: patch.time !== undefined ? patch.time : base.time,
      priceSatangPerKg: patch.priceSatangPerKg !== undefined ? patch.priceSatangPerKg : base.priceSatangPerKg,
      updatedTs: Math.max(base.updatedTs, e.ts),
    };
  }
  return used(cur) || takenByDeleted(cur, Infinity, () => prepDayOf(cur!) < deleted!.today) ? null : cur;
}

/**
 * E15-S06 HT-1 · the prep the home tile reads: what was written since the last sale started (as the prep page
 * reads it), or, when nothing was written since, the prep that sale used — so P2 stays through today's sale and
 * `homeTiles` still decides when it goes. Reading with no sale at all (the old `salePrep(events, null)`) let the
 * used prep's buyer, date and price leak into a new one, and one or two fields showed green ✓
 * (owner answer E15-q-prep-back-after-sale-deleted, 2026-12-02).
 */
export function homePrep(events: readonly FinanceEvent[], lastSaleTs: number | null, deleted: DeletedSales | null = null): SalePrep | null {
  const since = salePrep(events, lastSaleTs, deleted);
  // Only when nothing was written since that sale: otherwise home would show what the prep page does not.
  if (since || lastSaleTs === null || events.some((e) => e.payload.t === 'sale_prep_set' && e.ts > lastSaleTs)) return since;
  const before = deleted && { ...deleted, sales: deleted.sales.filter((s) => s.startTs < lastSaleTs) };
  return salePrep(events, null, before);
}

/** How many of the 4 rows are still open: buyer, date, price, and fertilizer left to split. The time never counts. */
export function prepLeft(prep: SalePrep | null, unsplit: number): number {
  return [!prep?.buyerId, !prep?.date, prep?.priceSatangPerKg == null, unsplit > 0].filter(Boolean).length;
}

/** What the start-sale page takes from the prep: the buyer, the price, and whether to ask first. */
export interface PrepFill {
  readonly buyerId: string | null;
  readonly priceSatangPerKg: number | null;
  /** The prep is for a day after today: ask "ใช้ที่เตรียมไว้ไหม" instead of filling quietly (E15-S02 PS-3). */
  readonly ask: boolean;
}

/**
 * E15-S02 · what the start-sale page fills from `prep` (as `salePrep` returns it: null once a sale used it).
 * The buyer only while that buyer is still live; the price only when one was agreed (PS-6). Read-only: nothing
 * is written and the sale keeps no link to the prep (q2) — it is "used" by time (PREP-8). Null = nothing to give.
 */
export function prepFill(prep: SalePrep | null, today: string, liveBuyerIds: readonly string[]): PrepFill | null {
  if (!prep) return null;
  const buyerId = prep.buyerId !== null && liveBuyerIds.includes(prep.buyerId) ? prep.buyerId : null;
  const priceSatangPerKg = prep.priceSatangPerKg !== null && prep.priceSatangPerKg > 0 ? prep.priceSatangPerKg : null;
  if (buyerId === null && priceSatangPerKg === null) return null;
  return { buyerId, priceSatangPerKg, ask: prep.date !== null && prep.date > today };
}

export interface PrepDebtInput {
  readonly worker: Payer;
  readonly amountSatang: number;
  readonly date: string;
  readonly deleted: boolean;
}

/**
 * New fertilizer debt per tapper (PREP-7): live lumps dated after the last sale's day (all of them before any
 * sale), summed per tapper, largest first. Only to show what the sale will have to deduct; it sets nothing.
 */
export function newFertDebts(debts: readonly PrepDebtInput[], lastSaleDay: string | null): { worker: Payer; satang: number }[] {
  const by = new Map<string, { worker: Payer; satang: number }>();
  for (const d of debts) {
    if (d.deleted || d.amountSatang <= 0 || (lastSaleDay !== null && d.date <= lastSaleDay)) continue;
    const row = by.get(d.worker.id) ?? { worker: d.worker, satang: 0 };
    row.satang += d.amountSatang;
    by.set(d.worker.id, row);
  }
  return [...by.values()].sort((a, b) => b.satang - a.satang || (a.worker.name < b.worker.name ? -1 : 1));
}
