/**
 * E04-S11 PC · ราคาขัดกัน (AC PC-1..5 agreed 2026-12-02).
 *
 * Every new price_set names the price it edits (`base`; null = no price yet),
 * and a choice between conflicting prices also names the others (`also`). A
 * price still standing — named by no later price_set — is a head. Two or more
 * heads with different values are a conflict: the sale has no price until one
 * is chosen (PC-3, no guessing). The same value twice is not a conflict.
 *
 * An old price_set (recorded before PC, no `base` field) supersedes every price
 * before it in log order, which is exactly the old last-wins rule, so an old
 * log never shows a false conflict (PC-4).
 *
 * Pure: `events` must already be in `compareEvents` order (projectSale's fold).
 */

import type { EventId, PriceHead, SaleEvent } from './types';

export interface PriceState {
  readonly price: { readonly satangPerKg: number; readonly indexRef: string } | null;
  readonly conflict: readonly PriceHead[] | null;
  readonly head: EventId | null;
  /** Every price still standing, in log order — several even when they agree (PR 357 B1). */
  readonly heads: readonly PriceHead[];
}

export function priceState(ordered: readonly SaleEvent[]): PriceState {
  const sets: PriceHead[] = [];
  const named = new Set<EventId>();
  // Index in `sets` of the last old-style price_set: everything before it is superseded.
  let lastLegacy = -1;
  for (const e of ordered) {
    if (e.kind !== 'sys' || e.payload.t !== 'price_set') continue;
    const p = e.payload;
    sets.push({ id: e.id, satangPerKg: p.satangPerKg, indexRef: p.indexRef, ts: e.ts, actor: e.actor });
    if (!('base' in p)) {
      lastLegacy = sets.length - 1;
      continue;
    }
    if (p.base) named.add(p.base);
    for (const id of p.also ?? []) named.add(id);
  }
  const heads = sets.filter((h, i) => i >= lastLegacy && !named.has(h.id));
  if (!heads.length) return { price: null, conflict: null, head: null, heads };
  if (new Set(heads.map((h) => h.satangPerKg)).size > 1) return { price: null, conflict: heads, head: null, heads };
  // One value: the last head in `compareEvents` order stands (deterministic, as the old fold was).
  const last = heads[heads.length - 1];
  return { price: { satangPerKg: last.satangPerKg, indexRef: last.indexRef }, conflict: null, head: last.id, heads };
}

type PricePayload = Extract<SaleEvent, { kind: 'sys' }>['payload'] & { t: 'price_set' };

/**
 * The price_set a device records now: `base` is the price it replaces (null
 * with none). With more than one standing — a conflict, or the same value set
 * on two phones — it names them all (`base` + `also`), so the new price
 * settles every one (PC-2, PR 357 B1).
 */
export function pricePayload(state: { readonly priceHeads: readonly EventId[] }, satangPerKg: number): PricePayload {
  const base = { t: 'price_set' as const, satangPerKg, indexRef: '' };
  const heads = state.priceHeads;
  if (!heads.length) return { ...base, base: null };
  // Every standing price is named, equal or not, so none is left standing beside the new one (PR 357 B1).
  if (heads.length > 1) return { ...base, base: heads[0], also: heads.slice(1) };
  return { ...base, base: heads[0] };
}
