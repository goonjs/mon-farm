import { describe, expect, it } from 'vitest';

import { inviteFailureOf } from './invite-failure';

// E02-S03 INV-4: the callable's refusals become the reasons the app says in Thai. The server puts the reason in
// `details.reason` (functions/src/index.js); the SDK error code is the fallback.
const sdk = (code: string, reason?: string) => Object.assign(new Error(code), { code: `functions/${code}`, details: reason ? { reason } : undefined });

describe('inviteFailureOf', () => {
  it('reads the reason the server sent', () => {
    expect(inviteFailureOf(sdk('not-found', 'not-found'))).toBe('not-found');
    expect(inviteFailureOf(sdk('failed-precondition', 'expired'))).toBe('expired');
    expect(inviteFailureOf(sdk('failed-precondition', 'used'))).toBe('used');
    expect(inviteFailureOf(sdk('already-exists', 'already-member'))).toBe('already-member');
    expect(inviteFailureOf(sdk('resource-exhausted', 'too-many-attempts'))).toBe('too-many-attempts');
  });

  it('falls back on the SDK code when there is no reason', () => {
    expect(inviteFailureOf(sdk('not-found'))).toBe('not-found');
    expect(inviteFailureOf(sdk('already-exists'))).toBe('already-member');
    expect(inviteFailureOf(sdk('resource-exhausted'))).toBe('too-many-attempts');
    expect(inviteFailureOf(sdk('unauthenticated'))).toBe('signed-out');
  });

  it('no network, a timeout or an unavailable server: offline', () => {
    expect(inviteFailureOf(sdk('unavailable'))).toBe('offline');
    expect(inviteFailureOf(sdk('deadline-exceeded'))).toBe('offline');
    expect(inviteFailureOf(new TypeError('Failed to fetch'))).toBe('offline');
  });

  it('anything else, or a reason we do not know: unknown', () => {
    expect(inviteFailureOf(sdk('internal'))).toBe('unknown');
    expect(inviteFailureOf(sdk('failed-precondition', 'something-new'))).toBe('unknown');
    expect(inviteFailureOf('boom')).toBe('unknown');
    expect(inviteFailureOf(undefined)).toBe('unknown');
  });
});
