/**
 * No backdating a tapper over a closed sale (E03-S05; owner answer
 * `E03-q-backdate-closed-sale`, 2026-12-01: "ห้ามย้อนไปก่อนวันขายที่ปิดแล้วของจุดนั้น
 * เหมือนกฎส่วนแบ่ง — เงินที่จ่ายแล้วไม่เปลี่ยนเอง").
 *
 * A point's tapper decides who owns its baskets on the sale day (SALE-4), so
 * a change that reaches back over a closed sale would move money that was
 * already settled. A new start (or a leaver's "nobody from") must fall after
 * the latest closed sale that weighed at the point — the same rule as a
 * share (`shareFromAllowed`).
 */

import { dayAfter, todayIso } from './master';
import { statusCountsAsClosed } from './sale-status';
import { liveBaskets } from './totals';
import type { SaleEvent, SaleState } from './types';

export interface SaleLog {
  readonly events: readonly SaleEvent[];
  readonly state: SaleState;
}

/**
 * The day of the latest Completed (or older closed) sale with a live basket
 * at `pointId`, or null. Cancelled and deleted sales never count. The day is
 * the one the sale was started for, as settlement reads it.
 */
export function lastClosedSaleDayAtPoint(sales: readonly SaleLog[], pointId: string): string | null {
  let latest: string | null = null;
  for (const { events, state } of sales) {
    if (state.deleted || !statusCountsAsClosed(state) || state.startedTs === null) continue;
    if (!liveBaskets(events).some((b) => b.pointId === pointId)) continue;
    const day = state.day ?? todayIso(state.startedTs);
    if (!latest || day > latest) latest = day;
  }
  return latest;
}

/** The first day a change may start, or null when any day will do. */
export function earliestAssignDay(lastClosedSaleDay: string | null): string | null {
  return lastClosedSaleDay ? dayAfter(lastClosedSaleDay) : null;
}

/** Whether a change may start on `from`; a blank start covers the past, so not after a closed sale. */
export function assignFromAllowed(from: string | null, lastClosedSaleDay: string | null): boolean {
  if (!lastClosedSaleDay) return true;
  return from !== null && from > lastClosedSaleDay;
}
