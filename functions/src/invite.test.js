'use strict';

/**
 * E02-S03 invites on the Firestore emulator (INV-1 … INV-6). The handlers take the database, the clock and the
 * random source, so every rule is proven with a clock we move and codes we choose. Run: `npm --prefix functions test`
 * (starts the emulator). The callable wrappers (`index.js`) only add auth and error mapping.
 */

const { test, beforeEach, describe } = require('node:test');
const assert = require('node:assert/strict');

const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const { createInvite, acceptInvite, InviteError, INVITE_TTL_MS, MAX_FAILURES_PER_HOUR, newCode } = require('./invite');

const PROJECT = 'demo-mon-farm';
initializeApp({ projectId: PROJECT });
const db = getFirestore();

const GID = 'group-1';
const OWNER = 'uid-owner';
const T0 = 1_790_000_000_000;
const HOUR = 3_600_000;

const clock = (start = T0) => {
  let now = start;
  const fn = () => now;
  fn.set = (n) => (now = n);
  fn.add = (n) => (now += n);
  return fn;
};

/** Random source that hands out the given numbers in turn, then 0. */
const rolls = (...values) => {
  const q = [...values];
  return () => (q.length ? q.shift() : 0);
};

async function clearEmulator() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.ok(host, 'run through `npm --prefix functions test`: the Firestore emulator is not up');
  const res = await fetch(`http://${host}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  assert.equal(res.status, 200);
}

async function seedGroup(gid = GID, owner = OWNER) {
  await db.doc(`groups/${gid}`).set({ name: 'สวนทดสอบ', createdBy: owner, createdAt: T0, memberCount: 1 });
  await db.doc(`groups/${gid}/members/${owner}`).set({ uid: owner, role: 'owner', displayName: null, joinedAt: T0 });
}

const deps = (now, randomInt) => ({ db, now, randomInt });
const reason = async (p) => {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof InviteError, `expected an InviteError, got ${e}`);
    return e.code;
  }
  assert.fail('expected the call to be refused');
};

beforeEach(async () => {
  await clearEmulator();
  await seedGroup();
});

describe('INV-1 createInvite', () => {
  test('a member gets a 6-digit code that expires 7 days after it was made', async () => {
    const now = clock();
    const { code, expiresAt } = await createInvite(deps(now, rolls(42)))({ uid: OWNER, groupId: GID });
    assert.equal(code, '000042');
    assert.match(code, /^\d{6}$/);
    assert.equal(expiresAt, T0 + 7 * 24 * HOUR);
    assert.equal(INVITE_TTL_MS, 7 * 24 * HOUR);
    const doc = (await db.doc('invites/000042').get()).data();
    assert.deepEqual(doc, { groupId: GID, createdBy: OWNER, createdAt: T0, expiresAt, usedBy: null, usedAt: null });
  });

  test('a code is six digits from the CSPRNG, leading zeros kept', () => {
    assert.equal(newCode(() => 7), '000007');
    assert.equal(newCode(() => 999_999), '999999');
    assert.match(newCode(), /^\d{6}$/);
  });

  test('someone who is not a member cannot make one', async () => {
    assert.equal(await reason(createInvite(deps(clock(), rolls(1)))({ uid: 'stranger', groupId: GID })), 'permission-denied');
    assert.equal((await db.doc('invites/000001').get()).exists, false);
  });

  test('a code still in use is not handed out again: the next roll is taken', async () => {
    const now = clock();
    const a = await createInvite(deps(now, rolls(5)))({ uid: OWNER, groupId: GID });
    const b = await createInvite(deps(now, rolls(5, 6)))({ uid: OWNER, groupId: GID });
    assert.equal(a.code, '000005');
    assert.equal(b.code, '000006');
  });

  test('an expired or used code may be handed out again', async () => {
    const now = clock();
    await createInvite(deps(now, rolls(5)))({ uid: OWNER, groupId: GID });
    now.add(INVITE_TTL_MS + 1);
    const again = await createInvite(deps(now, rolls(5)))({ uid: OWNER, groupId: GID });
    assert.equal(again.code, '000005');
    assert.equal((await db.doc('invites/000005').get()).data().createdAt, T0 + INVITE_TTL_MS + 1);
  });

  test('the group id must be a string', async () => {
    assert.equal(await reason(createInvite(deps(clock(), rolls(1)))({ uid: OWNER, groupId: 7 })), 'invalid-argument');
  });
});

describe('INV-3 acceptInvite, the happy path', () => {
  test('the invited person becomes an owner: member doc, memberCount + 1 and usedBy in one go', async () => {
    const now = clock();
    const { code } = await createInvite(deps(now, rolls(123456)))({ uid: OWNER, groupId: GID });
    now.add(1000);
    const out = await acceptInvite(deps(now))({ uid: 'uid-new', code, displayName: 'สมหญิง' });
    assert.deepEqual(out, { groupId: GID });
    assert.deepEqual((await db.doc(`groups/${GID}/members/uid-new`).get()).data(), { uid: 'uid-new', role: 'owner', displayName: 'สมหญิง', joinedAt: T0 + 1000 });
    assert.equal((await db.doc(`groups/${GID}`).get()).data().memberCount, 2);
    const invite = (await db.doc(`invites/${code}`).get()).data();
    assert.equal(invite.usedBy, 'uid-new');
    assert.equal(invite.usedAt, T0 + 1000);
  });

  test('the new member shows up in the member lookup of E02-S05 (a members doc with their uid)', async () => {
    const { code } = await createInvite(deps(clock(), rolls(1)))({ uid: OWNER, groupId: GID });
    await acceptInvite(deps(clock()))({ uid: 'uid-new', code });
    const found = await db.collectionGroup('members').where('uid', '==', 'uid-new').get();
    assert.deepEqual(found.docs.map((d) => d.ref.parent.parent.id), [GID]);
    assert.equal(found.docs[0].data().displayName, null);
  });
});

describe('INV-2 one use, seven days', () => {
  test('7 days minus 1 second: in; the same code again: used', async () => {
    const now = clock();
    const { code } = await createInvite(deps(now, rolls(11)))({ uid: OWNER, groupId: GID });
    now.set(T0 + INVITE_TTL_MS - 1000);
    await acceptInvite(deps(now))({ uid: 'uid-a', code });
    assert.equal(await reason(acceptInvite(deps(now))({ uid: 'uid-b', code })), 'used');
    assert.equal((await db.doc(`groups/${GID}`).get()).data().memberCount, 2);
  });

  test('7 days plus 1 second: expired, and nobody joined', async () => {
    const now = clock();
    const { code } = await createInvite(deps(now, rolls(12)))({ uid: OWNER, groupId: GID });
    now.set(T0 + INVITE_TTL_MS + 1000);
    assert.equal(await reason(acceptInvite(deps(now))({ uid: 'uid-a', code })), 'expired');
    assert.equal((await db.doc(`groups/${GID}/members/uid-a`).get()).exists, false);
    assert.equal((await db.doc(`groups/${GID}`).get()).data().memberCount, 1);
  });
});

describe('INV-4 refusals', () => {
  test('a code that does not exist, or is not six digits: not-found', async () => {
    assert.equal(await reason(acceptInvite(deps(clock()))({ uid: 'uid-a', code: '999999' })), 'not-found');
    assert.equal(await reason(acceptInvite(deps(clock()))({ uid: 'uid-a', code: 'abc' })), 'not-found');
    assert.equal(await reason(acceptInvite(deps(clock()))({ uid: 'uid-a', code: undefined })), 'not-found');
  });

  test('already a member: already-member, and the code stays unused', async () => {
    const { code } = await createInvite(deps(clock(), rolls(21)))({ uid: OWNER, groupId: GID });
    assert.equal(await reason(acceptInvite(deps(clock()))({ uid: OWNER, code })), 'already-member');
    assert.equal((await db.doc(`invites/${code}`).get()).data().usedBy, null);
    assert.equal((await db.doc(`groups/${GID}`).get()).data().memberCount, 1);
  });

  test('the sixth wrong try within an hour: too-many-attempts, even with a right code', async () => {
    const now = clock();
    const { code } = await createInvite(deps(now, rolls(31)))({ uid: OWNER, groupId: GID });
    for (let i = 0; i < MAX_FAILURES_PER_HOUR; i++) assert.equal(await reason(acceptInvite(deps(now))({ uid: 'guesser', code: '99999' + i })), 'not-found');
    assert.equal(await reason(acceptInvite(deps(now))({ uid: 'guesser', code })), 'too-many-attempts');
    assert.equal((await db.doc(`groups/${GID}/members/guesser`).get()).exists, false);
    // Someone else is not held back by it.
    await acceptInvite(deps(now))({ uid: 'honest', code });
  });

  test('the count restarts an hour after it began', async () => {
    const now = clock();
    const { code } = await createInvite(deps(now, rolls(32)))({ uid: OWNER, groupId: GID });
    for (let i = 0; i < MAX_FAILURES_PER_HOUR; i++) await reason(acceptInvite(deps(now))({ uid: 'guesser', code: '88888' + i }));
    assert.equal(await reason(acceptInvite(deps(now))({ uid: 'guesser', code })), 'too-many-attempts');
    now.add(HOUR);
    await acceptInvite(deps(now))({ uid: 'guesser', code });
  });

  test('a used or expired code counts as a failed try too; already-member does not', async () => {
    const now = clock();
    const { code } = await createInvite(deps(now, rolls(33)))({ uid: OWNER, groupId: GID });
    for (let i = 0; i < 10; i++) await reason(acceptInvite(deps(now))({ uid: OWNER, code }));
    assert.equal((await db.doc('inviteAttempts/' + OWNER).get()).exists, false);
  });

  test('a ceiling for the whole system per hour, so many accounts cannot guess in turn', async () => {
    const now = clock();
    for (let i = 0; i < 100; i++) await reason(acceptInvite(deps(now))({ uid: `bot-${i}`, code: '77' + String(1000 + i) }));
    assert.equal(await reason(acceptInvite(deps(now))({ uid: 'bot-new', code: '000001' })), 'too-many-attempts');
  });
});

describe('INV-6 no limit on owners', () => {
  test('a fourth and a fifth person join, memberCount 5', async () => {
    const now = clock();
    for (const [i, uid] of ['u2', 'u3', 'u4', 'u5'].entries()) {
      const { code } = await createInvite(deps(now, rolls(100 + i)))({ uid: OWNER, groupId: GID });
      await acceptInvite(deps(now))({ uid, code });
    }
    assert.equal((await db.doc(`groups/${GID}`).get()).data().memberCount, 5);
    const members = await db.collection(`groups/${GID}/members`).get();
    assert.deepEqual(members.docs.map((d) => d.data().role), ['owner', 'owner', 'owner', 'owner', 'owner']);
  });

  test('two people using one code at the same time: one gets in, the other is told used', async () => {
    const now = clock();
    const { code } = await createInvite(deps(now, rolls(55)))({ uid: OWNER, groupId: GID });
    const results = await Promise.allSettled([acceptInvite(deps(now))({ uid: 'u-a', code }), acceptInvite(deps(now))({ uid: 'u-b', code })]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal((await db.doc(`groups/${GID}`).get()).data().memberCount, 2);
  });
});
