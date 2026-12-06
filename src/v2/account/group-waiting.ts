/**
 * What still waits to be sent from this device, per group, for the picker (E02-S04 M6 "รอส่ง N"). Counted like the
 * header's pill (`waitingCount`), once per group. A read that fails counts as none: the picker must still open.
 */

import { waitingCount } from '../../core/scope';
import type { GroupId, UserId } from '../../core/types';
import type { AccountStore } from '../../store/account';
import { store } from '../../store/store';

export async function waitingByGroup(accounts: AccountStore, userId: UserId, groupIds: readonly GroupId[]): Promise<Map<GroupId, number>> {
  const out = new Map<GroupId, number>();
  try {
    const [events, ops] = await Promise.all([store.pending(), accounts.pendingOps()]);
    for (const groupId of groupIds) out.set(groupId, waitingCount({ userId, groupId }, events, ops));
  } catch (err) {
    console.warn('What waits to be sent could not be counted for the group picker.', err);
  }
  return out;
}
