import { act, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { tokens } from '../../design/tokens';
import type { ExpenseFields, FinanceEvent, Stage } from '../core/finance/types';
import { FARM_FUNDS } from '../core/finance/types';
import { financeStore as mockFinance } from '../store/finance';
import { wrap } from '../test/render';
import { ExpensesScreen } from '../v2/money/expenses-screen';

/**
 * E11-S01 AC "แสดงผล": เกิดจริง = ทึบ, ผูกพันแล้ว = มีกรอบ, วางแผน = กรอบเส้นประ,
 * every one also with its word (design-system §12.9 rule 9: never shape or colour alone).
 */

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
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: ReactNode }) => children,
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({}),
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false },
}));

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

let seq = 0;
async function seed(id: string, stage: Stage, over: Partial<ExpenseFields> = {}) {
  seq += 1;
  const e: FinanceEvent = {
    id: `stage-seed-${seq}`,
    groupId: 'group-1',
    deviceSeq: seq,
    ts: seq,
    actor: { userId: 'u', deviceId: 'dev-other' },
    source: 'app',
    targetId: id,
    baseEventId: null,
    payload: {
      t: 'expense_created',
      fields: { amountSatang: 10000, date: '2026-09-01', stage, categoryId: 'cat-repair', propertyId: null, item: '', note: '', payer: { id: FARM_FUNDS, name: 'เงินสวน' }, ...over },
    },
  };
  await mockFinance.append(e);
}

const flat = (style: unknown): Record<string, unknown> => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
const c = tokens.color.light;

describe('expense rows by stage (E11-S01 AC แสดงผล)', () => {
  beforeAll(async () => {
    await seed('x-actual', 'actual');
    await seed('x-committed', 'committed');
    await seed('x-planned', 'planned', { date: '2026-12-31' });
  });

  it('เกิดจริง: filled, no edge, with its word', async () => {
    wrap(<ExpensesScreen />);
    await flush();
    const row = screen.getByTestId('expense-x-actual');
    const s = flat(row.props.style);
    expect(s.backgroundColor).toBe(c.actionSunk);
    expect(s.borderWidth).toBe(0);
    expect(row).toHaveTextContent(/เกิดจริง/);
  });

  it('ผูกพันแล้ว: an outline on white, solid, with its word', async () => {
    wrap(<ExpensesScreen />);
    await flush();
    const row = screen.getByTestId('expense-x-committed');
    const s = flat(row.props.style);
    expect(s.backgroundColor).toBe(c.surfaceRaised);
    expect(s.borderWidth).toBe(tokens.border.thick);
    expect(s.borderStyle).toBe('solid');
    expect(s.borderColor).toBe(c.action);
    expect(row).toHaveTextContent(/ผูกพันแล้ว/);
  });

  it('วางแผน: a dashed outline on white, with its word', async () => {
    wrap(<ExpensesScreen />);
    await flush();
    const row = screen.getByTestId('expense-x-planned');
    const s = flat(row.props.style);
    expect(s.backgroundColor).toBe(c.surfaceRaised);
    expect(s.borderStyle).toBe('dashed');
    expect(s.borderWidth).toBeGreaterThan(0);
    expect(row).toHaveTextContent(/วางแผน/);
  });

  it('the three never look alike: fill, edge width and edge style differ pairwise', async () => {
    wrap(<ExpensesScreen />);
    await flush();
    const look = (id: string) => {
      const s = flat(screen.getByTestId(id).props.style);
      return `${String(s.backgroundColor)}|${String(s.borderWidth)}|${String(s.borderStyle)}`;
    };
    expect(new Set([look('expense-x-actual'), look('expense-x-committed'), look('expense-x-planned')]).size).toBe(3);
  });
});
