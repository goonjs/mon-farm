import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { LogBuilder } from '../core/fixtures';
import { FARM_FUNDS } from '../core/finance/types';
import { financeStore } from '../store/finance';
import { writeFinance } from '../store/finance-write';
import type { MasterStore } from '../store/master-store';
import { SaleProvider } from '../store/SaleProvider';
import type { EventStore } from '../store/store';
import { seedMockFarm, seedSale, type MockFarm } from '../test/sale-fixture';
import { wrap } from '../test/render';
import { th } from '../i18n/closeout-messages';
import { payLine } from '../v2/sale/closeout/pay-history';
import { CloseoutPayScreen } from '../v2/sale/closeout/pay-screen';

jest.setTimeout(20_000);

/** E05-S13: "ดูที่มา" on the payment page is one read-only sheet with two swipe pages. */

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
let farm: MockFarm;
const S = 'pay-history';
const FARM = { id: FARM_FUNDS, name: 'เงินสวน' };

async function flush() {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

beforeAll(async () => {
  farm = await seedMockFarm(master());
  const b = new LogBuilder(S);
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'price_set', satangPerKg: 5000, indexRef: '' });
  for (const p of [farm.a[0], farm.a[3]]) b.sys({ t: 'pile_added', pileId: p, zoneId: farm.farmA, name: p, tareG: 2_000, stdNetG: 50_000 });
  for (let n = 1; n <= 7; n++) b.acceptAt(farm.a[0], n);
  b.shortAt(farm.a[0], 8, 19_500);
  for (let n = 1; n <= 4; n++) b.acceptAt(farm.a[3], n);
  b.shortAt(farm.a[3], 5, 12_000);
  await seedSale(store(), b.build().map((e) => ({ ...e, ts: Date.now() })));
  for (const [id, name] of [[farm.red, 'แดง'], [farm.nat, 'นัด']] as const) {
    await writeFinance(`debt-${id}`, null, { t: 'debt_added', fields: { worker: { id, name }, kind: 'loan', amountSatang: 1_000_000, date: '2026-09-01', note: '', lender: FARM, fertilizer: null, carriedForward: false } });
  }
  for (const [id, name, amountSatang] of [[farm.red, 'แดง', 325_000], [farm.nat, 'นัด', 525_000]] as const) {
    await writeFinance(`dp-${S}-${id}`, null, { t: 'debt_payment_recorded', fields: { worker: { id, name }, creditor: FARM, amountSatang, date: '2026-10-29', note: '', method: 'transfer-with-owner', saleId: S } });
  }
  await writeFinance(`sale-rounding-${S}`, null, { t: 'sale_rounding_set', saleId: S, mode: 'worker' });
});

async function openSheet() {
  wrap(<SaleProvider saleId={S}><CloseoutPayScreen /></SaleProvider>);
  await flush();
  fireEvent.press(screen.getByTestId('pay-sources-open'));
  await flush();
}

describe('E05-S13 · ดูที่มา', () => {
  it('one sheet, two named pages (PS-2, PS-3)', async () => {
    await openSheet();
    expect(screen.getByTestId('src-pages-tab-money')).toHaveTextContent('เงินแต่ละก้อน');
    expect(screen.getByTestId('src-pages-tab-rubber')).toHaveTextContent('ยางแต่ละจุด');
    expect(screen.getByTestId('co-src-shares')).toBeTruthy();
  });

  it('page 1 shows each tapper\'s debt: taken today and left now, not tappable (PS-4)', async () => {
    await openSheet();
    const red = screen.getByTestId(`co-debt-row-${farm.red}`);
    expect(red).toHaveTextContent(/−3,250\.00/);
    expect(red).toHaveTextContent(/ตอนนี้เหลือ 6,750\.00/);
    expect(red.props.accessibilityRole).toBeUndefined();
    // The reason is what the app would propose, not what was done here: not said when looking back.
    expect(red).not.toHaveTextContent(/หักเต็ม|หักครบ|ผ่อน|งวด/);
    expect(screen.getByTestId(`co-debt-row-${farm.nat}`)).toHaveTextContent(/ตอนนี้เหลือ 4,750\.00/);
  });

  it('page 2 shows the sale figures, each tapper per point and the pay line (PS-5)', async () => {
    await openSheet();
    expect(screen.getByTestId('src-total', { includeHiddenElements: true })).toHaveTextContent('28,875.00');
    expect(screen.getByTestId(`src-tapper-kg-${farm.red}`, { includeHiddenElements: true })).toHaveTextContent(/367\.5/);
    expect(screen.getByTestId(`src-tapper-note-${farm.red}`, { includeHiddenElements: true })).toHaveTextContent('367.5 กก. × 50 × 50% − หนี้ 3,250 = 5,938 (ปัด)');
    expect(screen.getByTestId(`src-tapper-note-${farm.nat}`, { includeHiddenElements: true })).toHaveTextContent('210 กก. × 50 × 50% − หนี้ 5,250 = 0');
  });

  it('no result on the pay line when the recorded deduction cannot be right (double or invalid)', () => {
    const msg = ((k: keyof typeof th | 'v2f.kg', v: Record<string, unknown> = {}) =>
      (k === 'v2f.kg' ? '{n} กก.' : th[k]).replace(/\{(\w+)\}/g, (_, n: string) => String(v[n]))) as never;
    const base = { totalSatang: 800_000, nettingSatang: 0, cashSatang: 0, adjustSatang: 0, doubled: false, invalid: false };
    const line = (w: object) => payLine(msg, { netG: 200_000, satangPerKg: 5000, ownerPct: 50 }, { ...base, ...w });
    expect(line({})).toBe('200 กก. × 50 × 50% − หนี้ 8,000 = 0');
    expect(line({ doubled: true })).toBe('200 กก. × 50 × 50%');
    expect(line({ invalid: true })).toBe('200 กก. × 50 × 50%');
  });

  it('nothing to write and nothing written (PS-2, PS-7)', async () => {
    const before = [(await store().load(S)).length, (await financeStore.load()).length];
    await openSheet();
    fireEvent.press(screen.getByTestId('src-pages-tab-rubber'));
    await flush();
    for (const id of ['check-match', 'check-diff', 'co-debt-ok', 'co-debt-add', 'co-deduct-ok']) expect(screen.queryByTestId(id)).toBeNull();
    expect([(await store().load(S)).length, (await financeStore.load()).length]).toEqual(before);
  });
});
