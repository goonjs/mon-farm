/**
 * Web account store: the app's IndexedDB database `mon-farm-v1`, as the
 * architecture lays it out (§Schema — เว็บ, schema in `idb.ts`):
 *   - the signed-in user in `meta`, key `session` (the event store owns key
 *     `device` in the same store; each module touches only its own key)
 *   - one record per group in `memberships`, keyed by `groupId`
 *   - pending server writes in `pendingOps`, keyed `${op}:${groupId}`
 *
 * Nothing is cached: every read goes to the database and every write is one
 * `readwrite` transaction, so a second tab (or a stale read in this one) can
 * never write an old copy back over a newer one — IndexedDB serialises the
 * transactions across tabs. A group's membership and its `create_group` op
 * are written in one transaction over both stores: together or not at all.
 *
 * Where IndexedDB cannot be opened at all (some private modes) the account
 * goes to localStorage, one JSON value under `mon-farm:account`, as the event
 * store does (E01-S32, after E01-S28 AC14): a reload keeps the sign-in and the
 * groups, and nothing warns. Only when localStorage cannot take a write either
 * does it live in memory for this session, with the not-durable warning
 * (`durability.ts`, E01-S03). Once IndexedDB is
 * open, a failed sign-in write still keeps the user in memory for this
 * session and warns; a failed group write is refused instead: a group that a
 * reload would forget must not be entered.
 */

import type { CreateGroupOp, Membership } from '../core/group';
import type { User } from '../core/user';
import type { AccountStore } from './account';
import { MemoryAccountStore } from './account-memory';
import { markNotDurable } from './durability';
import { committed, connection, request } from './idb';

const SESSION = 'session';

/** E01-S32: the account's localStorage key (not a `mon-farm-v1:` key, which `cleanUpLegacy` removes). */
export const ACCOUNT_KEY = 'mon-farm:account';
const PROBE_KEY = 'mon-farm:account-probe';

/** Everything `LocalStorageAccountStore` keeps, as one JSON value. */
interface AccountSnapshot {
  session: User | null;
  memberships: Record<string, Membership>;
  pendingOps: Record<string, CreateGroupOp>;
}

const opKey = (op: CreateGroupOp) => `${op.op}:${op.groupId}`;

/**
 * E01-S32: the account on a browser where IndexedDB cannot be opened. Each call reads the whole value
 * fresh and writes it back in one synchronous step (no await between), so a second tab's write is
 * never lost. An unreadable value is never taken for "never signed in" and never written over: reads
 * and writes throw (LS-7). A write that fails throws, so the caller decides: the sign-in is kept in
 * this tab with the warning; a group is refused (LS-5).
 */
export class LocalStorageAccountStore implements AccountStore {
  constructor(private readonly storage: Storage) {}

  /** Throws if this storage cannot take a write at all (some private modes). */
  probe(): void {
    this.storage.setItem(PROBE_KEY, '1');
    this.storage.removeItem(PROBE_KEY);
  }

  private read(): AccountSnapshot {
    const raw = this.storage.getItem(ACCOUNT_KEY);
    if (!raw) return { session: null, memberships: {}, pendingOps: {} };
    const s = JSON.parse(raw) as Partial<AccountSnapshot>;
    if (typeof s !== 'object' || s === null) throw new Error('Stored account is not an object.');
    return { session: s.session ?? null, memberships: s.memberships ?? {}, pendingOps: s.pendingOps ?? {} };
  }

  /** Read, change, write back — one synchronous step. */
  private change(f: (s: AccountSnapshot) => void): void {
    const s = this.read();
    f(s);
    this.storage.setItem(ACCOUNT_KEY, JSON.stringify(s));
  }

  async user(): Promise<User | null> {
    const stored = this.read().session;
    if (stored === null || isUser(stored)) return stored;
    console.warn('Stored session is not a user; treating as signed out.', stored);
    return null;
  }

  async saveUser(user: User): Promise<void> {
    this.change((s) => {
      s.session = user;
    });
  }

  async memberships(): Promise<Membership[]> {
    return Object.values(this.read().memberships);
  }

  async createGroup(membership: Membership, op: CreateGroupOp): Promise<void> {
    this.change((s) => {
      // Like IndexedDB `add`: a group or op already kept refuses the whole write.
      if (s.memberships[membership.groupId] || s.pendingOps[opKey(op)]) throw new Error(`Group ${membership.groupId} is already kept.`);
      s.memberships[membership.groupId] = membership;
      s.pendingOps[opKey(op)] = op;
    });
  }

  async saveMemberships(memberships: readonly Membership[]): Promise<void> {
    this.change((s) => {
      for (const m of memberships) s.memberships[m.groupId] = m;
    });
  }

  async pendingOps(): Promise<CreateGroupOp[]> {
    return Object.values(this.read().pendingOps);
  }

  async completeOp(op: CreateGroupOp): Promise<void> {
    this.change((s) => {
      delete s.pendingOps[opKey(op)];
    });
  }
}

/** The account kept anywhere but IndexedDB: localStorage, or memory as the last resort. */
type Fallback = LocalStorageAccountStore | MemoryAccountStore;
const isFallback = (db: IDBDatabase | Fallback): db is Fallback => db instanceof LocalStorageAccountStore || db instanceof MemoryAccountStore;

function isUser(v: unknown): v is User {
  return typeof v === 'object' && v !== null && typeof (v as User).userId === 'string';
}

export class WebAccountStore implements AccountStore {
  private readonly open: ReturnType<typeof connection>;
  private chosen: Promise<IDBDatabase | Fallback> | null = null;
  /** Only when the session could not be stored: this tab's sign-in, until reload. */
  private unsaved: User | null = null;

  /** `factory` and `storage` are for tests; the app uses the page's IndexedDB and localStorage. */
  constructor(
    factory: () => IDBFactory | undefined = () => globalThis.indexedDB,
    private readonly storage: () => Storage | undefined = () => globalThis.localStorage,
  ) {
    this.open = connection(factory);
  }

  /**
   * IndexedDB when it can be opened on first use; else localStorage (E01-S32); else memory, and say so.
   * Chosen once per page load (LS-8): nothing is moved between them.
   */
  private async pick(): Promise<IDBDatabase | Fallback> {
    this.chosen ??= this.open().catch((err) => {
      console.warn('IndexedDB unavailable; trying localStorage for the account.', err);
      try {
        // Inside the try: in a sandboxed frame the getter itself throws.
        const storage = this.storage();
        if (storage) {
          const local = new LocalStorageAccountStore(storage);
          local.probe();
          return local;
        }
      } catch (e) {
        console.warn('localStorage unavailable too; the account is kept in memory only.', e);
      }
      markNotDurable(err);
      return new MemoryAccountStore();
    });
    const chosen = await this.chosen;
    // Chosen once; after that, the connection reopens itself if dropped.
    return isFallback(chosen) ? chosen : this.open();
  }

  async user(): Promise<User | null> {
    // A dropped connection (Safari, a transient error) must not read as "never
    // signed in" — that would ask for internet at the farm. Try once more first;
    // if that fails too, throw: the gate says the device could not be read and
    // offers a retry (owner q3 = ก, 2026-11-08), never the sign-in screen.
    try {
      return await this.readTwice('session', async (db) => {
        const stored = await request(db.transaction('meta', 'readonly').objectStore('meta').get(SESSION));
        if (stored === undefined) return this.unsaved;
        if (isUser(stored)) return stored;
        console.warn('Stored session is not a user; treating as signed out.', stored);
        return this.unsaved;
      }, async (other) => (await other.user()) ?? this.unsaved);
    } catch (err) {
      // This tab signed in but could not store it: that sign-in still counts until reload.
      if (this.unsaved) return this.unsaved;
      throw err;
    }
  }

  async saveUser(user: User): Promise<void> {
    const db = await this.pick();
    try {
      if (isFallback(db)) {
        await db.saveUser(user);
        this.unsaved = null;
        return;
      }
      const tx = db.transaction('meta', 'readwrite');
      const done = committed(tx);
      tx.objectStore('meta').put(user, SESSION);
      await done;
      this.unsaved = null;
    } catch (err) {
      this.unsaved = user;
      markNotDurable(err);
    }
  }

  async memberships(): Promise<Membership[]> {
    // Read at start-up together with user(): a failure here also sent a signed-in device to the sign-in
    // screen. A second failure is thrown — an empty list would offer to create a group the device already has.
    return this.readTwice(
      'memberships',
      async (db) => (await request(db.transaction('memberships', 'readonly').objectStore('memberships').getAll())) as Membership[],
      (memory) => memory.memberships(),
    );
  }

  /**
   * A start-up read, tried twice: a handle the browser closed under us (InvalidStateError, before its close
   * event) is dropped so the second try opens a new one. The second failure is warned with its name and thrown.
   */
  private async readTwice<T>(name: string, read: (db: IDBDatabase) => Promise<T>, other: (m: Fallback) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        const db = await this.pick();
        return isFallback(db) ? await other(db) : await read(db);
      } catch (err) {
        if (attempt === 1) {
          console.warn(`Stored ${name} could not be read.`, err);
          throw err;
        }
        if (err instanceof DOMException && err.name === 'InvalidStateError') this.open.reset();
      }
    }
  }

  async createGroup(membership: Membership, op: CreateGroupOp): Promise<void> {
    const db = await this.pick();
    if (isFallback(db)) return db.createGroup(membership, op);
    const tx = db.transaction(['memberships', 'pendingOps'], 'readwrite');
    const done = committed(tx);
    // `add`, not `put`: an existing key aborts the whole transaction, so
    // neither half is written over or written alone.
    tx.objectStore('memberships').add(membership);
    tx.objectStore('pendingOps').add(op, `${op.op}:${op.groupId}`);
    await done;
  }

  async saveMemberships(memberships: readonly Membership[]): Promise<void> {
    const db = await this.pick();
    if (isFallback(db)) return db.saveMemberships(memberships);
    const tx = db.transaction('memberships', 'readwrite');
    const done = committed(tx);
    // `put`: asking the server again must not fail on a group already kept.
    for (const m of memberships) tx.objectStore('memberships').put(m);
    await done;
  }

  async pendingOps(): Promise<CreateGroupOp[]> {
    const db = await this.pick();
    if (isFallback(db)) return db.pendingOps();
    return (await request(db.transaction('pendingOps', 'readonly').objectStore('pendingOps').getAll())) as CreateGroupOp[];
  }

  async completeOp(op: CreateGroupOp): Promise<void> {
    const db = await this.pick();
    if (isFallback(db)) return db.completeOp(op);
    const tx = db.transaction('pendingOps', 'readwrite');
    const done = committed(tx);
    tx.objectStore('pendingOps').delete(`${op.op}:${op.groupId}`);
    await done;
  }
}

export const accountStore: AccountStore = new WebAccountStore();
