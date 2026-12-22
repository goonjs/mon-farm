/**
 * E05-S06 · the sale history: only sales that got to the page waiting to be closed, or were closed (owner
 * 2026-12-22 — a sale still being weighed is not listed), plus the cancelled and the deleted ones apart.
 * Money is worked out the way the payment page does it (`sale-unpaid.ts`).
 */

import type { MasterState } from '../master';
import { saleListRows, type SaleListRow } from '../sale-list';
import { statusCountsAsClosed } from '../sale-status';
import { deletedIds } from '../soft-delete';
import type { SaleEvent, SaleState } from '../types';
import { buyerCheck, saleFigures } from './buyer-check';
import { OWNER_PAYEE, paymentStatus, salePaymentConflicts, type PaymentStatus } from './payments';
import { salePiles, settlementOf } from './sale-unpaid';
import type { FinanceEvent, FinancePayload } from './types';

export const atPaymentTarget = (saleId: string) => `sale-at-payment-${saleId}`;

export const atPaymentPayload = (saleId: string): FinancePayload => ({ t: 'sale_at_payment', saleId });

/** Closed, confirmed on the summary, or — for sales from before that record — ticked, rounded or with a debt line. */
export function reachedPayment(state: SaleState, fin: readonly FinanceEvent[]): boolean {
  if (statusCountsAsClosed(state)) return true;
  return fin.some(({ payload: p }) => {
    if (p.t === 'sale_at_payment' || p.t === 'sale_rounding_set' || p.t === 'payment_mark_set') return p.saleId === state.id;
    return p.t === 'debt_payment_recorded' && p.fields.saleId === state.id;
  });
}

export type HistoryStatus = 'waiting' | 'closed' | 'cancelled';

export interface HistoryRow extends SaleListRow {
  readonly status: HistoryStatus;
  readonly reached: boolean;
  readonly priced: boolean;
  /** The sale's amount; null when it cannot be settled or two prices stand. */
  readonly amountSatang: number | null;
  /** Piles of money ticked, of those with money; null when there is none. */
  readonly paid: { readonly done: number; readonly total: number } | null;
  /** The buyer's figures were checked and still agree. */
  readonly matched: boolean;
  readonly conflict: boolean;
  /** When it was deleted; null for a sale that is not. */
  readonly deletedTs: number | null;
}

export interface SaleHistory {
  readonly rows: readonly HistoryRow[];
  readonly cancelled: readonly HistoryRow[];
  readonly deleted: readonly HistoryRow[];
}

/** Paid at today's amount: a tick made at another amount waits for the recheck the payment page asks for. */
export const settled = (s: PaymentStatus) => s.done && !s.recheck;

/** Conflicting ticks the payment page can still settle: a payee with a row there (the owner's always has one). */
export const rowConflicts = (fin: readonly FinanceEvent[], saleId: string, piles: readonly { id: string }[]) =>
  salePaymentConflicts(fin, saleId).filter((payee) => payee === OWNER_PAYEE || piles.some((p) => p.id === payee));

export interface HistoryInput {
  readonly sales: readonly { id: string; events: readonly SaleEvent[] }[];
  readonly master: MasterState;
  readonly fin: readonly FinanceEvent[];
  readonly deviceId: string;
  /** Whether a sale still counts for the debts; defaults to "not deleted". */
  readonly counts?: (saleId: string) => boolean;
  readonly now?: number;
}

export function saleHistory({ sales, master, fin, deviceId, counts, now }: HistoryInput): SaleHistory {
  const logs = new Map(sales.map((s) => [s.id, s.events]));
  const gone = new Set(sales.filter((s) => deletedIds(s.events).has(s.id)).map((s) => s.id));
  const stillCounts = counts ?? ((id: string) => !gone.has(id));
  const all = saleListRows(sales, master, { withDeleted: true }).map((r): HistoryRow => {
    const events = logs.get(r.id)!;
    const { state } = r;
    const input = { events, state, fin, master, deviceId, counts: stillCounts, now };
    const settlement = state.priceConflict ? null : settlementOf(input);
    const piles = settlement ? (salePiles(input) ?? []) : [];
    const deletedTs = state.deleted ? Math.max(0, ...events.filter((e) => e.kind === 'delete' && e.targetId === r.id).map((e) => e.ts)) : null;
    return {
      ...r,
      status: state.saleStatus === 'cancelled' ? 'cancelled' : r.closed ? 'closed' : 'waiting',
      reached: reachedPayment(state, fin),
      priced: state.price !== null,
      amountSatang: settlement?.grossSatang ?? null,
      paid: piles.length ? { done: piles.filter((p) => settled(paymentStatus(fin, r.id, p.id, p.satang))).length, total: piles.length } : null,
      matched: !!settlement && ['weight', 'total'].includes(buyerCheck(fin, r.id, saleFigures(settlement)).status),
      conflict: !!state.priceConflict || (!!settlement && rowConflicts(fin, r.id, piles).length > 0),
      deletedTs,
    };
  });
  const live = all.filter((r) => r.deletedTs === null);
  return {
    rows: live.filter((r) => r.status !== 'cancelled' && r.reached),
    cancelled: live.filter((r) => r.status === 'cancelled'),
    deleted: all.filter((r) => r.deletedTs !== null),
  };
}

