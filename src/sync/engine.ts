/**
 * The sync engine (E01-S09; architecture §Sync engine).
 *
 * The local store owns durability; the backend is where phones meet. Push
 * sends the outbox as create-only documents and marks events synced only once
 * the server confirmed them. Pull stores other phones' events verbatim and
 * idempotently. Both are safe to repeat, which is what makes a force-close at
 * any point harmless (NFR-2).
 *
 * Errors come in two kinds. Transient ones (network, timeout, session) retry
 * on their own with backoff and show as Pending Sync — being offline is the
 * normal case, not an error. Permanent ones (refused by the rules, integrity)
 * show as an error with a retry action and wait for it (D-3). Local data is
 * never changed by either.
 *
 * Scope: an engine serves one signed-in user in one open group. It sends only
 * that user's events of that group, and only once the group exists on the
 * server: a pending `create_group` op is sent first (the rules let only
 * members write events), then the events. Anything else on the device (another
 * account's events, another group, events from before groups existed) is
 * neither sent nor counted as waiting.
 */

import { canonicalJson } from '../core/canonical';
import { FINANCE_SCOPE, hasGroupMin } from '../core/finance-scope';
import type { CreateGroupOp } from '../core/group';
import { belongsTo, waitingCount, type Scope } from '../core/scope';
import type { EventId, GroupId, SaleEvent } from '../core/types';
import type { AccountStore } from '../store/account';
import { sameEvent } from '../store/append-rule';
import { IntegrityError } from '../store/errors';
import type { EventStore } from '../store/store';
import { uploadMedia, type MediaQueue, type RemoteMedia } from './media';
import { isTransient, RemoteError, type PullToken, type PulledDoc, type RemoteEvents, type RemoteGroups } from './remote';

/** Firestore's limit for one write batch. */
export const BATCH_SIZE = 500;
export const ACK_TIMEOUT_MS = 30_000;
/**
 * Re-read window behind the cursor. `receivedAt` is the server's commit time, so stamps follow
 * commit order; the window only covers two commits finishing out of order, which is seconds,
 * not minutes. Two minutes is that with a wide margin. Re-reading is harmless (idempotent), a
 * bigger window only costs downloads.
 */
export const PULL_OVERLAP_MS = 2 * 60_000;
/** Documents per pull page; the cursor moves after every page. */
export const PULL_PAGE = 500;
/** One page of a (possibly first, full) download may take longer than a write ack. */
export const PULL_TIMEOUT_MS = 60_000;
export const APPEND_DEBOUNCE_MS = 2_000;
/**
 * After a permanent error (denied, invalid, integrity ...) nothing else would ever try again on its own,
 * yet the cause is often fixed outside the app (rules deployed, database created, membership added).
 * So one full attempt every five minutes (plus up to a minute of jitter), never faster; each is a
 * check, a pull and the sends, and stops with the engine.
 */
export const SLOW_RETRY_MS = 5 * 60_000;
export const SLOW_RETRY_JITTER_MS = 60_000;
/** The app coming to the foreground retries a permanent error at once, but not more often than this. */
export const NUDGE_MIN_MS = 30_000;
/**
 * The cursor of a device that has pulled but found nothing to remember (a new,
 * empty group): 0 means "never pulled", and the pull-from-the-start rule
 * (`since` 0) is unchanged. The points wizard waits for it (E01-S09, D-83).
 */
export const FIRST_PULL_DONE = 1;

export function backoffMs(attempt: number, random: () => number = Math.random): number {
  return Math.min(60_000, 2_000 * 2 ** Math.min(attempt, 10)) + Math.floor(random() * 1_000);
}

export type SyncState = 'synced' | 'pending' | 'error';
/** `denied`: the rules refused (e.g. no longer a member). `integrity`: one id, two contents. */
export type SyncError = 'denied' | 'integrity' | 'invalid';

export interface SyncStatus {
  readonly state: SyncState;
  /** Events still in this phone's outbox, plus files not yet uploaded. */
  readonly pending: number;
  readonly error?: SyncError;
  /**
   * E02 SO-1: the last run was refused as `unauthenticated` — the Google sign-in is gone (no
   * signed-in user, or another one). Still pending and still retried, so sending resumes by
   * itself once the same user signs in again (SO-2). Offline and `denied` never set it.
   */
  readonly signedOut?: true;
}

/** Where pull resumes: the newest `receivedAt` already stored. */
export interface CursorStore {
  get(): Promise<number>;
  set(value: number): Promise<void>;
  /**
   * Ids of documents the server holds with other content than ours. The cursor moves past them, so
   * without this a restart would forget the integrity error. Optional: a cursor that cannot keep them
   * (tests) just keeps them in memory.
   */
  getCorrupt?(): Promise<EventId[]>;
  setCorrupt?(ids: readonly EventId[]): Promise<void>;
}

export class MemoryCursor implements CursorStore {
  private value = 0;
  private corrupt: EventId[] = [];
  async get() {
    return this.value;
  }
  async set(value: number) {
    this.value = value;
  }
  async getCorrupt() {
    return [...this.corrupt];
  }
  async setCorrupt(ids: readonly EventId[]) {
    this.corrupt = [...ids];
  }
}

/** The store's own cursor, so a restart resumes pulling instead of re-downloading the group. */
export const storeCursor = (
  store: Pick<EventStore, 'syncCursor' | 'setSyncCursor' | 'syncCorrupt' | 'setSyncCorrupt'>,
  groupId: GroupId,
): CursorStore => ({
  get: () => store.syncCursor(groupId),
  set: (value) => store.setSyncCursor(groupId, value),
  getCorrupt: () => store.syncCorrupt(groupId),
  setCorrupt: (ids) => store.setSyncCorrupt(groupId, ids),
});

export type SyncStore = Pick<EventStore, 'pending' | 'markSynced' | 'insertPulled' | 'load'>;

export interface SyncDeps {
  readonly store: SyncStore;
  /** Where the pending `create_group` ops wait (E02-S02). */
  readonly accounts: Pick<AccountStore, 'pendingOps' | 'completeOp'>;
  readonly scope: Scope;
  readonly remote: RemoteEvents & RemoteGroups;
  readonly cursor: CursorStore;
  /** Called after every successful pull (and so after the first one). */
  readonly onPulled?: () => void;
  /** Called when the group's `create_group` was sent and cleared: the points wizard stops treating it as only-here. */
  readonly onChanged?: () => void;
  /** How long to wait for a server ack before treating it as lost; tests shorten it. */
  readonly ackTimeoutMs?: number;
  /** Documents per pull page; tests make it small. */
  readonly pullPageSize?: number;
  /**
   * Runs before every push (E01-S28): the app writes the group's minimum (`app_min`) for money that has
   * none yet. If it fails, that group's money is held (see `push`) and the run is retried; nothing else waits.
   */
  readonly beforePush?: () => Promise<unknown>;
  /** Files follow their `media.add` events, with the same retry rules (E01-S12). */
  readonly media?: { readonly queue: MediaQueue; readonly remote: RemoteMedia };
  readonly random?: () => number;
}

class Permanent extends Error {
  constructor(readonly kind: SyncError) {
    super(kind);
  }
}

export class SyncEngine {
  private current: SyncStatus = { state: 'synced', pending: 0 };
  private listeners = new Set<(s: SyncStatus) => void>();
  private running: Promise<void> | null = null;
  private again = false;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pokeTimer: ReturnType<typeof setTimeout> | null = null;
  private slowTimer: ReturnType<typeof setTimeout> | null = null;
  /** The last run ended in a permanent error: the slow retry and `nudge()` apply. */
  private permanentFailure = false;
  private lastAttemptAt = 0;
  private stopped = false;
  private readonly ackMs: number;
  private readonly pullMs: number;
  private readonly pageSize: number;
  /** Events the server refused as invalid: kept locally, not re-sent every run, tried again by `retry()`. */
  private rejected = new Set<EventId>();
  /**
   * Our events the server holds with other content: re-sending cannot fix them, so they are skipped
   * like `rejected` (by push, the slow retry and `nudge()`), shown as `integrity`, and tried again
   * only by `retry()` or a restart.
   */
  private conflicting = new Set<EventId>();
  /** Pulled ids the server holds with other content than ours; shown until a retry finds them fixed. */
  private corrupt = new Set<EventId>();
  private corruptLoaded = false;
  /** The last push held this group's money back: no group minimum yet (E01-S28, review N3). */
  private heldMoney = false;

  constructor(private readonly deps: SyncDeps) {
    this.ackMs = deps.ackTimeoutMs ?? ACK_TIMEOUT_MS;
    this.pullMs = deps.ackTimeoutMs ?? PULL_TIMEOUT_MS;
    this.pageSize = deps.pullPageSize ?? PULL_PAGE;
  }

  status(): SyncStatus {
    return this.current;
  }

  subscribe(listener: (s: SyncStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Push then pull. Safe to call from every trigger (launch, back online,
   * app active, after an append): a call while a run is going folds into
   * one follow-up run.
   */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.runOnce();
        } while (this.again && !this.stopped);
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  /** The retry action: forget the backoff, re-check corrupt docs, and sync now. */
  async retry(): Promise<void> {
    this.attempt = 0;
    this.stopped = false;
    this.rejected.clear();
    this.conflicting.clear();
    await this.loadCorrupt();
    const before = this.corrupt.size;
    for (const id of [...this.corrupt]) {
      const there = await withTimeout(this.deps.remote.fetch(id), this.ackMs).catch(() => undefined);
      if (!there) continue;
      try {
        await this.deps.store.insertPulled(there);
        this.corrupt.delete(id);
      } catch (err) {
        if (!(err instanceof IntegrityError)) throw err;
      }
    }
    if (this.corrupt.size !== before) await this.saveCorrupt();
    return this.sync();
  }

  private async loadCorrupt(): Promise<void> {
    if (this.corruptLoaded) return;
    for (const id of (await this.deps.cursor.getCorrupt?.()) ?? []) this.corrupt.add(id);
    this.corruptLoaded = true;
  }

  private async saveCorrupt(): Promise<void> {
    await this.deps.cursor.setCorrupt?.([...this.corrupt].sort());
  }

  /** Ids whose server copy differs from the stored one (integrity errors). */
  integrityIds(): EventId[] {
    return [...this.corrupt].sort();
  }

  /** A local append happened: sync soon, once, however many appends follow. */
  poke(): void {
    if (this.pokeTimer) clearTimeout(this.pokeTimer);
    this.pokeTimer = setTimeout(() => {
      this.pokeTimer = null;
      this.sync().catch(() => undefined); // failure already scheduled its retry
    }, APPEND_DEBOUNCE_MS);
  }

  /**
   * The app came to the foreground. Retries a permanent error now (it may have been fixed while the
   * app was away), at most every `NUDGE_MIN_MS`; does nothing otherwise, so it is safe on every
   * `visibilitychange`.
   */
  nudge(): void {
    if (this.stopped || !this.permanentFailure || this.running) return;
    if (Date.now() - this.lastAttemptAt < NUDGE_MIN_MS) return;
    this.sync().catch(() => undefined);
  }

  /** Documents from a realtime listener; same rules as a pull. */
  async ingest(docs: readonly PulledDoc[]): Promise<void> {
    await this.loadCorrupt();
    await this.store(docs);
    if (this.corrupt.size) await this.settle({});
  }

  /** No more timers, even from a run still in flight. `retry()` starts again. */
  stop(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.pokeTimer) clearTimeout(this.pokeTimer);
    if (this.slowTimer) clearTimeout(this.slowTimer);
    this.retryTimer = this.pokeTimer = this.slowTimer = null;
  }

  private async runOnce(): Promise<void> {
    if (this.stopped) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.slowTimer) clearTimeout(this.slowTimer);
    this.retryTimer = this.slowTimer = null;
    this.permanentFailure = false;
    this.lastAttemptAt = Date.now();
    try {
      await this.runBody();
    } finally {
      this.armSlowRetry();
    }
  }

  /**
   * Rejected events are not re-included by the slow retry: an event the server called invalid stays
   * invalid unless it is edited, and re-sending it costs one write and one read each time. Only
   * `retry()` (the owner's action) or a restart tries them again. What the slow retry does re-test
   * is everything else that can be fixed from outside: rules, database, membership, session.
   */
  private armSlowRetry(): void {
    if (this.stopped || !this.permanentFailure || this.retryTimer || this.slowTimer) return;
    const delay = SLOW_RETRY_MS + Math.floor((this.deps.random ?? Math.random)() * SLOW_RETRY_JITTER_MS);
    this.slowTimer = setTimeout(() => {
      this.slowTimer = null;
      this.sync().catch(() => undefined); // a failure arms the next one itself
    }, delay);
  }

  private async runBody(): Promise<void> {
    let pushError: SyncError | undefined;
    try {
      // Read the server before writing anything: offline this fails here (transient)
      // instead of leaving a write queued inside the SDK, and a database that does
      // not exist is an error now rather than a write that stays pending for ever.
      await this.loadCorrupt();
      await withTimeout(this.deps.remote.check(), this.ackMs);
      try {
        // Until the group exists on the server there is nothing to send into and
        // nothing to pull (the rules answer non-members with permission-denied).
        await this.createGroups();
      } catch (err) {
        if (!(err instanceof Permanent)) throw err;
        await this.settle({ kind: err.kind });
        return;
      }
      try {
        await this.push();
        if (this.deps.media) await uploadMedia(this.deps.media.queue, this.deps.media.remote);
      } catch (err) {
        if (!(err instanceof Permanent)) throw err;
        pushError = err.kind; // still pull: others' events are worth having
      }
      await this.pull();
      // Money held for want of a group minimum is not sent and not "synced": try the whole run again soon.
      // A permanent error from this run wins (re-review N2): it is what the owner must see.
      if (this.heldMoney && !pushError) throw new RemoteError('internal', 'Money waits for the group minimum.');
      this.attempt = 0;
      await this.settle(pushError ? { kind: pushError } : {});
    } catch (err) {
      if (err instanceof RemoteError && !isTransient(err.code)) {
        await this.settle({ kind: err.code === 'permission-denied' ? 'denied' : 'invalid' });
        return;
      }
      // Transient, or a local failure mid-run: nothing was lost, try again.
      if (!this.stopped) {
        const delay = backoffMs(this.attempt++, this.deps.random);
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          this.sync().catch(() => undefined); // a failure schedules the next retry itself
        }, delay);
      }
      await this.settle({ transient: true, signedOut: err instanceof RemoteError && err.code === 'unauthenticated' });
      if (!(err instanceof RemoteError)) throw err;
    }
  }

  /** This engine's user's events of this engine's group. */
  private readonly mine = (e: SaleEvent) => belongsTo(this.deps.scope, e);

  /** The `create_group` ops only this user can send, for this group. */
  private async ownOps(): Promise<CreateGroupOp[]> {
    const { userId, groupId } = this.deps.scope;
    return (await this.deps.accounts.pendingOps()).filter((op) => op.groupId === groupId && op.createdBy === userId);
  }

  /**
   * Sends the group's pending `create_group` first; resolves once nothing is left
   * to create, i.e. the group exists on the server. A refusal is permanent.
   */
  private async createGroups(): Promise<void> {
    for (const op of await this.ownOps()) {
      try {
        await withTimeout(this.deps.remote.createGroup(op), this.ackMs);
      } catch (err) {
        if (err instanceof RemoteError && err.code === 'permission-denied') throw new Permanent('denied');
        throw err;
      }
      await this.deps.accounts.completeOp(op);
      this.deps.onChanged?.();
    }
  }

  private async push(): Promise<void> {
    // Events recorded before groups existed (dev devices) have no `groupId`, and
    // another account's or group's events could only be refused by the rules:
    // they stay on the device (E02-S02). Events the server already called invalid
    // wait for `retry()`.
    if (this.deps.beforePush) {
      try {
        await this.deps.beforePush();
      } catch (err) {
        // Not ignored: the money it was for is held below, and the run is retried.
        console.warn('The group minimum could not be written; its money waits.', err);
      }
    }
    this.heldMoney = false;
    const all = (await this.deps.store.pending()).filter(this.mine);
    const pending = all.filter((e) => !this.rejected.has(e.id) && !this.conflicting.has(e.id));
    // E01-S28 (review N3, re-review N1): this group's minimum goes up on its own first, whatever the device
    // numbers say; money follows only once a minimum at this release is on the server.
    let refused = await this.send(pending.filter((e) => e.kind === 'app_min'));
    if (this.stopped) return;
    const rest = pending.filter((e) => e.kind !== 'app_min');
    const held = rest.some((e) => e.kind === 'finance') && !(await this.minimumSent());
    this.heldMoney = held;
    if (held) refused ??= this.minimumRefused(all);
    const later = await this.send(held ? rest.filter((e) => e.kind !== 'finance') : rest);
    refused ??= later;
    if (refused) throw refused;
  }

  /** Sends in batches; a refused batch is checked event by event. The first refusal is returned, not thrown. */
  private async send(outbox: readonly SaleEvent[]): Promise<Permanent | undefined> {
    let refused: Permanent | undefined;
    for (let i = 0; i < outbox.length; i += BATCH_SIZE) {
      if (this.stopped) return refused;
      const batch = outbox.slice(i, i + BATCH_SIZE);
      try {
        await withTimeout(this.deps.remote.push(batch), this.ackMs);
        await this.deps.store.markSynced(batch.map((e) => e.id));
      } catch (err) {
        if (!(err instanceof RemoteError) || isTransient(err.code)) throw err;
        // One refused or invalid event must not hold back the rest of the outbox.
        refused ??= await this.checkEach(batch);
      }
    }
    return refused;
  }

  /**
   * Re-review N1: only a minimum the server holds counts (any group minimum, PR 269 B1) (sent or pulled, so no longer pending). Another
   * user's unsent minimum on a shared phone, or this user's own the server refused, never goes up from here.
   */
  private async minimumSent(): Promise<boolean> {
    const waiting = new Set((await this.deps.store.pending()).map((e) => e.id));
    const scope = (await this.deps.store.load(FINANCE_SCOPE)).filter((e) => e.groupId === this.deps.scope.groupId && !waiting.has(e.id));
    return hasGroupMin(scope);
  }

  /** The money waits because the server refused this user's minimum: that is the error to show, not "retrying". */
  private minimumRefused(mine: readonly SaleEvent[]): Permanent | undefined {
    const mins = mine.filter((e) => e.kind === 'app_min' && hasGroupMin([e]));
    if (mins.some((e) => this.conflicting.has(e.id))) return new Permanent('integrity');
    if (mins.some((e) => this.rejected.has(e.id))) return new Permanent('invalid');
    return undefined;
  }

  /**
   * A refused batch is not yet an error: an earlier ack may have been lost,
   * so the server could already hold some of it. Each event is sent alone;
   * one the server holds with the same content counts as sent. One the server
   * calls invalid is remembered as rejected (visible error, kept locally) and
   * the others still go.
   */
  private async checkEach(batch: readonly SaleEvent[]): Promise<Permanent | undefined> {
    let refused: Permanent | undefined;
    let readable: boolean | undefined; // asked at most once per batch, and only when needed
    for (const e of batch) {
      if (this.stopped) return refused;
      try {
        await withTimeout(this.deps.remote.push([e]), this.ackMs);
        await this.deps.store.markSynced([e.id]);
        continue;
      } catch (err) {
        if (!(err instanceof RemoteError) || isTransient(err.code)) throw err;
        if (err.code !== 'permission-denied') {
          this.rejected.add(e.id);
          refused ??= new Permanent('invalid');
          continue;
        }
      }
      const there = await withTimeout(this.deps.remote.fetch(e.id), this.ackMs);
      // Money the server holds with only a different device number is the same money (review N4).
      if (there && sameEvent(there, e)) {
        await this.deps.store.markSynced([e.id]);
      } else if (there) {
        this.conflicting.add(e.id);
        refused ??= new Permanent('integrity');
      } else if ((readable ??= await withTimeout(this.deps.remote.check(), this.ackMs))) {
        // Firestore reports a rules-rejected (malformed) event as permission-denied too. The user
        // can read the group, so they are a member and it is this event that is refused: skip it
        // on later runs instead of one push and one fetch per event every run.
        this.rejected.add(e.id);
        refused ??= new Permanent('invalid');
      } else {
        refused ??= new Permanent('denied'); // cannot read the group: not a member
      }
    }
    return refused;
  }

  private async pull(): Promise<void> {
    const cursor = await this.deps.cursor.get();
    const since = cursor > 0 ? Math.max(0, cursor - PULL_OVERLAP_MS) : 0;
    // Page by page; the cursor moves after each page, so a failure or a restart
    // halfway through a big download resumes there instead of starting over.
    let token: PullToken | undefined;
    do {
      if (this.stopped) return;
      const page = await withTimeout(this.deps.remote.pull(since, token, this.pageSize), this.pullMs);
      await this.store(page.docs);
      token = page.next ?? undefined;
    } while (token !== undefined);
    if (this.stopped) return;
    // An empty group leaves no server stamp to remember, yet this device has now seen it.
    if ((await this.deps.cursor.get()) === 0) await this.deps.cursor.set(FIRST_PULL_DONE);
    this.deps.onPulled?.();
  }

  /** Stores docs, remembers corrupt ones, and moves the cursor forward only. */
  private async store(docs: readonly PulledDoc[]): Promise<void> {
    // A stopped engine's page that arrives late writes nothing at all (the next engine reads it again).
    if (this.stopped) return;
    let newest = 0;
    let corruptChanged = false;
    for (const doc of docs) {
      if (this.stopped) return;
      if (doc.receivedAt === null) continue;
      try {
        await this.deps.store.insertPulled(doc.event);
        // The server copy matches now (it was fixed): no longer an error.
        if (this.corrupt.delete(doc.event.id)) corruptChanged = true;
      } catch (err) {
        if (!(err instanceof IntegrityError)) throw err;
        // One bad document must not stall the whole group: skip it, report it.
        if (!this.corrupt.has(doc.event.id)) corruptChanged = true;
        this.corrupt.add(doc.event.id);
      }
      newest = Math.max(newest, doc.receivedAt);
    }
    if (this.stopped) return;
    // Remember the bad ids before the cursor moves past them, so a restart cannot lose them.
    if (corruptChanged) await this.saveCorrupt();
    // Only after the local writes committed; re-read so a concurrent run's
    // newer cursor is never lowered.
    const current = await this.deps.cursor.get();
    if (newest > current) await this.deps.cursor.set(newest);
  }

  private async settle(outcome: { kind?: SyncError; transient?: boolean; signedOut?: boolean }): Promise<void> {
    const media = this.deps.media ? (await this.deps.media.queue.pending()).length : 0;
    // Events this engine never sends are not waiting either. A group still to be
    // created is waiting, as one item.
    const pending =
      waitingCount(this.deps.scope, await this.deps.store.pending(), await this.deps.accounts.pendingOps()) + media;
    const kind = outcome.kind ?? (this.corrupt.size || this.conflicting.size ? 'integrity' : this.rejected.size ? 'invalid' : undefined);
    if (outcome.kind) this.permanentFailure = true;
    const next: SyncStatus = kind
      ? { state: 'error', pending, error: kind }
      : { state: pending > 0 || outcome.transient ? 'pending' : 'synced', pending, ...(outcome.signedOut ? { signedOut: true as const } : {}) };
    if (this.stopped || canonicalJson(next) === canonicalJson(this.current)) return;
    this.current = next;
    for (const l of this.listeners) l(next);
  }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new RemoteError('deadline-exceeded', 'no ack')), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

