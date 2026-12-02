import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { dayAfter, todayIso } from '../core/master';
import { writeEra } from '../i18n/preference';
import type { MasterStore } from '../store/master-store';
import { pickDate } from '../test/pick-date';
import { wrap } from '../test/render';
import { PropertyScreen } from '../v2/farm/farms-screens';
import { PointScreen } from '../v2/farm/points-screens';
import { ShareScreen } from '../v2/farm/shares-screens';

/**
 * The farm pages' date fields follow the device era too (D-65, D-74 F14; E11-S01 AC แสดงผล, lead 10 2026-12-02).
 * `thaiDayInput` keeps a พ.ศ. string in state only; what is shown goes through DateField → formatDate(value, era).
 * A guard: these pass on dev, and fail if a field ever prints its state string.
 */

jest.mock('../store/people', () => {
  const { MemoryPeopleStore } = jest.requireActual('../store/people-memory');
  return { peopleStore: new MemoryPeopleStore() };
});
jest.mock('../store/account', () => {
  const { MemoryAccountStore } = jest.requireActual('../store/account-memory');
  return { accountStore: new MemoryAccountStore() };
});
jest.mock('../store/store', () => {
  const { MemoryStore } = jest.requireActual('../store/memory-store');
  return { store: new MemoryStore() };
});
jest.mock('expo-router', () => {
  const params: { current: Record<string, string> } = { current: {} };
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: jest.fn(() => true) };
  return {
    Link: ({ children }: { children: ReactNode }) => children,
    useFocusEffect: () => undefined,
    useLocalSearchParams: () => params.current,
    useRouter: () => router,
    router,
    __params: params,
  };
});

// The era is a device preference kept in localStorage, as on web; React Native's test env has none.
const mockStorage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => mockStorage.get(k) ?? null,
    setItem: (k: string, v: string) => void mockStorage.set(k, v),
    removeItem: (k: string) => void mockStorage.delete(k),
    clear: () => mockStorage.clear(),
  },
});

const { __params: mockParams } = jest.requireMock('expo-router') as { __params: { current: Record<string, string> } };
const master = () => (jest.requireMock('../store/people') as { peopleStore: MasterStore }).peopleStore;

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

const TODAY = todayIso(Date.now());
const CE = TODAY.slice(0, 4);
const BE = String(Number(CE) + 543);

beforeEach(() => {
  mockStorage.clear();
  writeEra('ce');
  mockParams.current = {};
});

describe('farm date fields in ค.ศ.', () => {
  it('สวน: the new area date', async () => {
    const p = await master().addProperty({ name: 'สวนยุค', crop: 'rubber' });
    mockParams.current = { id: p.id };
    wrap(<PropertyScreen />);
    await flush();
    fireEvent.press(screen.getByTestId('change-area'));
    expect(screen.getByTestId('area-new-date-value')).toHaveTextContent(new RegExp(` ${CE}$`));
    pickDate('area-new-date', TODAY);
    expect(screen.getByTestId('area-new-date-value')).toHaveTextContent(new RegExp(` ${CE}$`));
    expect(screen.getByTestId('area-new-date-value')).not.toHaveTextContent(new RegExp(BE));
  });

  it('ส่วนแบ่ง: the start day', async () => {
    const red = await master().create('แดงยุค', ['tapper']);
    mockParams.current = { id: red.id };
    wrap(<ShareScreen />);
    await flush();
    fireEvent.press(screen.getByTestId('share-mode-custom'));
    expect(screen.getByTestId('share-from-value')).toHaveTextContent(new RegExp(` ${CE}$`));
    expect(screen.getByTestId('share-from-value')).not.toHaveTextContent(new RegExp(BE));
  });

  it('จุดชั่ง: the plan start day', async () => {
    const m = master();
    const farm = await m.addProperty({ name: 'สวนจุดยุค', crop: 'rubber' });
    const nat = await m.create('นัดยุค', ['tapper']);
    const pt = await m.addPoint(farm.id, 'จุดยุค');
    mockParams.current = { id: pt.id };
    wrap(<PointScreen />);
    await flush();
    fireEvent.press(screen.getByTestId('plan-change'));
    fireEvent.press(screen.getByTestId(`plan-tapper-${nat.id}`));
    pickDate('plan-from', dayAfter(TODAY));
    expect(screen.getByTestId('plan-from-value')).toHaveTextContent(new RegExp(` ${dayAfter(TODAY).slice(0, 4)}$`));
    expect(screen.getByTestId('plan-from-value')).not.toHaveTextContent(new RegExp(BE));
  });
});
