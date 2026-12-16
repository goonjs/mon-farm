/**
 * The front door: nothing in the app renders until the device knows who is
 * signed in (E02-S01, ACC-6, D-23) and which farm group is open (E02-S02,
 * D-24).
 *
 * Reads the signed-in user from the device's account store — never from the
 * network — so reopening offline after the first sign-in goes straight in,
 * however stale the auth token is (ACC-6). Until that read finishes it shows
 * only the mark.
 *
 * There is no sign-out (D-23): once a user is stored, this never shows the
 * sign-in screen again. A store that cannot be read (tried twice) is not "no
 * user": it shows "cannot read the device" with a retry (owner q3 = ก).
 *
 * Which group opens is decided from the signed-in user's memberships kept on
 * the device (`decideEntry`): one → straight in, with no network (ACC-6). Two or
 * more is the picker of E02-S04; until then the first one opens.
 *
 * A user with none on the device (a first sign-in on a new device, E02-S05)
 * is not yet "a user with no group": the server is asked first, bounded to
 * `LOOKUP_TIMEOUT_MS`, and create-group shows only when it answered "none". If
 * it cannot be asked the person sees a retry, not create-group — a second
 * group would split the farm's data (flow §1.1).
 *
 * The session user and group (`store/session.ts`) are set before the app
 * renders: every write path stamps `actor.userId` and `groupId` from there.
 *
 * Once a user is in a group, sync runs for them (E01-S09) beside the app, never
 * in front of it: it starts in the background and stops with the session.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { currentEmail } from '../../auth/current-email';
import { acceptInviteCall } from '../../sync/invite-call';
import { inviteFailureOf, type InviteFailure } from '../../sync/invite-failure';
import { googleSignIn as defaultGoogle, type GoogleSignIn } from '../../auth/google';
import { decideEntry, groupWithMostSales, membershipsOf, newGroup, orderForPicker, type Membership } from '../../core/group';
import type { GroupId, UserId } from '../../core/types';
import type { User } from '../../core/user';
import { useT } from '../../i18n';
import { uuidv7 } from '../../lib/id';
import { accountStore, type AccountStore } from '../../store/account';
import { markJoinedOnDevice } from '../../store/help-ask';
import { readOpenGroup, writeOpenGroup } from '../../store/open-group-preference';
import { GroupSessionContext, type GroupSession } from './group-session';
import { waitingByGroup } from './group-waiting';
import { PickGroupScreen } from './pick-group-screen';
import { setSessionGroup, setSessionUser } from '../../store/session';
import { connectMemberships, connectRemote, type SyncRemote } from '../../sync/client';
import type { RemoteMemberships } from '../../sync/remote';
import { useSync } from '../../sync/use-sync';
import { useTheme } from '../../theme';
import { AppText } from '../../ui';
import { BrandMark } from '../brand-mark';
import { AccountUnreadableScreen } from './account-unreadable-screen';
import { GroupCheckScreen } from './group-check-screen';
import { GroupStartScreen } from './group-start-screen';
import { JoinScreen } from './join-screen';
import { SignInScreen } from './sign-in-screen';

type Phase =
  | { kind: 'loading' }
  /** The device's account could not be read (tried twice in the store): a retry, never the sign-in screen (owner q3 = ก). */
  | { kind: 'unreadable'; busy: boolean }
  | { kind: 'signed-out' }
  /** Asking the server which groups this user has (E02-S05); `failed` once it could not be asked. */
  | { kind: 'checking'; user: User; failed: boolean }
  | { kind: 'no-group'; user: User }
  /** Typing an invite code to join a group (E02-S03). */
  | { kind: 'joining'; user: User }
  | { kind: 'in-group'; user: User; groupId: GroupId }
  /** Two or more groups (E02-S04 PSL-1): the picker asks which; `top` is the group listed first. */
  | { kind: 'picking'; user: User; groups: readonly Membership[]; top: GroupId | null; waiting: ReadonlyMap<GroupId, number>; firstOnDevice: boolean };

export { useGroupSession, type GroupSession } from './group-session';

/** How long to wait for the server's list of groups before saying it could not be asked. */
export const LOOKUP_TIMEOUT_MS = 10_000;

/**
 * The signed-in user's group to open, or null when they have none (E02-S04
 * replaces the `pick` case). Another account's groups on this device never
 * count.
 */
function groupToOpen(memberships: readonly Membership[], userId: UserId): GroupId | null {
  const entry = decideEntry(memberships, userId);
  if (entry.kind === 'enter') return entry.groupId;
  // Several groups: the picker asks (E02-S04 PSL-1); this only says the device knows a group of this user.
  if (entry.kind === 'pick') return membershipsOf(memberships, userId)[0].groupId;
  return null;
}

export function AccountGate({
  children,
  banner,
  accounts = accountStore,
  google = defaultGoogle,
  connect = connectRemote,
  lookup = connectMemberships,
  signedInEmail = currentEmail,
  joinWithCode = acceptInviteCall,
}: {
  children: ReactNode;
  /**
   * Shown above every screen (the storage warning, E01-S03) except "cannot read the device": nothing can be
   * entered there, and "ไม่ได้บันทึกถาวร … ข้อมูลจะหาย" over "ข้อมูลยังอยู่ในเครื่อง ไม่หาย" would contradict it
   * (lead review, 2026-11-08). The same broken reads can raise both.
   */
  banner?: ReactNode;
  /** Injected by tests; the app uses the platform adapters. */
  accounts?: AccountStore;
  google?: GoogleSignIn;
  connect?: (userId: UserId, groupId: GroupId) => Promise<SyncRemote | null>;
  /** The server's list of this user's groups; resolves null when this build has no backend to ask. */
  lookup?: (userId: UserId) => Promise<RemoteMemberships | null>;
  /** The email of the device's Firebase session, to fill in a user stored before emails were kept; null when none. */
  signedInEmail?: () => Promise<string | null>;
  /** Calls the `acceptInvite` function with the code (E02-S03); rejects with the SDK's error. */
  joinWithCode?: (code: string) => Promise<{ groupId: string }>;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  /** Which server check is current: an older one (retried, or the gate unmounted) must not change the screen. */
  const latestCheck = useRef(0);
  /** An email found later for a user stored without one (E02-q-show-email); the stored user is mended too. */
  const [lateEmail, setLateEmail] = useState<string | null>(null);
  /** "เข้ากลุ่ม … ด้วย …": shown for a few seconds after a join (owner 2026-12-16). */
  const [joinedNote, setJoinedNote] = useState<{ group: string; email: string | null } | null>(null);
  const dismissJoinedNote = useCallback(() => setJoinedNote(null), []);
  /** The group the last server answer counted the most sales in (listed first in the picker); null when unknown. */
  const top = useRef<GroupId | null>(null);
  useEffect(
    () => () => {
      latestCheck.current = -1;
    },
    [],
  );

  /**
   * `firstOnDevice`: the group was just found on the server or created here, so this device had none of
   * the user's groups — the home then asks "ดูวิธีใช้ไหม" once (E01-S29 TU-8). Kept in "เครื่องนี้" only.
   */
  const enter = (user: User, memberships: readonly Membership[], firstOnDevice = false, top: GroupId | null = null) => {
    setSessionUser(user.userId);
    const mine = membershipsOf(memberships, user.userId);
    if (mine.length > 1) {
      // PSL-1: two or more groups → the picker asks, every time. Nothing is recorded until one is opened.
      setSessionGroup(null);
      void showPicker(user, mine, firstOnDevice, top ?? readOpenGroup(user.userId));
      return;
    }
    const groupId = groupToOpen(memberships, user.userId);
    setSessionGroup(groupId);
    if (groupId && firstOnDevice) markJoinedOnDevice();
    setPhase(groupId ? { kind: 'in-group', user, groupId } : { kind: 'no-group', user });
  };

  const showPicker = async (user: User, groups: readonly Membership[], firstOnDevice: boolean, top: GroupId | null) => {
    const waiting = await waitingByGroup(accounts, user.userId, groups.map((g) => g.groupId));
    setPhase({ kind: 'picking', user, groups: orderForPicker(groups, top), top, waiting, firstOnDevice });
  };

  /** A tap in the picker: open that group and keep it as the one used last on this device. */
  const pickGroup = (user: User, groupId: GroupId, firstOnDevice: boolean) => {
    writeOpenGroup(user.userId, groupId);
    setSessionGroup(groupId);
    if (firstOnDevice) markJoinedOnDevice();
    setPhase({ kind: 'in-group', user, groupId });
  };

  /** PSL-2 / M7: back to the picker. Leaving the group stops its sync; nothing of it is shown in the next group. */
  /**
   * E02-S03: the code goes to the server; on success the groups are fetched (so the new one is kept with its name) and the
   * app opens in it, never the picker. A join that worked but whose group cannot be fetched right now goes to the "could not
   * ask" screen with its retry: the code is spent, the person is not asked for it again.
   */
  const join = async (user: User, code: string): Promise<InviteFailure | null> => {
    let joined: { groupId: string };
    try {
      joined = await joinWithCode(code);
    } catch (err) {
      return inviteFailureOf(err);
    }
    try {
      const memberships = await askServer(user, () => true);
      const name = memberships.find((m) => m.groupId === joined.groupId)?.name;
      pickGroup(user, joined.groupId, true);
      if (name) setJoinedNote({ group: name, email: emailOf(user) });
    } catch (err) {
      console.warn('Joined, but the groups could not be fetched yet.', err);
      setPhase({ kind: 'checking', user, failed: true });
    }
    return null;
  };

  const switchGroup = async (user: User) => {
    setJoinedNote(null);
    setSessionGroup(null);
    setPhase({ kind: 'loading' });
    await showPicker(user, membershipsOf(await accounts.memberships(), user.userId), false, readOpenGroup(user.userId));
  };

  /** Straight in when the device knows a group of this user; otherwise the server decides. */
  const resolve = (user: User, memberships: readonly Membership[]) => {
    if (groupToOpen(memberships, user.userId)) enter(user, memberships);
    else void checkServer(user);
  };

  const checkServer = async (user: User) => {
    const id = ++latestCheck.current;
    const current = () => latestCheck.current === id;
    setPhase({ kind: 'checking', user, failed: false });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let over = false;
    try {
      const restored = await Promise.race([
        askServer(user, () => !over && current()),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            over = true;
            reject(new Error("The server did not answer in time."));
          }, LOOKUP_TIMEOUT_MS);
        }),
      ]);
      if (current()) enter(user, restored, true, top.current);
    } catch (err) {
      console.warn("The user's farm groups could not be fetched from the server.", err);
      if (current()) setPhase({ kind: 'checking', user, failed: true });
    } finally {
      clearTimeout(timer);
    }
  };

  /**
   * The user's groups from the server, kept on the device before they are used.
   * `[]` means the server said none, or this build has no backend (nothing to
   * split); anything that stops it answering throws.
   */
  const askServer = async (user: User, alive: () => boolean): Promise<Membership[]> => {
    const remote = await lookup(user.userId);
    if (!remote) return [];
    const groups = [...(await remote.myGroups())].sort((a, b) => (a.groupId < b.groupId ? -1 : a.groupId > b.groupId ? 1 : 0));
    const memberships = groups.map((g): Membership => ({ groupId: g.groupId, userId: user.userId, name: g.name, role: g.role }));
    // An answer that came too late, or for a check since retried, is dropped, not kept behind the screen's back.
    if (memberships.length > 0 && alive()) await accounts.saveMemberships(memberships);
    // Several groups: the picker lists the one with the most sales first (newest on a tie) — owner 2026-12-06: "If
    // you need to fix, use one that has the most sales." With sales unknown, or one group, nothing is listed first.
    top.current = groups.length > 1 && groups.every((g) => g.sales !== undefined) ? groupWithMostSales(groups.map((g) => ({ groupId: g.groupId, sales: g.sales ?? 0 }))) : null;
    return memberships;
  };

  const signIn = async () => {
    const user = await google.signIn();
    await accounts.saveUser(user);
    resolve(user, await accounts.memberships());
  };

  /** Reads who is signed in from the device; `alive` drops an answer that came after the gate went away. */
  const readStored = (alive: () => boolean) =>
    Promise.all([accounts.user(), accounts.memberships()])
      .then(([user, memberships]) => {
        if (!alive()) return;
        if (user) resolve(user, memberships);
        else setPhase({ kind: 'signed-out' });
      })
      .catch((err) => {
        console.error('Stored account could not be read.', err);
        if (alive()) setPhase({ kind: 'unreadable', busy: false });
      });

  // E02-q-show-email: a user stored before emails were kept gets theirs from the Firebase session, once, off the
  // critical path (nothing waits on it), and the stored user is mended so the next start has it.
  const signedUser = phase.kind === 'in-group' || phase.kind === 'picking' ? phase.user : null;
  const needsEmail = signedUser !== null && !signedUser.email;
  const emailUser = signedUser?.userId ?? null;
  useEffect(() => {
    if (!needsEmail || !signedUser) return;
    let live = true;
    void signedInEmail()
      .then(async (found) => {
        if (!found || !live) return;
        setLateEmail(found);
        await accounts.saveUser({ ...signedUser, email: found });
      })
      .catch((err) => console.warn('The signed-in email could not be filled in.', err));
    return () => {
      live = false;
    };
    // Once per signed-in user without an email; `signedUser` is a new object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsEmail, emailUser, accounts]);
  const emailOf = (user: User) => user.email ?? lateEmail;

  useEffect(() => {
    let live = true;
    void readStored(() => live);
    return () => {
      live = false;
    };
    // Once per account store: this reads what is stored at start-up. `resolve` is a fresh closure every
    // render, so listing it would re-run the read (and a server check) on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts]);

  const createGroup = async (user: User, name: string) => {
    const { membership, op } = newGroup(uuidv7(), name, user, Date.now());
    await accounts.createGroup(membership, op);
    // Not re-read: once written, a failed read must not look like a failed create
    // (a retry would make a second group). One group only, until E02-S04.
    enter(user, [membership], true);
  };

  const withBanner = (screen: ReactNode) => (
    <>
      {banner}
      {screen}
    </>
  );

  if (phase.kind === 'unreadable') {
    return (
      <AccountUnreadableScreen
        busy={phase.busy}
        onRetry={() => {
          setPhase({ kind: 'unreadable', busy: true });
          void readStored(() => latestCheck.current !== -1);
        }}
      />
    );
  }
  if (phase.kind === 'loading') return withBanner(<Opening />);
  if (phase.kind === 'signed-out') return withBanner(<SignInScreen onSignIn={signIn} />);
  if (phase.kind === 'checking') {
    const { user } = phase;
    return withBanner(
      <GroupCheckScreen
        failed={phase.failed}
        onRetry={() => void checkServer(user)}
        // The Firebase session may be gone for good (the person has no sign-out, D-23): signing in again mends it.
        onSignInAgain={() => void signIn().catch((err) => console.warn('Signing in again did not complete.', err))}
      />
    );
  }
  if (phase.kind === 'no-group') {
    const { user } = phase;
    return withBanner(<GroupStartScreen displayName={user.displayName} onCreate={(name) => createGroup(user, name)} onJoin={() => setPhase({ kind: 'joining', user })} />);
  }
  if (phase.kind === 'joining') {
    const { user } = phase;
    return withBanner(<JoinScreen email={emailOf(user)} onSubmit={(code) => join(user, code)} onBack={() => setPhase({ kind: 'no-group', user })} />);
  }
  if (phase.kind === 'picking') {
    const { user, firstOnDevice } = phase;
    return withBanner(<PickGroupScreen groups={phase.groups} lastUsed={readOpenGroup(user.userId)} waiting={phase.waiting} email={emailOf(user)} onPick={(groupId) => pickGroup(user, groupId, firstOnDevice)} />);
  }
  return withBanner(
    <GroupSessionBridge user={phase.user} email={emailOf(phase.user)} groupId={phase.groupId} accounts={accounts} onSwitch={() => void switchGroup(phase.user)}>
      <SyncRunner userId={phase.user.userId} groupId={phase.groupId} accounts={accounts} connect={connect} />
      {children}
      {joinedNote ? <JoinedNote group={joinedNote.group} email={joinedNote.email} onDone={dismissJoinedNote} /> : null}
    </GroupSessionBridge>
  );
}

/** Gives the screens inside the open group its name, how many groups there are, and the way back to the picker. */
function GroupSessionBridge({ user, email, groupId, accounts, onSwitch, children }: { user: User; email: string | null; groupId: GroupId; accounts: AccountStore; onSwitch: () => void; children: ReactNode }) {
  const [mine, setMine] = useState<readonly Membership[]>([]);
  useEffect(() => {
    let live = true;
    void accounts.memberships().then((all) => live && setMine(membershipsOf(all, user.userId))).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [accounts, user.userId, groupId]);
  const value: GroupSession = { groupName: mine.find((m) => m.groupId === groupId)?.name ?? null, groupCount: Math.max(1, mine.length), email, switchGroup: onSwitch };
  return <GroupSessionContext.Provider value={value}>{children}</GroupSessionContext.Provider>;
}

/** Keeps the sync engine running for the open session; renders nothing. */
function SyncRunner(props: {
  userId: UserId;
  groupId: GroupId;
  accounts: AccountStore;
  connect: (userId: UserId, groupId: GroupId) => Promise<SyncRemote | null>;
}) {
  useSync(props.userId, props.groupId, props.accounts, props.connect);
  return null;
}

/** Until the stored account is read: only the mark, so nothing flashes. */
function Opening() {
  const t = useTheme();
  const msg = useT();
  return (
    <View
      testID="account-opening"
      accessibilityLabel={msg('acct.opening')}
      style={{ flex: 1, backgroundColor: t.color.surface, alignItems: 'center', justifyContent: 'center' }}
    >
      <BrandMark size={112} testID="account-opening-mark" />
    </View>
  );
}

/** The note after a join (mockup I6): which group, with which account. Gone after a few seconds, or on a tap. */
function JoinedNote({ group, email, onDone }: { group: string; email: string | null; onDone: () => void }) {
  const t = useTheme();
  const msg = useT();
  useEffect(() => {
    const timer = setTimeout(onDone, 8000);
    return () => clearTimeout(timer);
  }, [onDone]);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: t.space.lg, paddingHorizontal: t.layout.screenPaddingX }}>
      <Pressable
        testID="joined-note"
        accessibilityRole="alert"
        onPress={onDone}
        style={{ backgroundColor: t.color.action, borderRadius: t.radius.md, paddingVertical: t.space.sm, paddingHorizontal: t.space.md }}
      >
        <AppText variant="label" style={{ color: t.color.inkInverse }}>
          {email ? msg('acct.joined', { group, email }) : msg('acct.joinedNoEmail', { group })}
        </AppText>
      </Pressable>
    </View>
  );
}
