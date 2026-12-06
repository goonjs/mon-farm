import { act, fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { AccountGate } from './account-gate';
import { userFromSignIn } from '../../core/user';
import { MemoryAccountStore } from '../../store/account-memory';
import type { SyncRemote } from '../../sync/client';
import { sessionGroupId, sessionUserId, setSessionGroup, setSessionUser } from '../../store/session';
import { wrap } from '../../test/render';

/**
 * E02-S05: a returning member on a new device must find their farm and never
 * be offered a second group. The server is asked before create-group shows.
 */

const mockStartSync = jest.fn(() => ({ engine: { subscribe: jest.fn() }, stop: jest.fn() }));
jest.mock('../../sync/runtime', () => ({ startSync: (...args: unknown[]) => (mockStartSync as (...a: unknown[]) => unknown)(...args) }));

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: unknown }) => children,
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));

const somchai = userFromSignIn('uid-1', 'สมชาย', { provider: 'google', subject: 'g-1' });
const home = <Text testID="app-inside">inside</Text>;

type Ref = { groupId: string; name: string; role: 'owner' | 'member'; sales?: number };
type Lookup = (userId: string) => Promise<{ myGroups: () => Promise<Ref[]> } | null>;
const groupsOf =
  (...groups: Ref[]): Lookup =>
  async () => ({ myGroups: async () => groups });
const farm: Ref = { groupId: 'g-farm', name: 'สวนสมชาย', role: 'owner' };

beforeEach(() => {
  setSessionUser(null);
  setSessionGroup(null);
  mockStartSync.mockClear();
});

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
  await flush();
};

async function render(accounts: MemoryAccountStore, lookup: Lookup, connect: jest.Mock = jest.fn(async () => null)) {
  wrap(
    <AccountGate accounts={accounts} google={{ signIn: async () => somchai }} lookup={lookup} connect={connect}>
      {home}
    </AccountGate>,
  );
  for (let i = 0; i < 4; i++) await flush();
}

async function signedInAccounts() {
  const accounts = new MemoryAccountStore();
  await accounts.saveUser(somchai);
  return accounts;
}

it('AC1/AC2: after sign-in it asks the server for this user, keeps the group on the device and goes in with no create screen', async () => {
  const asked: string[] = [];
  let answer: (g: Ref[]) => void = () => undefined;
  const lookup: Lookup = async (userId) => {
    asked.push(userId);
    return { myGroups: () => new Promise((resolve) => (answer = resolve)) };
  };
  const accounts = new MemoryAccountStore();
  await render(accounts, lookup);
  await press('signin-google');
  expect(asked).toEqual(['uid-1']);
  expect(screen.getByTestId('group-check')).toBeTruthy();
  expect(screen.getByText('กำลังดึงรายการกลุ่มฟาร์มของคุณ…')).toBeTruthy();
  expect(screen.queryByTestId('group-start')).toBeNull();
  expect(screen.queryByTestId('app-inside')).toBeNull();

  await act(async () => answer([farm]));
  await flush();
  expect(screen.getByTestId('app-inside')).toBeTruthy();
  expect(screen.queryByTestId('group-start')).toBeNull();
  expect(await accounts.memberships()).toEqual([{ groupId: 'g-farm', userId: 'uid-1', name: 'สวนสมชาย', role: 'owner' }]);
  expect(await accounts.pendingOps()).toEqual([]);
  expect(sessionGroupId()).toBe('g-farm');
  expect(sessionUserId()).toBe('uid-1');
});

it('AC8: the restored group starts sync for it, so its events are pulled', async () => {
  const connect = jest.fn(async () => ({}) as SyncRemote);
  await render(await signedInAccounts(), groupsOf(farm), connect);
  expect(connect).toHaveBeenCalledWith('uid-1', 'g-farm');
  expect(mockStartSync).toHaveBeenCalledWith(expect.objectContaining({ scope: { userId: 'uid-1', groupId: 'g-farm' } }));
});

// AC3 as changed by the owner 2026-12-06: "I checked and confirmed I used the same account but don't see the sync data.
// I think now there is a conflict of data. If you need to fix, use one that has the most sales."
it('AC3: several groups are all kept and the one with the most sales opens, not the oldest', async () => {
  const accounts = await signedInAccounts();
  await render(accounts, groupsOf({ ...farm, sales: 0 }, { groupId: 'g-second', name: 'สวนสอง', role: 'owner', sales: 9 }));
  expect(screen.getByTestId('app-inside')).toBeTruthy();
  expect(sessionGroupId()).toBe('g-second');
  expect((await accounts.memberships()).map((m) => m.groupId)).toEqual(['g-farm', 'g-second']);
});

it('AC3: on a tie the newest group opens', async () => {
  await render(await signedInAccounts(), groupsOf({ ...farm, sales: 2 }, { groupId: 'g-second', name: 'สวนสอง', role: 'owner', sales: 2 }));
  expect(sessionGroupId()).toBe('g-second');
});

it('AC3: the choice is remembered on the device, so the next start (no server asked) opens the same group', async () => {
  // The device's own settings live in localStorage on web: give this test one, and put back what was there.
  const kv = new Map<string, string>();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kv.get(k) ?? null, setItem: (k: string, v: string) => void kv.set(k, v) } });
  const accounts = await signedInAccounts();
  await render(accounts, groupsOf({ ...farm, sales: 0 }, { groupId: 'g-second', name: 'สวนสอง', role: 'owner', sales: 9 }));
  expect(sessionGroupId()).toBe('g-second');
  screen.unmount();
  setSessionGroup(null);
  const lookup = jest.fn(groupsOf());
  await render(accounts, lookup);
  expect(lookup).not.toHaveBeenCalled();
  expect(sessionGroupId()).toBe('g-second');
  if (before) Object.defineProperty(globalThis, 'localStorage', before);
  else delete (globalThis as { localStorage?: unknown }).localStorage;
});

it('AC4: the server answered with no groups: create-group, as before', async () => {
  await render(await signedInAccounts(), groupsOf());
  expect(screen.getByTestId('group-start')).toBeTruthy();
  expect(screen.queryByTestId('group-check-failed')).toBeNull();
});

it('AC5: when the server cannot be asked it says so with a retry and offers no create-group', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  let fail = true;
  const lookup: Lookup = async () => ({
    myGroups: async () => {
      if (fail) throw new Error('offline');
      return [farm];
    },
  });
  const accounts = await signedInAccounts();
  await render(accounts, lookup);
  expect(screen.getByTestId('group-check-failed')).toBeTruthy();
  expect(screen.getByText('ดึงรายการกลุ่มไม่สำเร็จ — ต่อเน็ตแล้วลองอีกครั้ง')).toBeTruthy();
  expect(screen.queryByTestId('group-start')).toBeNull();
  expect(screen.queryByTestId('group-create')).toBeNull();
  expect(screen.queryByTestId('app-inside')).toBeNull();
  expect(await accounts.memberships()).toEqual([]);

  fail = false;
  await press('group-check-retry');
  expect(screen.getByTestId('app-inside')).toBeTruthy();
  expect(sessionGroupId()).toBe('g-farm');
});

it('AC5: a lookup that cannot even connect is the same failed state', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await render(await signedInAccounts(), async () => Promise.reject(new Error('no sdk')));
  expect(screen.getByTestId('group-check-failed')).toBeTruthy();
  expect(screen.queryByTestId('group-start')).toBeNull();
});

it('AC5: a lookup that never answers gives up after 10 s, and a late answer does not enter the app', async () => {
  jest.useFakeTimers();
  try {
    let answer: (g: Ref[]) => void = () => undefined;
    const lookup: Lookup = async () => ({ myGroups: () => new Promise((resolve) => (answer = resolve)) });
    const accounts = await signedInAccounts();
    await render(accounts, lookup);
    expect(screen.getByTestId('group-check')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(9_999);
    });
    expect(screen.getByTestId('group-check')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.getByTestId('group-check-failed')).toBeTruthy();
    await act(async () => answer([farm]));
    expect(screen.getByTestId('group-check-failed')).toBeTruthy();
    expect(await accounts.memberships()).toEqual([]);
  } finally {
    jest.useRealTimers();
  }
});

it('AC6: opening the app again with a user and no group repeats the check instead of offering create', async () => {
  const lookup = jest.fn(groupsOf(farm));
  await render(await signedInAccounts(), lookup);
  expect(lookup).toHaveBeenCalledWith('uid-1');
  expect(screen.getByTestId('app-inside')).toBeTruthy();
});

it('AC7: a device that already has the group goes straight in and never asks the network', async () => {
  const accounts = await signedInAccounts();
  await accounts.saveMemberships([{ groupId: 'g-farm', userId: 'uid-1', name: 'สวนสมชาย', role: 'owner' }]);
  const lookup = jest.fn(groupsOf());
  await render(accounts, lookup);
  expect(screen.getByTestId('app-inside')).toBeTruthy();
  expect(lookup).not.toHaveBeenCalled();
});

it("AC7: another account's group on the device does not stop the check", async () => {
  const accounts = await signedInAccounts();
  await accounts.saveMemberships([{ groupId: 'g-other', userId: 'uid-2', name: 'สวนคนอื่น', role: 'owner' }]);
  const lookup = jest.fn(groupsOf(farm));
  await render(accounts, lookup);
  expect(lookup).toHaveBeenCalled();
  expect(sessionGroupId()).toBe('g-farm');
});

it('a build with no backend (nothing to ask) stays local: create-group as before', async () => {
  await render(await signedInAccounts(), async () => null);
  expect(screen.getByTestId('group-start')).toBeTruthy();
});

it('when the device cannot keep what the server said, it does not enter and does not offer create: retry', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const accounts = await signedInAccounts();
  accounts.saveMemberships = async () => {
    throw new Error('quota');
  };
  await render(accounts, groupsOf(farm));
  expect(screen.getByTestId('group-check-failed')).toBeTruthy();
  expect(screen.queryByTestId('group-start')).toBeNull();
  expect(screen.queryByTestId('app-inside')).toBeNull();
});

it("keeps the role the server holds for the user, not a fixed one (a member who joined by invite)", async () => {
  const accounts = await signedInAccounts();
  await render(accounts, groupsOf({ ...farm, role: 'member' }));
  expect(await accounts.memberships()).toEqual([{ groupId: 'g-farm', userId: 'uid-1', name: 'สวนสมชาย', role: 'member' }]);
  expect(screen.getByTestId('app-inside')).toBeTruthy();
});

it('a lost Firebase session cannot be retried forever: the failed state offers signing in again, which then finds the farm', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  let signedInAgain = false;
  const lookup: Lookup = async () => ({
    myGroups: async () => {
      if (!signedInAgain) throw new Error('unauthenticated');
      return [farm];
    },
  });
  const signIn = jest.fn(async () => {
    signedInAgain = true;
    return somchai;
  });
  const accounts = await signedInAccounts();
  wrap(
    <AccountGate accounts={accounts} google={{ signIn }} lookup={lookup} connect={jest.fn(async () => null)}>
      {home}
    </AccountGate>,
  );
  for (let i = 0; i < 4; i++) await flush();
  await press('group-check-retry');
  expect(screen.getByTestId('group-check-failed')).toBeTruthy();
  expect(screen.queryByTestId('group-start')).toBeNull();

  await press('group-check-signin');
  expect(signIn).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('app-inside')).toBeTruthy();
  expect(sessionGroupId()).toBe('g-farm');
});

it('signing in again that is cancelled stays on the failed state, with no create-group', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const accounts = await signedInAccounts();
  wrap(
    <AccountGate
      accounts={accounts}
      google={{ signIn: async () => Promise.reject(new Error('cancelled')) }}
      lookup={async () => Promise.reject(new Error('unauthenticated'))}
      connect={jest.fn(async () => null)}
    >
      {home}
    </AccountGate>,
  );
  for (let i = 0; i < 4; i++) await flush();
  await press('group-check-signin');
  expect(screen.getByTestId('group-check-failed')).toBeTruthy();
  expect(screen.queryByTestId('group-start')).toBeNull();
});

describe('ดูวิธีใช้ไหม (E01-S29 TU-8)', () => {
  const stored = new Map<string, string>();
  beforeAll(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
    });
  });
  beforeEach(() => stored.clear());

  it('a member who finds their group from the server on a new device is asked once', async () => {
    await render(await signedInAccounts(), groupsOf(farm));
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(stored.get('mon-farm:help-ask')).toBe('ask');
  });

  it('a server answer of no groups marks nothing (create-group is still ahead)', async () => {
    await render(await signedInAccounts(), groupsOf());
    expect(screen.getByTestId('group-start')).toBeTruthy();
    expect(stored.has('mon-farm:help-ask')).toBe(false);
  });
});
