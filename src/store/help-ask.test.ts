import { describe, expect, it } from 'vitest';

import { HELP_ASK_KEY, answerHelpAsk, markJoinedOnDevice, shouldAskHelp, type HelpAskStore } from './help-ask';

/**
 * E01-S29 TU-8, TU-12: whether the home asks "ดูวิธีใช้ไหม" — once, after the first time a farm group is
 * entered on this device, remembered in "เครื่องนี้" (never synced).
 */
const fake = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  const store: HelpAskStore = { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
  return { store, m };
};

describe('ดูวิธีใช้ไหม (E01-S29)', () => {
  it('a device already in use when the update arrives is never asked (T-Q7 ข)', () => {
    const { store } = fake();
    expect(shouldAskHelp(store)).toBe(false);
  });

  it('the first group entered on the device asks once; either answer ends it for good', () => {
    for (const answer of ['view', 'skip'] as const) {
      const { store } = fake();
      markJoinedOnDevice(store);
      expect(shouldAskHelp(store)).toBe(true);
      answerHelpAsk(answer, store);
      expect(shouldAskHelp(store)).toBe(false);
      // Entering a group again on the same device (a second group, E02-S04) does not ask again.
      markJoinedOnDevice(store);
      expect(shouldAskHelp(store)).toBe(false);
    }
  });

  it('kept under one device key; a value it does not know reads as "do not ask"', () => {
    const { store, m } = fake();
    markJoinedOnDevice(store);
    expect([...m.keys()]).toEqual([HELP_ASK_KEY]);
    expect(shouldAskHelp(fake({ [HELP_ASK_KEY]: 'garbage' }).store)).toBe(false);
  });

  it('a store that throws never takes the app down, and asks nothing', () => {
    const broken: HelpAskStore = {
      get: () => {
        throw new Error('no storage');
      },
      set: () => {
        throw new Error('no storage');
      },
    };
    expect(() => markJoinedOnDevice(broken)).not.toThrow();
    expect(() => answerHelpAsk('skip', broken)).not.toThrow();
    expect(shouldAskHelp(broken)).toBe(false);
  });
});

describe('the real store is "เครื่องนี้" (E01-S19), never the event log', () => {
  it('defaults to deviceSettings', async () => {
    const { deviceSettings } = await import('./device-settings');
    const { defaultHelpAskStore } = await import('./help-ask');
    expect(defaultHelpAskStore).toBe(deviceSettings);
  });
});
