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

/** E05-S06 SH-2, SH-7…SH-10 · one sale's information page (mockup e05-s06-info-order.html). */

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

const closedAt = Date.UTC(2026, 10, 22, 4, 5);

/** One seeded sale: two tappers' points, 550 kg; `close` adds the status event at 11:05. */
async function sale(id: string, { price = 5250 as number | null, close = null as 'completed' | 'cancelled' | null } = {}) {
  const b = new LogBuilder(id);
  b.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm', day: '2026-11-22' });
  if (price !== null) b.sys({ t: 'price_set', satangPerKg: price, indexRef: '' });
  for (const p of [farm.a[0], farm.a[3]]) b.sys({ t: 'pile_added', pileId: p, zoneId: farm.farmA, name: p, tareG: 2_000, stdNetG: 50_000 });
  for (let n = 1; n <= 7; n++) b.acceptAt(farm.a[0], n);
  for (let n = 1; n <= 4; n++) b.acceptAt(farm.a[3], n);
  if (close) b.sys({ t: 'sale_status_set', status: close });
  await seedSale(store(), b.build().map((e) => ({ ...e, ts: e.kind === 'sys' && e.payload.t === 'sale_status_set' ? closedAt : at })));
}

const tick = (id: string, payee: string, satang: number, received?: number) => writeFinance(paymentTarget(id, payee), null, paymentMarkPayload(id, payee, true, satang, received));

const tickAll = async (id: string) => {
  await tick(id, farm.red, 918_750);
  await tick(id, farm.nat, 525_000);
  await tick(id, 'owner', 1_443_750);
};

beforeAll(async () => {
  farm = await seedMockFarm(master());
  await sale(SALE);
  await writeFinance(atPaymentTarget(SALE), null, atPaymentPayload(SALE));
  await sale('closed-part', { close: 'completed' });
  await tick('closed-part', farm.red, 918_750);
  await sale('closed-paid', { close: 'completed' });
  await tickAll('closed-paid');
  await sale('cancelled', { close: 'cancelled' });
  await sale('noprice', { price: null });
});

beforeEach(() => router().push.mockClear());

const show = async (id: string) => {
  wrap(
    <SaleProvider saleId={id}>
      <SaleInfoScreen />
    </SaleProvider>,
  );
  await flush();
};

const card = () => screen.getByTestId('info-status-card');
const payment = (id: string) => `/v2/sale/${id}/payment`;

describe('ข้อมูลการขาย', () => {
  it('open sale: total card, status card to the payment page, then the facts, the rubber and the money', async () => {
    await tick(SALE, farm.red, 918_750);
    await show(SALE);

    expect(screen.getByTestId('screen-title').props.children).toBe('ข้อมูลการขาย');
    expect(screen.getByTestId('info-total')).toHaveTextContent(/ยอดรวมการขาย.*22 พ\.ย\. 2569.*550 กก\..*52\.50.*28,875\.00.*บาท/);
    expect(card()).toHaveTextContent(/ยังไม่ปิดการขาย.*รอปิดยอด.*จ่าย\/รับเงินแล้ว 1\/3.*ค้างอีก 2 รายการ/);
    expect(screen.getByTestId('info-status-go')).toBeTruthy();
    expect(screen.getByTestId('info-head')).toHaveTextContent(/22 พ\.ย\. 2569 · 07:42.*คนรับซื้อยาง ก.*ที่สวน.*ยังไม่ตรวจ/);
    expect(screen.getByText('ยางแต่ละจุด')).toBeTruthy();
    expect(screen.getByText('เงินแต่ละก้อน')).toBeTruthy();
    expect(screen.getByTestId('co-src-shares')).toBeTruthy();

    expect(screen.queryByText('ใครรับเงินแล้ว')).toBeNull();
    expect(screen.queryByTestId(`paid-row-${farm.red}`)).toBeNull();
    expect(screen.queryByTestId('info-go-pay')).toBeNull();
    expect(screen.queryByTestId('info-status')).toBeNull();
    expect(screen.queryByTestId('info-menu')).toBeNull();

    fireEvent.press(card());
    expect(router().push).toHaveBeenLastCalledWith(payment(SALE));
  });

  it('a tick at an old amount is not counted as paid', async () => {
    await tick(SALE, 'owner', 2_000_000, 1_900_000);
    await show(SALE);
    expect(card()).toHaveTextContent(/จ่าย\/รับเงินแล้ว 1\/3/);
  });

  it('closed and not all paid: says when it closed and still goes to the payment page', async () => {
    await show('closed-part');
    expect(card()).toHaveTextContent(/ปิดการขายแล้ว.*22 พ\.ย\. 2569 · 11:05.*จ่าย\/รับเงินแล้ว 1\/3/);
    expect(screen.queryByTestId('info-menu')).toBeNull();
    fireEvent.press(card());
    expect(router().push).toHaveBeenLastCalledWith(payment('closed-part'));
  });

  it('closed and all paid: read only, and ⋮ has the one row to edit the payment', async () => {
    await show('closed-paid');
    expect(card()).toHaveTextContent(/ปิดการขายแล้ว.*จ่าย\/รับเงินครบ 3\/3.*ล่าสุด .*\d{4} · \d\d:\d\d/);
    expect(screen.queryByTestId('info-status-go')).toBeNull();
    fireEvent.press(card());
    expect(router().push).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('info-menu'));
    expect(screen.getByTestId('info-edit-pay')).toHaveTextContent('แก้การจ่ายเงิน');
    fireEvent.press(screen.getByTestId('info-edit-pay'));
    expect(router().push).toHaveBeenLastCalledWith(payment('closed-paid'));
  });

  it('a cancelled sale says so and leads nowhere', async () => {
    await show('cancelled');
    expect(card()).toHaveTextContent(/ยกเลิกการขายแล้ว.*ไม่นับรวมยอด/);
    expect(screen.queryByTestId('info-status-go')).toBeNull();
    expect(screen.queryByTestId('info-menu')).toBeNull();
  });

  it('a sale with no price still says where it stands', async () => {
    await show('noprice');
    expect(screen.getByTestId('info-total')).toHaveTextContent(/550 กก\..*ยังไม่มีราคา/);
    expect(card()).toHaveTextContent(/ยังไม่ปิดการขาย/);
    expect(card()).not.toHaveTextContent(/จ่าย\/รับเงิน/);
    fireEvent.press(card());
    expect(router().push).toHaveBeenLastCalledWith(payment('noprice'));
  });
});
