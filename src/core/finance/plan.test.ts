import { describe, expect, it } from 'vitest';

import { projectDebts } from './debts';
import { isDerivedExpense, owedByPerson, payableSatang, projectFinance, salaryMonthsTaken, stageTotals } from './ledger';
import {
  aidByWorker,
  aidOfWorker,
  aidRange,
  cashflow,
  checkTrip,
  leaseIncome,
  projectPlan,
  rubberIncome,
  rubberUnknownDates,
} from './plan';
import { isIsoDate, isMonth } from './money';
import { FARM_FUNDS, type ExpenseFields, type FinanceEvent, type FinancePayload, type Payer } from './types';

let n = 0;
function ev(targetId: string, payload: FinancePayload, base: string | null = null, device = 'dev-a'): FinanceEvent {
  n += 1;
  return { id: `p${String(n).padStart(4, '0')}`, groupId: 'group-1', deviceSeq: n, ts: n, actor: { userId: 'u', deviceId: device }, source: 'app', targetId, baseEventId: base, payload };
}

const OWNER: Payer = { id: 'p-owner', name: 'เจ้าของสวน' };
const SOMWANG: Payer = { id: 'p-somwang', name: 'อาจารย์สมหวัง' };
const NAT: Payer = { id: 'p-nat', name: 'นัด' };
const FARM: Payer = { id: FARM_FUNDS, name: 'เงินสวน' };

const salary = () => ev('salary-1', { t: 'salary_set', rule: { recipient: SOMWANG, payer: OWNER, amountSatang: 1_500_000, startMonth: '2026-09', dueDay: 28 } });

function expense(id: string, over: Partial<ExpenseFields>) {
  return ev(id, {
    t: 'expense_created',
    fields: { amountSatang: 1000, date: '2026-09-01', stage: 'actual', categoryId: null, propertyId: null, item: '', note: '', payer: FARM, ...over },
  });
}

describe('E11-S04 manager salary', () => {
  it('each month up to next month is a committed salary expense; paid → actual', () => {
    const s = salary();
    let st = projectFinance([s], undefined, '2026-10');
    const months = st.expenses.filter((x) => x.id.startsWith('salary-1:'));
    expect(months.map((x) => [x.id, x.stage, x.amountSatang, x.date])).toEqual([
      ['salary-1:2026-09', 'committed', 1_500_000, '2026-09-28'],
      ['salary-1:2026-10', 'committed', 1_500_000, '2026-10-28'],
      ['salary-1:2026-11', 'committed', 1_500_000, '2026-11-28'],
    ]);
    const paid = ev('salary-1:2026-09', { t: 'salary_paid', month: '2026-09', amountSatang: 1_500_000, date: '2026-09-28' });
    st = projectFinance([s, paid], undefined, '2026-10');
    expect(st.expenses.find((x) => x.id === 'salary-1:2026-09')?.stage).toBe('actual');
    expect(isDerivedExpense('salary-1:2026-09')).toBe(true);
  });

  it('paid by the owner: the farm owes the owner, shown apart from what it owes the manager', () => {
    const s = salary();
    const paid = ev('salary-1:2026-09', { t: 'salary_paid', month: '2026-09', amountSatang: 1_500_000, date: '2026-09-28' });
    const repair = expense('x1', { payer: SOMWANG, amountSatang: 40000 });
    const st = projectFinance([s, paid, repair], undefined, '2026-09');
    // Two separate debts, to two different people — never one blended figure (FIN-5).
    expect(st.reimbursements.map((r) => [r.to.id, r.expenseId])).toEqual([
      ['p-somwang', 'x1'],
      ['p-owner', 'salary-1:2026-09'],
    ]);
  });

  it('paid from เงินสวน: a paid month is a farm cost, never money the farm owes back (SAL-3, owner E11-q-salary-payer ก)', () => {
    const s = ev('salary-f', { t: 'salary_set', rule: { recipient: SOMWANG, payer: FARM, amountSatang: 1_500_000, startMonth: '2026-09', dueDay: 1 } });
    const paid = ev('salary-f:2026-09', { t: 'salary_paid', month: '2026-09', amountSatang: 1_500_000, date: '2026-09-01' });
    const repair = expense('x1', { payer: SOMWANG, amountSatang: 40000 });
    const st = projectFinance([s, paid, repair], undefined, '2026-09');
    expect(st.expenses.find((x) => x.id === 'salary-f:2026-09')?.stage).toBe('actual');
    // Only the repair the manager paid for is owed back; the salary month adds nothing.
    expect(st.reimbursements.map((r) => [r.to.id, r.expenseId])).toEqual([['p-somwang', 'x1']]);
  });

  it('tapping paid on two devices counts once', () => {
    const s = salary();
    const a = ev('salary-1:2026-09', { t: 'salary_paid', month: '2026-09', amountSatang: 1_500_000, date: '2026-09-28' }, null, 'dev-a');
    const b = ev('salary-1:2026-09', { t: 'salary_paid', month: '2026-09', amountSatang: 1_500_000, date: '2026-09-28' }, null, 'dev-b');
    const st = projectFinance([s, a, b], undefined, '2026-09');
    expect(stageTotals(st.expenses).actual).toBe(1_500_000);
  });

  it('a new amount applies from the chosen month and never rewrites a paid month', () => {
    const s = salary();
    const paid = ev('salary-1:2026-09', { t: 'salary_paid', month: '2026-09', amountSatang: 1_500_000, date: '2026-09-28' });
    const raise = ev('salary-1', { t: 'salary_amount_set', fromMonth: '2026-09', amountSatang: 1_800_000 });
    const st = projectFinance([s, paid, raise], undefined, '2026-10');
    expect(st.expenses.find((x) => x.id === 'salary-1:2026-09')?.amountSatang).toBe(1_500_000);
    expect(st.expenses.find((x) => x.id === 'salary-1:2026-10')?.amountSatang).toBe(1_800_000);
  });

  it('dueEom: each month falls due on its own last day — 31, 28, 29 in a leap year, 30 (owner E11-q-salary-due-eom ก)', () => {
    const s = ev('salary-e', { t: 'salary_set', rule: { recipient: SOMWANG, payer: OWNER, amountSatang: 1_500_000, startMonth: '2027-01', dueDay: 28, dueEom: true } });
    const dates = new Map(projectFinance([s], undefined, '2028-03').expenses.map((x) => [x.id.slice('salary-e:'.length), x.date]));
    expect(dates.get('2027-01')).toBe('2027-01-31');
    expect(dates.get('2027-02')).toBe('2027-02-28');
    expect(dates.get('2027-04')).toBe('2027-04-30');
    expect(dates.get('2027-12')).toBe('2027-12-31');
    expect(dates.get('2028-02')).toBe('2028-02-29');
  });

  it('a rule with no dueEom keeps its day of the month (rules saved before dueEom)', () => {
    for (const dueDay of [1, 15, 28]) {
      const s = ev(`salary-d${dueDay}`, { t: 'salary_set', rule: { recipient: SOMWANG, payer: OWNER, amountSatang: 100, startMonth: '2027-02', dueDay } });
      const dates = projectFinance([s], undefined, '2027-03').expenses.map((x) => x.date);
      expect(dates).toEqual([`2027-02-${String(dueDay).padStart(2, '0')}`, `2027-03-${String(dueDay).padStart(2, '0')}`, `2027-04-${String(dueDay).padStart(2, '0')}`]);
    }
  });

  it('dueEom: a paid month keeps the day it was paid', () => {
    const s = ev('salary-e', { t: 'salary_set', rule: { recipient: SOMWANG, payer: OWNER, amountSatang: 1_500_000, startMonth: '2027-02', dueDay: 28, dueEom: true } });
    const paid = ev('salary-e:2027-02', { t: 'salary_paid', month: '2027-02', amountSatang: 1_500_000, date: '2027-03-02' });
    const st = projectFinance([s, paid], undefined, '2027-02');
    expect(st.expenses.find((x) => x.id === 'salary-e:2027-02')).toMatchObject({ date: '2027-03-02', stage: 'actual' });
    expect(st.expenses.find((x) => x.id === 'salary-e:2027-03')).toMatchObject({ date: '2027-03-31', stage: 'committed' });
  });

  // Owner E11-q-salary-change-from ก: "ตั้งแต่เดือนของแถวที่แตะ และทุกเดือนหลังจากนั้น · เดือนที่จ่ายแล้วไม่เปลี่ยน"
  it('a new amount from a middle month leaves the unpaid months before it alone (SAL-4)', () => {
    const raise = ev('salary-1', { t: 'salary_amount_set', fromMonth: '2026-10', amountSatang: 1_800_000 });
    const amounts = projectFinance([salary(), raise], undefined, '2026-11').expenses.filter((x) => x.id.startsWith('salary-1:')).map((x) => [x.id, x.amountSatang]);
    expect(amounts).toEqual([
      ['salary-1:2026-09', 1_500_000],
      ['salary-1:2026-10', 1_800_000],
      ['salary-1:2026-11', 1_800_000],
      ['salary-1:2026-12', 1_800_000],
    ]);
  });

  it('two phones changing the same month offline: every phone ends on the same amount, whatever order it got them in (SAL-4)', () => {
    const s = salary();
    const a = ev('salary-1', { t: 'salary_amount_set', fromMonth: '2026-10', amountSatang: 1_800_000 }, s.id, 'dev-a');
    const b = ev('salary-1', { t: 'salary_amount_set', fromMonth: '2026-10', amountSatang: 1_700_000 }, s.id, 'dev-b');
    const at = (events: FinanceEvent[]) => projectFinance(events, undefined, '2026-10').expenses.find((x) => x.id === 'salary-1:2026-10')?.amountSatang;
    expect(at([s, a, b])).toBe(at([s, b, a]));
    expect(at([b, s, a])).toBe(at([s, a, b]));
  });

  it('without an as-of month no salary months are made', () => {
    expect(projectFinance([salary()]).expenses).toEqual([]);
  });

  it('upcoming salary is part of "to pay"', () => {
    expect(payableSatang(projectFinance([salary()], undefined, '2026-09'))).toBe(3_000_000);
  });

  // Owner, answers/E11-q-salary-past-months 2026-12-01: "ถ้าเดือนนั้นมีรายการหมวดเงินเดือนอยู่แล้ว แอปเตือนและข้ามเดือนนั้น"
  it('a month that already has a salary-category expense is skipped, and named for the warning', () => {
    const typed = expense('typed-oct', { categoryId: 'cat-salary', amountSatang: 1_500_000, date: '2026-10-05' });
    const st = projectFinance([salary(), typed], undefined, '2026-10');
    expect(st.expenses.filter((x) => x.id.startsWith('salary-1:')).map((x) => x.id)).toEqual(['salary-1:2026-09', 'salary-1:2026-11']);
    expect(payableSatang(st)).toBe(3_000_000);
    expect(salaryMonthsTaken([salary(), typed], SOMWANG.id)).toEqual(['2026-10']);
  });

  it('a deleted or other-category expense does not skip a month', () => {
    const del = expense('del-oct', { categoryId: 'cat-salary', date: '2026-10-05' });
    const gone = ev('del-oct', { t: 'expense_changed', patch: { deleted: true } }, del.id);
    const fuel = expense('fuel-sep', { categoryId: 'cat-fuel', date: '2026-09-05' });
    const ids = projectFinance([salary(), del, gone, fuel], undefined, '2026-10').expenses.filter((x) => x.id.startsWith('salary-1:')).map((x) => x.id);
    expect(ids).toEqual(['salary-1:2026-09', 'salary-1:2026-10', 'salary-1:2026-11']);
    expect(salaryMonthsTaken([salary(), del, gone, fuel], SOMWANG.id)).toEqual([]);
  });

  // Owner, answers/E11-q-salary-entry-recipient 2026-12-02 09:24: "ก · (แนะนำ) หมวดเงินเดือนถาม "จ่ายให้ใคร" (เลือกผู้จัดการ) ใช้ช่องคนที่มีอยู่แล้ว · รายการเก่าที่ไม่มีชื่อ ข้ามเดือนนั้นของทุกคนเหมือนเดิม"
  it('two managers: a salary typed for the first skips only the first one\'s month', () => {
    const KAMON: Payer = { id: 'p-kamon', name: 'กมล' };
    const second = ev('salary-2', { t: 'salary_set', rule: { recipient: KAMON, payer: OWNER, amountSatang: 900_000, startMonth: '2026-09', dueDay: 28 } });
    const typed = expense('typed-oct', { categoryId: 'cat-salary', amountSatang: 1_500_000, date: '2026-10-05', worker: SOMWANG });
    const st = projectFinance([salary(), second, typed], undefined, '2026-10');
    expect(st.expenses.filter((x) => x.id.startsWith('salary-1:')).map((x) => x.id)).toEqual(['salary-1:2026-09', 'salary-1:2026-11']);
    expect(st.expenses.filter((x) => x.id.startsWith('salary-2:')).map((x) => x.id)).toEqual(['salary-2:2026-09', 'salary-2:2026-10', 'salary-2:2026-11']);
    expect(salaryMonthsTaken([salary(), second, typed], SOMWANG.id)).toEqual(['2026-10']);
    expect(salaryMonthsTaken([salary(), second, typed], KAMON.id)).toEqual([]);
  });

  it('an older salary expense with no recipient still skips that month for everyone', () => {
    const KAMON: Payer = { id: 'p-kamon', name: 'กมล' };
    const second = ev('salary-2', { t: 'salary_set', rule: { recipient: KAMON, payer: OWNER, amountSatang: 900_000, startMonth: '2026-09', dueDay: 28 } });
    const typed = expense('typed-oct', { categoryId: 'cat-salary', amountSatang: 1_500_000, date: '2026-10-05' });
    const st = projectFinance([salary(), second, typed], undefined, '2026-10');
    expect(st.expenses.some((x) => x.id === 'salary-1:2026-10' || x.id === 'salary-2:2026-10')).toBe(false);
    expect(salaryMonthsTaken([salary(), second, typed], KAMON.id)).toEqual(['2026-10']);
  });

  it('a month already marked paid by the rule stays, even if a salary expense is typed later', () => {
    const paid = ev('salary-1:2026-10', { t: 'salary_paid', month: '2026-10', amountSatang: 1_500_000, date: '2026-10-28' });
    const typed = expense('typed-oct', { categoryId: 'cat-salary', date: '2026-10-29' });
    const ids = projectFinance([salary(), paid, typed], undefined, '2026-10').expenses.filter((x) => x.id.startsWith('salary-1:')).map((x) => x.id);
    expect(ids).toContain('salary-1:2026-10');
  });
});

/**
 * E11-S04 known limits, V1 (owner E11-q-salary-edge-cases-v1 ก, 2026-12-02T12:14:05.755Z: keep as is, note them,
 * fix after V1). These lock today's behaviour so that a later change to it is deliberate, not by accident.
 */
describe('E11-S04 known limits (V1)', () => {
  const RED: Payer = { id: 'p-red', name: 'แดง' };

  it('known limit V1: a typed salary that is only planned still skips the rule month, so that month has no committed salary', () => {
    const s = salary();
    const typed = expense('typed-plan', { categoryId: 'cat-salary', stage: 'planned', date: '2026-10-15', amountSatang: 1_500_000, worker: SOMWANG });
    const st = projectFinance([s, typed], undefined, '2026-10');
    expect(st.expenses.find((x) => x.id === 'salary-1:2026-10')).toBeUndefined();
    expect(st.expenses.find((x) => x.id === 'typed-plan')?.stage).toBe('planned');
    // The months around it are still made by the rule.
    expect(st.expenses.filter((x) => x.id.startsWith('salary-1:')).map((x) => x.id)).toEqual(['salary-1:2026-09', 'salary-1:2026-11']);
  });

  it('known limit V1: aid → salary on one device and a new worker on another keep the worker, so the manager\'s month counts twice', () => {
    const s = salary();
    const created = expense('aid-1', { categoryId: 'cat-worker-aid', stage: 'actual', date: '2026-10-05', amountSatang: 1_500_000, worker: NAT });
    const toSalary = ev('aid-1', { t: 'expense_changed', patch: { categoryId: 'cat-salary' } }, created.id, 'dev-a');
    const newWorker = ev('aid-1', { t: 'expense_changed', patch: { worker: RED } }, created.id, 'dev-b');
    const st = projectFinance([s, created, toSalary, newWorker], undefined, '2026-10');
    const typed = st.expenses.find((x) => x.id === 'aid-1');
    expect(typed).toMatchObject({ categoryId: 'cat-salary', worker: RED });
    expect(typed?.conflicts).toEqual([]);
    // Typed for แดง, not the manager: the rule still makes the manager's October — two salary expenses that month.
    expect(st.expenses.find((x) => x.id === 'salary-1:2026-10')?.stage).toBe('committed');
  });

  it('known limit V1: two devices paying the same month at different amounts end on the later head, with no conflict shown', () => {
    const s = salary();
    const a = ev('salary-1:2026-09', { t: 'salary_paid', month: '2026-09', amountSatang: 1_500_000, date: '2026-09-28' }, null, 'dev-a');
    const b = ev('salary-1:2026-09', { t: 'salary_paid', month: '2026-09', amountSatang: 1_600_000, date: '2026-09-29' }, null, 'dev-b');
    expect(a.id < b.id).toBe(true);
    for (const order of [[s, a, b], [s, b, a]]) {
      const month = projectFinance(order, undefined, '2026-09').expenses.find((x) => x.id === 'salary-1:2026-09');
      expect(month).toMatchObject({ stage: 'actual', amountSatang: 1_600_000, date: '2026-09-29' });
      expect(month?.conflicts).toEqual([]);
    }
  });
});

describe('review fixes', () => {
  it('#1 an invalid start month never hangs; the rule is ignored', () => {
    const bad = ev('salary-9', { t: 'salary_set', rule: { recipient: SOMWANG, payer: OWNER, amountSatang: 100, startMonth: '2025-13', dueDay: 1 } });
    expect(projectFinance([bad], undefined, '2027-01').expenses).toEqual([]);
    expect(isMonth('2025-13')).toBe(false);
    expect(isMonth('2025-12')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-02-28')).toBe(true);
  });

  it('#2 rubber income is dated by the local calendar day', () => {
    const ts = new Date(2026, 9, 1, 0, 30).getTime(); // 1 Oct 00:30 local
    expect(rubberIncome([{ saleId: 's', startedTs: ts, status: 'closed', ownerSatang: 1, deleted: false }])[0].date).toBe('2026-10-01');
  });

  it('E04-S19 review S1: a sale entered later counts on its picked sale day', () => {
    const ts = new Date(2026, 10, 1, 9, 0).getTime(); // entered 1 Nov
    expect(rubberIncome([{ saleId: 's', startedTs: ts, day: '2026-10-31', status: 'closed', ownerSatang: 1, deleted: false }])[0].date).toBe('2026-10-31');
    expect(rubberUnknownDates([{ startedTs: ts, day: '2026-10-31', status: 'closed', ownerSatang: null, deleted: false }])).toEqual(['2026-10-31']);
  });

  it('#3 rent received against a lease replaces that month’s expected rent', () => {
    const lease = ev('lease-9', { t: 'lease_added', fields: { farmName: 'A', tenant: 'T', rentSatang: 100_000_000, period: 'year', start: '2026-01-15', end: null, sharePct: 0, note: '' } });
    const got = ev('inc-9', { t: 'income_recorded', fields: { amountSatang: 100_000_000, date: '2026-01-20', stage: 'actual', leaseId: 'lease-9', note: '', tag: null } });
    const rows = cashflow({ state: projectFinance([lease, got]), plan: projectPlan([lease, got]), rubber: [], fromMonth: '2026-01', toMonth: '2026-01' });
    expect(rows[0]).toMatchObject({ inActual: 100_000_000, inPlanned: 0, netAll: 100_000_000 });
  });

  it('#4 salary months reach as far as asked (the cashflow horizon)', () => {
    const st = projectFinance([salary()], undefined, '2026-12');
    expect(st.expenses.map((x) => x.id).at(-1)).toBe('salary-1:2027-01');
  });

  it('#5 an expense moved out of worker aid no longer counts for the worker', () => {
    const a = expense('a9', { categoryId: 'cat-worker-aid', worker: NAT, aidKind: 'food', amountSatang: 100, date: '2026-09-05' });
    const moved = ev('a9', { t: 'expense_changed', patch: { categoryId: 'cat-other', worker: null, aidKind: null } }, a.id);
    expect(aidByWorker(projectFinance([a, moved]), '2026-01-01', '2026-12-31')).toEqual([]);
    const stillTagged = ev('a9', { t: 'expense_changed', patch: { categoryId: 'cat-other' } }, a.id);
    expect(aidByWorker(projectFinance([a, stillTagged]), '2026-01-01', '2026-12-31')).toEqual([]);
  });

  it('#6 unknown start or unknown share flags months; closed sales without an amount flag theirs', () => {
    const noStart = ev('lease-a', { t: 'lease_added', fields: { farmName: 'A', tenant: '', rentSatang: 1, period: 'year', start: null, end: null, sharePct: 0, note: '' } });
    expect(leaseIncome(projectPlan([noStart]).leases, '2026-01', '2026-02').incompleteMonths).toEqual(['2026-01', '2026-02']);
    const noShare = ev('lease-b', { t: 'lease_added', fields: { farmName: 'B', tenant: '', rentSatang: 1, period: 'year', start: '2026-02-01', end: null, sharePct: null, note: '' } });
    expect(leaseIncome(projectPlan([noShare]).leases, '2026-01', '2026-02').incompleteMonths).toEqual(['2026-02']);
    const rows = cashflow({ state: projectFinance([]), plan: projectPlan([]), rubber: [], rubberUnknown: ['2026-03-05'], fromMonth: '2026-03', toMonth: '2026-03' });
    expect(rows[0].incomplete).toBe(true);
  });
});

describe('E11-S05 worker special payments', () => {
  it('per worker and per period; a non-farm payer is owed it back', () => {
    const a = expense('a1', { categoryId: 'cat-worker-aid', worker: NAT, aidKind: 'accident', amountSatang: 200000, date: '2026-09-05', payer: OWNER });
    const b = expense('a2', { categoryId: 'cat-worker-aid', worker: NAT, aidKind: 'food', amountSatang: 30000, date: '2026-10-05' });
    const st = projectFinance([a, b]);
    expect(aidByWorker(st, '2026-09-01', '2026-09-30')).toEqual([{ worker: NAT, totalSatang: 200000, ids: ['a1'] }]);
    expect(aidByWorker(st, '2026-09-01', '2026-10-31')[0].totalSatang).toBe(230000);
    expect(st.reimbursements.map((r) => r.expenseId)).toEqual(['a1']);
  });
});

describe('E11-S05 per-worker page (AID-2, AID-3, AID-4 · pC2)', () => {
  const RED: Payer = { id: 'p-red', name: 'แดง' };

  it('AID-4: the three periods are this month, this year and everything', () => {
    expect(aidRange('month', '2026-02-14')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(aidRange('month', '2028-02-03')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(aidRange('month', '2026-12-31')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(aidRange('year', '2026-09-05')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    const all = aidRange('all', '2026-09-05');
    expect(all.from <= '1900-01-01' && all.to >= '9999-12-31').toBe(true);
  });

  it('AID-4: per worker in the period, one row each, biggest first', () => {
    const st = projectFinance([
      expense('r1', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'accident', amountSatang: 200000, date: '2026-03-02' }),
      expense('r2', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: 150000, date: '2026-09-10' }),
      expense('n1', { categoryId: 'cat-worker-aid', worker: NAT, aidKind: 'general', amountSatang: 100000, date: '2026-09-20' }),
      expense('old', { categoryId: 'cat-worker-aid', worker: NAT, aidKind: 'general', amountSatang: 50000, date: '2025-12-31' }),
    ]);
    const year = aidRange('year', '2026-09-25');
    expect(aidByWorker(st, year.from, year.to).map((r) => [r.worker.name, r.totalSatang, r.ids.length])).toEqual([
      ['แดง', 350000, 2],
      ['นัด', 100000, 1],
    ]);
    const month = aidRange('month', '2026-09-25');
    expect(aidByWorker(st, month.from, month.to).map((r) => r.totalSatang)).toEqual([150000, 100000]);
    const all = aidRange('all', '2026-09-25');
    expect(aidByWorker(st, all.from, all.to).find((r) => r.worker.id === NAT.id)?.totalSatang).toBe(150000);
  });

  it("AID-4: tapping a worker lists that worker's aid in the period, newest first", () => {
    const st = projectFinance([
      expense('r1', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'accident', amountSatang: 200000, date: '2026-03-02' }),
      expense('r2', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: 150000, date: '2026-09-10' }),
      expense('n1', { categoryId: 'cat-worker-aid', worker: NAT, aidKind: 'general', amountSatang: 100000, date: '2026-09-20' }),
      expense('x', { categoryId: 'cat-other', amountSatang: 999, date: '2026-09-11' }),
    ]);
    expect(aidOfWorker(st, RED.id, '2026-01-01', '2026-12-31').map((x) => x.id)).toEqual(['r2', 'r1']);
    expect(aidOfWorker(st, RED.id, '2026-09-01', '2026-09-30').map((x) => x.id)).toEqual(['r2']);
    expect(aidOfWorker(st, 'nobody', '2026-01-01', '2026-12-31')).toEqual([]);
  });

  it('AID-4: only aid already given counts; planned or committed aid is not in the rows or Σ (review B1, SYNC-12)', () => {
    const st = projectFinance([
      expense('r1', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'accident', amountSatang: 200000, date: '2026-09-02' }),
      expense('r-plan', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: 16000, date: '2026-09-20', stage: 'planned' }),
      expense('r-unk', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: null, date: '2026-09-21', stage: 'planned' }),
      expense('n-com', { categoryId: 'cat-worker-aid', worker: NAT, aidKind: 'general', amountSatang: 50000, date: '2026-09-22', stage: 'committed' }),
    ]);
    expect(aidByWorker(st, '2026-01-01', '2026-12-31')).toEqual([{ worker: RED, totalSatang: 200000, ids: ['r1'] }]);
    expect(aidOfWorker(st, RED.id, '2026-01-01', '2026-12-31').map((x) => x.id)).toEqual(['r1']);
    expect(aidOfWorker(st, NAT.id, '2026-01-01', '2026-12-31')).toEqual([]);
  });

  it("AID-4: a worker's items leave out deleted rows, rows moved to another worker or category, and rows after the period (review N2)", () => {
    const a = expense('a', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'accident', amountSatang: 1000, date: '2026-09-02' });
    const gone = expense('gone', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: 2000, date: '2026-09-03' });
    const moved = expense('moved', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: 3000, date: '2026-09-04' });
    const recat = expense('recat', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: 4000, date: '2026-09-05' });
    const late = expense('late', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: 5000, date: '2026-10-01' });
    const st = projectFinance([
      a, gone, moved, recat, late,
      ev('gone', { t: 'expense_changed', patch: { deleted: true } }, gone.id),
      ev('moved', { t: 'expense_changed', patch: { worker: NAT } }, moved.id),
      ev('recat', { t: 'expense_changed', patch: { categoryId: 'cat-other', worker: null, aidKind: null } }, recat.id),
    ]);
    expect(aidOfWorker(st, RED.id, '2026-09-01', '2026-09-30').map((x) => x.id)).toEqual(['a']);
    expect(aidOfWorker(st, NAT.id, '2026-09-01', '2026-09-30').map((x) => x.id)).toEqual(['moved']);
  });

  it("AID-4: a row moved out of the category keeps its worker but leaves that worker's items (review round 2, N2)", () => {
    const keep = expense('keep', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: 1000, date: '2026-09-02' });
    const st = projectFinance([keep, ev('keep', { t: 'expense_changed', patch: { categoryId: 'cat-other' } }, keep.id)]);
    expect(aidOfWorker(st, RED.id, '2026-09-01', '2026-09-30')).toEqual([]);
    expect(aidByWorker(st, '2026-09-01', '2026-09-30')).toEqual([]);
  });

  it('AID-2: worker aid never becomes a debt the sale settles, and has no share', () => {
    const before = projectDebts([]);
    const events = [expense('r1', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'accident', amountSatang: 200000, date: '2026-09-02' })];
    expect(projectDebts(events).get(RED.id)).toEqual(before.get(RED.id));
    expect(projectFinance(events).expenses[0].share ?? null).toBeNull();
  });

  it('AID-3: paid first by a person, the farm owes that person back (FIN-4)', () => {
    const st = projectFinance([
      expense('r1', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'accident', amountSatang: 200000, date: '2026-09-02', payer: SOMWANG }),
    ]);
    expect(owedByPerson(st).map((o) => [o.payer.id, o.remainingSatang])).toEqual([[SOMWANG.id, 200000]]);
    const farmPaid = projectFinance([expense('r2', { categoryId: 'cat-worker-aid', worker: RED, aidKind: 'food', amountSatang: 5000, date: '2026-09-02' })]);
    expect(owedByPerson(farmPaid)).toEqual([]);
  });
});

describe('E11-S06 trips', () => {
  const trip = (split: { farmId: string; satang: number }[] | null) => ({
    from: 'บ้าน',
    to: 'สวน',
    purposes: ['ตรวจสวน', 'ซื้อปุ๋ย'],
    farms: [
      { id: 'f1', name: 'สวน 1' },
      { id: 'f2', name: 'สวน 2' },
    ],
    lines: [
      { kind: 'fuel' as const, satang: 80000 },
      { kind: 'toll' as const, satang: 12000 },
    ],
    split,
  });

  it('the amount is the sum of its lines; unsplit is fine; a split must add up', () => {
    expect(checkTrip(trip(null), 92000)).toEqual([]);
    expect(checkTrip(trip(null), 90000)).toEqual(['lines-total']);
    expect(checkTrip(trip([{ farmId: 'f1', satang: 46000 }, { farmId: 'f2', satang: 46000 }]), 92000)).toEqual([]);
    expect(checkTrip(trip([{ farmId: 'f1', satang: 46000 }]), 92000)).toEqual(['split-total']);
  });
});

describe('E11-S07 income and leases', () => {
  it('rubber income is the owner share of closed sales, linked to the sale', () => {
    const rows = [
      { saleId: 's1', startedTs: Date.UTC(2026, 9, 3), status: 'closed' as const, ownerSatang: 14936725, deleted: false },
      { saleId: 's2', startedTs: Date.UTC(2026, 9, 5), status: 'open' as const, ownerSatang: 100, deleted: false },
      { saleId: 's3', startedTs: Date.UTC(2026, 9, 6), status: 'closed' as const, ownerSatang: 100, deleted: true },
    ];
    expect(rubberIncome(rows)).toEqual([{ saleId: 's1', date: '2026-10-03', satang: 14936725 }]);
  });

  it('a yearly lease expects its rent each year from the start; unknown rent is flagged, never zero', () => {
    const known = ev('lease-1', {
      t: 'lease_added',
      fields: { farmName: 'สวน A', tenant: 'ผู้เช่า', rentSatang: 100_000_000, period: 'year', start: '2026-01-15', end: null, sharePct: null, note: '' },
    });
    const unknown = ev('lease-2', {
      t: 'lease_added',
      fields: { farmName: 'สวน B', tenant: '', rentSatang: null, period: null, start: '2029-01-01', end: null, sharePct: null, note: 'คาดว่าเริ่ม 2029' },
    });
    const plan = projectPlan([known, unknown]);
    expect(plan.leases.map((l) => l.id)).toEqual(['lease-1', 'lease-2']);
    const inc = leaseIncome(plan.leases, '2026-01', '2027-12');
    expect(inc.expected.map((e) => [e.month, e.satang])).toEqual([
      ['2026-01', 100_000_000],
      ['2027-01', 100_000_000],
    ]);
    expect(leaseIncome(plan.leases, '2029-01', '2029-03').incompleteMonths).toEqual(['2029-01', '2029-02', '2029-03']);
  });

  it('received income is separate from expected, tagged for its intended use', () => {
    const r = ev('inc-1', { t: 'income_recorded', fields: { amountSatang: 100_000_000, date: '2026-01-20', stage: 'actual', leaseId: 'lease-1', note: '', tag: 'reserve' } });
    const plan = projectPlan([r]);
    expect(plan.incomes[0]).toMatchObject({ stage: 'actual', tag: 'reserve', leaseId: 'lease-1' });
  });
});

describe('E11-S08 cashflow and reserve', () => {
  it('monthly in/out/net by stage, every figure traceable, incomplete months flagged', () => {
    const events = [
      expense('x1', { amountSatang: 64000, date: '2026-09-28' }),
      expense('x2', { amountSatang: 1_500_000, date: '2026-10-31', stage: 'committed' }),
      expense('x3', { amountSatang: null, date: '2026-11-15', stage: 'planned' }),
      ev('inc-1', { t: 'income_recorded', fields: { amountSatang: 500000, date: '2026-09-10', stage: 'actual', leaseId: null, note: '', tag: null } }),
    ];
    const st = projectFinance(events);
    const plan = projectPlan(events);
    const rows = cashflow({
      state: st,
      plan,
      rubber: [{ saleId: 's1', date: '2026-10-03', satang: 14936725 }],
      fromMonth: '2026-09',
      toMonth: '2026-11',
    });
    expect(rows.map((r) => [r.month, r.inActual, r.outActual, r.outCommitted, r.outPlanned, r.netActual, r.incomplete])).toEqual([
      ['2026-09', 500000, 64000, 0, 0, 436000, false],
      ['2026-10', 14936725, 0, 1_500_000, 0, 14936725, false],
      ['2026-11', 0, 0, 0, 0, 0, true],
    ]);
    expect([...rows[0].sources].sort()).toEqual(['inc-1', 'x1']);
    expect([...rows[1].sources].sort()).toEqual(['s1', 'x2']);
  });

  it('the reserve is the owner’s figure with its assumption and source', () => {
    const r1 = ev('reserve', { t: 'reserve_set', amountSatang: 50_000_000, assumption: '6 เดือนของค่าใช้จ่าย', source: 'บัญชีออม' });
    const r2 = ev('reserve', { t: 'reserve_set', amountSatang: 60_000_000, assumption: 'ปรับ', source: 'บัญชีออม' }, r1.id);
    expect(projectPlan([r1, r2]).reserve).toMatchObject({ amountSatang: 60_000_000, assumption: 'ปรับ', source: 'บัญชีออม' });
    expect(projectPlan([]).reserve).toBeNull();
  });
});
