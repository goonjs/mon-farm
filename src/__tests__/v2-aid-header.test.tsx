import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ExpenseFormScreen } from '../v2/money/expense-form-screen';
import { wrap } from '../test/render';

/** E11-S05 pC1 (lead 10, review of PR 298): the expense form says "ช่วยเหลือคนงาน" under its title once that category is picked. */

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
  useLocalSearchParams: () => ({ id: 'new' }),
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false },
}));

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe('expense form header (E11-S05 pC1)', () => {
  it('no subtitle until worker aid is picked; then "ช่วยเหลือคนงาน" under the title', async () => {
    wrap(<ExpenseFormScreen />);
    await flush();
    // The title and its subtitle share one host View in ScreenHeader: climb from the title to it.
    const titleBlock = () => {
      let n = screen.getByText('บันทึกค่าใช้จ่าย').parent;
      while (n && (n.type as unknown) !== 'View') n = n.parent;
      return n!;
    };
    expect(within(titleBlock()).queryByText('ช่วยเหลือคนงาน')).toBeNull();
    fireEvent.press(screen.getByTestId('expense-cat-more'));
    fireEvent.press(screen.getByTestId('expense-catall-cat-worker-aid'));
    await flush();
    expect(within(titleBlock()).getByText('ช่วยเหลือคนงาน')).toBeTruthy();
  });

  it('another category shows no subtitle (review of PR 300, N2)', async () => {
    wrap(<ExpenseFormScreen />);
    await flush();
    const titleBlock = () => {
      let n = screen.getByText('บันทึกค่าใช้จ่าย').parent;
      while (n && (n.type as unknown) !== 'View') n = n.parent;
      return n!;
    };
    fireEvent.press(screen.getByTestId('expense-cat-cat-fuel'));
    await flush();
    expect(within(titleBlock()).queryByText('น้ำมันตัดหญ้า')).toBeNull();
  });
});
