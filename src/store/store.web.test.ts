import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FIXTURE_GROUP_ID, LogBuilder, financeSamples } from '../core/fixtures';
import { emitAppended, onAppended } from './append-signal';
import { durabilityLost } from './durability';
import { fakeStorage } from './fake-storage';
import { IntegrityError } from './errors';
import { MemoryStore } from './memory-store';
import { cleanUpLegacy, LocalStorageStore, WebStore } from './store.web';
import { createDeviceClock } from './device-clock';
import { EventFinanceStore } from './finance-log';
import { MemoryFinanceStore } from './finance-memory';

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal('localStorage', fakeStorage());
});

describe('legacy cleanup (E01-S02/S03 AC: no migration)', () => {
  it('removes only the old sale-log keys and the interim v1 localStorage keys', () => {
    for (const k of [
      'mon-farm:events:old',
      'mon-farm:sales',
      'mon-farm:synced',
      'mon-farm:locale',
      'mon-farm-v1:events:s1',
      'mon-farm-v1:meta',
      'mon-farm:people',
      'mon-farm:farm-profile',
      'mon-farm:speech-on',
    ]) {
      localStorage.setItem(k, '1');
    }
    cleanUpLegacy();
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).sort();
    // People moved to master-data events in E03-S01, but the old key is kept: not read, not cleared.
    expect(keys).toEqual(['mon-farm:farm-profile', 'mon-farm:locale', 'mon-farm:people', 'mon-farm:speech-on']);
  });

  it('keeps the language choice: mon-farm:locale is a device setting now (E01-S19, owner 2026-10-31)', () => {
    localStorage.setItem('mon-farm:locale', 'en');
    localStorage.setItem('mon-farm:sales', '[]');
    cleanUpLegacy();
    expect(localStorage.getItem('mon-farm:locale')).toBe('en');
    expect(localStorage.getItem('mon-farm:sales')).toBeNull();
  });

  it('never throws, even when storage itself does', () => {
    const broken = { get length(): number { throw new Error('denied'); } } as unknown as Storage;
    expect(() => cleanUpLegacy(broken)).not.toThrow();
  });

  it('never throws when merely reading localStorage throws (blocked storage)', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    expect(() => cleanUpLegacy()).not.toThrow();
  });
});

describe('WebStore without IndexedDB (E01-S03 AC4)', () => {
  it('falls back to memory when even reading indexedDB and localStorage throws (sandboxed frame)', async () => {
    for (const name of ['indexedDB', 'localStorage']) {
      Object.defineProperty(globalThis, name, {
        configurable: true,
        get() {
          throw new Error('SecurityError');
        },
      });
    }
    const store = new WebStore();
    expect(await store.isDurable()).toBe(false);
    await expect(store.listSales()).resolves.toEqual([]);
  });

  it('raises the not-durable signal when storage fails after opening — not on a refused append', async () => {
    const failing = new MemoryStore();
    let failWith: Error | null = new IntegrityError('refused.');
    failing.append = async () => {
      throw failWith;
    };
    const store = new WebStore(async () => failing);
    const [e] = new LogBuilder().accept('p1').build();

    await expect(store.append(e)).rejects.toBeInstanceOf(IntegrityError);
    expect(durabilityLost()).toBe(false);

    failWith = new Error('QuotaExceededError');
    await expect(store.append(e)).rejects.toThrow('Quota');
    expect(durabilityLost()).toBe(true);
  });

  it('with neither IndexedDB nor a working localStorage it still records, in memory, and reports that it is not durable (S28-Q7 = ข)', async () => {
    vi.stubGlobal('indexedDB', undefined);
    vi.stubGlobal('localStorage', { ...fakeStorage(), setItem: () => { throw new Error('QuotaExceededError'); } });
    const store = new WebStore();
    const { deviceId } = await store.device();
    const [e] = new LogBuilder('s1', deviceId).accept('p1').build();
    await store.append(e);
    expect(await store.load('s1')).toEqual([e]);
    expect(await store.isDurable()).toBe(false);
  });
});

describe('WebStore without IndexedDB keeps events in localStorage (S28-AC14)', () => {
  it('records into localStorage, says it is durable, and a reload finds every event', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const first = new WebStore();
    const { deviceId } = await first.device();
    const [e] = new LogBuilder('s1', deviceId).accept('p1').build();
    await first.append(e);
    expect(await first.isDurable()).toBe(true);

    const reloaded = new WebStore();
    expect(await reloaded.load('s1')).toEqual([e]);
    expect((await reloaded.device()).deviceId).toBe(deviceId);
  });

  it('an IndexedDB that refuses to open also falls back to localStorage, not memory', async () => {
    const refusing = {
      open: () => {
        const req: Record<string, unknown> = { error: new Error('InvalidStateError') };
        setTimeout(() => (req.onerror as (() => void) | undefined)?.(), 0);
        return req;
      },
    } as unknown as IDBFactory;
    vi.stubGlobal('indexedDB', refusing);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const store = new WebStore();
    expect(await store.isDurable()).toBe(true);
  });

  it('money saved without IndexedDB is still there after the page is opened again (offline)', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const scope = () => ({ userId: 'user-somchai', groupId: FIXTURE_GROUP_ID });
    const open = async () => {
      const events = new WebStore();
      const clock = createDeviceClock(events);
      const deviceId = await clock.load();
      return { deviceId, finance: new EventFinanceStore(events, clock, new MemoryFinanceStore(), scope) };
    };
    const before = await open();
    const s = financeSamples();
    await before.finance.append({
      id: 'f-ls', groupId: FIXTURE_GROUP_ID, deviceSeq: 1, ts: 1_770_000_000_000, actor: { userId: 'user-somchai', deviceId: before.deviceId },
      source: 'app', targetId: 'x-ls', baseEventId: null, payload: s.expense_created,
    } as Parameters<typeof before.finance.append>[0]);
    const after = await open();
    expect((await after.finance.load()).map((e) => e.id)).toEqual(['f-ls']);
  });

  it('localStorage that fails after it opened (full): the write is kept in memory, not refused, and the warning is raised', async () => {
    const storage = fakeStorage();
    const store = new LocalStorageStore(storage);
    const { deviceId } = await store.device();
    const [a, b] = new LogBuilder('s1', deviceId).accept('p1').accept('p2').build();
    await store.append(a);
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(store.append(b)).resolves.toBeUndefined();
    expect((await store.load('s1')).map((e) => e.id)).toEqual([a.id, b.id]);
    expect(await store.isDurable()).toBe(false);
    expect(durabilityLost()).toBe(true);
  });
});

describe('append signal (E01-S09: sync soon after a local write)', () => {
  it('tells listeners once per stored event, and not when the append is refused', async () => {
    const heard = vi.fn();
    const off = onAppended(heard);
    const backing = new MemoryStore();
    const store = new WebStore(async () => backing);
    const { deviceId } = await store.device();
    const [e] = new LogBuilder('s1', deviceId).accept('p1').build();

    await store.append(e);
    expect(heard).toHaveBeenCalledTimes(1);

    backing.append = async () => {
      throw new IntegrityError('refused.');
    };
    await expect(store.append(e)).rejects.toBeInstanceOf(IntegrityError);
    expect(heard).toHaveBeenCalledTimes(1);
    off();
  });

  it("a listener that throws cannot fail the write or stop the others", () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const heard = vi.fn();
    const offBad = onAppended(() => {
      throw new Error('boom');
    });
    const offGood = onAppended(heard);
    expect(() => emitAppended()).not.toThrow();
    expect(heard).toHaveBeenCalledTimes(1);
    offBad();
    offGood();
    warn.mockRestore();
  });
});
