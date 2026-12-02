import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { AidScreen } from '../v2/money/aid-screen';
import { ExpensesScreen } from '../v2/money/expenses-screen';
import { todayIso } from '../core/finance/money';
import type { ExpenseFields, FinanceEvent, Payer } from '../core/finance/types';
import { FARM_FUNDS } from '../core/finance/types';
import { financeStore as mockFinance } from '../store/finance';
import { peopleStore as mockPeople } from '../store/people';
import { FarmMateArt } from '../ui';
import { expectChoiceTile } from '../test/choice-shape';
import { wrap } from '../test/render';

/** E11-S05 AID-4 (owner agreed AC 2026-12-01 · mockup m3-e03-e11-spec pC2): aid per worker, by period. */

jest.mock('../store/finance', () => {
  const { MemoryFinanceStore } = jest.requireActual('../store/finance-memory');
  return { financeStore: new MemoryFinanceStore() };
});
jest.mock('../store/people', () => {
  const { MemoryPeopleStore } = jest.requireActual('../store/people-memory');
  return { peopleStore: new MemoryPeopleStore() };
});
jest.mock('../store/store', () => {
  const { MemoryStore } = jest.requireActual('../store/memory-store');
  return { store: new MemoryStore() };
});
jest.mock('expo-router', () => {
  const params: { current: Record<string, string> } = { current: {} };
  return {
    Link: ({ children }: { children: ReactNode }) => children,
    useFocusEffect: () => undefined,
    useLocalSearchParams: () => params.current,
    router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false },
    __params: params,
  };
});
const { router: mockRouter, __params: mockParams } = jest.requireMock('expo-router') as {
  router: { replace: jest.Mock; push: jest.Mock };
  __params: { current: Record<string, string> };
};

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

let seq = 0;
async function seed(id: string, over: Partial<ExpenseFields>) {
  seq += 1;
  const e: FinanceEvent = {
    id: `aid-seed-${seq}`,
    groupId: 'group-1',
    deviceSeq: seq,
    ts: seq,
    actor: { userId: 'u', deviceId: 'dev-other' },
    source: 'app',
    targetId: id,
    baseEventId: null,
    payload: {
      t: 'expense_created',
      fields: { amountSatang: 1000, date: todayIso(), stage: 'actual', categoryId: 'cat-worker-aid', propertyId: null, item: '', note: '', payer: { id: FARM_FUNDS, name: 'เงินสวน' }, ...over },
    },
  };
  await mockFinance.append(e);
  return e;
}

/** Deletes a row seeded by one test so the shared store is as the other tests expect. */
async function drop(created: FinanceEvent) {
  seq += 1;
  await mockFinance.append({ ...created, id: `aid-seed-${seq}`, deviceSeq: seq, ts: seq, baseEventId: created.id, payload: { t: 'expense_changed', patch: { deleted: true } } });
}

const RED: Payer = { id: 'p-red', name: 'แดง' };
const NAT: Payer = { id: 'p-nat', name: 'นัด' };
const today = todayIso();
const lastYear = `${Number(today.slice(0, 4)) - 1}-06-15`;

beforeAll(async () => {
  await seed('r1', { worker: RED, aidKind: 'accident', amountSatang: 250000 });
  await seed('r2', { worker: RED, aidKind: 'food', amountSatang: 100000 });
  await seed('n1', { worker: NAT, aidKind: 'general', amountSatang: 100000 });
  await seed('n-old', { worker: NAT, aidKind: 'other', amountSatang: 70000, date: lastYear });
  await seed('other', { worker: null, aidKind: null, categoryId: 'cat-other', amountSatang: 999 });
  // Planned aid is not aid given yet (review B1): it must not change any row or Σ below.
  await seed('r-plan', { worker: RED, aidKind: 'food', amountSatang: 50000, stage: 'planned' });
});

beforeEach(() => {
  mockParams.current = {};
  mockRouter.push.mockClear();
});

describe('ช่วยเหลือคนงาน per worker (E11-S05 AID-4, pC2)', () => {
  it('opens on ปีนี้: one row per worker, biggest first, count and short money; Σ on its own line', async () => {
    wrap(<AidScreen />);
    await flush();
    expect(screen.getByText('ช่วงเวลา')).toBeTruthy();
    for (const p of ['month', 'year', 'all']) expectChoiceTile(screen.getByTestId(`aid-period-${p}`), 'fill');
    expect(screen.getByTestId('aid-period-year').props.accessibilityState).toMatchObject({ selected: true });
    const rows = screen.getAllByTestId(/^aid-row-/);
    expect(rows.map((r) => r.props.testID)).toEqual(['aid-row-p-red', 'aid-row-p-nat']);
    expect(rows[0]).toHaveTextContent(/แดง/);
    expect(rows[0]).toHaveTextContent(/2 ครั้ง/);
    expect(rows[0]).toHaveTextContent(/3,500/);
    expect(rows[1]).toHaveTextContent(/1 ครั้ง/);
    expect(rows[1]).toHaveTextContent(/1,000/);
    expect(screen.getByTestId('aid-sum')).toHaveTextContent(/Σ รวม/);
    expect(screen.getByTestId('aid-sum')).toHaveTextContent(/4,500/);
  });

  it('ทั้งหมด adds older aid; the row is the tap target (no word button)', async () => {
    wrap(<AidScreen />);
    await flush();
    fireEvent.press(screen.getByTestId('aid-period-all'));
    await flush();
    expect(screen.getByTestId('aid-row-p-nat')).toHaveTextContent(/2 ครั้ง/);
    expect(screen.getByTestId('aid-row-p-nat')).toHaveTextContent(/1,700/);
    expect(screen.getByTestId('aid-sum')).toHaveTextContent(/5,200/);
    expect(screen.getByTestId('aid-row-p-nat').props.accessibilityRole).toBe('button');
  });

  it("tapping a worker opens that worker's items, newest first; an item opens its expense", async () => {
    wrap(<AidScreen />);
    await flush();
    fireEvent.press(screen.getByTestId('aid-row-p-red'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/v2/aid', params: { worker: 'p-red', period: 'year' } });
  });

  it('a worker page lists their items with kind, date and amount, and their own Σ', async () => {
    mockParams.current = { worker: 'p-nat', period: 'all' };
    wrap(<AidScreen />);
    await flush();
    expect(screen.getByTestId('aid-period-all').props.accessibilityState).toMatchObject({ selected: true });
    const items = screen.getAllByTestId(/^aid-item-/);
    expect(items.map((r) => r.props.testID)).toEqual(['aid-item-n1', 'aid-item-n-old']);
    expect(items[0]).toHaveTextContent(/ทั่วไป/);
    expect(items[1]).toHaveTextContent(/อื่น ๆ/);
    expect(screen.getByTestId('aid-sum')).toHaveTextContent(/1,700/);
    fireEvent.press(items[0]);
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/v2/expense/[id]', params: { id: 'n1' } });
  });

  it("a worker's items show that worker's picture by role, as the list does (review N3)", async () => {
    const tom = await mockPeople.create('ต้อม', ['worker']);
    const lek = await mockPeople.create('เล็ก', ['tapper']);
    const t1 = await seed('t1', { worker: { id: tom.id, name: 'ต้อม' }, aidKind: 'general', amountSatang: 1000 });
    const l1 = await seed('l1', { worker: { id: lek.id, name: 'เล็ก' }, aidKind: 'general', amountSatang: 1000 });
    const artOf = (row: ReturnType<typeof screen.getByTestId>) => within(row).UNSAFE_getByType(FarmMateArt).props.id;
    mockParams.current = { worker: tom.id };
    const view = wrap(<AidScreen />);
    await flush();
    expect(artOf(screen.getByTestId('aid-item-t1'))).toBe('nav.profile');
    view.unmount();
    mockParams.current = { worker: lek.id };
    wrap(<AidScreen />);
    await flush();
    expect(artOf(screen.getByTestId('aid-item-l1'))).toBe('people.tapper');
    for (const p of [tom, lek]) await mockPeople.remove(p.id);
    for (const e of [t1, l1]) await drop(e);
  });

  it('nothing in the period says so instead of rows', async () => {
    mockParams.current = { worker: 'p-nobody' };
    wrap(<AidScreen />);
    await flush();
    expect(screen.queryAllByTestId(/^aid-item-/)).toHaveLength(0);
    expect(screen.getByTestId('aid-empty')).toBeTruthy();
  });
});

describe('the way in: the expense list filtered to ช่วยเหลือคนงาน (AID-4)', () => {
  it('shows a "รวมต่อคน" row only while that category is the filter', async () => {
    wrap(<ExpensesScreen />);
    await flush();
    expect(screen.queryByTestId('aid-open')).toBeNull();
    fireEvent.press(screen.getByTestId('filter-category'));
    fireEvent.press(screen.getByTestId('cat-cat-worker-aid'));
    await flush();
    const open = screen.getByTestId('aid-open');
    expect(open.props.accessibilityRole).toBe('button');
    expect(within(open).getByText(/รวมต่อคน/)).toBeTruthy();
    fireEvent.press(open);
    expect(mockRouter.push).toHaveBeenCalledWith('/v2/aid');
  });
});
