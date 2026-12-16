import { getFunctions, httpsCallable } from 'firebase/functions';

import { firebaseApp, syncAvailable } from '../auth/firebase-web';

/** Region of `functions/src/index.js`. */
const REGION = 'asia-southeast1';

export async function acceptInviteCall(code: string): Promise<{ groupId: string }> {
  // A build with no backend cannot join a group: say "unavailable" the way the SDK would.
  if (!syncAvailable) throw Object.assign(new Error('no backend'), { code: 'functions/unavailable' });
  const call = httpsCallable<{ code: string }, { groupId: string }>(getFunctions(firebaseApp(), REGION), 'acceptInvite');
  return (await call({ code })).data;
}
