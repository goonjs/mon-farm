import { act, fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { AccountGate } from './account-gate';
import { useSignInAgain } from './sign-in-again';
import { SignInError } from '../../auth/errors';
import type { GoogleSignIn } from '../../auth/google';
import { userFromSignIn } from '../../core/user';
import { MemoryAccountStore } from '../../store/account-memory';
import type { SyncRemote } from '../../sync/client';
import { NotSignedInError, sessionGroupId, sessionUserId, setSessionGroup, setSessionUser } from '../../store/session';
import { wrap } from '../../test/render';

/**
 * E02-S01 + E02-S02 on the v2 shell: the gate in front of the whole app. The
 * global jest setup signs a test user in; these tests are about the door
 * itself, so each starts from a device nobody has signed in on.
 */

// Sync (E01-S09) is wired by the gate; the engine itself is proven in Vitest and on the emulator.
const mockStop = jest.fn();
const mockStartSync = jest.fn(() => ({ engine: { subscribe: jest.fn() }, stop: mockStop }));
jest.mock('../../sync/runtime', () => ({ startSync: (...args: unknown[]) => (mockStartSync as (...a: unknown[]) => unknown)(...args) }));

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: unknown }) => children,
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));

const somchai = userFromSignIn('uid-1', 'สมชาย', { provider: 'google', subject: 'g-1' });
const home = <Text testID="app-inside">inside</Text>;

beforeEach(() => {
  setSessionUser(null);
  setSessionGroup(null);
  mockStartSync.mockClear();
  mockStop.mockClear();
});

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

async function open(accounts = new MemoryAccountStore(), google: GoogleSignIn = { signIn: async () => somchai }) {
  const view = wrap(
    <AccountGate accounts={accounts} google={google}>
      {home}
    </AccountGate>,
  );
  await flush();
  await flush();
  return { accounts, google, ...view };
}

const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
  await flush();
};

describe('signed out (ACC-6)', () => {
  it('shows only the sign-in screen: nothing of the app, and nobody to record as', async () => {
    await open();
    expect(screen.getByTestId('signin')).toBeTruthy();
    expect(screen.getByText('เข้าสู่ระบบด้วย Google')).toBeTruthy();
    expect(screen.getByText('ครั้งแรกต้องต่ออินเทอร์เน็ต')).toBeTruthy();
    expect(screen.queryByTestId('app-inside')).toBeNull();
    expect(() => sessionUserId()).toThrow(NotSignedInError);
  });

  it('shows nothing of the app while the stored account is still being read', async () => {
    wrap(
      <AccountGate accounts={new MemoryAccountStore()} google={{ signIn: async () => somchai }}>
        {home}
      </AccountGate>,
    );
    expect(screen.queryByTestId('app-inside')).toBeNull();
    expect(screen.queryByTestId('signin')).toBeNull();
    await flush();
  });

  it('has no sign-out anywhere (D-23)', async () => {
    await open();
    expect(screen.queryByText(/ออกจากระบบ/)).toBeNull();
  });
});

describe('signing in', () => {
  it('keeps the user on the device, then asks for a farm group', async () => {
    const { accounts } = await open();
    await press('signin-google');
    expect(await accounts.user()).toEqual(somchai);
    expect(sessionUserId()).toBe('uid-1');
    expect(screen.getByTestId('group-start')).toBeTruthy();
    expect(screen.queryByTestId('app-inside')).toBeNull();
  });

  it('says the first sign-in needs internet when it is offline', async () => {
    await open(new MemoryAccountStore(), {
      signIn: async () => {
        throw new SignInError('offline');
      },
    });
    await press('signin-google');
    expect(screen.getByText('ต้องต่ออินเทอร์เน็ตเพื่อเข้าสู่ระบบครั้งแรก — ต่อเน็ตแล้วกดอีกครั้ง')).toBeTruthy();
    expect(screen.getByTestId('signin')).toBeTruthy();
  });

  it('says so when the browser blocks the sign-in window', async () => {
    await open(new MemoryAccountStore(), {
      signIn: async () => {
        throw new SignInError('popup-blocked');
      },
    });
    await press('signin-google');
    expect(screen.getByText(/บล็อกหน้าต่างเข้าสู่ระบบ/)).toBeTruthy();
  });

  it('says nothing when the person closes the Google window', async () => {
    await open(new MemoryAccountStore(), {
      signIn: async () => {
        throw new SignInError('cancelled');
      },
    });
    await press('signin-google');
    expect(screen.queryByTestId('signin-problem')).toBeNull();
    expect(screen.getByText('เข้าสู่ระบบด้วย Google')).toBeTruthy();
  });

  it('offers to try again after any other failure', async () => {
    let fail = true;
    await open(new MemoryAccountStore(), {
      signIn: async () => {
        if (fail) throw new Error('boom');
        return somchai;
      },
    });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await press('signin-google');
    expect(screen.getByText('เข้าสู่ระบบไม่สำเร็จ — ลองอีกครั้ง')).toBeTruthy();
    expect(screen.getByText('ลองอีกครั้ง')).toBeTruthy();
    fail = false;
    await press('signin-google');
    expect(screen.getByTestId('group-start')).toBeTruthy();
  });

  it('a second press while signing in does not start a second sign-in', async () => {
    let calls = 0;
    let finish: (u: typeof somchai) => void = () => undefined;
    await open(new MemoryAccountStore(), {
      signIn: () => {
        calls += 1;
        return new Promise((resolve) => (finish = resolve));
      },
    });
    fireEvent.press(screen.getByTestId('signin-google'));
    fireEvent.press(screen.getByTestId('signin-google'));
    await flush();
    expect(calls).toBe(1);
    expect(screen.getByText('กำลังเข้าสู่ระบบ…')).toBeTruthy();
    await act(async () => finish(somchai));
    await flush();
  });
});

describe('a device that already signed in (ACC-6: offline works)', () => {
  it('goes straight in with no sign-in, never touching the network', async () => {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await accounts.createGroup(
      { groupId: 'g-farm', userId: 'uid-1', name: 'สวนสมชาย', role: 'owner' },
      { op: 'create_group', groupId: 'g-farm', name: 'สวนสมชาย', createdBy: 'uid-1', displayName: 'สมชาย', createdAt: 1 },
    );
    const signIn = jest.fn();
    await open(accounts, { signIn });
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(screen.queryByTestId('signin')).toBeNull();
    expect(signIn).not.toHaveBeenCalled();
    expect(sessionUserId()).toBe('uid-1');
    expect(sessionGroupId()).toBe('g-farm');
  });

  it('a signed-in user with no group sees only the group start', async () => {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await open(accounts);
    expect(screen.getByTestId('group-start')).toBeTruthy();
    expect(screen.queryByTestId('app-inside')).toBeNull();
  });

  it("another account's group on this device is not opened", async () => {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await accounts.createGroup(
      { groupId: 'g-other', userId: 'uid-2', name: 'สวนคนอื่น', role: 'owner' },
      { op: 'create_group', groupId: 'g-other', name: 'สวนคนอื่น', createdBy: 'uid-2', displayName: null, createdAt: 1 },
    );
    await open(accounts);
    expect(screen.getByTestId('group-start')).toBeTruthy();
  });

  // Owner q3 = ก (2026-11-08): "cannot read" is not "never signed in". The sign-in screen would ask a
  // signed-in person at the farm for internet; this screen says the data is still there and offers a retry.
  it('a stored account that cannot be read says so, with a retry and no sign-in', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const accounts = new MemoryAccountStore();
    accounts.user = async () => {
      throw new Error('unreadable');
    };
    await open(accounts);
    expect(screen.getByTestId('account-unreadable')).toBeTruthy();
    expect(screen.getByText('อ่านข้อมูลในเครื่องไม่ได้')).toBeTruthy();
    expect(screen.getByText('ข้อมูลยังอยู่ในเครื่อง ไม่หาย')).toBeTruthy();
    expect(screen.getByText('ถ้ายังไม่ได้ ปิดแอปแล้วเปิดใหม่')).toBeTruthy();
    expect(screen.getByTestId('account-unreadable-retry')).toBeTruthy();
    expect(screen.queryByTestId('signin')).toBeNull();
    expect(screen.queryByTestId('app-inside')).toBeNull();
  });

  it('the storage banner ("ไม่ได้บันทึกถาวร … ข้อมูลจะหาย") is not shown over this screen: nothing can be entered here, and it would contradict "ไม่หาย"', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const accounts = new MemoryAccountStore();
    accounts.user = async () => {
      throw new Error('unreadable');
    };
    wrap(
      <AccountGate accounts={accounts} banner={<Text testID="banner">banner</Text>}>
        {home}
      </AccountGate>,
    );
    await flush();
    await flush();
    expect(screen.getByTestId('account-unreadable')).toBeTruthy();
    expect(screen.queryByTestId('banner')).toBeNull();
  });

  it('the storage banner still shows on every other screen of the gate and in the app', async () => {
    const accounts = new MemoryAccountStore();
    const view = wrap(
      <AccountGate accounts={accounts} banner={<Text testID="banner">banner</Text>}>
        {home}
      </AccountGate>,
    );
    await flush();
    await flush();
    expect(screen.getByTestId('signin')).toBeTruthy();
    expect(screen.getByTestId('banner')).toBeTruthy();
    view.unmount();
    await accounts.saveUser(somchai);
    await accounts.createGroup(
      { groupId: 'g-1', userId: somchai.userId, name: 'สวนบ้านนา', role: 'owner' },
      { op: 'create_group', groupId: 'g-1', name: 'สวนบ้านนา', createdBy: somchai.userId, displayName: null, createdAt: 1 },
    );
    wrap(
      <AccountGate accounts={accounts} banner={<Text testID="banner">banner</Text>}>
        {home}
      </AccountGate>,
    );
    await flush();
    await flush();
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(screen.getByTestId('banner')).toBeTruthy();
  });

  it('memberships that cannot be read: the same screen, not create-group', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    accounts.memberships = async () => {
      throw new Error('unreadable');
    };
    await open(accounts);
    expect(screen.getByTestId('account-unreadable')).toBeTruthy();
    expect(screen.queryByTestId('group-start')).toBeNull();
  });

  it('retry reads the device again, without a reload: once it reads, the app opens', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await accounts.createGroup(
      { groupId: 'g-1', userId: somchai.userId, name: 'สวนบ้านนา', role: 'owner' },
      { op: 'create_group', groupId: 'g-1', name: 'สวนบ้านนา', createdBy: somchai.userId, displayName: null, createdAt: 1 },
    );
    const real = accounts.user.bind(accounts);
    let fail = true;
    accounts.user = async () => {
      if (fail) throw new Error('unreadable');
      return real();
    };
    await open(accounts);
    expect(screen.getByTestId('account-unreadable')).toBeTruthy();
    fail = false;
    await press('account-unreadable-retry');
    expect(screen.getByTestId('app-inside')).toBeTruthy();
  });
});

describe('group start (E02-S02)', () => {
  async function signedInNoGroup() {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await open(accounts);
    return accounts;
  }

  it('offers create, and a join that is shown but disabled (E02-S03)', async () => {
    await signedInNoGroup();
    expect(screen.getByText('ยินดีต้อนรับ สมชาย')).toBeTruthy();
    expect(screen.getByTestId('group-create')).toBeTruthy();
    expect(screen.getByTestId('group-join').props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('refuses an empty name and keeps nothing', async () => {
    const accounts = await signedInNoGroup();
    fireEvent.changeText(screen.getByTestId('group-name'), '   ');
    await press('group-create');
    expect(screen.getByText('ใส่ชื่อกลุ่มฟาร์ม')).toBeTruthy();
    expect(await accounts.memberships()).toEqual([]);
    expect(screen.queryByTestId('app-inside')).toBeNull();
  });

  it('creates the group on the device with an owner membership and a queued op, then goes in', async () => {
    const accounts = await signedInNoGroup();
    fireEvent.changeText(screen.getByTestId('group-name'), '  สวนใหม่ ');
    await press('group-create');

    const [membership] = await accounts.memberships();
    expect(membership).toMatchObject({ userId: 'uid-1', name: 'สวนใหม่', role: 'owner' });
    const [op] = await accounts.pendingOps();
    expect(op).toMatchObject({ op: 'create_group', groupId: membership.groupId, createdBy: 'uid-1', name: 'สวนใหม่' });
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(sessionGroupId()).toBe(membership.groupId);
  });

  it('a name that is typed again after the error clears the error', async () => {
    await signedInNoGroup();
    await press('group-create');
    expect(screen.getByText('ใส่ชื่อกลุ่มฟาร์ม')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('group-name'), 'ส');
    expect(screen.queryByText('ใส่ชื่อกลุ่มฟาร์ม')).toBeNull();
  });

  it('when the group cannot be kept it says so and does not go in', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const accounts = await signedInNoGroup();
    accounts.createGroup = async () => {
      throw new Error('quota');
    };
    fireEvent.changeText(screen.getByTestId('group-name'), 'สวนใหม่');
    await press('group-create');
    expect(screen.getByText('สร้างกลุ่มไม่สำเร็จ — ลองอีกครั้ง')).toBeTruthy();
    expect(screen.queryByTestId('app-inside')).toBeNull();
    expect(() => sessionGroupId()).toThrow();
  });

  it('a failed read after the group was written still goes in, so a retry cannot make a second group', async () => {
    const accounts = await signedInNoGroup();
    accounts.memberships = async () => {
      throw new Error('read dropped');
    };
    fireEvent.changeText(screen.getByTestId('group-name'), 'สวนใหม่');
    await press('group-create');
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(await accounts.pendingOps()).toHaveLength(1);
  });

  it('two presses in one frame create one group', async () => {
    const accounts = await signedInNoGroup();
    fireEvent.changeText(screen.getByTestId('group-name'), 'สวนใหม่');
    fireEvent.press(screen.getByTestId('group-create'));
    fireEvent.press(screen.getByTestId('group-create'));
    await flush();
    await flush();
    expect(await accounts.memberships()).toHaveLength(1);
  });
});

/** E01-S09: sync runs beside the app for the open session, and never in front of it. */
describe('sync wiring', () => {
  const remote = {} as SyncRemote;

  async function inGroup() {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await accounts.createGroup(
      { groupId: 'g-farm', userId: 'uid-1', name: 'สวนสมชาย', role: 'owner' },
      { op: 'create_group', groupId: 'g-farm', name: 'สวนสมชาย', createdBy: 'uid-1', displayName: 'สมชาย', createdAt: 1 },
    );
    return accounts;
  }

  const render = async (accounts: MemoryAccountStore, connect: jest.Mock) => {
    const view = wrap(
      <AccountGate accounts={accounts} google={{ signIn: async () => somchai }} connect={connect}>
        {home}
      </AccountGate>,
    );
    for (let i = 0; i < 4; i++) await flush();
    return view;
  };

  it('starts for the signed-in user in their open group, and stops when the session ends', async () => {
    const connect = jest.fn(async () => remote);
    const view = await render(await inGroup(), connect);
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(connect).toHaveBeenCalledWith('uid-1', 'g-farm');
    expect(mockStartSync).toHaveBeenCalledTimes(1);
    expect(mockStartSync).toHaveBeenCalledWith(expect.objectContaining({ scope: { userId: 'uid-1', groupId: 'g-farm' }, remote }));
    view.unmount();
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it('does not start before there is a user and a group', async () => {
    const connect = jest.fn(async () => remote);
    const signedOut = await render(new MemoryAccountStore(), connect);
    signedOut.unmount();
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    const noGroup = await render(accounts, connect);
    noGroup.unmount();
    expect(connect).not.toHaveBeenCalled();
    expect(mockStartSync).not.toHaveBeenCalled();
  });

  it('a build that cannot sync (no adapter, no config) just stays local and fully usable', async () => {
    await render(await inGroup(), jest.fn(async () => null));
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(mockStartSync).not.toHaveBeenCalled();
  });

  it('a connection that fails to set up never blocks or breaks the app', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await render(await inGroup(), jest.fn(async () => Promise.reject(new Error('no network'))));
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(mockStartSync).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('opens the app at once, before the connection has answered', async () => {
    let answer: (r: SyncRemote | null) => void = () => undefined;
    const connect = jest.fn(() => new Promise<SyncRemote | null>((resolve) => (answer = resolve)));
    await render(await inGroup(), connect);
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(mockStartSync).not.toHaveBeenCalled();
    await act(async () => answer(remote));
    expect(mockStartSync).toHaveBeenCalledTimes(1);
  });

  it('a connection that answers after the session ended is dropped, not started', async () => {
    let answer: (r: SyncRemote | null) => void = () => undefined;
    const connect = jest.fn(() => new Promise<SyncRemote | null>((resolve) => (answer = resolve)));
    const view = await render(await inGroup(), connect);
    view.unmount();
    await act(async () => answer(remote));
    expect(mockStartSync).not.toHaveBeenCalled();
  });
});

/**
 * E01-S29 TU-8, TU-12: the gate notes in "เครื่องนี้" that this device has just entered its first farm
 * group, so the home asks "ดูวิธีใช้ไหม" once. A device that already had its group is not asked (T-Q7 ข).
 */
describe('ดูวิธีใช้ไหม after the first group on this device (E01-S29)', () => {
  const stored = new Map<string, string>();
  beforeAll(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
    });
  });
  beforeEach(() => stored.clear());

  it('creating the group on this device marks the device to ask once', async () => {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await open(accounts);
    fireEvent.changeText(screen.getByTestId('group-name'), 'สวนใหม่');
    await press('group-create');
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(stored.get('mon-farm:help-ask')).toBe('ask');
  });

  it('a device that already has its group goes straight in and is not marked', async () => {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await accounts.createGroup(
      { groupId: 'g-farm', userId: 'uid-1', name: 'สวนสมชาย', role: 'owner' },
      { op: 'create_group', groupId: 'g-farm', name: 'สวนสมชาย', createdBy: 'uid-1', displayName: 'สมชาย', createdAt: 1 },
    );
    await open(accounts);
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(stored.has('mon-farm:help-ask')).toBe(false);
  });

  it('a device that already answered is not asked again by a later group', async () => {
    stored.set('mon-farm:help-ask', 'skip');
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await open(accounts);
    fireEvent.changeText(screen.getByTestId('group-name'), 'สวนใหม่');
    await press('group-create');
    expect(stored.get('mon-farm:help-ask')).toBe('skip');
  });
});

describe('signing in again from inside the app (E02 SO-2, SO-3)', () => {
  function Again() {
    const signIn = useSignInAgain();
    return <Text testID="again" onPress={() => void signIn?.()}>again</Text>;
  }
  async function inGroup(next: typeof somchai) {
    const accounts = new MemoryAccountStore();
    await accounts.saveUser(somchai);
    await accounts.createGroup(
      { groupId: 'g-farm', userId: 'uid-1', name: 'สวนสมชาย', role: 'owner' },
      { op: 'create_group', groupId: 'g-farm', name: 'สวนสมชาย', createdBy: 'uid-1', displayName: 'สมชาย', createdAt: 1 },
    );
    const signIn = jest.fn(async () => next);
    wrap(
      <AccountGate accounts={accounts} google={{ signIn }}>
        <Again />
        {home}
      </AccountGate>,
    );
    await flush();
    await flush();
    return signIn;
  }

  it('the same account: Google once, and the app stays open in the same group', async () => {
    const signIn = await inGroup(somchai);
    await press('again');
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('app-inside')).toBeTruthy();
    expect(sessionGroupId()).toBe('g-farm');
  });

  it('another account not in this group: the existing group check, not this group (SO-3)', async () => {
    const other = userFromSignIn('uid-9', 'คนอื่น', { provider: 'google', subject: 'g-9' });
    await inGroup(other);
    await press('again');
    expect(screen.queryByTestId('app-inside')).toBeNull();
    expect(sessionUserId()).toBe('uid-9');
    // That account has no group here: it lands on the group check / start, with no group open.
    expect(screen.queryByTestId('group-start') ?? screen.queryByTestId('group-check')).toBeTruthy();
    expect(() => sessionGroupId()).toThrow();
  });
});
