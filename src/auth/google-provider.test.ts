import { describe, expect, it } from 'vitest';

import { googleProvider } from './google-provider';

// Owner 2026-12-16: a person with another Google account in the same browser must be asked which one to use,
// never silently signed in with the one the profile happens to hold (the invite journey).
describe('googleProvider', () => {
  it('always asks which Google account', () => {
    expect(googleProvider().getCustomParameters()).toEqual({ prompt: 'select_account' });
  });
});
