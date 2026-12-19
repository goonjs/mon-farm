import { act, renderHook, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { LogBuilder } from '../core/fixtures';
import { writeFinance } from '../store/finance-write';
import type { MasterStore } from '../store/master-store';
import { SaleProvider } from '../store/SaleProvider';
import type { EventStore } from '../store/store';
import { seedMockFarm, seedSale, type MockFarm } from '../test/sale-fixture';
import { wrap } from '../test/render';
import { clearDraft, forgetDraftMemory, setDraftStorage, updateDraft, useCloseoutDraft } from '../v2/sale/closeout/use-closeout';
import { draftKey } from '../v2/sale/closeout/draft-storage';
import { CloseoutSummaryScreen } from '../v2/sale/closeout/summary-screen';


// Each case renders whole close-out screens and writes to the finance log: 1–2 s here, 3–4× slower on
// a CI runner, where jest's 5 s default timed out a first case and the shared fixture failed the rest.
jest.setTimeout(20_000);

/**
 * E05-S11 · สรุปจ่ายเงิน, the story's example (mockup A1–A5, A8, A22–A26):
 * ขาย 28,875.00 · แดง ส่วนแบ่ง 9,187.50, หนี้ 6,000 / 5,790 / 4,000 ผ่อนงวดละ
 * 3,250 · นัด ส่วนแบ่ง 5,250.00, หนี้ 7,350 / 1,000 · สวน 14,437.50 · สวนค้างจ่ายนัด 640.
 */

jest.mock('../store/finance', () => {
  const { MemoryFinanceStore } = jest.requireActual('../store/finance-memory');
  return { financeStore: new MemoryFinanceStore() };
});
jest.mock('../store/store', () => {
  const { MemoryStore } = jest.requireActual('../store/memory-store');
  return { store: new MemoryStore() };
});
jest.mock('../store/people', () => {
  const { MasterStore } = jest.requireActual('../store/master-store');
  const { createDeviceClock } = jest.requireActual('../store/device-clock');
  const { store } = jest.requireMock('../store/store');
  return { peopleStore: new MasterStore(store, createDeviceClock(store)) };
});
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), canDismiss: jest.fn(() => true), dismissAll: jest.fn(), dismissTo: jest.fn() };
  return {
    Link: ({ children }: { children: ReactNode }) => children,
    useFocusEffect: () => undefined,
    useLocalSearchParams: () => ({}),
    useRouter: () => router,
    router,
  };
});

const master = () => (jest.requireMock('../store/people') as { peopleStore: MasterStore }).peopleStore;
const store = () => (jest.requireMock('../store/store') as { store: EventStore }).store;

async function flush() {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}
const text = (id: string) => screen.getByTestId(id);

const SALE = 'sale-co';
const DONE = 'sale-co-done';
const inSale = async (ui: ReactElement) => {
  const r = wrap(<SaleProvider saleId={SALE}>{ui}</SaleProvider>);
  await flush();
  return r;
};


/** A tiny Storage in memory; `broken` makes every call throw (private mode, quota). */
function fakeStorage(broken = false) {
  const m = new Map<string, string>();
  const f = (fn: () => unknown) => {
    if (broken) throw new Error('blocked');
    return fn();
  };
  return {
    m,
    get: (k: string) => f(() => m.get(k) ?? null) as string | null,
    set: (k: string, v: string) => void f(() => m.set(k, v)),
  };
}

let farm: MockFarm;

beforeAll(async () => {
  farm = await seedMockFarm(master());
  for (const [id, done] of [[SALE, false], [DONE, true]] as const) {
    const b = new LogBuilder(id);
    b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
    b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
    for (const p of [farm.a[0], farm.a[3]]) b.sys({ t: 'pile_added', pileId: p, zoneId: farm.farmA, name: p, tareG: 2_000, stdNetG: 50_000 });
    for (let n = 1; n <= 7; n++) b.acceptAt(farm.a[0], n);
    for (let n = 1; n <= 4; n++) b.acceptAt(farm.a[3], n);
    if (done) b.sys({ t: 'sale_status_set', status: 'completed' });
    await seedSale(store(), b.build().map((e) => ({ ...e, ts: Date.now() })));
  }
  const RED = { id: farm.red, name: 'แดง' };
  await writeFinance('d-red-1', null, { t: 'debt_added' as const, fields: { worker: RED, kind: 'loan' as const, amountSatang: 600_000, date: '2026-09-01', note: '', lender: null, fertilizer: null, carriedForward: null } as never });
});

beforeEach(() => {
  clearDraft(SALE);
  clearDraft(DONE);
  setDraftStorage(undefined);
});
afterAll(() => setDraftStorage(undefined));

describe('the close-out draft survives a reload (owner 2026-12-18: "อย่าให้รีเซต")', () => {
  it('a change is saved under this group and sale, and read back after the memory is gone', () => {
    const st = fakeStorage();
    setDraftStorage(st);
    updateDraft(SALE, (d) => ({ ...d, debtAnswered: true, workers: { [farm.nat]: { totalSatang: 0 } } }));
    const keys = [...st.m.keys()];
    expect(keys).toHaveLength(1);
    expect(keys[0]).toContain(SALE);
    forgetDraftMemory(); // a page reload
    const { result } = renderHook(() => useCloseoutDraft(SALE));
    expect(result.current.debtAnswered).toBe(true);
    expect(result.current.workers[farm.nat]).toEqual({ totalSatang: 0 });
  });

  it('another sale or group does not see it', () => {
    const st = fakeStorage();
    setDraftStorage(st);
    updateDraft(SALE, (d) => ({ ...d, debtAnswered: true }));
    forgetDraftMemory();
    const { result } = renderHook(() => useCloseoutDraft('other-sale'));
    expect(result.current.debtAnswered).toBe(false);
    expect(draftKey('g1', SALE)).not.toBe(draftKey('g2', SALE));
  });

  it('what was saved but is not a draft is ignored, never trusted', () => {
    const st = fakeStorage();
    setDraftStorage(st);
    updateDraft(SALE, (d) => ({ ...d, debtAnswered: true }));
    const key = [...st.m.keys()][0];
    for (const bad of ['{not json', '[]', JSON.stringify({ workers: 3 }), JSON.stringify({ workers: {}, rounding: 5 })]) {
      st.m.set(key, bad);
      forgetDraftMemory();
      expect(renderHook(() => useCloseoutDraft(SALE)).result.current.debtAnswered).toBe(false);
    }
  });

  it('a storage that throws never breaks the screen: the draft stays in memory', () => {
    setDraftStorage(fakeStorage(true));
    expect(() => updateDraft(SALE, (d) => ({ ...d, debtAnswered: true }))).not.toThrow();
    expect(renderHook(() => useCloseoutDraft(SALE)).result.current.debtAnswered).toBe(true);
    setDraftStorage(null);
    expect(() => updateDraft(SALE, (d) => ({ ...d, owedAnswered: true }))).not.toThrow();
  });

  it('clearing the draft removes the saved copy too', () => {
    const st = fakeStorage();
    setDraftStorage(st);
    updateDraft(SALE, (d) => ({ ...d, debtAnswered: true }));
    clearDraft(SALE);
    expect([...st.m.values()].every((v) => v === '')).toBe(true);
    forgetDraftMemory();
    expect(renderHook(() => useCloseoutDraft(SALE)).result.current.debtAnswered).toBe(false);
  });

  it('after a reload the summary still shows what was chosen (แดง ไม่หัก = 0.00)', async () => {
    const st = fakeStorage();
    setDraftStorage(st);
    updateDraft(SALE, (d) => ({ ...d, workers: { [farm.red]: { totalSatang: 0 } } }));
    forgetDraftMemory();
    await inSale(<CloseoutSummaryScreen />);
    expect(text(`co-deduct-${farm.red}`)).toHaveTextContent(/0\.00/);
  });

  it('a check whose figures have moved is dropped on the way back in (stale signature)', async () => {
    const st = fakeStorage();
    setDraftStorage(st);
    updateDraft(SALE, (d) => ({ ...d, debtChecked: [farm.red], debtAnswered: true, seen: { [`debt:${farm.red}`]: 'old-figures' } }));
    forgetDraftMemory();
    await inSale(<CloseoutSummaryScreen />);
    await flush();
    const saved = JSON.parse([...st.m.values()][0]);
    expect(saved.debtChecked).not.toContain(farm.red);
  });

  it('a finished sale clears the saved copy', async () => {
    const st = fakeStorage();
    setDraftStorage(st);
    updateDraft(DONE, (d) => ({ ...d, debtAnswered: true }));
    expect(st.m.size).toBe(1);
    forgetDraftMemory();
    const r = wrap(<SaleProvider saleId={DONE}><CloseoutSummaryScreen /></SaleProvider>);
    await flush();
    await flush();
    expect([...st.m.values()].every((v) => v === '')).toBe(true);
    r.unmount();
  });
});
