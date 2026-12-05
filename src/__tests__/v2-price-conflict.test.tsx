import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { LogBuilder } from '../core/fixtures';
import type { MasterStore } from '../store/master-store';
import { SaleProvider } from '../store/SaleProvider';
import type { EventStore } from '../store/store';
import { seedMockFarm, seedSale, type MockFarm } from '../test/sale-fixture';
import { wrap } from '../test/render';
import { CloseoutPayScreen } from '../v2/sale/closeout/pay-screen';
import { CheckScreen } from '../v2/sale/money-screens';

/**
 * E04-S11 PC (mockup e04-s11-price-conflict C1–C3): two phones set the price
 * from the same base to different values. The check page shows "ราคาขัดกัน",
 * works out no money from either price (PC-3), and the pick sheet writes one
 * price that settles both; then the check is as before.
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
const press = async (id: string) => {
  await act(async () => fireEvent.press(screen.getByTestId(id)));
  await flush();
};
const SALE = 'sale-pc';
const CLOSED = 'sale-pc-closed';
const inSale = async (ui: ReactElement, saleId = SALE) => {
  const r = wrap(<SaleProvider saleId={saleId}>{ui}</SaleProvider>);
  await flush();
  return r;
};
let farm: MockFarm;
let x = '';
let y = '';

/** แดง 3 full at จุด 1 (150 kg); phone A set 52.50, phone B set 53.00, both from "no price yet". */
beforeAll(async () => {
  farm = await seedMockFarm(master());
  const a = new LogBuilder(SALE);
  a.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  a.sys({ t: 'pile_added', pileId: farm.a[0], zoneId: farm.farmA, name: farm.a[0], tareG: 2_000, stdNetG: 50_000 });
  a.acceptAt(farm.a[0], 1).acceptAt(farm.a[0], 2).acceptAt(farm.a[0], 3);
  const b = a.fork('device-b');
  x = a.nextId();
  a.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '', base: null });
  y = b.nextId();
  b.sys({ t: 'price_set', satangPerKg: 5300, indexRef: '', base: null });
  const all = new Map([...a.build(), ...b.build()].map((e) => [e.id, e]));
  await seedSale(store(), [...all.values()].map((e) => ({ ...e, ts: Date.now() })));
  // The same sale closed on one phone, then a second price from the other arrived (PC-3: after close).
  const c = new LogBuilder(CLOSED);
  c.sys({ t: 'sale_started', farmName: '', buyer: 'คนรับซื้อยาง ก', manager: '', workerLead: '', where: 'farm' });
  c.sys({ t: 'pile_added', pileId: farm.a[0], zoneId: farm.farmA, name: farm.a[0], tareG: 2_000, stdNetG: 50_000 });
  c.acceptAt(farm.a[0], 1);
  const d = c.fork('device-b');
  c.sys({ t: 'price_set', satangPerKg: 5250, indexRef: '', base: null });
  c.sys({ t: 'sale_status_set', status: 'completed' });
  d.sys({ t: 'price_set', satangPerKg: 5300, indexRef: '', base: null });
  const both = new Map([...c.build(), ...d.build()].map((e) => [e.id, e]));
  await seedSale(store(), [...both.values()].map((e) => ({ ...e, ts: Date.now() })));
});

describe('E04-S11 PC · the check page while prices conflict (C1)', () => {
  it('"ราคาขัดกัน" on the price row; no money from either price; the check buttons give way to the pick', async () => {
    await inSale(<CheckScreen />);
    expect(screen.getByTestId('check-price-conflict')).toHaveTextContent('ราคาขัดกัน');
    expect(screen.getByTestId('check-weight')).toHaveTextContent(/150 กก\./);
    expect(screen.getByTestId('check-total')).toHaveTextContent('รอเลือกราคา');
    expect(screen.getByTestId(`check-tapper-money-${farm.red}`)).toHaveTextContent('รอเลือกราคา');
    expect(screen.getByTestId('pc-open')).toHaveTextContent('เลือกราคาก่อน (2 ราคา)');
    expect(screen.queryByTestId('check-match')).toBeNull();
    expect(screen.queryByTestId('check-price')).toBeNull();
    expect(screen.getByTestId('pc-blocked')).toHaveTextContent('ราคาขัดกัน — เลือกราคาก่อน');
    expect(screen.getByTestId('pc-blocked').props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('picking 52.50 records one price naming both; the sale then checks at 52.50 (C3)', async () => {
    await inSale(<CheckScreen />);
    await press('pc-open');
    expect(screen.getByTestId('pc-use').props.accessibilityState).toMatchObject({ disabled: true });
    await press(`pc-price-${x}`);
    await press('pc-use');
    const prices = (await store().load(SALE)).filter((e) => e.kind === 'sys' && e.payload.t === 'price_set');
    const last = prices[prices.length - 1];
    expect(last.kind === 'sys' && last.payload).toMatchObject({ t: 'price_set', satangPerKg: 5250 });
    const named = last.kind === 'sys' && last.payload.t === 'price_set' ? [last.payload.base, ...(last.payload.also ?? [])] : [];
    expect(named.sort()).toEqual([x, y].sort());
    await inSale(<CheckScreen />);
    expect(screen.queryByTestId('check-price-conflict')).toBeNull();
    expect(screen.getByTestId('check-total')).toHaveTextContent(/7,875\.00/);
    expect(screen.getByTestId('check-match')).toBeTruthy();
  });
});

describe('E04-S11 PC · the pay page while prices conflict (C4, PC-3)', () => {
  it('a banner and the pick; no tick and no close until a price is picked', async () => {
    await inSale(<CloseoutPayScreen />, CLOSED);
    expect(screen.getByTestId('pay-price-conflict')).toHaveTextContent(/ราคาขัดกัน/);
    expect(screen.getByTestId('pay-price-conflict')).toHaveTextContent(/ติ๊กจ่ายและปิดการขายได้หลังเลือกราคา/);
    expect(screen.getByTestId('pc-open')).toHaveTextContent('เลือกราคาก่อน (2 ราคา)');
    expect(screen.getByTestId(`tick-${farm.red}`).props.accessibilityState).toMatchObject({ disabled: true, checked: false });
    expect(screen.getByTestId(`tick-amt-${farm.red}`)).toHaveTextContent('—');
    expect(screen.getByTestId('tick-owner').props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByTestId('pc-blocked')).toHaveTextContent('ราคาขัดกัน — เลือกราคาก่อน');
    expect(screen.getByTestId('pc-blocked').props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('picking a price there settles it', async () => {
    await inSale(<CloseoutPayScreen />, CLOSED);
    await press('pc-open');
    const tiles = screen.getAllByTestId(/^pc-price-/);
    await act(async () => fireEvent.press(tiles[0]));
    await press('pc-use');
    await inSale(<CloseoutPayScreen />, CLOSED);
    expect(screen.queryByTestId('pay-price-conflict')).toBeNull();
  });
});
