import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { LogBuilder } from '../core/fixtures';
import { atPaymentPayload, atPaymentTarget } from '../core/finance/sale-history';
import { writeFinance } from '../store/finance-write';
import type { MasterStore } from '../store/master-store';
import type { EventStore } from '../store/store';
import { seedMockFarm, seedSale, type MockFarm } from '../test/sale-fixture';
import { wrap } from '../test/render';
import { FarmMateArt } from '../ui';
import { DeletedSalesScreen } from '../v2/sale/deleted-sales-screen';
import { SalesScreen } from '../v2/sale/sales-screen';

/** E05-S06 SH-1, SH-2a, SH-3, SH-4 · the sale history and the deleted sales. */

/** The traced originals drawn inside the element with this testID (E03-S11). */
const art = (testID: string): string[] => within(screen.getByTestId(testID)).UNSAFE_queryAllByType(FarmMateArt).map((a) => a.props.id as string);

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
const press = async (id: string) => {
  await act(async () => fireEvent.press(screen.getByTestId(id)));
  await flush();
};

function sale(f: MockFarm, id: string, day: string, price: number | null = 5000) {
  const b = new LogBuilder(id).sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', buyerId: f.buyer, manager: '', workerLead: '', where: 'farm', day });
  if (price !== null) b.sys({ t: 'price_set', satangPerKg: price, indexRef: '' });
  return b.acceptAt(f.a[0], 1).acceptAt(f.a[0], 2).acceptAt(f.a[3], 1);
}

beforeAll(async () => {
  const f = await seedMockFarm(master());
  await seedSale(store(), sale(f, 'sale-weighing', '2026-11-20').build());
  await seedSale(store(), sale(f, 'sale-waiting', '2026-11-18').build());
  await seedSale(store(), sale(f, 'sale-closed', '2026-11-04').sys({ t: 'sale_status_set', status: 'completed' }).build());
  await seedSale(store(), sale(f, 'sale-noprice', '2026-11-11', null).build());
  await seedSale(store(), sale(f, 'sale-cancelled', '2026-11-02').sys({ t: 'sale_status_set', status: 'cancelled' }).build());
  const gone = sale(f, 'sale-gone', '2026-11-01');
  const events = gone.build();
  await seedSale(store(), [...events, { ...events[0], id: 'gone-del', seq: 99, deviceSeq: 99, ts: Date.UTC(2026, 10, 3, 3), kind: 'delete', targetId: 'sale-gone' }]);
  await writeFinance(atPaymentTarget('sale-waiting'), null, atPaymentPayload('sale-waiting'));
  await writeFinance(atPaymentTarget('sale-noprice'), null, atPaymentPayload('sale-noprice'));
});

beforeEach(() => router().push.mockClear());

describe('รายงานการขายย้อนหลัง', () => {
  it('lists only sales that reached the payment page or closed, newest first, and opens the sale info', async () => {
    wrap(<SalesScreen />);
    await flush();

    expect(screen.getByTestId('screen-title').props.children).toBe('รายงานการขายย้อนหลัง');
    const ids = within(screen.getByTestId('sale-rows')).getAllByTestId(/^sale-row-/).map((r) => r.props.testID);
    expect([...new Set(ids)]).toEqual(['sale-row-sale-waiting', 'sale-row-sale-noprice', 'sale-row-sale-closed']);
    expect(screen.queryByTestId('sale-row-sale-weighing')).toBeNull();
    expect(screen.queryByText('ใหม่สุดก่อน · แตะเพื่อดูสรุปการขาย')).toBeNull();

    expect(screen.getByTestId('sale-kg-sale-waiting').props.children).toBe('150 กก.');
    expect(screen.getByTestId('sale-status-sale-waiting').props.accessibilityLabel).toBe('รอปิดยอด');
    expect(screen.getByTestId('sale-status-sale-closed').props.accessibilityLabel).toBe('ปิดแล้ว');
    expect(screen.getByTestId('sale-amount-sale-waiting')).toHaveTextContent(/7,500/);
    expect(screen.getByTestId('sale-amount-sale-noprice')).toHaveTextContent('ยังไม่มีราคา');
    expect(screen.getByTestId('sale-paid-sale-waiting').props.accessibilityLabel).toBe('จ่ายแล้ว 0/3');
    expect(screen.queryByTestId('sale-paid-sale-noprice')).toBeNull();
    expect(art('sale-row-sale-waiting')).toEqual(['sale.sale']);

    await press('sale-row-sale-waiting');
    expect(router().push).toHaveBeenLastCalledWith('/v2/sale/sale-waiting/info');
  });

  it('keeps cancelled sales apart and links to the deleted ones', async () => {
    wrap(<SalesScreen />);
    await flush();
    const cancelled = screen.getByTestId('sale-cancelled');
    expect(cancelled).toHaveTextContent(/ยกเลิกแล้ว.*ไม่นับรวมยอด/);
    expect(within(cancelled).getByTestId('sale-status-sale-cancelled').props.accessibilityLabel).toBe('ยกเลิก');
    expect(within(cancelled).getByTestId('sale-amount-sale-cancelled')).toHaveTextContent('ไม่นับ');
    expect(screen.queryByTestId('sale-row-sale-gone')).toBeNull();
    await press('deleted-sales-link');
    expect(router().push).toHaveBeenLastCalledWith('/v2/deleted-sales');
  });

  it('tapping a date switches the era', async () => {
    wrap(<SalesScreen />);
    await flush();
    fireEvent.press(screen.getByTestId('sale-date-sale-closed'));
    expect(screen.getByText('4 พ.ย. 2026')).toBeTruthy();
  });
});

describe('การขายที่ลบ', () => {
  it('asks before restoring, then the sale is back', async () => {
    wrap(<DeletedSalesScreen />);
    await flush();
    expect(screen.getByTestId('deleted-row-sale-gone')).toHaveTextContent(/1 พ\.ย\. 2569.*150 กก\..*ลบ 3 พ\.ย\./);
    await press('deleted-row-sale-gone');
    expect(screen.getByTestId('restore-sheet')).toHaveTextContent(/กู้คืนการขาย 1 พ\.ย\. 2569\?/);
    await press('restore-confirm');
    expect((await store().load('sale-gone')).filter((e) => e.kind === 'restore')).toHaveLength(1);
    expect(screen.queryByTestId('deleted-row-sale-gone')).toBeNull();
  });
});
