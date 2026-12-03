/**
 * Web persistence: IndexedDB. Metro resolves this file on web;
 * `store.native.ts` is used on device.
 *
 * Web is a real surface now (D-19), so the localStorage stopgap is gone: one
 * append writes one record, inside one `readwrite` transaction over `events`
 * and `meta`, so the device-sequence check and the insert commit together —
 * and IndexedDB serialises overlapping readwrite transactions across tabs.
 *
 * Database `mon-farm-v1` (architecture §Schema — เว็บ; schema in `idb.ts`). The v0.4 log in
 * localStorage is not migrated (owner 2026-10-03); its sale keys are removed
 * once, best-effort. Where IndexedDB is unavailable (some private modes) the
 * events go to localStorage instead (E01-S28 AC14, owner 2026-11-29); only
 * where that fails too does the app fall back to memory and say so
 * (`isDurable`, S28-Q7 = ข).
 */

import { checkAppend, checkPulled, type DeviceState } from './append-rule';
import { committed, connection, request } from './idb';
import { markNotDurable } from './durability';
import { IntegrityError } from './errors';
import { emitAppended } from './append-signal';
import { MemoryStore } from './memory-store';
import { corruptFor, cursorFor, type StoredCorrupt, type StoredCursor } from './sync-cursor';
import type { EventStore } from './store';
import { compareEvents } from '../core/order';
import { isSaleScope } from '../core/finance-scope';
import type { EventId, GroupId, SaleEvent } from '../core/types';
import { uuidv7 } from '../lib/id';

/**
 * One row per event. `pending` is 1|0 rather than a nullable `syncedAt`
 * because IndexedDB cannot index null — it is the outbox index.
 */
interface EventRecord {
  readonly id: EventId;
  readonly saleId: string;
  readonly ts: number;
  readonly deviceSeq: number;
  readonly pending: 0 | 1;
  readonly event: SaleEvent;
}

interface Meta extends DeviceState {
  readonly legacyCleanupV1: boolean;
}

/**
 * v0.4 sale-log keys (architecture §ข้อมูลเก่า), plus the `mon-farm-v1:`
 * localStorage keys E01-S02 used briefly on dev builds. S16's people list
 * (`mon-farm:people`) is no longer read since E03-S01 but is deliberately
 * left in place — clearing it is irreversible and the owner decides when;
 * the same goes for `mon-farm:farm-profile`, unread since E03-S03 (PR 332).
 * `mon-farm:locale` is NOT cleared: it is the live language setting
 * (device settings, E01-S19; owner 2026-10-31).
 */
const LEGACY_EXACT = ['mon-farm:sales', 'mon-farm:synced'];
const LEGACY_PREFIXES = ['mon-farm:events:', 'mon-farm-v1:'];

/** Best-effort: a failure is logged and the app carries on without the old data. */
export function cleanUpLegacy(given?: Storage): void {
  try {
    // Read inside the try: the getter itself throws where storage is blocked.
    const storage = given ?? globalThis.localStorage;
    if (!storage) return;
    const doomed: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && (LEGACY_EXACT.includes(key) || LEGACY_PREFIXES.some((p) => key.startsWith(p)))) {
        doomed.push(key);
      }
    }
    for (const key of doomed) storage.removeItem(key);
  } catch (err) {
    console.warn('Legacy v0.4 cleanup failed; continuing without it.', err);
  }
}

export class IndexedDbStore implements EventStore {
  private readonly open: () => Promise<IDBDatabase>;

  constructor(factory: IDBFactory) {
    this.open = connection(
      () => factory,
      async (db) => {
        await this.ensureMeta(db);
        // Best-effort: asks the browser not to evict this origin's data.
        void globalThis.navigator?.storage?.persist?.().catch(() => undefined);
      },
    );
  }

  /** Mints the device id and runs the one-time legacy cleanup, once per profile. */
  private async ensureMeta(db: IDBDatabase): Promise<void> {
    const tx = db.transaction('meta', 'readwrite');
    const store = tx.objectStore('meta');
    const meta = (await request(store.get('device'))) as Meta | undefined;
    if (!meta?.legacyCleanupV1) {
      cleanUpLegacy();
      store.put(
        {
          deviceId: meta?.deviceId ?? uuidv7(),
          nextDeviceSeq: meta?.nextDeviceSeq ?? 1,
          legacyCleanupV1: true,
        } satisfies Meta,
        'device',
      );
    }
    await committed(tx);
  }

  async append(event: SaleEvent): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(['events', 'meta'], 'readwrite');
    const events = tx.objectStore('events');
    const metaStore = tx.objectStore('meta');
    const done = committed(tx);
    try {
      const [meta, existing] = await Promise.all([
        request(metaStore.get('device')) as Promise<Meta>,
        request(events.get(event.id)) as Promise<EventRecord | undefined>,
      ]);
      const result = checkAppend(event, existing?.event, meta);
      if (result) {
        const stored = result.event;
        events.add({
          id: stored.id,
          saleId: stored.saleId,
          ts: stored.ts,
          deviceSeq: stored.deviceSeq,
          pending: 1,
          event: stored,
        } satisfies EventRecord);
        if (result.device !== meta) metaStore.put({ ...meta, ...result.device }, 'device');
      }
    } catch (err) {
      tx.abort();
      await done.catch(() => undefined);
      throw err;
    }
    await done;
  }

  async load(saleId: string): Promise<SaleEvent[]> {
    const db = await this.open();
    const tx = db.transaction('events', 'readonly');
    const rows = (await request(tx.objectStore('events').index('saleId').getAll(saleId))) as EventRecord[];
    return rows.map((r) => r.event).sort(compareEvents);
  }

  async pending(): Promise<SaleEvent[]> {
    const db = await this.open();
    const tx = db.transaction('events', 'readonly');
    const rows = (await request(tx.objectStore('events').index('pending').getAll(1))) as EventRecord[];
    return rows.map((r) => r.event).sort((a, b) => a.deviceSeq - b.deviceSeq);
  }

  async markSynced(ids: readonly EventId[]): Promise<void> {
    if (!ids.length) return;
    const db = await this.open();
    const tx = db.transaction('events', 'readwrite');
    const events = tx.objectStore('events');
    const done = committed(tx);
    try {
      for (const id of ids) {
        const row = (await request(events.get(id))) as EventRecord | undefined;
        if (row?.pending) events.put({ ...row, pending: 0 } satisfies EventRecord);
      }
    } catch (err) {
      await done.catch(() => undefined);
      throw err;
    }
    await done;
  }

  async insertPulled(event: SaleEvent): Promise<void> {
    const db = await this.open();
    const tx = db.transaction('events', 'readwrite');
    const events = tx.objectStore('events');
    const done = committed(tx);
    try {
      const existing = (await request(events.get(event.id))) as EventRecord | undefined;
      if (checkPulled(event, existing?.event)) {
        events.add({
          id: event.id,
          saleId: event.saleId,
          ts: event.ts,
          deviceSeq: event.deviceSeq,
          pending: 0,
          event,
        } satisfies EventRecord);
      } else if (existing?.pending) {
        events.put({ ...existing, pending: 0 } satisfies EventRecord);
      }
    } catch (err) {
      tx.abort();
      await done.catch(() => undefined);
      throw err;
    }
    await done;
  }

  // In `meta` under its own key: no schema change, no version bump.
  async syncCursor(groupId: GroupId): Promise<number> {
    const db = await this.open();
    return cursorFor(await request(db.transaction('meta', 'readonly').objectStore('meta').get('syncCursor')), groupId);
  }

  async setSyncCursor(groupId: GroupId, value: number): Promise<void> {
    const db = await this.open();
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ groupId, value } satisfies StoredCursor, 'syncCursor');
    await committed(tx);
  }

  async syncCorrupt(groupId: GroupId): Promise<EventId[]> {
    const db = await this.open();
    return corruptFor(await request(db.transaction('meta', 'readonly').objectStore('meta').get('syncCorrupt')), groupId);
  }

  async setSyncCorrupt(groupId: GroupId, ids: readonly EventId[]): Promise<void> {
    const db = await this.open();
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ groupId, ids: [...ids] } satisfies StoredCorrupt, 'syncCorrupt');
    await committed(tx);
  }

  // `value:<key>` in `meta`, like the cursor: no schema change, no version bump.
  async metaValue(key: string): Promise<string | null> {
    const db = await this.open();
    const v = await request(db.transaction('meta', 'readonly').objectStore('meta').get(`value:${key}`));
    return typeof v === 'string' ? v : null;
  }

  async setMetaValue(key: string, value: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put(value, `value:${key}`);
    await committed(tx);
  }

  async listSales(): Promise<string[]> {
    const db = await this.open();
    const tx = db.transaction('events', 'readonly');
    const rows = (await request(tx.objectStore('events').getAll())) as EventRecord[];
    const firstTs = new Map<string, number>();
    for (const r of rows) if (isSaleScope(r.saleId)) firstTs.set(r.saleId, Math.min(firstTs.get(r.saleId) ?? Infinity, r.ts));
    return [...firstTs.keys()].sort((a, b) => firstTs.get(b)! - firstTs.get(a)!);
  }

  async device(): Promise<DeviceState> {
    const db = await this.open();
    const meta = (await request(db.transaction('meta', 'readonly').objectStore('meta').get('device'))) as Meta;
    return { deviceId: meta.deviceId, nextDeviceSeq: meta.nextDeviceSeq };
  }

  async isDurable(): Promise<boolean> {
    return true;
  }
}

/** Everything `LocalStorageStore` keeps, as one JSON value. */
interface Snapshot {
  device: DeviceState;
  events: Record<EventId, { event: SaleEvent; pending: 0 | 1 }>;
  cursor: StoredCursor | null;
  corrupt: StoredCorrupt | null;
  values: Record<string, string>;
}

/** Not a `mon-farm-v1:` key: `cleanUpLegacy` removes those. */
export const LOCAL_STORE_KEY = 'mon-farm:event-store';
const PROBE_KEY = 'mon-farm:event-store-probe';

/**
 * E01-S28 AC14: the web store where IndexedDB cannot open. The whole store is
 * one JSON value, read fresh and written back inside one synchronous step per
 * call (no await in between), so a second tab's write is never lost and the
 * device sequence is never repeated. About 5 MB per site — enough for years
 * of this farm's events.
 *
 * If a write fails (full, or blocked after it opened) the store keeps going in
 * memory from what it had, raises the not-durable warning, and does not refuse
 * the write (S28-Q7 = ข: never block saving money).
 */
export class LocalStorageStore implements EventStore {
  /** Set once storage has failed: from then on the store lives in memory only. */
  private memory: Snapshot | null = null;
  private last: Snapshot | null = null;

  constructor(private readonly storage: Storage) {}

  /** Throws if this storage cannot take a write at all (some private modes). */
  probe(): void {
    this.storage.setItem(PROBE_KEY, '1');
    this.storage.removeItem(PROBE_KEY);
  }

  private fail(err: unknown, keep: Snapshot): void {
    this.memory = keep;
    markNotDurable(err);
  }

  private read(): Snapshot {
    if (this.memory) return this.memory;
    try {
      const raw = this.storage.getItem(LOCAL_STORE_KEY);
      if (raw) return (this.last = JSON.parse(raw) as Snapshot);
    } catch (err) {
      // Unreadable now: never overwrite what may still be there; carry on in memory.
      this.fail(err, this.last ?? emptySnapshot());
      return this.memory!;
    }
    const fresh = emptySnapshot();
    this.write(fresh);
    return fresh;
  }

  private write(next: Snapshot): void {
    this.last = next;
    if (this.memory) {
      this.memory = next;
      return;
    }
    try {
      this.storage.setItem(LOCAL_STORE_KEY, JSON.stringify(next));
    } catch (err) {
      this.fail(err, next);
    }
  }

  /** Read, change, write back — one synchronous step. */
  private change(f: (s: Snapshot) => void): void {
    const s = this.read();
    f(s);
    this.write(s);
  }

  async append(event: SaleEvent): Promise<void> {
    this.change((s) => {
      const result = checkAppend(event, s.events[event.id]?.event, s.device);
      if (!result) return;
      s.events[event.id] = { event: result.event, pending: 1 };
      s.device = result.device;
    });
  }

  async load(saleId: string): Promise<SaleEvent[]> {
    return Object.values(this.read().events)
      .map((r) => r.event)
      .filter((e) => e.saleId === saleId)
      .sort(compareEvents);
  }

  async pending(): Promise<SaleEvent[]> {
    return Object.values(this.read().events)
      .filter((r) => r.pending)
      .map((r) => r.event)
      .sort((a, b) => a.deviceSeq - b.deviceSeq);
  }

  async markSynced(ids: readonly EventId[]): Promise<void> {
    if (!ids.length) return;
    this.change((s) => {
      for (const id of ids) if (s.events[id]) s.events[id] = { ...s.events[id], pending: 0 };
    });
  }

  async insertPulled(event: SaleEvent): Promise<void> {
    this.change((s) => {
      const existing = s.events[event.id];
      if (checkPulled(event, existing?.event)) s.events[event.id] = { event, pending: 0 };
      else if (existing?.pending) s.events[event.id] = { ...existing, pending: 0 };
    });
  }

  async syncCursor(groupId: GroupId): Promise<number> {
    return cursorFor(this.read().cursor, groupId);
  }

  async setSyncCursor(groupId: GroupId, value: number): Promise<void> {
    this.change((s) => void (s.cursor = { groupId, value }));
  }

  async syncCorrupt(groupId: GroupId): Promise<EventId[]> {
    return corruptFor(this.read().corrupt, groupId);
  }

  async setSyncCorrupt(groupId: GroupId, ids: readonly EventId[]): Promise<void> {
    this.change((s) => void (s.corrupt = { groupId, ids: [...ids] }));
  }

  async metaValue(key: string): Promise<string | null> {
    return this.read().values[key] ?? null;
  }

  async setMetaValue(key: string, value: string): Promise<void> {
    this.change((s) => void (s.values[key] = value));
  }

  async listSales(): Promise<string[]> {
    const firstTs = new Map<string, number>();
    for (const { event: e } of Object.values(this.read().events)) {
      if (isSaleScope(e.saleId)) firstTs.set(e.saleId, Math.min(firstTs.get(e.saleId) ?? Infinity, e.ts));
    }
    return [...firstTs.keys()].sort((a, b) => firstTs.get(b)! - firstTs.get(a)!);
  }

  async device(): Promise<DeviceState> {
    const { deviceId, nextDeviceSeq } = this.read().device;
    return { deviceId, nextDeviceSeq };
  }

  async isDurable(): Promise<boolean> {
    return this.memory === null;
  }
}

function emptySnapshot(): Snapshot {
  return { device: { deviceId: uuidv7(), nextDeviceSeq: 1 }, events: {}, cursor: null, corrupt: null, values: {} };
}

/**
 * IndexedDB when the browser can open it; else localStorage (S28-AC14); else
 * memory, which keeps counting possible and reports itself as not durable so
 * the UI can warn (S28-Q7 = ข).
 */
async function chooseStore(): Promise<EventStore> {
  try {
    // Inside the try: in a sandboxed frame the getter itself throws.
    const factory = globalThis.indexedDB;
    if (factory) {
      const idb = new IndexedDbStore(factory);
      await idb.device();
      return idb;
    }
  } catch (err) {
    console.warn('IndexedDB unavailable; trying localStorage.', err);
  }
  try {
    const storage = globalThis.localStorage;
    if (storage) {
      const local = new LocalStorageStore(storage);
      local.probe();
      await local.device();
      return local;
    }
  } catch (err) {
    console.warn('localStorage unavailable too; recording in memory only.', err);
  }
  return new MemoryStore();
}

/**
 * The adapter the app uses: picks a backing store once, on first use, and
 * turns any storage failure after that into the live not-durable signal.
 */
export class WebStore implements EventStore {
  private chosen: Promise<EventStore> | null = null;

  /** `choose` is for tests; the app uses the IndexedDB, localStorage, memory probe. */
  constructor(private readonly choose: () => Promise<EventStore> = chooseStore) {}

  private pick(): Promise<EventStore> {
    this.chosen ??= this.choose();
    return this.chosen;
  }

  async append(event: SaleEvent) {
    const store = await this.pick();
    try {
      await store.append(event);
      emitAppended();
    } catch (err) {
      // A refused append (IntegrityError) is the log protecting itself; any
      // other failure means storage has stopped keeping what is counted.
      if (!(err instanceof IntegrityError)) markNotDurable(err);
      throw err;
    }
  }
  async load(saleId: string) {
    return (await this.pick()).load(saleId);
  }
  async pending() {
    return (await this.pick()).pending();
  }
  async markSynced(ids: readonly EventId[]) {
    return (await this.pick()).markSynced(ids);
  }
  async insertPulled(event: SaleEvent) {
    return (await this.pick()).insertPulled(event);
  }
  async syncCursor(groupId: GroupId) {
    return (await this.pick()).syncCursor(groupId);
  }
  async setSyncCursor(groupId: GroupId, value: number) {
    return (await this.pick()).setSyncCursor(groupId, value);
  }
  async syncCorrupt(groupId: GroupId) {
    return (await this.pick()).syncCorrupt(groupId);
  }
  async setSyncCorrupt(groupId: GroupId, ids: readonly EventId[]) {
    return (await this.pick()).setSyncCorrupt(groupId, ids);
  }
  async listSales() {
    return (await this.pick()).listSales();
  }
  async metaValue(key: string) {
    return (await this.pick()).metaValue(key);
  }
  async setMetaValue(key: string, value: string) {
    return (await this.pick()).setMetaValue(key, value);
  }
  async device() {
    return (await this.pick()).device();
  }
  async isDurable() {
    return (await this.pick()).isDurable();
  }
}

export const store: EventStore = new WebStore();
