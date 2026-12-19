/**
 * The close-out draft, kept across a page reload (owner 2026-12-18: "อย่าให้รีเซต").
 * The draft is still not an event (CO-3): this is only a per-device copy of what the owner
 * has chosen on the summary, so a refresh, a reopened app or a new deploy does not lose it.
 *
 * One key per group and sale, in the device settings (`src/store/device-settings`: localStorage on
 * web, the expo-sqlite key-value store on Android and iOS — DS-1 allows no direct localStorage).
 * It never throws, and every call here is wrapped as well: a missing or full or blocked store
 * never breaks the screen — the draft just stays in memory as before.
 * What was written is checked on the way in; anything odd is ignored, not trusted.
 * The staleness guards in `use-closeout.ts` still drop a check or an amount whose figures moved.
 */

import type { DeviceSettings } from '../../../store/device-settings';
import type { CloseoutDraft } from './use-closeout';

import { deviceSettings } from '../../../store/device-settings';

/** The two calls of the device settings; tests pass their own. */
export type DraftStorage = Pick<DeviceSettings, 'get' | 'set'>;

const defaultStorage = (): DraftStorage => deviceSettings;

export const draftKey = (groupId: string, saleId: string) => `mon-farm:closeout-draft:v1:${groupId}:${saleId}`;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Whether `v` has the shape of a `CloseoutDraft` (what this version wrote). */
export function isDraft(v: unknown): v is CloseoutDraft {
  if (!isObject(v)) return false;
  return (
    isObject(v.workers) &&
    (v.rounding === null || typeof v.rounding === 'string') &&
    strings(v.debtChecked) &&
    typeof v.debtAnswered === 'boolean' &&
    strings(v.owedChecked) &&
    typeof v.owedAnswered === 'boolean' &&
    isObject(v.owedChoice) &&
    (v.seen === undefined || isObject(v.seen))
  );
}

export function readDraft(key: string, storage: DraftStorage | null = defaultStorage()): CloseoutDraft | null {
  try {
    const raw = storage?.get(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeDraft(key: string, draft: CloseoutDraft, storage: DraftStorage | null = defaultStorage()): void {
  try {
    storage?.set(key, JSON.stringify(draft));
  } catch {
    // full, blocked or private mode: the draft stays in memory
  }
}

export function removeDraft(key: string, storage: DraftStorage | null = defaultStorage()): void {
  try {
    // The device settings have no delete: an empty value reads as "nothing saved".
    storage?.set(key, '');
  } catch {
    // nothing to do
  }
}
