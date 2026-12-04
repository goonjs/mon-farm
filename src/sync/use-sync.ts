/**
 * Runs the sync engine while someone is signed in to a group (E01-S09).
 *
 * Mounted by the account gate only once a user and a group are open, so it
 * starts on app open and stops when the session goes. Starting is a background
 * promise: the screens render and work at once, with or without a network, a
 * Firebase config or an adapter for this platform.
 */

import { useEffect } from 'react';

import type { GroupId, UserId } from '../core/types';
import type { AccountStore } from '../store/account';
import { accountStore } from '../store/account';
import { onAppended } from '../store/append-signal';
import { ensureAppMinIfMoney } from '../store/finance-log';
import { deviceClock } from '../store/record';
import { store } from '../store/store';
import { connectRemote, type SyncRemote } from './client';
import { startSync, type SyncHandle } from './runtime';
import { emitSyncChanged, setEngineStatus, setSyncMode, setSyncNudge } from './changed';

/** The browser's `online` event; native has no such global, and there the client is not built anyway. */
const onOnline = (listener: () => void) => {
  const target = globalThis as { addEventListener?: (t: string, l: () => void) => void; removeEventListener?: (t: string, l: () => void) => void };
  target.addEventListener?.('online', listener);
  return () => target.removeEventListener?.('online', listener);
};

/** The tab became visible again (web); native has no `document`, and there the client is not built. */
export const onForeground = (listener: () => void) => {
  const doc = (globalThis as { document?: { visibilityState?: string; addEventListener?: (t: string, l: () => void) => void; removeEventListener?: (t: string, l: () => void) => void } }).document;
  const handler = () => {
    if (doc?.visibilityState === 'visible') listener();
  };
  doc?.addEventListener?.('visibilitychange', handler);
  return () => doc?.removeEventListener?.('visibilitychange', handler);
};

const isOnline = () => globalThis.navigator?.onLine !== false;

export function useSync(
  userId: UserId,
  groupId: GroupId,
  accounts: AccountStore = accountStore,
  connect: (userId: UserId, groupId: GroupId) => Promise<SyncRemote | null> = connectRemote,
): void {
  useEffect(() => {
    let live = true;
    let handle: SyncHandle | null = null;
    // Until we know, the points wizard waits (a first pull may be coming).
    setSyncMode('connecting');
    connect(userId, groupId)
      .then((remote) => {
        if (!live) return;
        if (!remote) return setSyncMode('off');
        handle = startSync({
          scope: { userId, groupId },
          store,
          accounts,
          remote,
          onAppended,
          onOnline,
          onPulled: emitSyncChanged,
          onChanged: emitSyncChanged,
          onForeground,
          isOnline,
          // E01-S28: money with no group minimum (copied while signed out) gets one before each push; the
          // engine sends it first and holds the money while it cannot be written (review N3).
          beforePush: () => ensureAppMinIfMoney(store, deviceClock, { userId, groupId }),
        });
        handle.engine.subscribe(setEngineStatus);
        const running = handle;
        setSyncNudge(() => void running.engine.sync().catch(() => undefined));
        setSyncMode('on');
      })
      .catch((err) => {
        console.warn('Sync could not start; the app stays local.', err);
        if (live) setSyncMode('off');
      });
    return () => {
      live = false;
      setSyncNudge(null);
      handle?.stop();
      setSyncMode('off');
    };
  }, [userId, groupId, accounts, connect]);
}
