import { describe, expect, it } from 'vitest';

import { LogBuilder, readyPile, scopeEvent, setUpSale } from './fixtures';
import { FINANCE_SCOPE } from './finance-scope';
import { MASTER_SCOPE } from './master';
import { deletedSaleTs, homeSales, saleLineOf } from './home';
import { projectSale } from './project';

/** A sale with `n` standard baskets in กอง 1 (50 kg net each), started `later` seconds on. */
function sale(id: string, n: number, later = 0) {
  const b = new LogBuilder(id);
  for (let i = 0; i < later; i++) b.sys({ t: 'speech_set', on: true });
  setUpSale(b);
  readyPile(b, 'p1');
  for (let i = 0; i < n; i++) b.accept('p1');
  return b;
}

describe('homeSales — the home rows for sales (flow-v1 screen 3)', () => {
  it('is empty with no sales', () => {
    expect(homeSales([])).toEqual({ open: null, latest: null, openAll: [] });
  });

  it('an unfinished sale is the open one, with its weight and baskets', () => {
    const events = sale('s1', 3).build();
    const out = homeSales([{ id: 's1', events }]);
    expect(out.latest).toBeNull();
    expect(out.open).toMatchObject({ id: 's1', netG: 150_000, baskets: 3, point: 'p1' });
    expect(out.open?.ts).toBe(events.find((e) => e.kind === 'sys' && e.payload.t === 'sale_started')?.ts);
  });

  it('carries the sale day picked at the start (E04-S19), or null when none was picked (E15-S01 review N3)', () => {
    const picked = new LogBuilder('s1');
    picked.sys({ t: 'sale_started', farmName: '', buyer: '', manager: '', workerLead: '', where: 'farm', day: '2026-10-31' });
    expect(homeSales([{ id: 's1', events: picked.build() }]).open?.day).toBe('2026-10-31');
    expect(homeSales([{ id: 's2', events: sale('s2', 1).build() }]).open?.day).toBeNull();
  });

  it('says weighing only while a pile is being counted', () => {
    const counting = sale('s1', 1).build();
    expect(homeSales([{ id: 's1', events: counting }]).open?.weighing).toBe(true);
    const between = sale('s2', 1).sys({ t: 'pile_closed', pileId: 'p1', forced: false }).build();
    expect(homeSales([{ id: 's2', events: between }]).open?.weighing).toBe(false);
  });

  it('a completed or closed sale is the latest one; the newest start wins', () => {
    const older = sale('s1', 2).sys({ t: 'sale_status_set', status: 'completed' }).build();
    const newer = sale('s2', 1, 5).sys({ t: 'sale_closed' }).build();
    const out = homeSales([{ id: 's1', events: older }, { id: 's2', events: newer }]);
    expect(out.open).toBeNull();
    expect(out.latest).toMatchObject({ id: 's2', netG: 50_000 });
  });

  it('leaves out deleted and cancelled sales', () => {
    const gone = sale('s1', 2).remove('s1').build();
    const cancelled = sale('s2', 2).sys({ t: 'sale_status_set', status: 'cancelled' }).build();
    expect(homeSales([{ id: 's1', events: gone }, { id: 's2', events: cancelled }])).toEqual({ open: null, latest: null, openAll: [] });
  });

  it('deletedSaleTs: the newest start among deleted sales, null when none is deleted (E15-S02 PS-8)', () => {
    const older = sale('s1', 2).remove('s1').build();
    const newer = sale('s2', 1, 5).remove('s2').build();
    const live = sale('s3', 1, 9).build();
    const startOf = (id: string, events: typeof live) => projectSale(events, id).startedTs;
    expect(deletedSaleTs([{ id: 's1', events: older }, { id: 's2', events: newer }, { id: 's3', events: live }])).toBe(startOf('s2', newer));
    expect(deletedSaleTs([{ id: 's3', events: live }])).toBeNull();
  });
});

describe('homeSales — every sale not closed yet (E04-V2 OS-2)', () => {
  it('lists every unfinished sale, newest first; the open one is the newest', () => {
    const a = sale('s1', 1).build();
    const b = sale('s2', 2, 5).build();
    const done = sale('s3', 1, 9).sys({ t: 'sale_status_set', status: 'completed' }).build();
    const out = homeSales([{ id: 's1', events: a }, { id: 's2', events: b }, { id: 's3', events: done }]);
    expect(out.openAll.map((x) => x.id)).toEqual(['s2', 's1']);
    expect(out.open?.id).toBe('s2');
  });

  it('carries the buyer named at the start', () => {
    const b = new LogBuilder('s1');
    b.sys({ t: 'sale_started', farmName: '', buyer: 'ลานยางเฮียชัย', manager: '', workerLead: '', where: 'farm' });
    expect(homeSales([{ id: 's1', events: b.build() }]).openAll[0].buyer).toBe('ลานยางเฮียชัย');
  });
});

describe('homeSales — the finance scope is not a sale (E01-S28 round 1, S28-AC12 ข)', () => {
  it('a finance scope holding only finance events is never the open or latest sale', () => {
    const finance = [scopeEvent('f1', 'finance', { t: 'category_added', name: 'ค่าไฟ' }, 9_000), scopeEvent('m1', 'app_min', { minApp: 2 }, 9_001)];
    expect(homeSales([{ id: FINANCE_SCOPE, events: finance }])).toEqual({ open: null, latest: null, openAll: [] });
    const real = sale('s1', 2).build();
    expect(homeSales([{ id: FINANCE_SCOPE, events: finance }, { id: 's1', events: real }]).open?.id).toBe('s1');
  });

  it('the master scope is not a sale either', () => {
    expect(homeSales([{ id: MASTER_SCOPE, events: [] }])).toEqual({ open: null, latest: null, openAll: [] });
  });
});

describe('saleLineOf — one sale as a home row, for the repay sheet card (owner 2026-11-07)', () => {
  it('is the same line homeSales shows, with whether it counts as closed', () => {
    const events = sale('s1', 2).build();
    expect(saleLineOf('s1', events)).toEqual({ line: homeSales([{ id: 's1', events }]).open, closed: false });
  });

  it('says closed for a completed sale', () => {
    expect(saleLineOf('s1', sale('s1', 2).sys({ t: 'sale_status_set', status: 'completed' }).build())).toMatchObject({ line: { id: 's1', netG: 100_000, baskets: 2 }, closed: true });
  });

  it('is null for a cancelled sale', () => {
    expect(saleLineOf('s2', sale('s2', 2).sys({ t: 'sale_status_set', status: 'cancelled' }).build())).toBeNull();
  });
});
