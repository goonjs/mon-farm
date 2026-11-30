/**
 * E01-S32: the account (sign-in, groups, pending group ops) on a browser where IndexedDB cannot be
 * opened is kept in localStorage, the way the event store is (E01-S28 AC14), so a reload keeps the
 * user in their group and no "not saved permanently" warning shows. Answers/s32-ac (2026-11-30).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { newGroup } from '../core/group';
import { userFromSignIn } from '../core/user';
import { markNotDurable } from './durability';
import { fakeStorage } from './fake-storage';
import { ACCOUNT_KEY, WebAccountStore } from './account.web';

vi.mock('./durability', () => ({ markNotDurable: vi.fn() }));

const somchai = userFromSignIn('uid-1', 'สมชาย', { provider: 'google', subject: 'g-1' });
const created = newGroup('g-local', 'สวนบ้านนา', somchai, 1_790_000_000_000);

const noIdb = () => {
  throw new Error('SecurityError');
};
/** A browser with no IndexedDB and this localStorage: every call is a new tab or a reload. */
const tab = (storage: Storage | undefined) => new WebAccountStore(noIdb, () => storage);

beforeEach(() => {
  vi.mocked(markNotDurable).mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('LS-1, LS-2, LS-3 · no IndexedDB, localStorage works', () => {
  it('sign-in, group and pending op survive a reload, under one key, with no warning', async () => {
    const storage = fakeStorage();
    await tab(storage).saveUser(somchai);
    await tab(storage).createGroup(created.membership, created.op);
    const reloaded = tab(storage);
    expect(await reloaded.user()).toEqual(somchai);
    expect(await reloaded.memberships()).toEqual([created.membership]);
    expect(await reloaded.pendingOps()).toEqual([created.op]);
    expect(Object.keys(JSON.parse(storage.getItem(ACCOUNT_KEY)!))).toEqual(expect.arrayContaining(['session', 'memberships', 'pendingOps']));
    expect(ACCOUNT_KEY).toBe('mon-farm:account');
    expect(markNotDurable).not.toHaveBeenCalled();
  });

  it('restored groups and a completed op are kept too', async () => {
    const storage = fakeStorage();
    await tab(storage).createGroup(created.membership, created.op);
    await tab(storage).completeOp(created.op);
    const other = newGroup('g-2', 'สวนสอง', somchai, 2);
    await tab(storage).saveMemberships([other.membership]);
    expect(await tab(storage).pendingOps()).toEqual([]);
    expect((await tab(storage).memberships()).map((m) => m.groupId).sort()).toEqual(['g-2', 'g-local']);
  });
});

describe('LS-4 · localStorage cannot be written either', () => {
  it('memory for this tab and the warning, as before', async () => {
    const storage = { ...fakeStorage(), setItem: () => { throw new Error('SecurityError'); } } as Storage;
    const s = tab(storage);
    await s.saveUser(somchai);
    await s.createGroup(created.membership, created.op);
    expect(await s.user()).toEqual(somchai);
    expect(await s.memberships()).toEqual([created.membership]);
    expect(markNotDurable).toHaveBeenCalled();
    expect(await tab(storage).user()).toBeNull();
  });

  it('no localStorage at all: memory and the warning', async () => {
    const s = tab(undefined);
    await s.saveUser(somchai);
    expect(await s.user()).toEqual(somchai);
    expect(markNotDurable).toHaveBeenCalled();
  });
});

describe('LS-5 · a write that fails later (storage full)', () => {
  it('sign-in still works in this tab until reload, with the warning; a group that cannot be kept is refused', async () => {
    const real = fakeStorage();
    let full = false;
    const storage = { ...real, setItem: (k: string, v: string) => { if (full && k === ACCOUNT_KEY) throw new Error('QuotaExceededError'); real.setItem(k, v); } } as Storage;
    const s = tab(storage);
    await s.memberships(); // opened while there was room
    full = true;
    await s.saveUser(somchai);
    expect(await s.user()).toEqual(somchai);
    expect(markNotDurable).toHaveBeenCalled();
    await expect(s.createGroup(created.membership, created.op)).rejects.toThrow();
    await expect(s.saveMemberships([created.membership])).rejects.toThrow();
    expect(await s.memberships()).toEqual([]);
  });
});

describe('LS-6 · two tabs, one storage', () => {
  it('each write reads the latest first: a stale tab signing in keeps the other tab\'s new group', async () => {
    const storage = fakeStorage();
    const a = tab(storage);
    const b = tab(storage);
    await a.user();
    await b.createGroup(created.membership, created.op);
    await a.saveUser(somchai);
    expect(await tab(storage).memberships()).toEqual([created.membership]);
    expect(await tab(storage).user()).toEqual(somchai);
  });

  it('a group already kept is refused, not written over, and neither half is added', async () => {
    const storage = fakeStorage();
    await tab(storage).createGroup(created.membership, created.op);
    const again = newGroup('g-local', 'ชื่อใหม่', somchai, 2);
    await expect(tab(storage).createGroup(again.membership, again.op)).rejects.toThrow();
    expect(await tab(storage).memberships()).toEqual([created.membership]);
    expect(await tab(storage).pendingOps()).toEqual([created.op]);
  });
});

describe('LS-7 · an unreadable account', () => {
  it('is not "never signed in": the read throws, and nothing is written over it', async () => {
    const storage = fakeStorage();
    storage.setItem(ACCOUNT_KEY, '{not json');
    const s = tab(storage);
    await expect(s.user()).rejects.toThrow();
    await expect(s.memberships()).rejects.toThrow();
    await expect(s.createGroup(created.membership, created.op)).rejects.toThrow();
    expect(storage.getItem(ACCOUNT_KEY)).toBe('{not json');
  });
});

describe('LS-8 · IndexedDB first', () => {
  it('when IndexedDB opens, localStorage is not used', async () => {
    const { IDBFactory } = await import('fake-indexeddb');
    const factory = new IDBFactory();
    const storage = fakeStorage();
    await new WebAccountStore(() => factory, () => storage).saveUser(somchai);
    expect(storage.getItem(ACCOUNT_KEY)).toBeNull();
    expect(await new WebAccountStore(() => factory, () => storage).user()).toEqual(somchai);
  });
});
