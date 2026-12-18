/**
 * The `acceptInvite` Cloud Function (E02-S03), called as the signed-in user. Platform files:
 *   invite-call.web.ts    — the Firebase JS SDK's callable (region asia-southeast1, as `functions/src/index.js`)
 *   invite-call.native.ts — not built (no native Google sign-in yet): always "unavailable"
 * It rejects with the SDK's raw error; `inviteFailureOf` turns that into a reason the app says in Thai.
 */

/** Ambient declaration only — see the matching note in `src/auth/google.ts`. */
export declare function acceptInviteCall(code: string): Promise<{ groupId: string }>;
