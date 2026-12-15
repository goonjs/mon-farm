'use strict';

/**
 * Group invites (E02-S03, architecture §Callable functions — รหัสเชิญ). The logic is plain functions over the
 * Firestore Admin API with the database, the clock and the random source passed in, so the emulator tests move time and
 * choose codes; `index.js` only adds sign-in and error mapping.
 *
 *   invites/{code}          { groupId, createdBy, createdAt, expiresAt, usedBy, usedAt }   (functions only)
 *   inviteAttempts/{uid}    { failures, windowStart }                                      (functions only)
 *   inviteAttempts/__all    the same, for the whole system
 *
 * Times are epoch milliseconds, like the rest of the group documents. Nothing here is reachable by a client except
 * through the callable wrappers: `firestore.rules` closes `invites` and `inviteAttempts`.
 */

const crypto = require('node:crypto');
const { FieldValue } = require('firebase-admin/firestore');

const DAY_MS = 24 * 60 * 60 * 1000;
/** A code lives 7 days (D-25) and is used once. */
const INVITE_TTL_MS = 7 * DAY_MS;
/** Wrong tries per person per hour, and for everyone together (many Google accounts can guess in turn). */
const MAX_FAILURES_PER_HOUR = 5;
const MAX_FAILURES_ALL_PER_HOUR = 100;
const WINDOW_MS = 60 * 60 * 1000;
const ALL = '__all';
const CODE_TRIES = 20;

/** `code` is the reason a client turns into Thai: not-found · expired · used · already-member · too-many-attempts · permission-denied · invalid-argument. */
class InviteError extends Error {
  constructor(code) {
    super(code);
    this.name = 'InviteError';
    this.code = code;
  }
}

/** Six digits from the CSPRNG, leading zeros kept. */
function newCode(randomInt = crypto.randomInt) {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

const isCode = (v) => typeof v === 'string' && /^\d{6}$/.test(v);

/** `createInvite({ uid, groupId })` → `{ code, expiresAt }`; only a member of the group may. */
function createInvite({ db, now = Date.now, randomInt = crypto.randomInt }) {
  return async ({ uid, groupId }) => {
    if (typeof groupId !== 'string' || !groupId) throw new InviteError('invalid-argument');
    const member = await db.doc(`groups/${groupId}/members/${uid}`).get();
    if (!member.exists) throw new InviteError('permission-denied');
    for (let i = 0; i < CODE_TRIES; i++) {
      const code = newCode(randomInt);
      const ref = db.doc(`invites/${code}`);
      const made = await db.runTransaction(async (tx) => {
        const at = now();
        const held = await tx.get(ref);
        // A code still waiting for someone is never handed out twice; an expired or used one may be.
        if (held.exists && held.data().usedBy === null && held.data().expiresAt > at) return null;
        const invite = { groupId, createdBy: uid, createdAt: at, expiresAt: at + INVITE_TTL_MS, usedBy: null, usedAt: null };
        tx.set(ref, invite);
        return { code, expiresAt: invite.expiresAt };
      });
      if (made) return made;
    }
    throw new Error('Could not find a free invite code.');
  };
}

/** Failures counted in the current hour for `id`; a window older than an hour counts as none. */
async function failuresOf(db, id, at) {
  const snap = await db.doc(`inviteAttempts/${id}`).get();
  const d = snap.exists ? snap.data() : null;
  return d && at - d.windowStart < WINDOW_MS ? d : null;
}

async function addFailure(db, id, at) {
  await db.runTransaction(async (tx) => {
    const ref = db.doc(`inviteAttempts/${id}`);
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() : null;
    const open = d && at - d.windowStart < WINDOW_MS;
    tx.set(ref, open ? { failures: d.failures + 1, windowStart: d.windowStart } : { failures: 1, windowStart: at });
  });
}

/**
 * `acceptInvite({ uid, code, displayName? })` → `{ groupId }`. A wrong, expired or used code counts as a failed try;
 * being a member already does not. Joining writes the member (always `owner`, ACC-4), `memberCount + 1` and the code's
 * `usedBy` in one transaction.
 */
function acceptInvite({ db, now = Date.now }) {
  return async ({ uid, code, displayName }) => {
    const at = now();
    const mine = await failuresOf(db, uid, at);
    const all = await failuresOf(db, ALL, at);
    if ((mine && mine.failures >= MAX_FAILURES_PER_HOUR) || (all && all.failures >= MAX_FAILURES_ALL_PER_HOUR)) throw new InviteError('too-many-attempts');

    try {
      if (!isCode(code)) throw new InviteError('not-found');
      const name = typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 80) : null;
      return await db.runTransaction(async (tx) => {
        const inviteRef = db.doc(`invites/${code}`);
        const invite = await tx.get(inviteRef);
        if (!invite.exists) throw new InviteError('not-found');
        const { groupId, expiresAt, usedBy } = invite.data();
        if (usedBy) throw new InviteError('used');
        if (expiresAt <= at) throw new InviteError('expired');
        const memberRef = db.doc(`groups/${groupId}/members/${uid}`);
        const groupRef = db.doc(`groups/${groupId}`);
        const [member, group] = await Promise.all([tx.get(memberRef), tx.get(groupRef)]);
        if (member.exists) throw new InviteError('already-member');
        if (!group.exists) throw new InviteError('not-found');
        tx.set(memberRef, { uid, role: 'owner', displayName: name, joinedAt: at });
        tx.update(groupRef, { memberCount: FieldValue.increment(1) });
        tx.update(inviteRef, { usedBy: uid, usedAt: at });
        return { groupId };
      });
    } catch (err) {
      // The transaction rolled back, so the try is counted on its own.
      if (err instanceof InviteError && err.code !== 'already-member') {
        await addFailure(db, uid, at);
        await addFailure(db, ALL, at);
      }
      throw err;
    }
  };
}

module.exports = { createInvite, acceptInvite, InviteError, newCode, INVITE_TTL_MS, MAX_FAILURES_PER_HOUR, MAX_FAILURES_ALL_PER_HOUR };
