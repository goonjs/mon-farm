/**
 * Whether the home asks "ดูวิธีใช้ไหม" (E01-S29 TU-8, TU-12; T-Q2 ข, T-Q6 ก, T-Q7 ข).
 *
 * Kept in "เครื่องนี้" (`device-settings`, E01-S19): never an event, never synced, so a new phone or a
 * new browser asks once more, and clearing a site's data on the web asks again. One key, three states:
 *
 * - nothing stored: a device that was already in use when this update arrived — not asked (T-Q7 ข);
 * - `ask`: the account gate has just entered the first farm group on this device;
 * - `view` / `skip`: answered; never asked again on this device, whatever group is entered later.
 *
 * Never throws: a broken store asks nothing.
 */

import { deviceSettings } from './device-settings';

export interface HelpAskStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export const HELP_ASK_KEY = 'mon-farm:help-ask';
export const defaultHelpAskStore: HelpAskStore = deviceSettings;

const read = (store: HelpAskStore): string | null => {
  try {
    return store.get(HELP_ASK_KEY);
  } catch {
    return null;
  }
};
const write = (store: HelpAskStore, value: string): void => {
  try {
    store.set(HELP_ASK_KEY, value);
  } catch {
    /* a device that cannot keep it just is not asked */
  }
};

/** The gate entered the first farm group on this device: ask once, unless this device was ever asked. */
export function markJoinedOnDevice(store: HelpAskStore = defaultHelpAskStore): void {
  if (read(store) === null) write(store, 'ask');
}

export function shouldAskHelp(store: HelpAskStore = defaultHelpAskStore): boolean {
  return read(store) === 'ask';
}

/** ดู or ไม่ดู: either way, this device is not asked again. */
export function answerHelpAsk(answer: 'view' | 'skip', store: HelpAskStore = defaultHelpAskStore): void {
  write(store, answer);
}
