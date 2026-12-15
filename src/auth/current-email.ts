/**
 * The email of the Firebase session this device holds, for a user stored before emails were kept (E02-q-show-email).
 * Web only (`current-email.web.ts`); anywhere else there is no Firebase session to ask, so none.
 */

export async function currentEmail(): Promise<string | null> {
  return null;
}
