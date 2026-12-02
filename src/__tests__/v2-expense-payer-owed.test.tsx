import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { ExpenseFields, FinanceEvent } from '../core/finance/types';
import { financeStore as mockFinance } from '../store/finance';
import { deviceClock } from '../store/record';
import { wrap } from '../test/render';
import { ExpenseFormScreen } from '../v2/money/expense-form-screen';
import { OwedScreen } from '../v2/money/owed-screen';

/** E11-S02 review gaps (reviewer 2 on dev a113a21, lead 10 2026-12-02): the last payer default, and the owed item link. */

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
  router: { push: jest.Mock };
  __params: { current: Record<string, string> };
};

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

let seq = 0;
async function seed(id: string, deviceId: string, over: Partial<ExpenseFields>) {
  seq += 1;
  const e: FinanceEvent = {
    id: `po-seed-${seq}`,
    groupId: 'group-1',
    deviceSeq: seq,
    ts: seq,
    actor: { userId: 'u', deviceId },
    source: 'app',
    targetId: id,
    baseEventId: null,
    payload: {
      t: 'expense_created',
      fields: { amountSatang: 64000, date: '2026-09-28', stage: 'actual', categoryId: 'cat-repair', propertyId: null, item: '', note: '', payer: null, ...over },
    },
  };
  await mockFinance.append(e);
}

const NAT = { id: 'p-nat', name: 'นัด' };
const SOMWANG = { id: 'p-somwang', name: 'อาจารย์สมหวัง' };

describe('E11-S02 review gaps', () => {
  it('a new expense starts on the payer of this device’s last expense, marked เหมือนครั้งก่อน (AC A, D-62)', async () => {
    const me = await deviceClock.load();
    // Another phone's later expense must not count: the default is per device.
    await seed('mine', me, { payer: NAT });
    await seed('theirs', 'dev-other', { payer: SOMWANG });
    mockParams.current = { id: 'new' };
    wrap(<ExpenseFormScreen />);
    await flush();
    const row = screen.getByTestId('expense-payer-row');
    expect(row).toHaveTextContent(/นัด/);
    expect(row).toHaveTextContent(/เหมือนครั้งก่อน/);
  });

  it('an item on the owed page opens its expense (FIN-1 drill-down)', async () => {
    mockParams.current = {};
    wrap(<OwedScreen />);
    await flush();
    fireEvent.press(screen.getByTestId('owed-open-p-nat'));
    fireEvent.press(screen.getByTestId('owed-item-mine'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/v2/expense/[id]', params: { id: 'mine' } });
  });
});
