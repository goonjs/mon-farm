import { describe, expect, it } from 'vitest';

import { createGroupWrites, decideEntry, EmptyGroupNameError, groupWithMostSales, newGroup, orderForPicker, type Membership } from './group';

const somchai = { userId: 'uid-1', displayName: 'สมชาย' };
const m = (groupId: string, userId = 'uid-1'): Membership => ({ groupId, userId, name: `กลุ่ม ${groupId}`, role: 'owner' });

/**
 * E02-S02 (ACC-2…ACC-4, D-24). Where the app opens is decided from the
 * memberships kept on the device, so it is the same answer offline.
 */
describe('decideEntry', () => {
  it('no group: only create or join — nothing to record into (AC3)', () => {
    expect(decideEntry([], 'uid-1')).toEqual({ kind: 'start' });
  });

  it('one group: straight in, no picker (AC2)', () => {
    expect(decideEntry([m('g1')], 'uid-1')).toEqual({ kind: 'enter', groupId: 'g1' });
  });

  it('two or more: the picker (E02-S04), never a silent choice', () => {
    expect(decideEntry([m('g1'), m('g2')], 'uid-1')).toEqual({ kind: 'pick' });
  });

  it("counts only the signed-in user's groups: another account's group on this device is not entered (review F5)", () => {
    expect(decideEntry([m('g-other', 'uid-2')], 'uid-1')).toEqual({ kind: 'start' });
    expect(decideEntry([m('g-other', 'uid-2'), m('g1')], 'uid-1')).toEqual({ kind: 'enter', groupId: 'g1' });
  });
});

describe('newGroup', () => {
  it('makes the creator its owner, under a locally minted id (AC1, ACC-4)', () => {
    const { membership, op } = newGroup('g-local', '  สวนบ้านนา ', somchai, 1_790_000_000_000);
    expect(membership).toEqual({ groupId: 'g-local', userId: 'uid-1', name: 'สวนบ้านนา', role: 'owner' });
    expect(op).toEqual({
      op: 'create_group',
      groupId: 'g-local',
      name: 'สวนบ้านนา',
      createdBy: 'uid-1',
      displayName: 'สมชาย',
      createdAt: 1_790_000_000_000,
    });
  });

  it('refuses an empty or blank name', () => {
    expect(() => newGroup('g', '   ', somchai, 0)).toThrow(EmptyGroupNameError);
  });
});

describe('createGroupWrites', () => {
  it('is the group doc and the creator\'s own owner member doc — nobody else', () => {
    const { op } = newGroup('g-local', 'สวนบ้านนา', somchai, 5);
    expect(createGroupWrites(op)).toEqual({
      group: { path: 'groups/g-local', data: { name: 'สวนบ้านนา', createdBy: 'uid-1', createdAt: 5, memberCount: 1 } },
      member: { path: 'groups/g-local/members/uid-1', data: { uid: 'uid-1', role: 'owner', displayName: 'สมชาย', joinedAt: 5 } },
    });
  });
});

/**
 * E02-S05 AC3 as changed by the owner 2026-12-06: "I checked and confirmed I used the same account but don't see
 * the sync data. I think now there is a conflict of data. If you need to fix, use one that has the most sales."
 */
describe('groupWithMostSales', () => {
  it('opens the group with the most sales, not the oldest', () => {
    expect(groupWithMostSales([{ groupId: 'g-1', sales: 0 }, { groupId: 'g-2', sales: 7 }, { groupId: 'g-3', sales: 3 }])).toBe('g-2');
  });

  it('on a tie, the newest (the greatest id: ids are time-ordered)', () => {
    expect(groupWithMostSales([{ groupId: 'g-1', sales: 4 }, { groupId: 'g-3', sales: 4 }, { groupId: 'g-2', sales: 4 }])).toBe('g-3');
    expect(groupWithMostSales([{ groupId: 'g-1', sales: 0 }, { groupId: 'g-2', sales: 0 }])).toBe('g-2');
  });

  it('one group is that group; none is null', () => {
    expect(groupWithMostSales([{ groupId: 'g-1', sales: 0 }])).toBe('g-1');
    expect(groupWithMostSales([])).toBeNull();
  });
});

/** E02-S04 M6: the picker lists the group used last on top, then the others newest first. */
describe('orderForPicker', () => {
  const ms = [m('g-1'), m('g-3'), m('g-2')];
  it('last used first, the rest newest first', () => {
    expect(orderForPicker(ms, 'g-2').map((x) => x.groupId)).toEqual(['g-2', 'g-3', 'g-1']);
  });
  it('none used yet (or a group no longer kept): newest first', () => {
    expect(orderForPicker(ms, null).map((x) => x.groupId)).toEqual(['g-3', 'g-2', 'g-1']);
    expect(orderForPicker(ms, 'g-9').map((x) => x.groupId)).toEqual(['g-3', 'g-2', 'g-1']);
  });
});
