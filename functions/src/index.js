'use strict';

/**
 * The callable functions of mon-farm (E02-S03): `createInvite` and `acceptInvite`. Thin: sign-in is required, the
 * caller's uid comes from the auth token (never from the request), and an `InviteError` becomes an HttpsError whose
 * `details.reason` is the code the app turns into Thai. The rules are in `invite.js`.
 *
 * Region: asia-southeast1 (Singapore). The data stays where it is; Cloud Functions in Bangkok is not confirmed
 * (architecture, M9).
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const { createInvite, acceptInvite, InviteError } = require('./invite');

initializeApp();
const db = () => getFirestore();

const REGION = 'asia-southeast1';

const CODES = {
  'not-found': 'not-found',
  expired: 'failed-precondition',
  used: 'failed-precondition',
  'already-member': 'already-exists',
  'too-many-attempts': 'resource-exhausted',
  'permission-denied': 'permission-denied',
  'invalid-argument': 'invalid-argument',
};

function toHttps(err) {
  if (err instanceof InviteError) return new HttpsError(CODES[err.code] ?? 'internal', err.code, { reason: err.code });
  console.error('invite function failed', err);
  return new HttpsError('internal', 'internal');
}

function uidOf(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'unauthenticated', { reason: 'unauthenticated' });
  return request.auth.uid;
}

exports.createInvite = onCall({ region: REGION, minInstances: 0 }, async (request) => {
  const uid = uidOf(request);
  try {
    return await createInvite({ db: db() })({ uid, groupId: request.data?.groupId });
  } catch (err) {
    throw toHttps(err);
  }
});

exports.acceptInvite = onCall({ region: REGION, minInstances: 0 }, async (request) => {
  const uid = uidOf(request);
  try {
    return await acceptInvite({ db: db() })({ uid, code: request.data?.code, displayName: request.auth.token?.name });
  } catch (err) {
    throw toHttps(err);
  }
});
