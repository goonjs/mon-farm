/**
 * E03-S01 SYNC-4 · farm data (people, buyers) through the sync engine: two phones in one farm group and a fake
 * server that round-trips every document through the Firestore envelope. A person made on phone A, offline,
 * reaches phone B after both sync, with the same id and roles; a rename and a delete follow it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FIXTURE_GROUP_ID } from '../core/fixtures';
import type { SaleEvent } from '../core/types';
import { MemoryAccountStore } from '../store/account-memory';
import { createDeviceClock } from '../store/device-clock';
import { MasterStore } from '../store/master-store';
import { MemoryStore } from '../store/memory-store';
import { setSessionGroup, setSessionUser } from '../store/session';
import { MemoryCursor, SyncEngine } from './engine';
import { FakeRemote, FakeServer } from './fake-remote';
import { fromEnvelope, toEnvelope } from './firestore-remote';

/** The server keeps what the envelope carries, nothing more: a lossy mapping would show here. */
class EnvelopeRemote extends FakeRemote {
  override async push(events: readonly SaleEvent[]): Promise<void> {
    return super.push(events.map((e) => fromEnvelope({ ...toEnvelope(e), receivedAt: 0 })));
  }
}

async function phone(userId: string, server: FakeServer) {
  const store = new MemoryStore();
  const clock = createDeviceClock(store);
  await clock.load();
  const scope = { userId, groupId: FIXTURE_GROUP_ID };
  const master = new MasterStore(store, clock);
  const remote = new EnvelopeRemote(server);
  const engine = new SyncEngine({ store, accounts: new MemoryAccountStore(), scope, remote, cursor: new MemoryCursor(), random: () => 0 });
  /** Writes on this phone go out as its signed-in user, in the farm group. */
  const as = <T>(write: (m: MasterStore) => Promise<T>) => {
    setSessionUser(userId);
    setSessionGroup(FIXTURE_GROUP_ID);
    return write(master);
  };
  return { store, master, remote, engine, as };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  setSessionUser(null);
  setSessionGroup(null);
});

describe('farm data reaches the other phone in the group (E03-S01 SYNC-4)', () => {
  it('a person made offline on phone A shows on phone B after sync, same id and roles; rename and delete follow', async () => {
    const server = new FakeServer();
    const a = await phone('user-a', server);
    const b = await phone('user-b', server);

    a.remote.offline = true;
    const red = await a.as((m) => m.create('แดง', ['tapper', 'manager']));
    const buyer = await a.as((m) => m.addBuyer('คนรับซื้อยาง ก'));
    await a.engine.sync();
    expect((await a.store.pending()).length).toBeGreaterThan(0);
    // Not there yet: nothing has reached the server.
    await b.engine.sync();
    expect(await b.master.list()).toEqual([]);

    a.remote.offline = false;
    await a.engine.sync();
    expect(await a.store.pending()).toEqual([]);
    await b.engine.sync();
    const seen = await b.master.list();
    expect(seen.map((p) => [p.id, p.name, [...p.roles].sort()])).toEqual([[red.id, 'แดง', ['manager', 'tapper']]]);
    expect((await b.master.state()).buyers.map((x) => [x.id, x.name])).toEqual([[buyer.id, 'คนรับซื้อยาง ก']]);
    // Pulled, not B's own: nothing of A's waits in B's outbox.
    expect(await b.store.pending()).toEqual([]);

    await a.as((m) => m.rename(red.id, 'แดงใหม่'));
    await a.as((m) => m.remove(buyer.id));
    await a.engine.sync();
    await b.engine.sync();
    expect((await b.master.list()).map((p) => [p.id, p.name])).toEqual([[red.id, 'แดงใหม่']]);
    expect((await b.master.state()).buyers.find((x) => x.id === buyer.id)?.deleted).toBe(true);
  });
});
