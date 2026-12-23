import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { LogBuilder } from '../core/fixtures';
import { atPaymentPayload, atPaymentTarget } from '../core/finance/sale-history';
import { writeFinance } from '../store/finance-write';
import type { MasterStore } from '../store/master-store';
import type { EventStore } from '../store/store';
import { seedMockFarm, seedSale, type MockFarm } from '../test/sale-fixture';
import { wrap } from '../test/render';
import { SalesScreen } from '../v2/sale/sales-screen';

/** E13-S08 · the sale report by date: view tiles, the farm filter and each month's line. */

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
const router = () => (jest.requireMock('expo-router') as { router: Record<'push' | 'back', jest.Mock> }).router;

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

let farms: MockFarm;

/** 100 kg at สวน จันทเขลม (แดง) and, when `both`, 50 kg more at คลองพลู (นัด), at 50 ฿/kg. */
function sale(f: MockFarm, id: string, day: string, both = true) {
  const b = new LogBuilder(id)
    .sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', buyerId: f.buyer, manager: '', workerLead: '', where: 'farm', day })
    .sys({ t: 'price_set', satangPerKg: 5000, indexRef: '' })
    .acceptAt(f.a[0], 1)
    .acceptAt(f.a[0], 2);
  return both ? b.acceptAt(f.b1, 1) : b;
}
const completed = (b: LogBuilder) => b.sys({ t: 'sale_status_set', status: 'completed' });

beforeAll(async () => {
  farms = await seedMockFarm(master());
});

beforeEach(() => router().push.mockClear());

const open = async () => {
  wrap(<SalesScreen />);
  await flush();
};

describe('ยังไม่มีการขาย (BD-7)', () => {
  it('has the view tiles and the yield row, no farm row, and starts a sale from the foot', async () => {
    await open();
    expect(screen.getByText('ดูแบบ')).toBeTruthy();
    expect(screen.getByTestId('reports-view-date').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('reports-yield')).toHaveTextContent('วิเคราะห์ผลผลิต');
    expect(screen.queryByTestId('reports-farm')).toBeNull();
    expect(screen.getByText('ยังไม่มีการขาย')).toBeTruthy();
    await press('sales-start');
    expect(router().push).toHaveBeenLastCalledWith('/v2/sale/start');
  });
});

describe('ตามวันที่ (BD-1…BD-5)', () => {
  beforeAll(async () => {
    await seedSale(store(), completed(sale(farms, 'nov', '2026-11-20')).build());
    await seedSale(store(), sale(farms, 'nov-wait', '2026-11-25', false).build());
    await seedSale(store(), completed(sale(farms, 'oct', '2026-10-05', false)).build());
    await writeFinance(atPaymentTarget('nov-wait'), null, atPaymentPayload('nov-wait'));
  });

  it('cuts the cards into months, each with its closed count, weight, total and the farm’s part', async () => {
    await open();
    const nov = screen.getByTestId('month-2026-11');
    expect(within(nov).getByTestId('sale-row-nov-wait')).toBeTruthy();
    expect(within(nov).getByTestId('month-name-2026-11')).toHaveTextContent('พ.ย. 2569');
    expect(within(nov).getByTestId('month-sum-2026-11')).toHaveTextContent(/Σ ปิดแล้ว 1 ครั้ง · 150 กก\. · ฿ 7,500/);
    expect(within(nov).getByTestId('month-owner-2026-11')).toHaveTextContent(/ส่วนของสวน ฿ 3,750/);
    expect(screen.getByTestId('month-sum-2026-10')).toHaveTextContent(/1 ครั้ง · 100 กก\. · ฿ 5,000/);
  });

  it('opens "กำลังสร้าง" for the other two views, and the yield page', async () => {
    await open();
    await press('reports-view-range');
    expect(screen.getByTestId('reports-building')).toHaveTextContent('กำลังสร้าง');
    expect(screen.queryByTestId('sale-rows')).toBeNull();
    await press('reports-view-calendar');
    expect(screen.getByTestId('reports-building')).toBeTruthy();
    await press('reports-view-date');
    expect(screen.getByTestId('sale-rows')).toBeTruthy();
    await press('reports-yield');
    expect(router().push).toHaveBeenLastCalledWith('/v2/yield');
  });

  it('picks a farm on a full page, then counts only that farm; the choice stays across views', async () => {
    await open();
    expect(screen.getByTestId('reports-farm')).toHaveTextContent(/สวน.*ทุกสวน/);
    await press('reports-farm');
    expect(screen.getByTestId('screen-title').props.children).toBe('เลือกสวน');
    expect(screen.getByTestId(`reports-farm-${farms.farmA}`)).toHaveTextContent(/จันทเขลม.*5 จุด/);
    expect(screen.getByTestId('reports-farm-all')).toHaveTextContent(/ทุกสวน.*2 สวน/);
    await press(`reports-farm-${farms.farmB}`);

    expect(screen.getByTestId('reports-farm')).toHaveTextContent(/คลองพลู/);
    expect(screen.queryByTestId('sale-row-nov-wait')).toBeNull();
    expect(screen.queryByTestId('month-2026-10')).toBeNull();
    expect(screen.getByTestId('sale-kg-nov').props.children).toBe('50 กก.');
    expect(screen.getByTestId('sale-amount-nov')).toHaveTextContent(/2,500/);
    expect(screen.getByTestId('month-sum-2026-11')).toHaveTextContent(/1 ครั้ง · 50 กก\. · ฿ 2,500/);
    expect(screen.getByTestId('month-owner-2026-11')).toHaveTextContent(/฿ 1,250/);

    await press('reports-view-range');
    expect(screen.getByTestId('reports-farm')).toHaveTextContent(/คลองพลู/);
  });

  it('back on the farm page returns to the list without picking', async () => {
    await open();
    await press('reports-farm');
    await press('v2-back');
    expect(screen.getByTestId('reports-farm')).toHaveTextContent(/ทุกสวน/);
    expect(router().back).not.toHaveBeenCalled();
  });

  it('one farm only: no farm row (BD-5)', async () => {
    await master().remove(farms.farmB);
    await open();
    expect(screen.getByTestId('sale-rows')).toBeTruthy();
    expect(screen.queryByTestId('reports-farm')).toBeNull();
  });
});
