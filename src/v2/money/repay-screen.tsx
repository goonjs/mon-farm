/**
 * บันทึกการคืน — v1.1.0 farm mockup screen 21 (E11-S03 · D-59, D-67),
 * rebuilt on src/ui (D-82).
 *
 * Who repays whom: farm funds → the person owed by default, both
 * changeable. One amount covers several debts of the same person, oldest
 * first, or split by hand. More than is owed is refused before saving.
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { allocateOldestFirst, type Reimbursement } from '../../core/finance/ledger';
import { formatDate, formatSatang, parseBahtToSatang, satangToInput, todayIso } from '../../core/finance/money';
import { FARM_FUNDS, type Allocation, type Payer } from '../../core/finance/types';
import { useFinance } from '../../finance/use-finance';
import { useInFlight } from '../../finance/use-in-flight';
import { useI18n, useT } from '../../i18n';
import { newId } from '../../lib/id';
import { useSyncStatus } from '../../sync/use-sync-status';
import { useTheme } from '../../theme';
import { AppText, BottomSheet, CalendarIcon, Card, CardLabel, cardStyle, Check, ChevronRight, DateField, FactRow, MoneyField, ReceiptIcon, SaveBar, ScreenHeader, TextField } from '../../ui';
import { HalfDot } from './expenses-screen';
import { Day, PayerPicker, SectionLabel } from './pieces';

export function RepayScreen() {
  const { payerId, ids } = useLocalSearchParams<{ payerId: string; ids?: string }>();
  const t = useTheme();
  const msg = useT();
  const sync = useSyncStatus();
  const fin = useFinance();

  const debts = useMemo(() => {
    const only = ids ? new Set(ids.split(',')) : null;
    return (fin.state?.reimbursements ?? []).filter((r) => r.to.id === payerId && r.remainingSatang > 0 && (!only || only.has(r.expenseId)));
  }, [fin.state, payerId, ids]);

  const header = () => (
    <ScreenHeader title={msg('fin.repay.title')} back={{ label: msg('v2.back'), onPress: leave, testID: 'repay-back' }} sync={sync} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.color.surface }}>
      {fin.state === null ? (
        <>
          {header()}
          <AppText variant="bodySm" style={{ padding: t.space.lg }}>{msg('counter.loading')}</AppText>
        </>
      ) : debts.length === 0 ? (
        <>
          {header()}
          <AppText testID="repay-nothing" style={{ padding: t.space.lg }}>{msg('fin.repay.nothing')}</AppText>
        </>
      ) : (
        <Form
          debts={debts}
          fin={fin}
          header={header}
          categoryOf={(id) => {
            const x = fin.state?.expenses.find((e) => e.id === id);
            return fin.state?.categories.find((c) => c.id === x?.categoryId)?.name ?? '';
          }}
        />
      )}
    </View>
  );
}

function Form({ debts, fin, categoryOf, header }: { debts: readonly Reimbursement[]; fin: ReturnType<typeof useFinance>; categoryOf: (expenseId: string) => string; header: () => ReactNode }) {
  const t = useTheme();
  const msg = useT();
  const { era } = useI18n();
  const max = debts.reduce((s, d) => s + d.remainingSatang, 0);
  const payee = debts[0].to;

  const [from, setFrom] = useState<Payer | null>({ id: FARM_FUNDS, name: msg('fin.payer.farm') });
  const [to, setTo] = useState<Payer | null>(payee);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [amount, setAmount] = useState(satangToInput(max));
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [manual, setManual] = useState<Record<string, string> | null>(null);
  const [failed, setFailed] = useState(false);
  const inFlight = useInFlight();

  const auto = allocateOldestFirst(debts, parseBahtToSatang(amount) ?? 0);
  const manualAllocs: Allocation[] | null = manual ? debts.map((d) => ({ expenseId: d.expenseId, satang: parseBahtToSatang(manual[d.expenseId] ?? '') ?? -1 })) : null;
  const manualBad = manualAllocs?.some((a, i) => a.satang < 0 || a.satang > debts[i].remainingSatang) ?? false;
  const allocations = manualAllocs ? manualAllocs.filter((a) => a.satang > 0) : auto.ok ? auto.allocations : [];
  const total = allocations.reduce((s, a) => s + a.satang, 0);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const canSave = !!from && !!to && validDate && total > 0 && (manual ? !manualBad : auto.ok);

  const save = async () => {
    if (!canSave || !from || !to) return;
    setFailed(false);
    try {
      await fin.write(newId('rp-'), null, { t: 'repayment_recorded', fields: { from, to, amountSatang: total, date, note: note.trim(), allocations, saleId: null } });
      leave();
    } catch (err) {
      console.error('Repayment could not be stored.', err);
      setFailed(true);
    }
  };

  return (
    <>
      {header()}
      <ScrollView contentContainerStyle={{ padding: t.layout.screenPaddingX, gap: t.space.lg, paddingBottom: t.space.xl }}>
        <View style={{ gap: t.space.sm }}>
          <SectionLabel>{msg('fin.repay.who')}</SectionLabel>
          <Party label={msg('fin.repay.from')} value={from} testID="repay-from" onPress={() => setPicking('from')} />
          <Party label={msg('fin.repay.to')} value={to} testID="repay-to" onPress={() => setPicking('to')} />
        </View>

        {!manual ? (
          <View style={{ gap: t.space.xs }}>
            <MoneyField
              testID="repay-amount"
              label={msg('fin.repay.amount').replace(' *', '')}
              required
              unit={msg('v2m.baht')}
              satang={moneyOf(amount)}
              // The old judge on the pad too: more than is owed cannot be committed (NP-5). Nor 0: the page
              // never saves it, so the pad says so at once (owner q2 = ก, 2026-11-08).
              minSatang={1}
              validate={(v) => {
                const plan = allocateOldestFirst(debts, v);
                return !plan.ok && plan.reason === 'over' ? msg('fin.repay.over', { max: formatSatang(plan.maxSatang) }) : undefined;
              }}
              onChange={(v) => setAmount(satangToInput(v))}
            />
            {!auto.ok && auto.reason === 'over' ? <AppText testID="repay-amount-error" variant="bodySm" style={{ color: t.color.reject }}>{msg('fin.repay.over', { max: formatSatang(auto.maxSatang) })}</AppText> : null}
          </View>
        ) : null}

        <DateField testID="repay-date" label={msg('fin.form.date').replace(' *', '')} required value={date} onChange={setDate} max={todayIso()} />

        <Card>
          <CardLabel>{manual ? msg('fin.repay.manual') : msg('fin.repay.oldestFirst')}</CardLabel>
          {debts.map((d, i) => {
            const take = allocations.find((a) => a.expenseId === d.expenseId)?.satang ?? 0;
            const left = d.remainingSatang - take;
            return (
              <View key={d.expenseId} testID={`repay-line-${d.expenseId}`} style={{ gap: 2, paddingTop: i ? t.space.sm : 0, borderTopWidth: i ? t.border.hair : 0, borderTopColor: t.color.ruleFaint }}>
                <View style={{ flexDirection: 'row' }}>
                  <AppText style={{ flex: 1, fontWeight: t.font.weight.bold }}>{categoryOf(d.expenseId)}</AppText>
                  <AppText style={{ fontWeight: t.font.weight.bold, fontVariant: ['tabular-nums'] }}>{formatSatang(take)}</AppText>
                </View>
                <FactRow icon={(c) => <CalendarIcon color={c} size={14} />}>
                  <Day iso={d.date} />
                </FactRow>
                <FactRow icon={(c) => <ReceiptIcon color={c} size={14} />}>{msg('v2m.remaining', { amount: formatSatang(d.remainingSatang) })}</FactRow>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.xs }}>
                  {take === d.remainingSatang ? <Check color={t.color.accept} /> : <HalfDot />}
                  <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodySm, color: take === d.remainingSatang ? t.color.accept : t.color.warn }}>
                    {msg(take === 0 ? 'fin.status.owed' : take === d.remainingSatang ? 'fin.status.repaid' : 'fin.status.partial')}
                  </Text>
                </View>
                {take > 0 && left > 0 ? <FactRow icon={(c) => <ReceiptIcon color={c} size={14} />}>{msg('v2m.left', { amount: formatSatang(left) })}</FactRow> : null}
                {manual ? (
                  <View style={{ gap: t.space.xs }}>
                    {/* A part of one item, so no Thai words (Q5); capped at what that item still owes (Q4). */}
                    <MoneyField
                      testID={`repay-manual-${d.expenseId}`}
                      label={`${categoryOf(d.expenseId)} ${formatDate(d.date, era)}`}
                      unit={msg('v2m.baht')}
                      words={false}
                      compact
                      satang={moneyOf(manual[d.expenseId] ?? '')}
                      validate={(v) => (v > d.remainingSatang ? msg('fin.repay.overItem') : undefined)}
                      onChange={(v) => setManual((m) => ({ ...(m ?? {}), [d.expenseId]: satangToInput(v) }))}
                    />
                    {(parseBahtToSatang(manual[d.expenseId] ?? '') ?? 0) > d.remainingSatang ? (
                      <AppText testID={`repay-manual-${d.expenseId}-error`} variant="bodySm" style={{ color: t.color.reject }}>{msg('fin.repay.overItem')}</AppText>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
          <Pressable
            testID="repay-mode"
            accessibilityRole="button"
            onPress={() =>
              setManual((m) => (m ? null : Object.fromEntries(debts.map((d) => [d.expenseId, satangToInput(allocations.find((a) => a.expenseId === d.expenseId)?.satang ?? 0)]))))
            }
            style={{ minHeight: t.target.min, justifyContent: 'center' }}
          >
            <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, fontWeight: t.font.weight.bold, color: t.color.action, textDecorationLine: 'underline' }}>
              {manual ? msg('fin.repay.auto') : msg('fin.repay.manual')}
            </Text>
          </Pressable>
        </Card>

        <TextField testID="repay-note" label={msg('fin.form.note')} multiline value={note} onChangeText={setNote} placeholder={msg('fin.form.notePlaceholder')} />
        {failed ? <AppText style={{ color: t.color.reject }}>{msg('fin.form.saveFailed')}</AppText> : null}
      </ScrollView>

      <BottomSheet testID="repay-pick" open={picking !== null} onClose={() => setPicking(null)} title={msg(picking === 'to' ? 'fin.repay.to' : 'fin.repay.from')}>
        <PayerPicker
          testID={picking === 'to' ? 'repay-to-pick' : 'repay-from-pick'}
          value={picking === 'to' ? to : from}
          onChange={(p) => {
            if (picking === 'to') setTo(p);
            else setFrom(p);
            setPicking(null);
          }}
          extra={[payee]}
        />
      </BottomSheet>
      <SaveBar action={{ label: `${msg('fin.form.save')} · ${formatSatang(total)}`, savingLabel: `${msg('common.saving')} · ${formatSatang(total)}`, testID: 'repay-save', disabled: !canSave, saving: inFlight.busy, onPress: () => void inFlight.run(save) }} />
    </>
  );
}

/**
 * One side of "who repays whom" (E01-S21 PK-1): a full-width picker row with its label shown, the name in bold
 * (wrapping, never cut) and › — the row a person taps to choose, unlike the typed fields below it.
 */
function Party({ label, value, testID, onPress }: { label: string; value: Payer | null; testID: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${value?.name ?? ''}`}
      onPress={onPress}
      style={[cardStyle(t), { minHeight: t.target.comfortable, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingHorizontal: t.space.md, paddingVertical: t.space.sm }]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="caption">{label}</AppText>
        <Text testID={`${testID}-name`} style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold, color: t.color.ink }}>{value?.name ?? '—'}</Text>
      </View>
      <View testID={`${testID}-chevron`} aria-hidden>
        <ChevronRight color={t.color.inkFaint} />
      </View>
    </Pressable>
  );
}

/** The amount a money text holds, null while empty. */
const moneyOf = (text: string) => (text.trim() ? parseBahtToSatang(text) : null);

/** Back to where the user came from — replacing would stack a second copy of that screen. */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/v2/owed');
}
