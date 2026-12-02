import { act, fireEvent, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import type { ReactNode } from 'react';

import type { ExpenseFields, FinanceEvent } from '../core/finance/types';
import { FARM_FUNDS } from '../core/finance/types';
import { writeEra } from '../i18n/preference';
import { financeStore as mockFinance } from '../store/finance';
import { wrap } from '../test/render';
import { ExpensesScreen } from '../v2/money/expenses-screen';
import { OwedScreen } from '../v2/money/owed-screen';

/**
 * Money dates follow the device era (D-65 "วันที่แสดง พ.ศ. แตะสลับได้", D-74 F14: one switch for
 * the whole app, kept on the phone). E11-S01 AC แสดงผล; lead 10 2026-12-02.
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

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

let seq = 0;
async function seed(id: string, over: Partial<ExpenseFields>) {
  seq += 1;
  const e: FinanceEvent = {
    id: `era-seed-${seq}`,
    groupId: 'group-1',
    deviceSeq: seq,
    ts: seq,
    actor: { userId: 'u', deviceId: 'dev-other' },
    source: 'app',
    targetId: id,
    baseEventId: null,
    payload: {
      t: 'expense_created',
      fields: { amountSatang: 10000, date: '2026-09-28', stage: 'actual', categoryId: 'cat-repair', propertyId: null, item: '', note: '', payer: { id: FARM_FUNDS, name: 'เงินสวน' }, ...over },
    },
  };
  await mockFinance.append(e);
}

beforeAll(async () => {
  await seed('x1', {});
  await seed('x2', { payer: { id: 'p-nat', name: 'นัด' }, date: '2026-09-20' });
});

describe('money dates follow the device era', () => {
  beforeEach(() => mockStorage.clear());

  it('พ.ศ. by default: the expense row says 2569', async () => {
    wrap(<ExpensesScreen />);
    await flush();
    expect(screen.getByTestId('expense-x1')).toHaveTextContent(/28 ก\.ย\. 2569/);
  });

  it('ค.ศ. on the device: the expense row and the month filter say 2026', async () => {
    writeEra('ce');
    wrap(<ExpensesScreen />);
    await flush();
    expect(screen.getByTestId('expense-x1')).toHaveTextContent(/28 ก\.ย\. 2026/);
    fireEvent.press(screen.getByTestId('filter-month'));
    expect(screen.getByTestId('month-2026-09')).toHaveTextContent(/ก\.ย\. 2026/);
  });

  it('ค.ศ. on the device: the owed page says 2026', async () => {
    writeEra('ce');
    wrap(<OwedScreen />);
    await flush();
    expect(screen.getByTestId('owed-p-nat')).toHaveTextContent(/2026/);
    expect(screen.getByTestId('owed-p-nat')).not.toHaveTextContent(/2569/);
  });
});

/**
 * A guard for the screens not rendered above: under src/v2, a full date or month (with its year)
 * is never formatted without the era. Day + month only (`.split(' ').slice(0, 2)`) has no year.
 */
describe('no v2 screen prints a year without the era', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) files.push(p);
    }
  };
  walk(join(__dirname, '..', 'v2'));

  it('every formatDate / formatMonth call passes an era, or keeps only day and month', () => {
    const bad: string[] = [];
    for (const f of files) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          for (const m of line.matchAll(/format(Date|Month)\(([^()]*(\([^()]*\))?[^()]*)\)(\.split\(' '\)\.slice\(0, 2\))?/g)) {
            const oneArg = !m[2].includes(',');
            if (oneArg && !m[4]) bad.push(`${f.replace(/.*\/src\//, 'src/')}:${i + 1}  ${m[0]}`);
          }
        });
    }
    expect(bad).toEqual([]);
  });
});
