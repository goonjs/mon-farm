import { describe, expect, it } from 'vitest';

import { LogBuilder, setUpSale } from './fixtures';
import { pricePayload, priceState } from './price';
import { projectSale } from './project';
import type { SaleEvent } from './types';

/**
 * E04-S11 PC (AC agreed 2026-12-02): every new price_set names the price it
 * edits (`base`, null = "no price yet"); a choice also names the others it
 * settles (`also`). Two devices editing the same base to different values is
 * "ราคาขัดกัน"; the same value is not. Old price_set without `base` reads as
 * before — the last in the log wins, never a false conflict (PC-4).
 */

const union = (...logs: SaleEvent[][]) => {
  const seen = new Map<string, SaleEvent>();
  for (const l of logs) for (const e of l) seen.set(e.id, e);
  return [...seen.values()];
};
const started = () => new LogBuilder('s1').sys({ t: 'sale_started', farmName: '', buyer: '', manager: '', workerLead: '', where: 'farm' });
/** A device that has synced `log` and records from here on. */
const after = (log: SaleEvent[], device: string) => {
  const p = new LogBuilder('s1', device);
  for (const e of log) p.push(e as unknown as Record<string, unknown>);
  return p;
};
/** The id the next event this builder records will get. */
const set = (b: LogBuilder, satangPerKg: number, base: string | null, also?: string[]) => {
  const id = b.nextId();
  b.sys({ t: 'price_set', satangPerKg, indexRef: '', base, ...(also ? { also } : {}) });
  return id;
};

describe('priceState — legacy logs (PC-4)', () => {
  it('the fixture sale (old price_set, no base): its price, no conflict', () => {
    const s = priceState(setUpSale(new LogBuilder('s1')).build());
    expect(s.price).toEqual({ satangPerKg: 2650, indexRef: 'ตลาดกลางหาดใหญ่' });
    expect(s.conflict).toBeNull();
  });

  it('two old price_set from two devices: the last in the log wins, as before', () => {
    const a = started();
    const b = a.fork('device-b');
    a.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
    b.sys({ t: 'price_set', satangPerKg: 5300, indexRef: '' });
    const log = union(a.build(), b.build());
    expect(priceState(log).conflict).toBeNull();
    expect(priceState(log).price?.satangPerKg).toBe(projectSale(log).price?.satangPerKg);
  });

  it('a new price after an old one names it as its base: no conflict', () => {
    const a = started();
    const old = a.nextId();
    a.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
    set(a, 5300, old);
    expect(priceState(a.build())).toMatchObject({ price: { satangPerKg: 5300 }, conflict: null });
  });
});

describe('priceState — two devices (PC-1, PC-5)', () => {
  it('one edit after another: the latest, no conflict; the head is the latest id', () => {
    const a = started();
    const first = set(a, 5250, null);
    const second = set(a, 5300, first);
    expect(priceState(a.build())).toMatchObject({ price: { satangPerKg: 5300 }, conflict: null, head: second });
  });

  it('two devices set from the same base, different values: ราคาขัดกัน, no price', () => {
    const a = started();
    const b = a.fork('device-b');
    const x = set(a, 5250, null);
    const y = set(b, 5300, null);
    const s = priceState(union(a.build(), b.build()));
    expect(s.price).toBeNull();
    expect(s.head).toBeNull();
    expect(s.conflict?.map((h) => [h.id, h.satangPerKg]).sort()).toEqual([[x, 5250], [y, 5300]].sort());
    expect(s.conflict?.[0].actor).toBeTruthy();
  });

  it('two devices set the same value: no conflict', () => {
    const a = started();
    const b = a.fork('device-b');
    set(a, 5250, null);
    set(b, 5250, null);
    expect(priceState(union(a.build(), b.build()))).toMatchObject({ price: { satangPerKg: 5250 }, conflict: null });
  });

  it('a choice names both prices and settles the conflict, whichever device syncs first', () => {
    const a = started();
    const b = a.fork('device-b');
    const x = set(a, 5250, null);
    const y = set(b, 5300, null);
    const c = after(union(a.build(), b.build()), 'device-c');
    set(c, 5250, y, [x]);
    expect(priceState(c.build())).toMatchObject({ price: { satangPerKg: 5250 }, conflict: null });
  });

  it('two devices choose differently: conflict again; the same choice: settled (PC-5)', () => {
    const a = started();
    const b = a.fork('device-b');
    const x = set(a, 5250, null);
    const y = set(b, 5300, null);
    const both = union(a.build(), b.build());
    const pick = (device: string, value: number) => {
      const p = after(both, device);
      set(p, value, x, [y]);
      return p.build();
    };
    expect(priceState(union(pick('device-c', 5250), pick('device-d', 5300))).conflict).toHaveLength(2);
    expect(priceState(union(pick('device-c', 5250), pick('device-d', 5250)))).toMatchObject({ price: { satangPerKg: 5250 }, conflict: null });
  });
});

describe('projectSale — the price in conflict is no price (PC-3)', () => {
  it('state.price is null and state.priceConflict lists both heads', () => {
    const a = started();
    const b = a.fork('device-b');
    set(a, 5250, null);
    set(b, 5300, null);
    const state = projectSale(union(a.build(), b.build()));
    expect(state.price).toBeNull();
    expect(state.priceConflict).toHaveLength(2);
  });

  it('no conflict: priceConflict is null and priceHead names the price event', () => {
    const a = started();
    const id = set(a, 5250, null);
    const state = projectSale(a.build());
    expect(state.priceConflict).toBeNull();
    expect(state.priceHead).toBe(id);
  });
});

describe('pricePayload — what every writer records (PC-1, PC-2)', () => {
  it('a new sale: base null', () => {
    expect(pricePayload(projectSale(started().build()), 5250)).toEqual({ t: 'price_set', satangPerKg: 5250, indexRef: '', base: null });
  });

  it('an edit: base is the price it replaces', () => {
    const a = started();
    const id = set(a, 5250, null);
    expect(pricePayload(projectSale(a.build()), 5300)).toMatchObject({ base: id });
  });

  it('in conflict: names every standing price, so the new one settles them', () => {
    const a = started();
    const b = a.fork('device-b');
    const x = set(a, 5250, null);
    const y = set(b, 5300, null);
    const log = union(a.build(), b.build());
    const p = pricePayload(projectSale(log), 5300);
    expect([p.base, ...(p.also ?? [])].sort()).toEqual([x, y].sort());
    const c = after(log, 'device-c');
    c.sys(p);
    expect(priceState(c.build())).toMatchObject({ price: { satangPerKg: 5300 }, conflict: null });
  });
});

describe('equal standing prices are all settled by the next edit (PR 357 B1, reviewer 2)', () => {
  /** Records `p` on a device that has synced `log`, then reads the price back as projectSale does. */
  const edit = (log: SaleEvent[], device: string, value: number) => {
    const d = after(log, device);
    d.sys(pricePayload(projectSale(log), value));
    return projectSale(d.build());
  };

  it('the same value on two phones, then one edit: the new price, no conflict', () => {
    const a = started();
    const b = a.fork('device-b');
    set(a, 5200, null);
    set(b, 5200, null);
    const s = edit(union(a.build(), b.build()), 'device-c', 5400);
    expect(s.priceConflict).toBeNull();
    expect(s.price?.satangPerKg).toBe(5400);
  });

  it('PC-5: the same choice on two phones, then an edit: no conflict', () => {
    const a = started();
    const b = a.fork('device-b');
    const x = set(a, 5250, null);
    const y = set(b, 5300, null);
    const both = union(a.build(), b.build());
    const c = after(both, 'device-c');
    set(c, 5250, x, [y]);
    const d = after(both, 'device-d');
    set(d, 5250, x, [y]);
    const s = edit(union(c.build(), d.build()), 'device-e', 5500);
    expect(s.priceConflict).toBeNull();
    expect(s.price?.satangPerKg).toBe(5500);
  });

  it('every standing price is exposed; the head is the same whatever order the log arrives in', () => {
    const a = started();
    const b = a.fork('device-b');
    set(a, 5200, null);
    set(b, 5200, null);
    const log = union(a.build(), b.build());
    const fwd = projectSale(log);
    const rev = projectSale([...log].reverse());
    expect(fwd.priceHeads).toHaveLength(2);
    expect(rev.priceHead).toBe(fwd.priceHead);
    expect(fwd.priceHead).toBe(fwd.priceHeads[fwd.priceHeads.length - 1]);
  });
});
