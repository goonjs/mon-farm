/**
 * The close-out draft, kept across a page reload (owner 2026-12-18: "อย่าให้รีเซต").
 * The draft is still not an event (CO-3): this is only a per-device copy of what the owner
 * has chosen on the summary, so a refresh, a reopened app or a new deploy does not lose it.
 *
 * localStorage, one key per group and sale. Every call is wrapped: a missing or full or
 * blocked storage never breaks the screen — the draft just stays in memory as before.
 * What was written is checked on the way in; anything odd is ignored, not trusted.
 * The staleness guards in `use-closeout.ts` still drop a check or an amount whose figures moved.
 */

import type { CloseoutDraft } from './use-closeout';

export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStorage = (): DraftStorage | null => {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
};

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
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeDraft(key: string, draft: CloseoutDraft, storage: DraftStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(key, JSON.stringify(draft));
  } catch {
    // full, blocked or private mode: the draft stays in memory
  }
}

export function removeDraft(key: string, storage: DraftStorage | null = defaultStorage()): void {
  try {
    storage?.removeItem(key);
  } catch {
    // nothing to do
  }
}
