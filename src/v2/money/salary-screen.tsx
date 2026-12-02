/**
 * เงินเดือนผู้จัดการ · ตั้งครั้งเดียว (E11-S04 SAL-1, mockup m3-e03-e11-spec pB1).
 *
 * จ่ายให้ใคร (managers only, a page: rule 12), เดือนละ (the app's number pad,
 * 15,000), จ่ายทุกวันที่ (วันที่ 1 / 15 / สิ้นเดือน, the label on its own line:
 * rule 13), เริ่มเดือน (a sheet of month tiles, this month), ใครจ่าย (เงินสวน,
 * owner answer E11-q-salary-payer) → one `salary_set`. The months themselves
 * are made from the rule (`salaryEvents`), never stored. สิ้นเดือน is saved as
 * dueDay 28 + dueEom so a phone on older code still dates it on a real day (PR 308).
 * The way in (lead 10): the เงินเดือนผู้จัดการ category on a new expense while no rule exists.
 */

import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { salaryMonthsTaken } from '../../core/finance/ledger';
import { formatMonth, todayIso } from '../../core/finance/money';
import { FARM_FUNDS, type Payer, type SalaryRule } from '../../core/finance/types';
import { useFinance } from '../../finance/use-finance';
import { useInFlight } from '../../finance/use-in-flight';
import { useI18n, useT } from '../../i18n';
import type { MessageId } from '../../i18n/messages';
import { newId } from '../../lib/id';
import { useSyncStatus } from '../../sync/use-sync-status';
import { useTheme } from '../../theme';
import { AppText, BottomSheet, Card, Check, ChevronRight, ChoiceTile, ChoiceTiles, CTA, FarmMateArt, type FarmMateArtId, MoneyField, PinnedActions, ScreenHeader, TextLink, TileGrid } from '../../ui';
import { FieldLabel } from '../../ui/form';
import { useMaster } from '../farm/pieces';
import { PayerPage } from './payer-page';
import { PayerPicker } from './pieces';

type Day = '1' | '15' | 'eom';
const DAYS: readonly Day[] = ['1', '15', 'eom'];
const DEFAULT_SATANG = 1_500_000;
const LIST = '/v2/expenses' as Href;
const ROW_ART = 28;
const SALARY = 'cat-salary';

/** "2026-12" → the month before / after. */
function shift(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + by;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

export function SalaryScreen() {
  const t = useTheme();
  const msg = useT();
  const { era } = useI18n();
  const sync = useSyncStatus();
  const fin = useFinance();
  const master = useMaster().state;
  const inFlight = useInFlight();
  const thisMonth = todayIso().slice(0, 7);

  const [picked, setPicked] = useState<Payer | null>(null);
  const [satang, setSatang] = useState<number | null>(DEFAULT_SATANG);
  const [day, setDay] = useState<Day>('1');
  const [startMonth, setStartMonth] = useState(thisMonth);
  const [payer, setPayer] = useState<Payer>({ id: FARM_FUNDS, name: msg('fin.payer.farm') });
  const [page, setPage] = useState<'none' | 'recipient' | 'payer'>('none');
  const [monthSheet, setMonthSheet] = useState(false);

  const managers = useMemo(() => (master?.people ?? []).filter((p) => !p.deleted && p.roles.includes('manager')), [master]);
  // The only manager is the one paid; with several, nobody is guessed.
  const recipient: Payer | null = picked ?? (managers.length === 1 ? { id: managers[0].id, name: managers[0].name } : null);

  // Next month, this month, then eleven back: fixed and short, so a sheet (rule 12).
  const months = useMemo(() => Array.from({ length: 13 }, (_, i) => shift(thisMonth, 1 - i)), [thisMonth]);
  const longMonth = (month: string) => {
    const [y, m] = month.split('-').map(Number);
    return `${msg(`datepick.monthName${m}` as MessageId)} ${era === 'be' ? y + 543 : y}`;
  };

  // Owner E11-q-salary-past-months: months already entered for this person are skipped, and the page says which.
  // The wording (one month, or a count with the first and last) is lead 10's pick.
  const skipped = recipient && fin.events ? salaryMonthsTaken(fin.events, recipient.id).filter((m) => m >= startMonth) : [];
  const skipText = (() => {
    if (!skipped.length) return null;
    if (skipped.length === 1) return msg('salary.skipOne', { month: formatMonth(skipped[0], era) });
    const first = skipped[0];
    const last = skipped[skipped.length - 1];
    const sameYear = first.slice(0, 4) === last.slice(0, 4);
    const from = sameYear ? formatMonth(first, era).split(' ')[0] : formatMonth(first, era);
    return msg('salary.skipMany', { n: skipped.length, from, to: formatMonth(last, era) });
  })();

  const ready = fin.state !== null && fin.deviceId !== null;
  const canSave = ready && recipient !== null && satang !== null && satang > 0;

  const save = async () => {
    if (!canSave || !recipient || satang === null) return;
    const rule: SalaryRule = {
      recipient,
      payer,
      amountSatang: satang,
      startMonth,
      ...(day === 'eom' ? { dueDay: 28, dueEom: true as const } : { dueDay: Number(day) }),
    };
    await fin.write(newId('salary-'), null, { t: 'salary_set', rule });
    router.replace(LIST);
  };

  if (page !== 'none') {
    const forRecipient = page === 'recipient';
    return (
      <PayerPage
        testID={forRecipient ? 'salary-recipient' : 'salary-payer'}
        title={msg(forRecipient ? 'salary.recipient' : 'salary.payer')}
        onBack={() => setPage('none')}
        picker={
          forRecipient ? (
            <PayerPicker
              testID="salary-recipient"
              onlyRoles={['manager']}
              role="manager"
              value={recipient}
              onChange={setPicked}
            />
          ) : (
            <PayerPicker testID="salary-payer" value={payer} onChange={(p) => p && setPayer(p)} />
          )
        }
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.color.surface }}>
      <ScreenHeader title={msg('salary.title')} subtitle={msg('salary.sub')} back={{ label: msg('v2.back'), href: LIST, testID: 'salary-back' }} sync={sync} />
      <ScrollView contentContainerStyle={{ padding: t.layout.screenPaddingX, gap: t.space.md, paddingBottom: t.space.lg }}>
        <Card style={{ gap: 0, paddingVertical: t.space.xs }}>
          <Row
            testID="salary-recipient-row"
            art="people.manager"
            label={msg('salary.recipient')}
            value={recipient?.name ?? msg('salary.recipientNone')}
            sub={recipient ? msg('salary.managerRole') : undefined}
            onPress={() => setPage('recipient')}
          />
        </Card>

        <MoneyField testID="salary-amount" label={msg('salary.amount')} unit={msg('v2m.baht')} satang={satang} onChange={setSatang} />

        <View style={{ gap: t.space.sm }}>
          <FieldLabel>{msg('salary.day')}</FieldLabel>
          <ChoiceTiles testID="salary-day" columns={3} value={day} onChange={setDay} options={DAYS.map((d) => ({ value: d, label: msg(`salary.day.${d}` as MessageId) }))} />
        </View>

        <Card style={{ gap: 0, paddingVertical: t.space.xs }}>
          <Row testID="salary-month-row" art="farmwork.calendar" label={msg('salary.start')} value={longMonth(startMonth)} onPress={() => setMonthSheet(true)} />
          <Row testID="salary-payer-row" art="finance.expense" label={msg('salary.payer')} value={payer.name} onPress={() => setPage('payer')} divided />
        </Card>
        {skipText ? (
          <AppText testID="salary-skip" variant="caption" style={{ color: t.color.warn }}>
            {skipText}
          </AppText>
        ) : null}
        {/* Lead 10 (review of PR 310): a salary can still be typed once as a plain expense. */}
        <TextLink testID="salary-once" onPress={() => router.replace({ pathname: '/v2/expense/[id]', params: { id: 'new', category: SALARY } })}>
          {msg('salary.once')}
        </TextLink>
      </ScrollView>
      <PinnedActions testID="salary-actions">
        <CTA testID="salary-save" icon={(c) => <Check color={c} />} disabled={!canSave || inFlight.busy} onPress={() => void inFlight.run(save)}>
          {msg('fin.form.save')}
        </CTA>
      </PinnedActions>

      {monthSheet ? (
        <BottomSheet open onClose={() => setMonthSheet(false)} title={msg('salary.start')} testID="salary-month-sheet">
          {/* Tapping the month already picked closes the sheet too (onRepeat), as the category sheet does. */}
          <TileGrid columns={3} testID="salary-month">
            {months.map((m) => (
              <ChoiceTile
                key={m}
                kind="fill"
                testID={`salary-month-${m}`}
                label={formatMonth(m, era)}
                selected={startMonth === m}
                onRepeat={() => setMonthSheet(false)}
                onPress={() => {
                  setStartMonth(m);
                  setMonthSheet(false);
                }}
              />
            ))}
          </TileGrid>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function Row({ testID, art, label, value, sub, onPress, divided }: { testID: string; art: FarmMateArtId; label: string; value: string; sub?: string; onPress: () => void; divided?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.target.comfortable, ...(divided ? { borderTopWidth: t.border.hair, borderTopColor: t.color.ruleFaint } : null) }}
    >
      <FarmMateArt id={art} size={ROW_ART} />
      <View style={{ flex: 1 }}>
        <AppText variant="caption">{label}</AppText>
        <AppText style={{ fontWeight: t.font.weight.bold }}>{value}</AppText>
        {sub ? <AppText variant="caption">{sub}</AppText> : null}
      </View>
      <ChevronRight color={t.color.inkFaint} />
    </Pressable>
  );
}
