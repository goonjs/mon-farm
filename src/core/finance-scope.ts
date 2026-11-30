/**
 * The finance scope and the app's minimum-version gate (E01-S28 round 1).
 *
 * Round 2 moves the finance log into the one `EventStore` under its own scope,
 * stored in place of a sale id the way `MASTER_SCOPE` is. A scope is not a
 * sale, so the sale lists and the home rows leave both out from round 1 on —
 * before any finance event is sent — so no build that hides them can see a
 * finance scope as an open sale (S28-AC12 ข).
 *
 * The group's minimum app release is an event in that scope, `kind: 'app_min'`
 * with `payload: { minApp }` (story schema section, Reviewer 20 N1): no new
 * envelope field, no new document, no rules change. The gate takes the
 * highest `minApp` in the store; with none there is no gate, so round 1 reads
 * nothing new and blocks nothing until round 2 writes the first one.
 */

import app from '../../app.json';
import { MASTER_SCOPE } from './master';
import type { SaleEvent } from './types';

/** The scope finance events are stored under (round 2), like `MASTER_SCOPE`. Not a sale. */
export const FINANCE_SCOPE = 'farm-finance';

/**
 * This build's version, `x.y.z` (S28-AC12 round 3): `expo.version` in `app.json`, which the version
 * script (E01-S30) keeps equal to `package.json`. It is the value `expo-constants` reports as
 * `expoConfig.version`, read here at build time so `core/` stays free of expo imports.
 */
export const APP_RELEASE: string = app.expo.version;

/** The kind of the group-minimum event (`AppMinEvent` in `types.ts`). */
export const APP_MIN_KIND = 'app_min';

/** False for the reserved scopes stored in place of a sale id. */
export function isSaleScope(id: string): boolean {
  return id !== MASTER_SCOPE && id !== FINANCE_SCOPE;
}

/** `x.y.z` as three numbers; null for anything else (no prefix, no suffix, no missing part). */
export function parseVersion(v: string): [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Negative, 0 or positive as `a` is below, equal to or above `b`; part by part as numbers (`0.10.0` > `0.9.0`). Both must parse. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a) ?? [0, 0, 0];
  const y = parseVersion(b) ?? [0, 0, 0];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/**
 * What a whole-number `minApp` (round 1 / PR 253) reads as: below every semver, so it never gates a
 * semver build and never counts as this build's minimum (S28-AC12 round 3).
 */
export const LEGACY_MIN = '0.0.0';

/**
 * The highest readable `minApp` among `app_min` events, as `x.y.z` text; null when there is none.
 * A whole number ≥ 1 reads as `LEGACY_MIN`; anything else unreadable is skipped.
 */
export function minAppOf(events: readonly SaleEvent[]): string | null {
  let min: string | null = null;
  for (const e of events) {
    const loose = e as unknown as { kind: string; payload?: unknown };
    if (loose.kind !== APP_MIN_KIND || typeof loose.payload !== 'object' || loose.payload === null) continue;
    const v = (loose.payload as { minApp?: unknown }).minApp;
    const text = typeof v === 'number' && Number.isInteger(v) && v >= 1 ? LEGACY_MIN : typeof v === 'string' && parseVersion(v) ? v : null;
    if (text !== null && (min === null || compareVersions(text, min) > 0)) min = text;
  }
  return min;
}

/**
 * True when the group's minimum is above this build (`release`, the app's own version): the money
 * screens ask for an update. A build whose own version does not parse counts as below any minimum.
 */
export function appBelowMin(events: readonly SaleEvent[], release: string = APP_RELEASE): boolean {
  const min = minAppOf(events);
  if (min === null) return false;
  return parseVersion(release) === null || compareVersions(release, min) < 0;
}

/**
 * True when the group has a minimum (a readable semver `minApp`), whatever its value: no build writes
 * another. The minimum is the version that first sent the group's money and rises only when the owner
 * agrees (S28-AC12, answers/s28-gate-bump ก; PR 269 B1). A round-1 whole number gates nothing and does
 * not count, so a semver one is still written over it.
 */
export function hasGroupMin(events: readonly SaleEvent[]): boolean {
  const min = minAppOf(events);
  return min !== null && min !== LEGACY_MIN;
}

/** True when the events hold a minimum at `release` or higher. */
export function minAtLeast(events: readonly SaleEvent[], release: string = APP_RELEASE): boolean {
  const min = minAppOf(events);
  return min !== null && min !== LEGACY_MIN && parseVersion(release) !== null && compareVersions(min, release) >= 0;
}
