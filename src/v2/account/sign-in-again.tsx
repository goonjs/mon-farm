/**
 * E02 SO-2: the account gate's own Google sign-in, handed down to the home's
 * signed-out banner, so a tap there signs in exactly as the gate does: the
 * same account → back in, and sync sends by itself; another account not in
 * this group → the gate's existing group check (SO-3), and this group's unsent
 * events stay on the phone, unsent (they belong to the other user's scope).
 */

import { createContext, useContext, type ReactNode } from 'react';

const SignInAgain = createContext<(() => Promise<void>) | null>(null);

export function SignInAgainProvider({ value, children }: { value: () => Promise<void>; children: ReactNode }) {
  return <SignInAgain.Provider value={value}>{children}</SignInAgain.Provider>;
}

/** The gate's sign-in, or null outside the gate (tests, storybook). */
export function useSignInAgain(): (() => Promise<void>) | null {
  return useContext(SignInAgain);
}
