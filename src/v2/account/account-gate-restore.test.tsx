import { act, fireEvent, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { AccountGate, useGroupSession } from './account-gate';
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
function Probe() {
  const g = useGroupSession();
  return (
    <>
      <Text testID="app-inside">inside</Text>
      <Text testID="probe-name">{g.groupName ?? ''}</Text>
      <Text testID="probe-count">{String(g.groupCount)}</Text>
      <Text testID="probe-email">{g.email ?? ''}</Text>
      <Pressable testID="probe-switch" onPress={g.switchGroup}>
        <Text>switch</Text>
      </Pressable>
    </>
  );
}
const home = <Probe />;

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

async function render(accounts: MemoryAccountStore, lookup: Lookup, connect: jest.Mock = jest.fn(async () => null), signedInEmail: () => Promise<string | null> = async () => null, joinWithCode?: (code: string) => Promise<{ groupId: string }>) {
  wrap(
    <AccountGate accounts={accounts} google={{ signIn: async () => somchai }} lookup={lookup} connect={connect} signedInEmail={signedInEmail} joinWithCode={joinWithCode}>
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

// E02-S04 PSL-1 (ACC-3): with two or more groups the app asks which, every time it opens. The group used last is on
// top; with none used yet (a new device) the one the server counted the most sales in, as the owner asked
// 2026-12-06: "I checked and confirmed I used the same account but don't see the sync data. I think now there is a
// conflict of data. If you need to fix, use one that has the most sales."
const second: Ref = { groupId: 'g-second', name: 'สวนสอง', role: 'owner' };
const rows = () => screen.getAllByTestId(/^group-pick-g-/).map((n) => n.props.testID);
/** The device's own settings live in localStorage on web: give a test one, and put back what was there. */
function withStorage() {
  const kv = new Map<string, string>();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kv.get(k) ?? null, setItem: (k: string, v: string) => void kv.set(k, v) } });
  return () => (before ? Object.defineProperty(globalThis, 'localStorage', before) : delete (globalThis as { localStorage?: unknown }).localStorage);
}

it('PSL-1: several groups found on a new device → all are stored and the picker asks; the one with most sales is on top; nothing opens by itself', async () => {
  const restore = withStorage();
  const accounts = await signedInAccounts();
  await render(accounts, groupsOf({ ...farm, sales: 9 }, { ...second, sales: 0 }));
  expect(screen.getByTestId('group-pick')).toBeTruthy();
  expect(screen.queryByTestId('app-inside')).toBeNull();
  expect(rows()).toEqual(['group-pick-g-farm', 'group-pick-g-second']);
  expect((await accounts.memberships()).map((m) => m.groupId)).toEqual(['g-farm', 'g-second']);
  restore();
});

it('PSL-1: on a tie the newest is on top', async () => {
  const restore = withStorage();
  await render(await signedInAccounts(), groupsOf({ ...farm, sales: 2 }, { ...second, sales: 2 }));
  expect(rows()).toEqual(['group-pick-g-second', 'group-pick-g-farm']);
  restore();
});

it('PSL-1: tapping a group opens it (session, sync) and remembers it as the last used', async () => {
  const restore = withStorage();
  const connect = jest.fn(async () => ({}) as SyncRemote);
  const accounts = await signedInAccounts();
  await render(accounts, groupsOf({ ...farm, sales: 9 }, { ...second, sales: 0 }), connect);
  await press('group-pick-g-second');
  expect(screen.getByTestId('app-inside')).toBeTruthy();
  expect(sessionGroupId()).toBe('g-second');
  expect(connect).toHaveBeenCalledWith('uid-1', 'g-second');
  // The next start (the device now holds both groups, no server asked): asks again, the last used on top.
  screen.unmount();
  setSessionGroup(null);
  const lookup = jest.fn(groupsOf());
  await render(accounts, lookup);
  expect(lookup).not.toHaveBeenCalled();
  expect(rows()).toEqual(['group-pick-g-second', 'group-pick-g-farm']);
  expect(screen.getByTestId('group-pick-g-second')).toHaveTextContent(/ใช้ล่าสุด/);
  restore();
});

it('PSL-1: a device that already holds several groups and has no remembered choice asks too, newest first (no silent oldest)', async () => {
  const restore = withStorage();
  const accounts = await signedInAccounts();
  await accounts.saveMemberships([
    { groupId: 'g-farm', userId: 'uid-1', name: 'สวนสมชาย', role: 'owner' },
    { groupId: 'g-second', userId: 'uid-1', name: 'สวนสอง', role: 'owner' },
  ]);
  await render(accounts, groupsOf());
  expect(screen.getByTestId('group-pick')).toBeTruthy();
  expect(rows()).toEqual(['group-pick-g-second', 'group-pick-g-farm']);
  restore();
});

it('PSL-1: each group shows what still waits to be sent from this device; none shows nothing', async () => {
  const restore = withStorage();
  const accounts = await signedInAccounts();
  await render(accounts, groupsOf({ ...farm, sales: 1 }, { ...second, sales: 0 }));
  expect(screen.getByTestId('group-pick-g-farm')).not.toHaveTextContent(/รอส่ง/);
  restore();
});

it('PSL-2: the open group can be switched: back to the picker, sync of the old group stops, the other group opens', async () => {
  const restore = withStorage();
  const stop = jest.fn();
  mockStartSync.mockImplementation(() => ({ engine: { subscribe: jest.fn() }, stop }));
  const connect = jest.fn(async () => ({}) as SyncRemote);
  await render(await signedInAccounts(), groupsOf({ ...farm, sales: 9 }, { ...second, sales: 0 }), connect);
  await press('group-pick-g-farm');
  expect(sessionGroupId()).toBe('g-farm');
  expect(screen.getByTestId('probe-name')).toHaveTextContent('สวนสมชาย');
  expect(screen.getByTestId('probe-count')).toHaveTextContent('2');
  await press('probe-switch');
  expect(screen.getByTestId('group-pick')).toBeTruthy();
  expect(screen.queryByTestId('app-inside')).toBeNull();
  expect(stop).toHaveBeenCalled();
  await press('group-pick-g-second');
  expect(sessionGroupId()).toBe('g-second');
  expect(screen.getByTestId('probe-name')).toHaveTextContent('สวนสอง');
  restore();
});

it('one group: no picker, and nothing to switch (count 1)', async () => {
  await render(await signedInAccounts(), groupsOf(farm));
  expect(screen.queryByTestId('group-pick')).toBeNull();
  expect(screen.getByTestId('probe-count')).toHaveTextContent('1');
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

// E02-q-show-email (owner 2026-12-06): "ก · (แนะนำ) ในเมนู ☰ ใต้การ์ดกลุ่ม 1 บรรทัด: "ล็อกอินเป็น name@gmail.com" · และบนหน้าเลือกกลุ่มใต้หัว"
describe('the signed-in email (E02-q-show-email)', () => {
  const withEmail = userFromSignIn('uid-1', 'สมชาย', { provider: 'google', subject: 'g-1' }, 'somchai@gmail.com');

  it('a user stored with an email shows it to the screens inside the group', async () => {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(withEmail);
    await render(accounts, groupsOf(farm));
    expect(screen.getByTestId('probe-email')).toHaveTextContent('somchai@gmail.com');
  });

  it('a user stored before emails were kept gets it filled in from the sign-in session, and kept for next time', async () => {
    const accounts = await signedInAccounts();
    expect(await accounts.user()).not.toHaveProperty('email');
    await render(accounts, groupsOf(farm), jest.fn(async () => null), async () => 'somchai@gmail.com');
    expect(screen.getByTestId('probe-email')).toHaveTextContent('somchai@gmail.com');
    expect((await accounts.user())?.email).toBe('somchai@gmail.com');
  });

  it('no email known anywhere: nothing is shown, and the app opens just the same', async () => {
    await render(await signedInAccounts(), groupsOf(farm));
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(screen.getByTestId('probe-email')).toHaveTextContent('');
  });

  it('the picker shows it under its title', async () => {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(withEmail);
    await render(accounts, groupsOf({ ...farm, sales: 1 }, { ...second, sales: 0 }));
    expect(screen.getByTestId('group-pick-email')).toHaveTextContent('ล็อกอินเป็น somchai@gmail.com');
  });

  it('the picker has no such line when there is no email', async () => {
    await render(await signedInAccounts(), groupsOf({ ...farm, sales: 1 }, { ...second, sales: 0 }));
    expect(screen.queryByTestId('group-pick-email')).toBeNull();
  });
});

// E02-S03 INV-3 / INV-4 / INV-9 — the join flow, from the start screen (I3) to the group (I6). Owner 2026-12-16: the
// success note says which group and which account.
describe('joining with an invite code (E02-S03)', () => {
  const withEmail = userFromSignIn('uid-1', 'สมชาย', { provider: 'google', subject: 'g-1' }, 'somchai@gmail.com');
  const joined: Ref = { groupId: 'g-joined', name: 'สวนครอบครัว', role: 'owner' };
  const sdk = (code: string, reason: string) => Object.assign(new Error(code), { code: `functions/${code}`, details: { reason } });
  const typeCode = async (digits: string) => {
    for (const d of digits) await press(`join-pad-key-${d}`);
  };

  /** A person with an account and no group; what the server lists changes when the join call succeeds. */
  async function atJoinScreen(call: (code: string, setGroups: (g: Ref[]) => void) => Promise<{ groupId: string }>) {
    let groups: Ref[] = [];
    const lookup: Lookup = async () => ({ myGroups: async () => groups });
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(withEmail);
    await render(accounts, lookup, jest.fn(async () => null), async () => null, (code) => call(code, (g) => (groups = g)));
    expect(screen.getByTestId('group-start')).toBeTruthy();
    await press('group-join');
    return accounts;
  }

  it('the join row of the start screen is usable and opens the code screen, which says the account; back returns', async () => {
    await atJoinScreen(jest.fn());
    expect(screen.getByTestId('join')).toBeTruthy();
    expect(screen.getByTestId('join-account')).toHaveTextContent('ล็อกอินเข้ากลุ่มด้วย somchai@gmail.com');
    await press('join-back');
    expect(screen.getByTestId('group-start')).toBeTruthy();
  });

  it('a good code: the group is kept, the app opens in it, and a note names the group and the account', async () => {
    const call = jest.fn(async (_code: string, setGroups: (g: Ref[]) => void) => {
      setGroups([joined]);
      return { groupId: 'g-joined' };
    });
    const accounts = await atJoinScreen(call);
    await typeCode('482915');
    await press('join-go');
    expect(call).toHaveBeenCalledWith('482915', expect.any(Function));
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(sessionGroupId()).toBe('g-joined');
    expect(screen.getByTestId('joined-note')).toHaveTextContent('เข้ากลุ่ม สวนครอบครัว ด้วย somchai@gmail.com');
    expect((await accounts.memberships()).map((m) => m.groupId)).toEqual(['g-joined']);
    expect(screen.getByTestId('probe-email')).toHaveTextContent('somchai@gmail.com');
  });

  it.each([
    ['failed-precondition', 'expired', /หมดอายุ/],
    ['failed-precondition', 'used', /ถูกใช้ไปแล้ว/],
    ['not-found', 'not-found', /ไม่พบรหัสนี้/],
    ['already-exists', 'already-member', /อยู่ในกลุ่มนี้แล้ว/],
    ['resource-exhausted', 'too-many-attempts', /ลองผิดหลายครั้ง/],
  ])('the server says %s / %s: the reason is said in Thai, nothing opens, no group is kept', async (code, reason, text) => {
    const accounts = await atJoinScreen(async () => {
      throw sdk(code, reason);
    });
    await typeCode('482915');
    await press('join-go');
    expect(screen.getByTestId('join-problem')).toHaveTextContent(text);
    expect(screen.queryByTestId('app-inside')).toBeNull();
    expect(await accounts.memberships()).toEqual([]);
  });

  it('no network: the call cannot be made, and that is said', async () => {
    await atJoinScreen(async () => {
      throw new TypeError('Failed to fetch');
    });
    await typeCode('482915');
    await press('join-go');
    expect(screen.getByTestId('join-problem')).toHaveTextContent(/ต้องต่อเน็ต/);
  });

  it('joined, but the group cannot be fetched right now: the existing "could not ask" screen with its retry, never the code again; the retry finds the group', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    let groups: Ref[] = [];
    let failList = false;
    const lookup: Lookup = async () => ({
      myGroups: async () => {
        if (failList) throw new Error('offline');
        return groups;
      },
    });
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(withEmail);
    await render(accounts, lookup, jest.fn(async () => null), async () => null, async () => {
      groups = [joined];
      failList = true;
      return { groupId: 'g-joined' };
    });
    await press('group-join');
    await typeCode('482915');
    await press('join-go');
    expect(screen.getByTestId('group-check-failed')).toBeTruthy();
    expect(screen.queryByTestId('join')).toBeNull();
    failList = false;
    await press('group-check-retry');
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(sessionGroupId()).toBe('g-joined');
  });
});
