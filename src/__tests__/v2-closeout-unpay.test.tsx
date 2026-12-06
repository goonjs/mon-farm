import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { LogBuilder } from '../core/fixtures';
import { FARM_FUNDS, type DebtPaymentMethod } from '../core/finance/types';
import { financeStore } from '../store/finance';
import { writeFinance } from '../store/finance-write';
import type { MasterStore } from '../store/master-store';
import { SaleProvider } from '../store/SaleProvider';
import type { EventStore } from '../store/store';
import { seedMockFarm, seedSale, type MockFarm } from '../test/sale-fixture';
import { wrap } from '../test/render';
import { CloseoutPayScreen } from '../v2/sale/closeout/pay-screen';

// Each case renders whole close-out screens and writes to the finance log: 1–2 s here, 3–4× slower on
// a CI runner, where jest's 5 s default timed out a first case and the shared fixture failed the rest.
jest.setTimeout(20_000);

/**
 * E05-S05 UP-1 (mockup e05-up1-unpay-confirm U1–U5): tapping a tapper's cash
 * row that is ticked opens a confirm sheet first — name, what was paid, the
 * amount now — and writes nothing until "ยกเลิกจ่าย". ปิด leaves the tick.
 * Only the tapper's cash row asks; the repayment and owner rows untick at once.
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
const last = (id: string) => screen.getAllByTestId(id).pop()!;
const press = async (id: string) => {
  await act(async () => fireEvent.press(last(id)));
  await flush();
};
const FARM = { id: FARM_FUNDS, name: 'เงินสวน' };
/** Pick a reason on the open un-pay sheet (owner 2026-12-06: un-paying keeps a reason). */
const reason = (key: 'wrong' | 'count' | 'price' = 'wrong') => press(`unpay-reason-${key}`);
let farm: MockFarm;

/**
 * The story's sale (28,875.00 at 50 ฿/kg): แดง 367.5 kg → share 9,187.50;
 * นัด 210 kg → share 5,250.00; owner 14,437.50.
 */
async function storySale(id: string) {
  const b = new LogBuilder(id);
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  b.sys({ t: 'price_set', satangPerKg: 5000, indexRef: '' });
  for (const p of [farm.a[0], farm.a[3]]) b.sys({ t: 'pile_added', pileId: p, zoneId: farm.farmA, name: p, tareG: 2_000, stdNetG: 50_000 });
  for (let n = 1; n <= 7; n++) b.acceptAt(farm.a[0], n);
  b.shortAt(farm.a[0], 8, 19_500);
  for (let n = 1; n <= 4; n++) b.acceptAt(farm.a[3], n);
  b.shortAt(farm.a[3], 5, 12_000);
  await seedSale(store(), b.build().map((e) => ({ ...e, ts: Date.now() })));
}

/** What "ยืนยันยอด" leaves: one line per worker by its route, and the rounding. */
async function confirmed(saleId: string, red: { amount: number; method: DebtPaymentMethod }, nat: { amount: number; method: DebtPaymentMethod }, mode: 'worker' | 'none' | 'owner' = 'worker') {
  await writeFinance(`dp-${saleId}-red`, null, { t: 'debt_payment_recorded', fields: { worker: { id: farm.red, name: 'แดง' }, creditor: FARM, amountSatang: red.amount, date: '2026-10-29', note: '', method: red.method, saleId } });
  await writeFinance(`dp-${saleId}-nat`, null, { t: 'debt_payment_recorded', fields: { worker: { id: farm.nat, name: 'นัด' }, creditor: FARM, amountSatang: nat.amount, date: '2026-10-29', note: '', method: nat.method, saleId } });
  await writeFinance(`sale-rounding-${saleId}`, null, { t: 'sale_rounding_set', saleId, mode });
}

const inSale = async (saleId: string, ui: ReactElement) => {
  const r = wrap(<SaleProvider saleId={saleId}>{ui}</SaleProvider>);
  await flush();
  return r;
};

beforeAll(async () => {
  farm = await seedMockFarm(master());
  // Plenty of debt for every sale below (the balance is per worker, across sales).
  await writeFinance('debt-red', null, { t: 'debt_added', fields: { worker: { id: farm.red, name: 'แดง' }, kind: 'loan', amountSatang: 10_000_000, date: '2026-09-01', note: '', lender: FARM, fertilizer: null, carriedForward: false } });
  await writeFinance('debt-nat', null, { t: 'debt_added', fields: { worker: { id: farm.nat, name: 'นัด' }, kind: 'loan', amountSatang: 10_000_000, date: '2026-09-01', note: '', lender: FARM, fertilizer: null, carriedForward: false } });
});


const marks = async (S: string, payee: string) =>
  (await financeStore.load()).filter((e) => e.payload.t === 'payment_mark_set' && e.payload.saleId === S && e.payload.payee === payee);
const checked = (id: string) => last(id).props.accessibilityState.checked;

describe('UP-1 · confirm before un-paying a tapper (U1, U2)', () => {
  const S = 'up1-same';
  beforeAll(async () => {
    await storySale(S);
    await confirmed(S, { amount: 325_000, method: 'transfer-with-owner' }, { amount: 525_000, method: 'transfer-with-owner' });
  });

  it('ticking is still one tap, with no sheet', async () => {
    await inSale(S, <CloseoutPayScreen />);
    await press(`tick-${farm.red}`);
    expect(checked(`tick-${farm.red}`)).toBe(true);
    expect(screen.queryByTestId('unpay-sheet')).toBeNull();
  });

  it('tapping the ticked row shows name, paid and the amount now ("เท่าเดิม"), and writes nothing', async () => {
    await inSale(S, <CloseoutPayScreen />);
    const before = (await marks(S, farm.red)).length;
    await press(`tick-${farm.red}`);
    expect(last('unpay-sheet')).toHaveTextContent(/ยกเลิกจ่ายให้แดง\?/);
    expect(last('unpay-paid')).toHaveTextContent(/จ่ายไปแล้ว/);
    expect(last('unpay-paid')).toHaveTextContent(/5,938/);
    expect(last('unpay-paid')).toHaveTextContent(/เงินสด · เครื่องนี้ \d\d:\d\d/);
    // Owner 2026-12-06: once anything is paid the sale summary cannot change, so the sheet shows no new amount and no diff.
    expect(screen.queryByTestId('unpay-new')).toBeNull();
    expect(screen.queryByTestId('unpay-new-why')).toBeNull();
    expect(within(last('unpay-sheet')).queryByText(/ยอดใหม่|เท่าเดิม|หลังแก้การขาย|น้อยลง|มากขึ้น/)).toBeNull();
    expect(last('unpay-after')).toHaveTextContent('แถวนี้กลับเป็น ยังไม่จ่าย แล้วติ๊กจ่ายใหม่ได้');
    expect(screen.queryByTestId('unpay-repay')).toBeNull();
    expect((await marks(S, farm.red)).length).toBe(before);
    expect(checked(`tick-${farm.red}`)).toBe(true);
  });

  it('ปิด closes the sheet and the row stays ticked', async () => {
    await inSale(S, <CloseoutPayScreen />);
    const before = (await marks(S, farm.red)).length;
    await press(`tick-${farm.red}`);
    await press('unpay-close');
    expect(screen.queryByTestId('unpay-sheet')).toBeNull();
    expect(checked(`tick-${farm.red}`)).toBe(true);
    expect((await marks(S, farm.red)).length).toBe(before);
  });

  it('ยกเลิกจ่าย unticks the row with a new event; nothing is deleted (PM-2)', async () => {
    await inSale(S, <CloseoutPayScreen />);
    const before = await marks(S, farm.red);
    await press(`tick-${farm.red}`);
    await reason();
    await press('unpay-confirm');
    expect(screen.queryByTestId('unpay-sheet')).toBeNull();
    expect(checked(`tick-${farm.red}`)).toBe(false);
    const after = await marks(S, farm.red);
    expect(after.length).toBe(before.length + 1);
    expect(after.slice(0, before.length).map((e) => e.id)).toEqual(before.map((e) => e.id));
    expect(after[after.length - 1].payload).toMatchObject({ done: false, unpayReason: 'กดผิด' });
  });

  it('without a reason, confirm writes nothing and the sheet stays; the reason picked is stored on the event', async () => {
    await inSale(S, <CloseoutPayScreen />);
    if (!checked(`tick-${farm.red}`)) await press(`tick-${farm.red}`); // an earlier test may have left it unticked
    await press(`tick-${farm.red}`);
    const before = (await marks(S, farm.red)).length;
    await press('unpay-confirm');
    expect(screen.queryByTestId('unpay-sheet')).not.toBeNull();
    expect((await marks(S, farm.red)).length).toBe(before);
    await reason('count');
    await press('unpay-confirm');
    const after = await marks(S, farm.red);
    expect(after.length).toBe(before + 1);
    expect(after[after.length - 1].payload).toMatchObject({ done: false, unpayReason: 'ปรับแก้จำนวน' });
  });

  it('the owner row still unticks at once, with no sheet (UP-1 covers the tapper cash row only)', async () => {
    await inSale(S, <CloseoutPayScreen />);
    await press('tick-owner');
    expect(checked('tick-owner')).toBe(true);
    await press('tick-owner');
    expect(screen.queryByTestId('unpay-sheet')).toBeNull();
    expect(checked('tick-owner')).toBe(false);
  });
});

describe('UP-1 · a tick whose amount differs from the row today (old data) shows only what was paid (U3)', () => {
  const S = 'up1-less';
  beforeAll(async () => {
    await storySale(S);
    await confirmed(S, { amount: 325_000, method: 'transfer-with-owner' }, { amount: 525_000, method: 'transfer-with-owner' });
    // Ticked at 6,463.00; the sale was edited since, so the row is 5,938.00 now.
    await writeFinance(`payment-${S}-${farm.red}`, null, { t: 'payment_mark_set', saleId: S, payee: farm.red, done: true, amountSatang: 646_300 });
  });

  it('paid ฿6,463 only — no new amount, no diff, no debt button; untick then tick again at the row amount', async () => {
    await inSale(S, <CloseoutPayScreen />);
    await press(`tick-${farm.red}`);
    expect(last('unpay-paid')).toHaveTextContent(/6,463/);
    expect(last('unpay-sheet')).not.toHaveTextContent(/5,938|525/);
    expect(screen.queryByTestId('unpay-new')).toBeNull();
    expect(screen.queryByTestId('unpay-new-why')).toBeNull();
    expect(within(last('unpay-sheet')).queryByText(/หนี้/)).toBeNull();
    await reason();
    await press('unpay-confirm');
    expect(checked(`tick-${farm.red}`)).toBe(false);
    // Tick again at the new amount.
    await press(`tick-${farm.red}`);
    expect(checked(`tick-${farm.red}`)).toBe(true);
    const all = await marks(S, farm.red);
    expect(all[all.length - 1].payload).toMatchObject({ done: true, amountSatang: 593_800 });
  });
});

describe('UP-1 · the repayment ticked with the cash (U4, A20)', () => {
  const S = 'up1-pick';
  beforeAll(async () => {
    await storySale(S);
    await confirmed(S, { amount: 325_000, method: 'cash-from-share' }, { amount: 525_000, method: 'transfer-with-owner' }, 'none');
  });

  it('the sheet says the paired repayment goes too, and both untick on confirm', async () => {
    await inSale(S, <CloseoutPayScreen />);
    const pay = `tick-${farm.red}`;
    const repay = `tick-debt-cash-${farm.red}`;
    await press(pay);
    expect(checked(repay)).toBe(true);
    await press(pay);
    expect(last('unpay-repay')).toHaveTextContent(/^ติ๊ก คืนหนี้จากแดง .*3,250 ที่ติ๊กคู่กัน ยกเลิกไปด้วย$/);
    await reason();
    await press('unpay-confirm');
    expect(checked(pay)).toBe(false);
    expect(checked(repay)).toBe(false);
    // The paired repayment unticks with the same reason.
    const lastOf = async (payee: string) => (await marks(S, payee)).pop()!.payload;
    expect(await lastOf(farm.red)).toMatchObject({ done: false, unpayReason: 'กดผิด' });
    expect(await lastOf(`debt-cash-${farm.red}`)).toMatchObject({ done: false, unpayReason: 'กดผิด' });
  });

  it('a repayment unticked on its own is not named in the sheet', async () => {
    await inSale(S, <CloseoutPayScreen />);
    const pay = `tick-${farm.red}`;
    const repay = `tick-debt-cash-${farm.red}`;
    await press(pay);
    await press(repay);
    expect(checked(repay)).toBe(false);
    await press(pay);
    expect(screen.queryByTestId('unpay-repay')).toBeNull();
    await press('unpay-close');
  });
});
