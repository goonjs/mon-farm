/**
 * What the v2 home shows about sales (flow-v1 screen 3, "วันนี้ต้องรู้อะไรบ้าง"
 * / v1.1.0 "ควรรู้ / ควรจัดการ"): the sale still being weighed, if any, and
 * the most recent finished one. Pure — the screen hands in each sale's log.
 *
 * Deleted sales are hidden (SYNC-10) and cancelled ones count in no total
 * across sales (E04-S11), so neither is shown.
 */

import type { DeletedSale } from './finance/sale-prep';
import { isSaleScope } from './finance-scope';
import { currentPoint } from './sale-list';
import { projectSale } from './project';
import { statusCountsAsClosed } from './sale-status';
import { saleTotals } from './totals';
import type { SaleEvent } from './types';

export interface SaleLine {
  readonly id: string;
  /** When the sale started; the first event's time for a log without a start. */
  readonly ts: number | null;
  /** The sale day picked at the start (E04-S19); null when none was picked. */
  readonly day: string | null;
  /** The buyer named at the start; '' when none (E04-V2 OS-2: "วันที่ · คนรับซื้อ"). */
  readonly buyer: string;
  readonly netG: number;
  readonly baskets: number;
  /** A pile is being counted right now ("กำลังชั่ง"), not just open. */
  readonly weighing: boolean;
  /** Where the sale was last weighing — the home opens it there (v2 sale flow). */
  readonly point: string | null;
}

export interface HomeSales {
  /** The newest sale not yet finished. */
  readonly open: SaleLine | null;
  /** The newest finished (completed or closed) sale. */
  readonly latest: SaleLine | null;
  /** Every sale not finished yet, newest first (E04-V2 OS-2); `open` is its first. */
  readonly openAll: readonly SaleLine[];
}

/** One sale as a home row, and whether it counts as closed; null when it is deleted or cancelled. */
export function saleLineOf(id: string, events: readonly SaleEvent[]): { line: SaleLine; closed: boolean } | null {
  const state = projectSale(events, id);
  if (state.deleted || state.saleStatus === 'cancelled') return null;
  const totals = saleTotals(events);
  return {
    line: {
      id,
      ts: state.startedTs ?? events[0]?.ts ?? null,
      day: state.day,
      buyer: state.parties?.buyer ?? '',
      netG: totals.netG,
      baskets: totals.baskets,
      weighing: state.piles.some((p) => p.status === 'counting'),
      point: currentPoint(events),
    },
    closed: statusCountsAsClosed(state),
  };
}

/**
 * E15-S02 PS-8 · the sales that were started and later deleted. `homeSales` leaves them out; the sale prep
 * still needs to know which of them used it.
 */
export function deletedSales(sales: readonly { id: string; events: readonly SaleEvent[] }[]): DeletedSale[] {
  return sales.flatMap(({ id, events }) => {
    if (!isSaleScope(id)) return [];
    const state = projectSale(events, id);
    const startTs = state.startedTs ?? events[0]?.ts;
    if (!state.deleted || startTs === undefined) return [];
    const deletedTs = Math.max(...events.filter((e) => e.kind === 'delete' && e.targetId === id).map((e) => e.ts));
    return [{ startTs, deletedTs }];
  });
}

export function homeSales(sales: readonly { id: string; events: readonly SaleEvent[] }[]): HomeSales {
  let open: SaleLine | null = null;
  let latest: SaleLine | null = null;
  const openAll: SaleLine[] = [];
  const newer = (a: SaleLine, b: SaleLine | null) => !b || (a.ts ?? 0) > (b.ts ?? 0);
  for (const { id, events } of sales) {
    // A reserved scope is not a sale, whatever the caller hands in (E01-S28).
    if (!isSaleScope(id)) continue;
    const one = saleLineOf(id, events);
    if (!one) continue;
    if (one.closed) {
      if (newer(one.line, latest)) latest = one.line;
    } else {
      openAll.push(one.line);
      if (newer(one.line, open)) open = one.line;
    }
  }
  // Newest first; the same order `open` picks by (a tie keeps the log order).
  openAll.sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
  return { open, latest, openAll };
}
