import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { writeEra } from '../i18n/preference';
import type { MasterStore } from '../store/master-store';
import { wrap } from '../test/render';
import { PersonScreen } from '../v2/farm/people-screens';

/**
 * E03-S01, the AC on the worker page's ways out (D-65) and on dates in พ.ศ. (D-65; the era switch lives on the
 * device page, owner E03-q-era-switch ก 2026-12-01). The share link and the ways in were tested already; these are
 * the two links and the date era that were not.
 */

jest.mock('../store/people', () => {
  const { MemoryPeopleStore } = jest.requireActual('../store/people-memory');
  const holder = { current: new MemoryPeopleStore() };
  return {
    get peopleStore() {
      return holder.current;
    },
    __reset: () => {
      holder.current = new MemoryPeopleStore();
    },
  };
});
jest.mock('../store/store', () => {
  const { MemoryStore } = jest.requireActual('../store/memory-store');
  return { store: new MemoryStore() };
});
jest.mock('../store/finance', () => {
  const { MemoryFinanceStore } = jest.requireActual('../store/finance-memory');
  return { financeStore: new MemoryFinanceStore() };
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

const { __params: mockParams, router: mockRouter } = jest.requireMock('expo-router') as {
  __params: { current: Record<string, string> };
  router: Record<'push' | 'replace' | 'back' | 'setParams', jest.Mock>;
};
const people = () => (jest.requireMock('../store/people') as { peopleStore: MasterStore }).peopleStore;
const finance = () => (jest.requireMock('../store/finance') as { financeStore: { append(e: unknown): Promise<void> } }).financeStore;

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

let debts = 0;

/** แดง taps จุด 1 of สวนจันทเขลม from 1 Oct 2026 and owes the farm a loan (the finance mock is shared: a new id each time). */
async function seed() {
  debts += 1;
  const m = people();
  const farm = await m.addProperty({ name: 'สวนจันทเขลม', crop: 'rubber' });
  const red = await m.create('แดง', ['tapper']);
  const pt = await m.addPoint(farm.id, 'จุด 1');
  await m.assignTapper(pt.id, red.id, '2026-10-01');
  await finance().append({
    id: `debt-red-${debts}`,
    groupId: 'group-1',
    deviceSeq: 1,
    ts: 1,
    actor: { userId: 'test-user', deviceId: 'dev-1' },
    source: 'app',
    targetId: `d-red-${debts}`,
    baseEventId: null,
    payload: { t: 'debt_added', fields: { worker: { id: red.id, name: 'แดง' }, kind: 'loan', amountSatang: 100_000, date: '2026-10-05', note: '', lender: null, fertilizer: null, carriedForward: false } },
  });
  mockParams.current = { id: red.id };
  return { red, pt };
}

beforeEach(() => {
  (jest.requireMock('../store/people') as { __reset: () => void }).__reset();
  mockParams.current = {};
  mockRouter.push.mockClear();
  mockStorage.clear();
});

describe('the worker page (E03-S01)', () => {
  it('opens the debt account and the point it taps (its share link is tested in v2-farm-people)', async () => {
    const { red, pt } = await seed();
    wrap(<PersonScreen />);
    await flush();
    await flush();
    fireEvent.press(screen.getByTestId('debt-summary'));
    expect(mockRouter.push).toHaveBeenLastCalledWith(`/v2/debt/${red.id}`);
    fireEvent.press(screen.getByTestId(`person-point-${pt.id}`));
    expect(mockRouter.push).toHaveBeenLastCalledWith(`/v2/point/${pt.id}`);
  });

  it('shows the date a point was taken on in พ.ศ. by default', async () => {
    const { pt } = await seed();
    wrap(<PersonScreen />);
    await flush();
    expect(within(screen.getByTestId(`person-point-${pt.id}`)).getByText(/1 ต\.ค\. 2569/)).toBeTruthy();
  });

  it('shows it in ค.ศ. when this device is set to ค.ศ.', async () => {
    writeEra('ce');
    const { pt } = await seed();
    wrap(<PersonScreen />);
    await flush();
    const row = screen.getByTestId(`person-point-${pt.id}`);
    expect(within(row).getByText(/1 ต\.ค\. 2026/)).toBeTruthy();
    expect(within(row).queryByText(/2569/)).toBeNull();
  });
});
