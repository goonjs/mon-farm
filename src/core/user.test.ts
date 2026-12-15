import { describe, expect, it } from 'vitest';

import { linkIdentity, userFromSignIn, type Identity } from './user';

const google: Identity = { provider: 'google', subject: 'google-sub-1' };
const line: Identity = { provider: 'line', subject: 'line-sub-1' };

/**
 * E02-S01 (ACC-1): one logical user, many sign-in identities. The user id is
 * what events, memberships and rules key on; an identity is only a way in.
 */
describe('user model', () => {
  it('a first sign-in makes a user whose id is the auth uid, with that one identity', () => {
    const u = userFromSignIn('uid-1', 'สมชาย', google);
    expect(u).toEqual({ userId: 'uid-1', displayName: 'สมชาย', identities: [google] });
  });

  it('the same Google account on two devices is the same user', () => {
    const phone = userFromSignIn('uid-1', 'สมชาย', google);
    const laptop = userFromSignIn('uid-1', 'สมชาย', { ...google });
    expect(laptop.userId).toBe(phone.userId);
  });

  it('linking a second identity keeps the user and adds the identity', () => {
    const u = userFromSignIn('uid-1', 'สมชาย', google);
    const linked = linkIdentity(u, line);
    expect(linked.userId).toBe('uid-1');
    expect(linked.identities).toEqual([google, line]);
    expect(u.identities).toEqual([google]); // the original is not mutated
  });

  it('linking an identity that is already linked changes nothing', () => {
    const u = linkIdentity(userFromSignIn('uid-1', null, google), line);
    expect(linkIdentity(u, { provider: 'line', subject: 'line-sub-1' })).toBe(u);
  });
});

// E02-q-show-email (owner 2026-12-06): the signed-in email is shown in the menu and on the group picker, so it is kept
// on the user. It is optional: a user stored before this has none, and no field is written when there is none.
describe('the signed-in email', () => {
  it('is kept when the sign-in gave one', () => {
    expect(userFromSignIn('uid-1', 'สมชาย', google, 'somchai@gmail.com').email).toBe('somchai@gmail.com');
  });

  it('is absent, not null or empty, when there is none', () => {
    expect(userFromSignIn('uid-1', 'สมชาย', google)).not.toHaveProperty('email');
    expect(userFromSignIn('uid-1', 'สมชาย', google, null)).not.toHaveProperty('email');
    expect(userFromSignIn('uid-1', 'สมชาย', google, '  ')).not.toHaveProperty('email');
  });

  it('stays when another identity is linked', () => {
    const u = linkIdentity(userFromSignIn('uid-1', 'สมชาย', google, 'somchai@gmail.com'), line);
    expect(u.email).toBe('somchai@gmail.com');
  });
});
