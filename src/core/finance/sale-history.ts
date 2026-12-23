/**
 * E05-S06 · the sale history: only sales that got to the page waiting to be closed, or were closed (owner
 * 2026-12-22 — a sale still being weighed is not listed), plus the cancelled and the deleted ones apart.
 * Money is worked out the way the payment page does it (`sale-unpaid.ts`).
 */

import { tapperOn, type MasterState } from '../master';
import { isPointSale } from '../point-settle';
import { saleListRows, type SaleListRow } from '../sale-list';
import { saleRollup } from '../sale-points';
import type { Settlement } from '../settle';
import { statusCountsAsClosed } from '../sale-status';
import { deletedIds } from '../soft-delete';
import { saleTotals, zoneTotals } from '../totals';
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

/** What one farm put into a sale (E13-S08 BD-5); money is null when the sale has none. */
export interface FarmPart {
  readonly netG: number;
  readonly baskets: number;
  readonly tappers: SaleListRow['tappers'];
  readonly unassignedG: number;
  readonly amountSatang: number | null;
  readonly ownerSatang: number | null;
}

export interface HistoryRow extends SaleListRow {
  readonly status: HistoryStatus;
  readonly reached: boolean;
  readonly priced: boolean;
  /** The sale's amount; null when it cannot be settled or two prices stand. */
  readonly amountSatang: number | null;
  /** The farm's part of it, from the same settlement, before rounding (E13-S08). */
  readonly ownerSatang: number | null;
  readonly farms: ReadonlyMap<string, FarmPart>;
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

type Sums = { netG: number; baskets: number; unassignedG: number; tappers: Map<string, number>; amount: number; owner: number };

/**
 * One sale split by farm. A point sale's farms are its points' farms; a tapper who weighed at more than one has
 * their money (rounded once per tapper) shared by weight, the last farm taking the remainder, so the farms add up
 * to the sale to the satang. An older pile sale's zones are the farms themselves.
 */
function farmParts(row: SaleListRow, events: readonly SaleEvent[], master: MasterState, settlement: Settlement | null): Map<string, FarmPart> {
  const sums = new Map<string, Sums>();
  const at = (farm: string) => {
    let s = sums.get(farm);
    if (!s) sums.set(farm, (s = { netG: 0, baskets: 0, unassignedG: 0, tappers: new Map(), amount: 0, owner: 0 }));
    return s;
  };
  if (isPointSale(events)) {
    const farmOf = new Map(master.points.map((p) => [p.id, p.propertyId]));
    for (const [pointId, totals] of saleRollup(events, master, row.day).byPoint) {
      const farm = farmOf.get(pointId);
      if (!farm) continue;
      const s = at(farm);
      s.netG += totals.netG;
      s.baskets += totals.baskets;
      const tapper = tapperOn(master, pointId, row.day);
      if (tapper) s.tappers.set(tapper, (s.tappers.get(tapper) ?? 0) + totals.netG);
      else s.unassignedG += totals.netG;
    }
    for (const z of settlement?.perZone ?? []) {
      const farms = [...sums.keys()].filter((f) => sums.get(f)!.tappers.has(z.personId!)).sort();
      const weight = farms.reduce((n, f) => n + sums.get(f)!.tappers.get(z.personId!)!, 0);
      let amount = z.grossSatang;
      let owner = z.ownerSatang;
      farms.forEach((f, i) => {
        const s = sums.get(f)!;
        const share = weight ? s.tappers.get(z.personId!)! / weight : 0;
        const a = i === farms.length - 1 ? amount : Math.floor(z.grossSatang * share);
        const o = i === farms.length - 1 ? owner : Math.floor(z.ownerSatang * share);
        s.amount += a;
        s.owner += o;
        amount -= a;
        owner -= o;
      });
    }
  } else {
    const known = new Set(master.properties.map((p) => p.id));
    for (const zone of row.state.zones) {
      if (!known.has(zone.id)) continue;
      const totals = zoneTotals(events, row.state, zone.id);
      if (!totals.baskets) continue;
      const s = at(zone.id);
      s.netG += totals.netG;
      s.baskets += totals.baskets;
      const money = settlement?.perZone.find((z) => z.zoneId === zone.id);
      s.amount += money?.grossSatang ?? 0;
      s.owner += money?.ownerSatang ?? 0;
    }
  }
  return new Map(
    [...sums].map(([farm, s]) => [
      farm,
      {
        netG: s.netG,
        baskets: s.baskets,
        // In the order the sale's own row lists them.
        tappers: row.tappers.filter((t) => s.tappers.has(t.id)).map((t) => ({ ...t, netG: s.tappers.get(t.id)! })),
        unassignedG: s.unassignedG,
        amountSatang: settlement ? s.amount : null,
        ownerSatang: settlement ? s.owner : null,
      },
    ]),
  );
}

/** The rows as one farm sees them: only sales with something of it, with its own weight and money. */
export function farmRows(rows: readonly HistoryRow[], farmId: string): HistoryRow[] {
  return rows.flatMap((r) => {
    const part = r.farms.get(farmId);
    return part ? [{ ...r, ...part }] : [];
  });
}

export interface MonthGroup {
  /** YYYY-MM of the sale days. */
  readonly month: string;
  readonly rows: readonly HistoryRow[];
  /**
   * The closed sales of the month; null when none is closed. The money is null when any of them has none, so a
   * total never leaves a sale out without saying so.
   */
  readonly sum: { readonly sales: number; readonly netG: number; readonly amountSatang: number | null; readonly ownerSatang: number | null } | null;
}

/** Rows already newest first, cut into months, with each month's line (E13-S08 BD-3). */
export function monthGroups(rows: readonly HistoryRow[]): MonthGroup[] {
  const months = new Map<string, HistoryRow[]>();
  for (const r of rows) {
    const month = r.day.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), r]);
  }
  return [...months].map(([month, list]) => {
    const closed = list.filter((r) => r.status === 'closed');
    const add = (of: (r: HistoryRow) => number | null) =>
      closed.reduce<number | null>((n, r) => {
        const v = of(r);
        return n === null || v === null ? null : n + v;
      }, 0);
    return {
      month,
      rows: list,
      sum: closed.length
        ? { sales: closed.length, netG: closed.reduce((n, r) => n + r.netG, 0), amountSatang: add((r) => r.amountSatang), ownerSatang: add((r) => r.ownerSatang) }
        : null,
    };
  });
}

export function saleHistory({ sales, master, fin, deviceId, counts, now }: HistoryInput): SaleHistory {
  const logs = new Map(sales.map((s) => [s.id, s.events]));
  const gone = new Set(sales.filter((s) => deletedIds(s.events).has(s.id)).map((s) => s.id));
  const stillCounts = counts ?? ((id: string) => !gone.has(id));
  const all = saleListRows(sales, master, { withDeleted: true }).map((listed): HistoryRow => {
    const events = logs.get(listed.id)!;
    // The list row weighs point baskets only; an older pile sale's are counted here, as its money counts them.
    const pileTotals = isPointSale(events) ? null : saleTotals(events);
    const r = pileTotals ? { ...listed, netG: pileTotals.netG, baskets: pileTotals.baskets } : listed;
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
      ownerSatang: settlement?.ownerSatang ?? null,
      farms: farmParts(r, events, master, settlement),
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

