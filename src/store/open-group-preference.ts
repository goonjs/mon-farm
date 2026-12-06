/**
 * The group this device opens for a user (E02-S05 AC3, owner 2026-12-06). When the server lists several
 * groups, the app opens the one with the most sales; that choice is kept here so the next start, which does
 * not ask the server again, opens the same group instead of the oldest. It belongs to the DEVICE: not an
 * event, never synced. Never throws: nothing stored (or no storage) reads as null.
 */

import { deviceSettings } from './device-settings';
import type { GroupId, UserId } from '../core/types';

const key = (userId: UserId) => `mon-farm:open-group:${userId}`;

export function readOpenGroup(userId: UserId): GroupId | null {
  return deviceSettings.get(key(userId)) || null;
}

export function writeOpenGroup(userId: UserId, groupId: GroupId): void {
  deviceSettings.set(key(userId), groupId);
}

/** Back to "no choice made": the oldest group opens again (E02-S04 will use this when a person picks another). */
export function forgetOpenGroup(userId: UserId): void {
  deviceSettings.set(key(userId), '');
}
