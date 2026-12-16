import { GoogleAuthProvider } from 'firebase/auth';

/** The Google sign-in provider. It always asks which account: a browser profile that already holds one Google account must not sign the person in with it silently (owner 2026-12-16, the invite journey). */
export function googleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}
