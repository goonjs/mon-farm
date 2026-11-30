import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';

import { LogBuilder, scopeEvent } from '../core/fixtures';
import { FINANCE_SCOPE } from '../core/finance-scope';
import { MASTER_SCOPE } from '../core/master';
import type { AcceptEvent } from '../core/types';
import { canonicalJson } from '../core/canonical';
import { IntegrityError, MemoryStore, type EventStore } from './store';
import { openDb } from './idb';
import { IndexedDbStore, LocalStorageStore } from './store.web';
import { fakeStorage } from './fake-storage';

const UUIDV7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * One contract, every adapter (E01-S03 AC2: the web store behaves like the
 * others). Each case gets a fresh store; IndexedDB runs on fake-indexeddb, a
 * new database per case. SQLite is covered on device (E01-S06).
 */
const adapters: [string, () => EventStore][] = [
  ['MemoryStore', () => new MemoryStore()],
  ['IndexedDbStore', () => new IndexedDbStore(new IDBFactory())],
  ['LocalStorageStore', () => new LocalStorageStore(fakeStorage())],
];

describe.each(adapters)('%s — EventStore rules (E01-S02 AC2/AC3, E01-S03 AC2)', (_name, makeStore) => {
  it('re-appending the same id with the same content is a no-op (idempotent for sync)', async () => {
    const store = makeStore();
    const [e] = new LogBuilder().accept('p1').build();
    await store.append(e);
    // Same content, keys in another order — as a pulled copy would arrive.
    const reordered = Object.fromEntries(Object.entries(e).reverse()) as typeof e;
    await store.append(reordered);
    expect(await store.load(e.saleId)).toHaveLength(1);
  });

  it('rejects the same id with different content, never overwriting', async () => {
    const store = makeStore();
    const [e] = new LogBuilder().accept('p1').build() as AcceptEvent[];
    await store.append(e);
    await expect(store.append({ ...e, netG: 1 })).rejects.toBeInstanceOf(IntegrityError);
    expect((await store.load(e.saleId))[0]).toEqual(e);
  });

  it('mints one UUIDv7 device id per install and starts its sequence at 1', async () => {
    const store = makeStore();
    const a = await store.device();
    const b = await store.device();
    expect(a.deviceId).toMatch(UUIDV7);
    expect(b.deviceId).toBe(a.deviceId);
    expect(a.nextDeviceSeq).toBe(1);
  });

  it('advances the device sequence past every event this device has stored', async () => {
    const store = makeStore();
    const { deviceId } = await store.device();
    const events = new LogBuilder('s1', deviceId).accept('p1').accept('p1').build();
    for (const e of events) await store.append(e);
    expect((await store.device()).nextDeviceSeq).toBe(3);
  });

  it('gives an event claiming an already-used device sequence the next free one, never repeating', async () => {
    const store = makeStore();
    const { deviceId } = await store.device();
    const [first] = new LogBuilder('s1', deviceId).accept('p1').build();
    const [clash] = new LogBuilder('s2', deviceId).accept('p1').build(); // also proposes 1
    await store.append(first);
    await store.append(clash);
    expect((await store.load('s2'))[0]).toMatchObject({ id: clash.id, deviceSeq: 2 });
    expect((await store.device()).nextDeviceSeq).toBe(3);

    // Re-appending the caller's copy (still numbered 1) is the same event, not a conflict.
    await store.append(clash);
    expect(await store.pending()).toHaveLength(2);
  });

  it('one id, one body: what is stored and what the outbox sends both carry the allocated number', async () => {
    const store = makeStore();
    const { deviceId } = await store.device();
    const [first] = new LogBuilder('s1', deviceId).accept('p1').build();
    const [clash] = new LogBuilder('s2', deviceId).accept('p2').build(); // proposes 1, gets 2
    await store.append(first);
    await store.append(clash);

    const loaded = (await store.load('s2')).find((e) => e.id === clash.id)!;
    const queued = (await store.pending()).find((e) => e.id === clash.id)!;
    expect(loaded.deviceSeq).toBe(2);
    expect(canonicalJson(queued)).toBe(canonicalJson(loaded));
  });

  it('still refuses the same id with different content after renumbering', async () => {
    const store = makeStore();
    const { deviceId } = await store.device();
    const [first] = new LogBuilder('s1', deviceId).accept('p1').build();
    const [clash] = new LogBuilder('s2', deviceId).accept('p1').build();
    await store.append(first);
    await store.append(clash); // stored as deviceSeq 2
    await expect(store.append({ ...clash, ts: clash.ts + 1 })).rejects.toBeInstanceOf(IntegrityError);
  });

  it('stores other devices\' events exactly as received and leaves this device\'s counter alone', async () => {
    const store = makeStore();
    const [theirs] = new LogBuilder('s1', 'dev-other').accept('p1').accept('p1').build().slice(1);
    await store.append(theirs);
    expect((await store.load('s1'))[0]).toEqual(theirs);
    expect((await store.device()).nextDeviceSeq).toBe(1);
  });

  it('lists pending events in device order and clears them by id', async () => {
    const store = makeStore();
    const events = new LogBuilder().accept('p1').accept('p1').accept('p1').build();
    for (const e of [...events].reverse()) await store.append(e);
    expect((await store.pending()).map((e) => e.id)).toEqual(events.map((e) => e.id));

    await store.markSynced([events[0].id]);
    expect((await store.pending()).map((e) => e.id)).toEqual([events[1].id, events[2].id]);
  });

  it('lists sales newest first by their first event — not by id or insertion order', async () => {
    const store = makeStore();
    // Ids sort the other way round, and the older sale is appended first.
    const older = new LogBuilder('a-old').accept('p1').build();
    const newer = new LogBuilder('z-new').accept('p1').build().map((e) => ({ ...e, ts: e.ts + 86_400_000 }));
    for (const e of [...older, ...newer]) await store.append(e);
    expect(await store.listSales()).toEqual(['z-new', 'a-old']);
  });

  it('leaves the master and finance scopes out of the sales (E01-S28 round 1)', async () => {
    const store = makeStore();
    for (const e of new LogBuilder('sale-1').accept('p1').build()) await store.append(e);
    // As a pull would store them: a finance event and the group minimum, newer than the sale.
    await store.insertPulled(scopeEvent('f1', 'finance', { t: 'category_added', name: 'ค่าไฟ' }, Date.now() + 86_400_000));
    await store.insertPulled(scopeEvent('m1', 'app_min', { minApp: 2 }, Date.now() + 86_400_000));
    await store.insertPulled({ ...new LogBuilder(MASTER_SCOPE).accept('p1').build()[0], id: 'master-1' });
    expect(await store.listSales()).toEqual(['sale-1']);
    expect((await store.load(FINANCE_SCOPE)).map((e) => e.id)).toEqual(['f1', 'm1']);
  });

  it('drains the outbox in numeric device order, past 9 (not string order)', async () => {
    const store = makeStore();
    // Another device's events: stored as received (this device's own would be
    // renumbered when appended out of order, by design).
    const b = new LogBuilder('s1', 'dev-other');
    for (let i = 0; i < 12; i++) b.accept('p1');
    const events = b.build();
    for (const e of [...events].reverse()) await store.append(e);
    expect((await store.pending()).map((e) => e.deviceSeq)).toEqual(events.map((e) => e.deviceSeq));
  });

  it('loads in fold order whatever order events were appended in', async () => {
    const store = makeStore();
    const events = new LogBuilder('s1').accept('p1').accept('p1').on('dev-B').accept('p1').build();
    for (const e of [...events].reverse()) await store.append(e);
    expect((await store.load('s1')).map((e) => e.id)).toEqual(events.map((e) => e.id));
  });

  it('marking synced tolerates nothing, unknown ids and repeats', async () => {
    const store = makeStore();
    const [e] = new LogBuilder().accept('p1').build();
    await store.append(e);
    await store.markSynced([]);
    await store.markSynced(['no-such-id', e.id]);
    await store.markSynced([e.id]);
    expect(await store.pending()).toEqual([]);
    expect(await store.load(e.saleId)).toHaveLength(1);
  });
});

describe.each(adapters)('%s — insertPulled (E01-S09)', (_name, makeStore) => {
  it('stores another device\'s event verbatim, already synced, without touching this device\'s counter', async () => {
    const store = makeStore();
    const before = await store.device();
    const [e] = new LogBuilder('s1', 'dev-other').accept('p1').build();
    await store.insertPulled(e);
    expect(await store.load('s1')).toEqual([e]);
    expect(await store.pending()).toEqual([]);
    expect(await store.device()).toEqual(before);
  });

  it('is idempotent: pulling the same event twice keeps one copy', async () => {
    const store = makeStore();
    const [e] = new LogBuilder('s1', 'dev-other').accept('p1').build();
    await store.insertPulled(e);
    await store.insertPulled(Object.fromEntries(Object.entries(e).reverse()) as typeof e);
    expect(await store.load('s1')).toHaveLength(1);
  });

  it('refuses the same id with different content, keeping what is stored', async () => {
    const store = makeStore();
    const [e] = new LogBuilder('s1', 'dev-other').accept('p1').build() as AcceptEvent[];
    await store.insertPulled(e);
    await expect(store.insertPulled({ ...e, netG: 1 })).rejects.toBeInstanceOf(IntegrityError);
    expect((await store.load('s1'))[0]).toEqual(e);
  });

  // The server has it, so the ack was only lost: the outbox can let it go.
  it('pulling back an own event still in the outbox marks it synced', async () => {
    const store = makeStore();
    const { deviceId } = await store.device();
    const [e] = new LogBuilder('s1', deviceId).accept('p1').build();
    await store.append(e);
    await store.insertPulled(e);
    expect(await store.pending()).toEqual([]);
    expect(await store.load('s1')).toHaveLength(1);
  });

  it('never renumbers a pulled event carrying this device\'s id (cloned install)', async () => {
    const store = makeStore();
    const { deviceId } = await store.device();
    const [a, b] = new LogBuilder('s1', deviceId).accept('p1').accept('p1').build();
    await store.append(a);
    const clash = { ...b, deviceSeq: a.deviceSeq };
    await store.insertPulled(clash);
    expect((await store.load('s1')).find((e) => e.id === b.id)).toEqual(clash);
  });
});

describe.each(adapters)('%s — pulled finance events (E01-S28 review B1, N4)', (_name, makeStore) => {
  const money = (over: Record<string, unknown> = {}) =>
    ({ ...scopeEvent('f-1', 'finance', { t: 'category_added', name: 'ค่าไฟ' }), targetId: 'f-1', baseEventId: null, ...over }) as unknown as AcceptEvent;

  it("a round-1 tab's copy (no baseEventId, no targetId) and the server copy are the same event: no IntegrityError", async () => {
    const store = makeStore();
    const roundOne = money() as unknown as Record<string, unknown>;
    delete roundOne.baseEventId;
    delete roundOne.targetId;
    await store.insertPulled(roundOne as unknown as AcceptEvent);
    await expect(store.insertPulled(money())).resolves.toBeUndefined();
    expect(await store.load(FINANCE_SCOPE)).toHaveLength(1);
  });

  it('a copied money event that differs from the server copy only in deviceSeq is the same event, and leaves the outbox', async () => {
    const store = makeStore();
    await store.append(money({ deviceSeq: 1 }));
    expect(await store.pending()).toHaveLength(1);
    await store.insertPulled(money({ deviceSeq: 7 }));
    expect(await store.pending()).toEqual([]);
  });

  it('real money differences are still refused', async () => {
    const store = makeStore();
    await store.insertPulled(money());
    await expect(store.insertPulled(money({ payload: { t: 'category_added', name: 'อื่น' } }))).rejects.toBeInstanceOf(IntegrityError);
  });
});

describe.each(adapters)('%s — sync cursor (E01-S09)', (_name, makeStore) => {
  it('starts at 0 and keeps what it is given', async () => {
    const store = makeStore();
    expect(await store.syncCursor('g1')).toBe(0);
    await store.setSyncCursor('g1', 1_234);
    expect(await store.syncCursor('g1')).toBe(1_234);
  });

  it('is only right for the group it was stored for: another group starts from 0 (no silent skipping)', async () => {
    const store = makeStore();
    await store.setSyncCursor('g1', 1_234);
    expect(await store.syncCursor('g2')).toBe(0);
    await store.setSyncCursor('g2', 99);
    expect(await store.syncCursor('g2')).toBe(99);
    expect(await store.syncCursor('g1')).toBe(0); // one slot: the newer group replaced it, a re-download is safe
  });
});

describe.each(adapters)('%s — corrupt document ids (follow-up 3)', (_name, makeStore) => {
  it('starts empty, keeps what it is given, and is only right for its own group', async () => {
    const store = makeStore();
    expect(await store.syncCorrupt('g1')).toEqual([]);
    await store.setSyncCorrupt('g1', ['a', 'b']);
    expect(await store.syncCorrupt('g1')).toEqual(['a', 'b']);
    expect(await store.syncCorrupt('g2')).toEqual([]);
    await store.setSyncCorrupt('g1', []);
    expect(await store.syncCorrupt('g1')).toEqual([]);
  });
});

describe.each(adapters)('%s — meta values (E01-S28 round 2: the finance-log copy marker)', (_name, makeStore) => {
  it('a value is null until set, then what was set (replaced on the next set); other keys stay null', async () => {
    const store = makeStore();
    expect(await store.metaValue('financeLogCopied')).toBeNull();
    await store.setMetaValue('financeLogCopied', '{"count":3}');
    expect(await store.metaValue('financeLogCopied')).toBe('{"count":3}');
    await store.setMetaValue('financeLogCopied', '{"count":5}');
    expect(await store.metaValue('financeLogCopied')).toBe('{"count":5}');
    expect(await store.metaValue('other')).toBeNull();
  });

  it('a value leaves the device and its sequence alone', async () => {
    const store = makeStore();
    const before = await store.device();
    await store.setMetaValue('financeLogCopied', '{"count":1}');
    expect(await store.device()).toEqual(before);
  });
});

describe('IndexedDbStore — what only a persistent store must do', () => {
  it('a meta value survives a reopen', async () => {
    const factory = new IDBFactory();
    await new IndexedDbStore(factory).setMetaValue('financeLogCopied', '{"count":2}');
    expect(await new IndexedDbStore(factory).metaValue('financeLogCopied')).toBe('{"count":2}');
  });

  it('corrupt ids survive a reopen', async () => {
    const factory = new IDBFactory();
    await new IndexedDbStore(factory).setSyncCorrupt('g1', ['x']);
    expect(await new IndexedDbStore(factory).syncCorrupt('g1')).toEqual(['x']);
  });

  it('a reopened store resumes the device and its sequence (force-close, NFR-2)', async () => {
    const factory = new IDBFactory();
    const first = new IndexedDbStore(factory);
    const { deviceId } = await first.device();
    for (const e of new LogBuilder('s1', deviceId).accept('p1').accept('p1').build()) await first.append(e);

    await first.markSynced([(await first.load('s1'))[0].id]);

    const reopened = new IndexedDbStore(factory);
    expect(await reopened.device()).toEqual({ deviceId, nextDeviceSeq: 3 });
    expect(await reopened.load('s1')).toHaveLength(2);
    expect(await reopened.pending()).toHaveLength(1); // synced state survived too
  });

  it('a reopened store resumes pulling where it stopped, not from the start', async () => {
    const factory = new IDBFactory();
    await new IndexedDbStore(factory).setSyncCursor('g1', 42);
    expect(await new IndexedDbStore(factory).syncCursor('g1')).toBe(42);
  });

  it('a cursor stored before it was scoped to a group (a bare number) reads as 0: one safe re-download', async () => {
    const factory = new IDBFactory();
    const store = new IndexedDbStore(factory);
    await store.device();
    const db = await openDb(factory);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('meta', 'readwrite');
      tx.objectStore('meta').put(42, 'syncCursor');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    expect(await new IndexedDbStore(factory).syncCursor('g1')).toBe(0);
  });
});

describe('LocalStorageStore — what only a persistent store must do (S28-AC14)', () => {
  it('a reopened store has the events, the outbox, the device, its sequence, the cursor, corrupt ids and meta values', async () => {
    const storage = fakeStorage();
    const first = new LocalStorageStore(storage);
    const { deviceId } = await first.device();
    const [a, b] = new LogBuilder('s1', deviceId).accept('p1').accept('p2').build();
    await first.append(a);
    await first.append(b);
    await first.markSynced([a.id]);
    await first.setSyncCursor('g1', 42);
    await first.setSyncCorrupt('g1', ['bad-1']);
    await first.setMetaValue('k', 'v');

    const again = new LocalStorageStore(storage);
    expect(await again.load('s1')).toEqual([a, b]);
    expect((await again.pending()).map((e) => e.id)).toEqual([b.id]);
    expect(await again.device()).toEqual(await first.device());
    expect(await again.syncCursor('g1')).toBe(42);
    expect(await again.syncCorrupt('g1')).toEqual(['bad-1']);
    expect(await again.metaValue('k')).toBe('v');
    expect(await again.isDurable()).toBe(true);
  });

  it('two tabs on one localStorage append in turn without repeating a device number (NFR-2)', async () => {
    const storage = fakeStorage();
    const tabA = new LocalStorageStore(storage);
    const tabB = new LocalStorageStore(storage);
    const { deviceId } = await tabA.device();
    expect((await tabB.device()).deviceId).toBe(deviceId);
    const [a, b] = new LogBuilder('s1', deviceId).accept('p1').accept('p2').build();
    await tabA.append({ ...a, deviceSeq: 1 });
    await tabB.append({ ...b, deviceSeq: 1 });
    const seqs = (await new LocalStorageStore(storage).pending()).map((e) => e.deviceSeq);
    expect(seqs).toEqual([1, 2]);
  });
});
