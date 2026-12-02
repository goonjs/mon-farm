import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { projectFinance } from '../core/finance/ledger';
import { todayIso } from '../core/finance/money';
import { FARM_FUNDS, type FinanceEvent, type SalaryRule } from '../core/finance/types';
import { financeStore as mockFinance } from '../store/finance';
import { peopleStore as mockPeople } from '../store/people';
import { TextLink } from '../ui';
import { wrap } from '../test/render';
import { ExpenseFormScreen } from '../v2/money/expense-form-screen';
import { SalaryScreen } from '../v2/money/salary-screen';

/**
 * E11-S04 SAL-1 (owner agreed AC 2026-12-01 · mockup m3-e03-e11-spec pB1): set the manager's salary once.
 * Way in (lead 10's pick, not the owner's words): the เงินเดือนผู้จัดการ category on a new expense, while no rule exists.
 */

jest.mock('../store/finance', () => {
  const { MemoryFinanceStore } = jest.requireActual('../store/finance-memory');
  const holder = { current: new MemoryFinanceStore() };
  return {
    get financeStore() {
      return holder.current;
    },
    __reset: () => {
      holder.current = new MemoryFinanceStore();
    },
  };
});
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
  router: { replace: jest.Mock; push: jest.Mock; back: jest.Mock };
  __params: { current: Record<string, string> };
};

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}
const press = async (id: string) => {
  await act(async () => fireEvent.press(screen.getByTestId(id)));
  await flush();
};

const THIS_MONTH = todayIso().slice(0, 7);
/** `n` months before this one; a negative `n` is months ahead. */
function monthsBack(n: number) {
  let [y, m] = THIS_MONTH.split('-').map(Number);
  for (let i = 0; i < n; i++) [y, m] = m === 1 ? [y - 1, 12] : [y, m - 1];
  for (let i = 0; i > n; i--) [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1];
  return `${y}-${String(m).padStart(2, '0')}`;
}
async function rules(): Promise<{ targetId: string; rule: SalaryRule }[]> {
  return (await mockFinance.load())
    .filter((e: FinanceEvent) => e.payload.t === 'salary_set')
    .map((e: FinanceEvent) => ({ targetId: e.targetId, rule: (e.payload as { rule: SalaryRule }).rule }));
}

beforeEach(() => {
  (jest.requireMock('../store/finance') as { __reset: () => void }).__reset();
  (jest.requireMock('../store/people') as { __reset: () => void }).__reset();
  mockParams.current = {};
  for (const fn of [mockRouter.replace, mockRouter.push, mockRouter.back]) fn.mockClear();
});

describe('เงินเดือนผู้จัดการ — set once (SAL-1, pB1)', () => {
  it('opens on 15,000 a month, วันที่ 1, this month, paid by เงินสวน; the only manager is picked', async () => {
    const somwang = await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    await mockPeople.create('แดง', ['tapper']);
    wrap(<SalaryScreen />);
    await flush();
    expect(screen.getByTestId('salary-recipient-row')).toHaveTextContent(/อาจารย์สมหวัง/);
    expect(screen.getByTestId('salary-amount')).toHaveTextContent(/15,000/);
    expect(screen.getByTestId('salary-day-1').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('salary-day-15').props.accessibilityState).toMatchObject({ selected: false });
    expect(screen.getByTestId('salary-day-eom')).toHaveTextContent('สิ้นเดือน');
    expect(screen.getByTestId('salary-month-row')).toHaveTextContent(new RegExp(String(Number(THIS_MONTH.slice(0, 4)) + 543)));
    expect(screen.getByTestId('salary-payer-row')).toHaveTextContent(/เงินสวน/);
    expect(screen.getByTestId('salary-save').props.accessibilityState).toMatchObject({ disabled: false });
    await press('salary-save');
    expect(await rules()).toEqual([
      { targetId: expect.stringMatching(/^salary-/), rule: { recipient: { id: somwang.id, name: 'อาจารย์สมหวัง' }, payer: { id: FARM_FUNDS, name: 'เงินสวน' }, amountSatang: 1_500_000, startMonth: THIS_MONTH, dueDay: 1 } },
    ]);
    expect(mockRouter.replace).toHaveBeenCalledWith('/v2/expenses');
  });

  it('the label sits on its own line above the day tiles (owner rule 13)', async () => {
    await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    wrap(<SalaryScreen />);
    await flush();
    expect(within(screen.getByTestId('salary-day')).queryByText('จ่ายทุกวันที่')).toBeNull();
    expect(screen.getByText('จ่ายทุกวันที่')).toBeTruthy();
  });

  it('สิ้นเดือน saves dueDay 28 and dueEom; วันที่ 15 saves 15 — dueDay is always a whole 1–28', async () => {
    await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    for (const [tile, want] of [['eom', { dueDay: 28, dueEom: true }], ['15', { dueDay: 15 }], ['1', { dueDay: 1 }]] as const) {
      (jest.requireMock('../store/finance') as { __reset: () => void }).__reset();
      const view = wrap(<SalaryScreen />);
      await flush();
      await press(`salary-day-${tile}`);
      await press('salary-save');
      const [{ rule }] = await rules();
      expect(rule).toMatchObject(want);
      if (!('dueEom' in want)) expect(rule).not.toHaveProperty('dueEom');
      expect(Number.isInteger(rule.dueDay) && rule.dueDay >= 1 && rule.dueDay <= 28).toBe(true);
      view.unmount();
    }
  });

  it('with two managers nobody is picked and บันทึก stays off until one is', async () => {
    await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    const kamon = await mockPeople.create('กมล', ['manager']);
    await mockPeople.create('แดง', ['tapper']);
    wrap(<SalaryScreen />);
    await flush();
    expect(screen.getByTestId('salary-save').props.accessibilityState).toMatchObject({ disabled: true });
    await press('salary-save');
    expect(await rules()).toEqual([]);
    await press('salary-recipient-row');
    // A list that grows with data is a page (rule 12): managers only.
    expect(screen.queryByTestId('salary-recipient-farm')).toBeNull();
    expect(screen.queryByText('แดง')).toBeNull();
    await press(`salary-recipient-${kamon.id}`);
    await press('salary-recipient-done');
    expect(screen.getByTestId('salary-recipient-row')).toHaveTextContent(/กมล/);
    expect(screen.getByTestId('salary-save').props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('เริ่มเดือน opens month tiles, 3 a row, this month picked; an earlier month can be chosen', async () => {
    await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    wrap(<SalaryScreen />);
    await flush();
    await press('salary-month-row');
    expect(screen.getByTestId(`salary-month-${THIS_MONTH}`).props.accessibilityState).toMatchObject({ selected: true });
    // Tapping the month already picked closes the sheet.
    await press(`salary-month-${THIS_MONTH}`);
    expect(screen.queryByTestId('salary-month-sheet')).toBeNull();
    await press('salary-month-row');
    await press(`salary-month-${monthsBack(2)}`);
    expect(screen.queryByTestId('salary-month-sheet')).toBeNull();
    await press('salary-save');
    expect((await rules())[0].rule.startMonth).toBe(monthsBack(2));
  });

  it('the month tiles run next month, this month, then eleven months back', async () => {
    await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    wrap(<SalaryScreen />);
    await flush();
    await press('salary-month-row');
    const ids = screen.getAllByTestId(/^salary-month-\d{4}-\d{2}$/).map((n) => n.props.testID.slice('salary-month-'.length));
    expect(ids).toEqual([monthsBack(-1), ...Array.from({ length: 12 }, (_, i) => monthsBack(i))]);
  });

  it('the saved rule makes this month a committed salary row', async () => {
    await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    wrap(<SalaryScreen />);
    await flush();
    await press('salary-save');
    const st = projectFinance(await mockFinance.load(), undefined, THIS_MONTH);
    expect(st.expenses.find((x) => x.date.startsWith(THIS_MONTH))).toMatchObject({ stage: 'committed', amountSatang: 1_500_000, categoryId: 'cat-salary' });
  });
});

describe('a one-off salary instead (lead 10, review of PR 310)', () => {
  it('the underlined link opens a plain expense on เงินเดือนผู้จัดการ', async () => {
    await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    wrap(<SalaryScreen />);
    await flush();
    expect(screen.getByTestId('salary-once')).toHaveTextContent(/ลงเป็นรายการเดียว ไม่ตั้งประจำ/);
    // An underlined text link (owner rule 11: no round outlined word button).
    expect(screen.UNSAFE_getAllByType(TextLink).some((l) => l.props.testID === 'salary-once')).toBe(true);
    await press('salary-once');
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/v2/expense/[id]', params: { id: 'new', category: 'cat-salary' } });
    expect(await rules()).toEqual([]);
  });

  it('that form starts on เงินเดือนผู้จัดการ, stays on the form and saves a plain expense', async () => {
    mockParams.current = { id: 'new', category: 'cat-salary' };
    wrap(<ExpenseFormScreen />);
    await flush();
    expect(screen.getByTestId('expense-cat-cat-salary').props.accessibilityState).toMatchObject({ selected: true });
    // Unpicked and picked again from อื่น ๆ, it still does not send them back to the salary page.
    await press('expense-cat-cat-salary');
    await press('expense-cat-more');
    await press('expense-catall-cat-salary');
    expect(mockRouter.replace).not.toHaveBeenCalledWith('/v2/salary');
    fireEvent.press(screen.getByTestId('expense-amount'));
    for (const k of '15000') fireEvent.press(screen.getByTestId(`expense-amount-pad-key-${k}`));
    fireEvent.press(screen.getByTestId(screen.queryByTestId('expense-amount-done') ? 'expense-amount-done' : 'expense-amount-pad-key-done'));
    await press('expense-save');
    const st = projectFinance(await mockFinance.load(), undefined, THIS_MONTH);
    expect(st.expenses).toEqual([expect.objectContaining({ categoryId: 'cat-salary', amountSatang: 1_500_000 })]);
    expect(await rules()).toEqual([]);
  });
});

describe('the way in (lead 10)', () => {
  it('editing an existing expense onto เงินเดือนผู้จัดการ stays on the form (only a new one goes to the salary page)', async () => {
    await mockFinance.append({
      id: 'x-seed-1',
      groupId: 'group-1',
      deviceSeq: 1,
      ts: 1,
      actor: { userId: 'u', deviceId: 'dev-other' },
      source: 'app',
      targetId: 'x-fuel',
      baseEventId: null,
      payload: { t: 'expense_created', fields: { amountSatang: 64_000, date: todayIso(), stage: 'actual', categoryId: 'cat-fuel', propertyId: null, item: '', note: '', payer: { id: FARM_FUNDS, name: 'เงินสวน' } } },
    });
    mockParams.current = { id: 'x-fuel' };
    wrap(<ExpenseFormScreen />);
    await flush();
    await press('expense-cat-more');
    await press('expense-catall-cat-salary');
    expect(mockRouter.replace).not.toHaveBeenCalledWith('/v2/salary');
    expect(screen.getByTestId('expense-cat-cat-salary').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('a new expense on เงินเดือนผู้จัดการ with no rule yet goes to the salary page', async () => {
    mockParams.current = { id: 'new' };
    wrap(<ExpenseFormScreen />);
    await flush();
    await press('expense-cat-more');
    await press('expense-catall-cat-salary');
    expect(mockRouter.replace).toHaveBeenCalledWith('/v2/salary');
  });

  it('with a rule already set the category stays on the expense form', async () => {
    const somwang = await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    await mockFinance.append({
      id: 'sal-seed-1',
      groupId: 'group-1',
      deviceSeq: 1,
      ts: 1,
      actor: { userId: 'u', deviceId: 'dev-other' },
      source: 'app',
      targetId: 'salary-x',
      baseEventId: null,
      payload: { t: 'salary_set', rule: { recipient: { id: somwang.id, name: 'อาจารย์สมหวัง' }, payer: { id: FARM_FUNDS, name: 'เงินสวน' }, amountSatang: 1_500_000, startMonth: THIS_MONTH, dueDay: 1 } },
    });
    mockParams.current = { id: 'new' };
    wrap(<ExpenseFormScreen />);
    await flush();
    await press('expense-cat-more');
    await press('expense-catall-cat-salary');
    expect(mockRouter.replace).not.toHaveBeenCalledWith('/v2/salary');
    expect(screen.getByTestId('expense-save')).toBeTruthy();
  });
});

/**
 * E11-S04 PR 292 (owner E11-q-salary-entry-recipient ก, 2026-12-02): a typed salary expense asks "จ่ายให้ใคร",
 * managers only, in the existing worker field. Not required (lead 10): one with no name skips that month for everyone.
 */
describe('a typed salary names who it was for (PR 292)', () => {
  async function withRule(recipient: { id: string; name: string }) {
    await mockFinance.append({
      id: 'sal-seed-r',
      groupId: 'group-1',
      deviceSeq: 1,
      ts: 1,
      actor: { userId: 'u', deviceId: 'dev-other' },
      source: 'app',
      targetId: 'salary-r',
      baseEventId: null,
      payload: { t: 'salary_set', rule: { recipient, payer: { id: FARM_FUNDS, name: 'เงินสวน' }, amountSatang: 1_500_000, startMonth: THIS_MONTH, dueDay: 1 } },
    });
  }
  async function newSalaryExpense() {
    mockParams.current = { id: 'new' };
    wrap(<ExpenseFormScreen />);
    await flush();
    fireEvent.press(screen.getByTestId('expense-amount'));
    for (const k of '15000') fireEvent.press(screen.getByTestId(`expense-amount-pad-key-${k}`));
    fireEvent.press(screen.getByTestId(screen.queryByTestId('expense-amount-done') ? 'expense-amount-done' : 'expense-amount-pad-key-done'));
    await press('expense-cat-more');
    await press('expense-catall-cat-salary');
  }

  it('asks จ่ายให้ใคร with managers only; the pick is saved in worker and skips only that manager\'s month', async () => {
    const somwang = await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    const kamon = await mockPeople.create('กมล', ['manager']);
    const daeng = await mockPeople.create('แดง', ['tapper']);
    await withRule({ id: somwang.id, name: 'อาจารย์สมหวัง' });
    await newSalaryExpense();
    const section = screen.getByTestId('salary-entry-section');
    expect(section).toHaveTextContent(/จ่ายให้ใคร/);
    expect(screen.getByTestId(`salary-entry-worker-${somwang.id}`)).toBeTruthy();
    expect(screen.getByTestId(`salary-entry-worker-${kamon.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`salary-entry-worker-${daeng.id}`)).toBeNull();
    expect(screen.queryByTestId(`salary-entry-worker-${FARM_FUNDS}`)).toBeNull();
    await press(`salary-entry-worker-${kamon.id}`);
    await press('expense-save');
    const st = projectFinance(await mockFinance.load(), undefined, THIS_MONTH);
    expect(st.expenses.find((x) => !x.id.startsWith('salary-'))).toMatchObject({ categoryId: 'cat-salary', worker: { id: kamon.id, name: 'กมล' } });
    // Typed for กมล: สมหวัง's rule still makes this month's row.
    expect(st.expenses.some((x) => x.id === `salary-r:${THIS_MONTH}`)).toBe(true);
  });

  it('not required: saved with nobody picked, it has no worker', async () => {
    const somwang = await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    await withRule({ id: somwang.id, name: 'อาจารย์สมหวัง' });
    await newSalaryExpense();
    expect(screen.getByTestId('expense-save').props.accessibilityState).toMatchObject({ disabled: false });
    await press('expense-save');
    const typed = projectFinance(await mockFinance.load(), undefined, THIS_MONTH).expenses.find((x) => !x.id.startsWith('salary-'));
    expect(typed).toMatchObject({ categoryId: 'cat-salary' });
    expect(typed?.worker ?? null).toBeNull();
  });

  it('a worker picked for aid is not carried over as the salary recipient', async () => {
    const somwang = await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    const daeng = await mockPeople.create('แดง', ['tapper']);
    await withRule({ id: somwang.id, name: 'อาจารย์สมหวัง' });
    mockParams.current = { id: 'new' };
    wrap(<ExpenseFormScreen />);
    await flush();
    await press('expense-cat-more');
    await press('expense-catall-cat-worker-aid');
    await press(`aid-worker-${daeng.id}`);
    await press('expense-cat-more');
    await press('expense-catall-cat-salary');
    expect(screen.queryByTestId(`salary-entry-worker-${daeng.id}`)).toBeNull();
    fireEvent.press(screen.getByTestId('expense-amount'));
    for (const k of '100') fireEvent.press(screen.getByTestId(`expense-amount-pad-key-${k}`));
    fireEvent.press(screen.getByTestId(screen.queryByTestId('expense-amount-done') ? 'expense-amount-done' : 'expense-amount-pad-key-done'));
    await press('expense-save');
    const typed = projectFinance(await mockFinance.load(), undefined, THIS_MONTH).expenses.find((x) => !x.id.startsWith('salary-'));
    expect(typed?.worker ?? null).toBeNull();
  });
});

/**
 * Owner answers/E11-q-salary-past-months 2026-12-01: "ก · (แนะนำ) เริ่มเดือนที่ยังไม่ได้ลงเท่านั้น ถ้าเดือนนั้นมีรายการหมวดเงินเดือนอยู่แล้ว แอปเตือนและข้ามเดือนนั้น"
 * The words are lead 10's pick: one month, or a count with the first and last month. บันทึก stays on.
 */
describe('the setup page warns which months are skipped', () => {
  let n = 0;
  async function typed(month: string, worker: { id: string; name: string } | null) {
    n += 1;
    await mockFinance.append({
      id: `typed-seed-${n}`,
      groupId: 'group-1',
      deviceSeq: n,
      ts: n,
      actor: { userId: 'u', deviceId: 'dev-other' },
      source: 'app',
      targetId: `typed-${n}`,
      baseEventId: null,
      payload: { t: 'expense_created', fields: { amountSatang: 1_500_000, date: `${month}-05`, stage: 'actual', categoryId: 'cat-salary', propertyId: null, item: '', note: '', payer: { id: FARM_FUNDS, name: 'เงินสวน' }, ...(worker ? { worker } : {}) } },
    });
  }
  const shortMonth = (m: string) => {
    const names = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    return names[Number(m.slice(5, 7)) - 1];
  };
  const be = (m: string) => Number(m.slice(0, 4)) + 543;

  it('one month typed for this manager: "ข้าม <month> · ลงเงินเดือนไว้แล้ว", and บันทึก still works', async () => {
    const somwang = await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    await typed(THIS_MONTH, { id: somwang.id, name: 'อาจารย์สมหวัง' });
    wrap(<SalaryScreen />);
    await flush();
    expect(screen.getByTestId('salary-skip')).toHaveTextContent(`ข้าม ${shortMonth(THIS_MONTH)} ${be(THIS_MONTH)} · ลงเงินเดือนไว้แล้ว`);
    expect(screen.getByTestId('salary-save').props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('typed for another manager, or before the start month: no warning', async () => {
    const somwang = await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    const kamon = await mockPeople.create('กมล', ['manager']);
    await typed(monthsBack(1), { id: somwang.id, name: 'อาจารย์สมหวัง' });
    await typed(THIS_MONTH, { id: kamon.id, name: 'กมล' });
    wrap(<SalaryScreen />);
    await flush();
    await press('salary-recipient-row');
    await press(`salary-recipient-${somwang.id}`);
    await press('salary-recipient-done');
    expect(screen.queryByTestId('salary-skip')).toBeNull();
  });

  it('one with no name skips that month for everyone', async () => {
    await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    await typed(THIS_MONTH, null);
    wrap(<SalaryScreen />);
    await flush();
    expect(screen.getByTestId('salary-skip')).toHaveTextContent(/^ข้าม .* · ลงเงินเดือนไว้แล้ว$/);
  });

  // Fixed months so both branches run in any month (review of PR 313): one year written once, two years written twice.
  it('two months or more in one year: a count, the first month and the last with its year, even with a gap', async () => {
    const somwang = await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    const y = THIS_MONTH.slice(0, 4);
    await typed(`${y}-01`, { id: somwang.id, name: 'อาจารย์สมหวัง' });
    await typed(`${y}-03`, { id: somwang.id, name: 'อาจารย์สมหวัง' });
    wrap(<SalaryScreen />);
    await flush();
    if (THIS_MONTH !== `${y}-01`) {
      await press('salary-month-row');
      await press(`salary-month-${y}-01`);
    }
    expect(screen.getByTestId('salary-skip')).toHaveTextContent(`ข้าม 2 เดือนที่ลงเงินเดือนไว้แล้ว (ม.ค. – มี.ค. ${Number(y) + 543})`);
  });

  it('two months or more across years: both ends carry their year', async () => {
    const somwang = await mockPeople.create('อาจารย์สมหวัง', ['manager']);
    const y = Number(THIS_MONTH.slice(0, 4));
    await typed(`${y}-12`, { id: somwang.id, name: 'อาจารย์สมหวัง' });
    await typed(`${y + 1}-01`, { id: somwang.id, name: 'อาจารย์สมหวัง' });
    wrap(<SalaryScreen />);
    await flush();
    expect(screen.getByTestId('salary-skip')).toHaveTextContent(`ข้าม 2 เดือนที่ลงเงินเดือนไว้แล้ว (ธ.ค. ${y + 543} – ม.ค. ${y + 544})`);
  });
});
