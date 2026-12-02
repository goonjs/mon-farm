/**
 * E11-S04 SAL-2 / SAL-4 · the manager-salary month sheet (mockup
 * `docs/ux/mockups/m3-e03-e11-spec.html` pB3).
 *
 * A salary month is made from the rule (`salaryEvents` in ledger.ts), so the
 * expense form cannot change it. Tapping its row opens this sheet instead:
 * - not paid yet: the amount, the due day, the paid date (today by default)
 *   and "จ่ายแล้ว ฿ X", which writes `salary_paid` for that month;
 * - paid: the day it was paid and an underlined "ยกเลิกจ่ายแล้ว", which writes
 *   `salary_unpaid` on top of the paid mark.
 * Two devices marking the same month write to the same target, so it counts once.
 *
 * SAL-4 (owner E11-q-salary-change-from ก): an unpaid month also offers an underlined
 * "เปลี่ยนเงินเดือนตั้งแต่เดือนนี้". It turns the sheet into an edit view (lead 10's pick:
 * pB3 draws only the link) and writes `salary_amount_set` from that month on the
 * rule; months already paid keep the amount paid.
 */

import { useState } from 'react';
import { View } from 'react-native';

import { headsOf } from '../../core/finance/ledger';
import { formatDate, formatMonth, formatSatang, todayIso } from '../../core/finance/money';
import type { Expense } from '../../core/finance/ledger';
import type { FinanceEvent, FinancePayload } from '../../core/finance/types';
import { useI18n, useT } from '../../i18n';
import { useTheme } from '../../theme';
import { AppText, BottomSheet, Check, CTA, MoneyField, TextLink } from '../../ui';
import { DateField } from '../../ui/date-field';

const SALARY_MONTH = /^salary-.+:(\d{4}-\d{2})$/;

/** "salary-<rule>:2026-12" → "2026-12"; any other expense → null. */
export function salaryMonthOf(id: string): string | null {
  return SALARY_MONTH.exec(id)?.[1] ?? null;
}

function Kv({ label, value, testID }: { label: string; value: string; testID: string }) {
  const t = useTheme();
  return (
    <View testID={testID} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm }}>
      <AppText style={{ flex: 1, minWidth: 120, color: t.color.inkSoft }}>{label}</AppText>
      <AppText style={{ fontWeight: t.font.weight.bold, fontVariant: ['tabular-nums'] }}>{value}</AppText>
    </View>
  );
}

export function SalaryPaySheet({
  expense,
  events,
  write,
  onClose,
}: {
  expense: Expense;
  events: readonly FinanceEvent[];
  write: (targetId: string, base: string | null, payload: FinancePayload) => Promise<unknown>;
  onClose: () => void;
}) {
  const t = useTheme();
  const msg = useT();
  const { era } = useI18n();
  const [paidOn, setPaidOn] = useState(todayIso());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const month = salaryMonthOf(expense.id) ?? expense.date.slice(0, 7);
  // The rule the month is made from: "salary-<rule>:YYYY-MM" → "salary-<rule>".
  const ruleId = expense.id.slice(0, expense.id.lastIndexOf(':'));
  const [editing, setEditing] = useState(false);
  const [newSatang, setNewSatang] = useState<number | null>(expense.amountSatang);
  const paid = expense.stage === 'actual';
  const amount = expense.amountSatang ?? 0;
  // The mark this one replaces: the latest paid/unpaid of this month, if any.
  const base = headsOf(events.filter((e) => e.payload.t === 'salary_paid' || e.payload.t === 'salary_unpaid'), expense.id).at(-1) ?? null;

  const send = async (payload: FinancePayload, target = expense.id, on = base) => {
    setBusy(true);
    setFailed(false);
    try {
      await write(target, on, payload);
      onClose();
    } catch (err) {
      console.error('Salary month could not be stored.', err);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const sameAmount = newSatang === null || newSatang <= 0 || newSatang === amount;
  const changeAmount = () => {
    if (sameAmount || newSatang === null) return;
    const ruleEvents = events.filter((e) => e.targetId === ruleId);
    void send({ t: 'salary_amount_set', fromMonth: month, amountSatang: newSatang }, ruleId, headsOf(ruleEvents, ruleId).at(-1) ?? null);
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={msg('sal.pay.title', { month: formatMonth(month, era), name: expense.item })}
      testID="salary-pay-sheet"
      closeLabel={msg('v2m.exact.close')}
      footer={
        paid ? null : editing ? (
          <CTA testID="salary-change-save" icon={(c) => <Check color={c} />} disabled={busy || sameAmount} onPress={changeAmount}>
            {msg('sal.change.save')}
          </CTA>
        ) : (
          <CTA testID="salary-pay" icon={(c) => <Check color={c} />} disabled={busy} onPress={() => void send({ t: 'salary_paid', month, amountSatang: amount, date: paidOn })}>
            {msg('sal.pay.cta', { amount: formatSatang(amount) })}
          </CTA>
        )
      }
    >
      {editing ? (
        <View style={{ gap: t.space.sm }}>
          <MoneyField testID="salary-change-amount" label={msg('sal.change.from', { month: formatMonth(month, era) })} unit={msg('v2m.baht')} satang={newSatang} onChange={setNewSatang} />
          <AppText variant="caption">{msg('sal.change.note')}</AppText>
          <TextLink testID="salary-change-cancel" disabled={busy} onPress={() => setEditing(false)}>
            {msg('sal.change.cancel')}
          </TextLink>
          {failed ? <AppText testID="salary-pay-failed" variant="bodySm" style={{ color: t.color.reject }}>{msg('sal.pay.failed')}</AppText> : null}
        </View>
      ) : (
        <View style={{ gap: t.space.sm }}>
          <Kv testID="salary-pay-amount" label={msg('sal.pay.amount')} value={`฿ ${formatSatang(amount)}`} />
          {paid ? (
            <Kv testID="salary-pay-paid-on" label={msg('sal.pay.paidOn')} value={formatDate(expense.date, era)} />
          ) : (
            <>
              <Kv testID="salary-pay-due" label={msg('sal.pay.due')} value={formatDate(expense.date, era)} />
              <DateField testID="salary-paid-date" label={msg('sal.pay.date')} value={paidOn} onChange={setPaidOn} max={todayIso()} />
            </>
          )}
          {paid ? (
            <TextLink testID="salary-unpay" tone="reject" disabled={busy} onPress={() => void send({ t: 'salary_unpaid', month })}>
              {msg('sal.pay.undo')}
            </TextLink>
          ) : (
            <TextLink testID="salary-change" disabled={busy} onPress={() => setEditing(true)}>
              {msg('sal.change.link')}
            </TextLink>
          )}
          {failed ? <AppText testID="salary-pay-failed" variant="bodySm" style={{ color: t.color.reject }}>{msg('sal.pay.failed')}</AppText> : null}
        </View>
      )}
    </BottomSheet>
  );
}
