import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { LogBuilder } from '../core/fixtures';
import { atPaymentPayload, atPaymentTarget } from '../core/finance/sale-history';
import { paymentMarkPayload, paymentTarget } from '../core/finance/payments';
import { writeFinance } from '../store/finance-write';
import type { MasterStore } from '../store/master-store';
import { SaleProvider } from '../store/SaleProvider';
import type { EventStore } from '../store/store';
import { seedMockFarm, seedSale, type MockFarm } from '../test/sale-fixture';
import { wrap } from '../test/render';
import { SaleInfoScreen } from '../v2/sale/sale-info-screen';

/** E05-S06 SH-2, SH-6 · one sale's information page. */

jest.setTimeout(20_000);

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
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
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
const router = () => (jest.requireMock('expo-router') as { router: Record<'push', jest.Mock> }).router;

async function flush() {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

let farm: MockFarm;
const SALE = 'sale-info';
const at = Date.UTC(2026, 10, 22, 0, 42);

beforeAll(async () => {
  farm = await seedMockFarm(master());
  const b = new LogBuilder(SALE);
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm', day: '2026-11-22' });
  b.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '' });
  for (const p of [farm.a[0], farm.a[3]]) b.sys({ t: 'pile_added', pileId: p, zoneId: farm.farmA, name: p, tareG: 2_000, stdNetG: 50_000 });
  for (let n = 1; n <= 7; n++) b.acceptAt(farm.a[0], n);
  for (let n = 1; n <= 4; n++) b.acceptAt(farm.a[3], n);
  await seedSale(store(), b.build().map((e) => ({ ...e, ts: at })));
  await writeFinance(atPaymentTarget(SALE), null, atPaymentPayload(SALE));
});

const show = async () => {
  wrap(
    <SaleProvider saleId={SALE}>
      <SaleInfoScreen />
    </SaleProvider>,
  );
  await flush();
};

describe('ข้อมูลการขาย', () => {
  it('shows the head facts, who has been paid, the rubber and the money, and goes to the payment page', async () => {
    await writeFinance(paymentTarget(SALE, farm.red), null, paymentMarkPayload(SALE, farm.red, true, 918_750));
    await show();

    expect(screen.getByTestId('screen-title').props.children).toBe('ข้อมูลการขาย');
    expect(screen.getByTestId('info-head')).toHaveTextContent(/22 พ\.ย\. 2569 · 07:42.*คนรับซื้อยาง ก.*ที่สวน.*ยังไม่ตรวจ/);
    expect(screen.getByTestId('info-status').props.accessibilityLabel).toBe('รอปิดยอด');
    expect(screen.getByTestId('info-paid-count')).toHaveTextContent('จ่ายแล้ว 1/3');

    const paid = screen.getByTestId(`paid-row-${farm.red}`);
    expect(paid.props.accessibilityState.checked).toBe(true);
    expect(paid).toHaveTextContent(/จ่ายเงินสดให้แดง.*\d{4} · \d\d:\d\d.*9,187\.50/);
    const owner = screen.getByTestId('paid-row-owner');
    expect(owner.props.accessibilityState.checked).toBe(false);
    expect(owner).toHaveTextContent(/ยังไม่ได้รับ · แตะเพื่อไปติ๊ก/);
    expect(screen.getByTestId(`paid-row-${farm.nat}`)).toHaveTextContent(/ยังไม่ได้จ่าย · แตะเพื่อไปติ๊ก/);

    expect(screen.getByText('ยางแต่ละจุด')).toBeTruthy();
    expect(screen.getByText('เงินแต่ละก้อน')).toBeTruthy();
    expect(screen.getByTestId('co-src-shares')).toBeTruthy();
    expect(screen.getByTestId('co-src-rounding')).toBeTruthy();

    fireEvent.press(owner);
    expect(router().push).toHaveBeenLastCalledWith(`/v2/sale/${SALE}/payment`);
    router().push.mockClear();
    fireEvent.press(paid);
    expect(router().push).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('info-go-pay'));
    expect(router().push).toHaveBeenLastCalledWith(`/v2/sale/${SALE}/payment`);
  });

  // Review 1 and 2: after the paid row above, the owner's tick is at an old amount and came in short of it.
  it('a tick at an old amount shows that amount, asks for a recheck and opens the payment page', async () => {
    await writeFinance(paymentTarget(SALE, 'owner'), null, paymentMarkPayload(SALE, 'owner', true, 2_000_000, 1_900_000));
    await show();
    const owner = screen.getByTestId('paid-row-owner');
    expect(owner).toHaveTextContent(/20,000\.00/);
    expect(owner).toHaveTextContent(/ยอดตอนนี้ 14,437\.50/);
    // What the buyer owes is today's figure, as on the payment page: 14,437.50 − 19,000 received → nothing.
    expect(owner).not.toHaveTextContent(/คนซื้อค้างสวน/);
    expect(screen.getByTestId('info-paid-count')).toHaveTextContent('จ่ายแล้ว 1/3');
    router().push.mockClear();
    fireEvent.press(owner);
    expect(router().push).toHaveBeenLastCalledWith(`/v2/sale/${SALE}/payment`);
  });
});
