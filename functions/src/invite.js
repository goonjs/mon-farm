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
/** A group id as the app makes it (uuid-style): no slash, so it can only ever name one document. */
const GROUP_ID = /^[A-Za-z0-9_-]{1,128}$/;
/** Many calls at once fight for the same two counter documents; give each transaction room to retry. */
const TX = { maxAttempts: 40 };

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
    if (typeof groupId !== 'string' || !GROUP_ID.test(groupId)) throw new InviteError('invalid-argument');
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

/**
 * Reserves one try for `uid` and for the whole system, in ONE transaction, before the code is looked at (review B1 of
 * PR #363). Parallel calls queue on the two counter documents, so at most the limit are ever let through, however
 * many arrive at once. Refuses with too-many-attempts when either count is full. Returns the windows it counted in,
 * so a try can be given back.
 */
async function reserve(db, uid, at, limits) {
  const ids = [[uid, limits.perUser], [ALL, limits.all]];
  return db.runTransaction(async (tx) => {
    const snaps = await Promise.all(ids.map(([id]) => tx.get(db.doc(`inviteAttempts/${id}`))));
    const windows = {};
    ids.forEach(([id, limit], i) => {
      const d = snaps[i].exists ? snaps[i].data() : null;
      const open = d && at - d.windowStart < WINDOW_MS;
      if (open && d.failures >= limit) throw new InviteError('too-many-attempts');
      windows[id] = open ? { failures: d.failures + 1, windowStart: d.windowStart } : { failures: 1, windowStart: at };
    });
    for (const [id] of ids) tx.set(db.doc(`inviteAttempts/${id}`), windows[id]);
    return Object.fromEntries(ids.map(([id]) => [id, windows[id].windowStart]));
  }, TX);
}

/** Gives a reserved try back (a good code, or being a member already): only if the same window is still open. */
async function release(db, reserved) {
  await db.runTransaction(async (tx) => {
    const refs = Object.keys(reserved).map((id) => db.doc(`inviteAttempts/${id}`));
    const snaps = await Promise.all(refs.map((r) => tx.get(r)));
    snaps.forEach((snap, i) => {
      const d = snap.exists ? snap.data() : null;
      if (d && d.windowStart === reserved[Object.keys(reserved)[i]] && d.failures > 0) tx.set(refs[i], { failures: d.failures - 1, windowStart: d.windowStart });
    });
  }, TX);
}

/**
 * `acceptInvite({ uid, code, displayName? })` → `{ groupId }`. Every call reserves a try first; a good code (or being a
 * member already) gives it back, so what stays counted is wrong, expired and used codes. Joining writes the member
 * (always `owner`, ACC-4), `memberCount + 1` and the code's `usedBy` in one transaction.
 * `limits` is for tests only.
 */
function acceptInvite({ db, now = Date.now, limits = { perUser: MAX_FAILURES_PER_HOUR, all: MAX_FAILURES_ALL_PER_HOUR } }) {
  return async ({ uid, code, displayName }) => {
    const at = now();
    const reserved = await reserve(db, uid, at, limits);
    let keep = true;
    try {
      if (!isCode(code)) throw new InviteError('not-found');
      const name = typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 80) : null;
      const out = await db.runTransaction(async (tx) => {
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
      }, TX);
      keep = false;
      return out;
    } catch (err) {
      // Not the person's fault (already a member, or a failure of ours): the try is given back.
      if (!(err instanceof InviteError) || err.code === 'already-member') keep = false;
      throw err;
    } finally {
      if (!keep) await release(db, reserved).catch((e) => console.error('could not give a try back', e));
    }
  };
}

module.exports = { createInvite, acceptInvite, InviteError, newCode, INVITE_TTL_MS, MAX_FAILURES_PER_HOUR, MAX_FAILURES_ALL_PER_HOUR };
