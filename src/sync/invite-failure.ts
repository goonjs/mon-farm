/**
 * Why a join failed, as the app says it in Thai (E02-S03 INV-4). The Cloud Function puts its reason in the error's
 * `details.reason` (`functions/src/index.js`); the SDK's own code is the fallback, and a missing network is `offline`.
 */

export type InviteFailure = 'not-found' | 'expired' | 'used' | 'already-member' | 'too-many-attempts' | 'offline' | 'signed-out' | 'unknown';

const REASONS: readonly InviteFailure[] = ['not-found', 'expired', 'used', 'already-member', 'too-many-attempts'];

const BY_CODE: Record<string, InviteFailure> = {
  'functions/not-found': 'not-found',
  'functions/already-exists': 'already-member',
  'functions/resource-exhausted': 'too-many-attempts',
  'functions/unauthenticated': 'signed-out',
  'functions/unavailable': 'offline',
  'functions/deadline-exceeded': 'offline',
};

export function inviteFailureOf(err: unknown): InviteFailure {
  if (err instanceof TypeError) return 'offline'; // fetch could not reach anything
  if (typeof err !== 'object' || err === null) return 'unknown';
  const e = err as { code?: unknown; details?: { reason?: unknown } };
  const reason = e.details?.reason;
  if (typeof reason === 'string' && (REASONS as readonly string[]).includes(reason)) return reason as InviteFailure;
  return (typeof e.code === 'string' && BY_CODE[e.code]) || 'unknown';
}
