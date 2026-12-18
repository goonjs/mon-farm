/**
 * The invite code as it is typed (E02-S03 INV-3, mockup e02-spec I4): six digits, put in with the app's own pad,
 * or pasted from LINE with spaces or dashes in it.
 */

import type { EntryKey } from './number-entry';

export const CODE_LENGTH = 6;

export const isCompleteCode = (code: string) => /^\d{6}$/.test(code);

/** A key of the pad: a digit is added (never past six), back takes the last off, clear empties; the rest does nothing. */
export function pressCodeKey(code: string, key: EntryKey): string {
  if (key === 'back') return code.slice(0, -1);
  if (key === 'clear') return '';
  if (/^[0-9]$/.test(key) && code.length < CODE_LENGTH) return code + key;
  return code;
}

/** What is left of pasted text: its digits, the first six. */
export const pasteCode = (text: string) => text.replace(/\D/g, '').slice(0, CODE_LENGTH);
