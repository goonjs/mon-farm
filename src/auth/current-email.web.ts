import { authAvailable, firebaseAuth } from './firebase-web';

/** The restored Firebase session's email; null when there is no session or no backend. Never throws. */
export async function currentEmail(): Promise<string | null> {
  try {
    if (!authAvailable) return null;
    const auth = firebaseAuth();
    await auth.authStateReady();
    return auth.currentUser?.email ?? null;
  } catch {
    return null;
  }
}
