import { afterEach, describe, expect, it } from 'vitest';

import { forgetOpenGroup, readOpenGroup, writeOpenGroup } from './open-group-preference';

function stubStorage() {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => m.set(k, v),
  };
}

// E02-S05 AC3 (owner 2026-12-06): the group opened for a user on this device is remembered, so a restart opens the same one.
describe('the group this device opens for a user', () => {
  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('is nothing until one is written, and per user', () => {
    stubStorage();
    expect(readOpenGroup('uid-1')).toBeNull();
    writeOpenGroup('uid-1', 'g-2');
    expect(readOpenGroup('uid-1')).toBe('g-2');
    expect(readOpenGroup('uid-2')).toBeNull();
  });

  it('can be forgotten, and reads null with no storage at all', () => {
    stubStorage();
    writeOpenGroup('uid-1', 'g-2');
    forgetOpenGroup('uid-1');
    expect(readOpenGroup('uid-1')).toBeNull();
    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(readOpenGroup('uid-1')).toBeNull();
  });
});
