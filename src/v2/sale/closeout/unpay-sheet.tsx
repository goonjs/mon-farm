/**
 * E05-S05 UP-1 · ยกเลิกจ่าย, confirmed (mockup e05-up1-unpay-confirm U2–U4).
 *
 * Tapping a tapper's cash row that is ticked opens this sheet instead of
 * unticking at once: who, what was paid, and what happens next. No new amount
 * and no diff: once anything is paid the sale summary cannot change (owner
 * 2026-12-06), so there is nothing to compare. Nothing is written
 * until "ยกเลิกจ่าย"; ปิด leaves the tick as it is. No debt is recorded for
 * money paid over (owner 2026-12-02: they settle it between themselves).
 * Money follows summary-lines: short, the full figure a tap away.
 */

import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { compactMoneyParts } from '../../../core/compact-money';
import { formatSatang } from '../../../core/finance/money';
import { useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { UNPAY_REASONS } from '../../../core/finance/payments';
import { BottomSheet, Button, ChoiceTiles, CoinIcon, CompactMoney, TextField, Undo } from '../../../ui';
import { FieldLabel } from '../../../ui/form';

const shortBaht = (s: number) => {
  const p = compactMoneyParts(s);
  return `฿ ${p.digits}${p.unit}`;
};

/** A summary-line figure; a tap shows the full amount (and back). */
function TapMoney({ satang, testID }: { satang: number; testID: string }) {
  const t = useTheme();
  const [full, setFull] = useState(false);
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={() => setFull((f) => !f)} hitSlop={8} style={{ flexShrink: 0 }}>
      {full ? (
        <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.lead, fontWeight: t.font.weight.black, fontVariant: ['tabular-nums'], color: t.color.ink }}>{formatSatang(satang)}</Text>
      ) : (
        <CompactMoney satang={satang} size="lead" pill />
      )}
    </Pressable>
  );
}

type ReasonKey = 'wrong' | 'count' | 'price' | 'other';
/** The three preset reasons, by test id key; the text is what is stored. */
const PRESET: Record<Exclude<ReasonKey, 'other'>, string> = { wrong: UNPAY_REASONS[0], count: UNPAY_REASONS[1], price: UNPAY_REASONS[2] };

export function UnpaySheet({
  name,
  paidSatang,
  paidAt,
  repaySatang,
  onConfirm,
  onClose,
}: {
  name: string;
  /** What the tick carried when it was made. */
  paidSatang: number;
  /** The tick's time, "03:19", or '' when unknown. */
  paidAt: string;
  /** The cash-from-share repayment ticked with this cash (A20) that goes too; 0 = none. */
  repaySatang: number;
  /** Called with the reason: one of UNPAY_REASONS, or the typed text of "อื่นๆ" (owner 2026-12-06). */
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const msg = useT();
  const [pick, setPick] = useState<ReasonKey | null>(null);
  const [typed, setTyped] = useState('');
  const reason = pick === null ? '' : pick === 'other' ? typed.trim() : PRESET[pick];
  const options = [
    ...(Object.keys(PRESET) as (keyof typeof PRESET)[]).map((k) => ({ value: k as ReasonKey, label: PRESET[k] })),
    { value: 'other' as ReasonKey, label: msg('cop.unpay.reasonOther') },
  ];
  const text = { fontFamily: t.font.family.sans, color: t.color.ink };
  const line = (testID: string, label: string, sub: string, subID: string | undefined, satang: number, amtID: string) => (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, minHeight: 40, paddingVertical: t.space.xs }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ ...text, fontSize: t.font.size.bodyLg }}>{label}</Text>
        {sub ? (
          <Text testID={subID} style={{ ...text, fontSize: t.font.size.bodySm, color: t.color.inkSoft }}>
            {sub}
          </Text>
        ) : null}
      </View>
      <TapMoney satang={satang} testID={amtID} />
    </View>
  );
  const note = (testID: string, icon: ReactNode, children: ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm }}>
      <View aria-hidden style={{ width: 18, alignItems: 'center', paddingTop: 2 }}>{icon}</View>
      <Text testID={testID} style={{ ...text, flex: 1, fontSize: t.font.size.bodyMd, lineHeight: t.font.size.bodyMd * 1.45 }}>{children}</Text>
    </View>
  );
  const bold = { fontWeight: t.font.weight.bold } as const;

  return (
    <BottomSheet
      open
      onClose={onClose}
      testID="unpay-sheet"
      footer={
        <View style={{ gap: t.space.sm }}>
          <Button testID="unpay-confirm" variant="danger" size="large" shape="rect" disabled={!reason} icon={(c) => <Undo color={c} size={16} />} onPress={() => reason && onConfirm(reason)}>
            {msg('cop.unpay.confirm')}
          </Button>
          <Button testID="unpay-close" size="large" shape="rect" onPress={onClose}>
            {msg('cop.unpay.close')}
          </Button>
        </View>
      }
    >
      <View style={{ gap: t.space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm }}>
          <View aria-hidden style={{ width: 44, height: 44, borderRadius: t.radius.md, backgroundColor: t.color.rejectSunk, alignItems: 'center', justifyContent: 'center' }}>
            <Undo color={t.color.reject} size={18} />
          </View>
          <Text accessibilityRole="header" style={{ ...text, flex: 1, fontSize: t.font.size.headingMd, fontWeight: t.font.weight.bold }}>
            {msg('cop.unpay.title', { name })}
          </Text>
        </View>
        <View style={{ borderWidth: t.border.hair, borderColor: t.color.ruleFaint, borderRadius: t.radius.md, paddingHorizontal: t.space.md, paddingVertical: t.space.xxs }}>
          {line('unpay-paid', msg('cop.unpay.paid'), paidAt ? msg('cop.unpay.paidHow', { time: paidAt }) : '', undefined, paidSatang, 'unpay-paid-amt')}
        </View>
        {repaySatang > 0
          ? note(
              'unpay-repay',
              <CoinIcon color={t.color.inkSoft} size={18} />,
              <>
                {msg('cop.unpay.repay1')}
                <Text style={bold}>{msg('cop.unpay.repay2', { name, amount: shortBaht(repaySatang) })}</Text>
                {msg('cop.unpay.repay3')}
              </>,
            )
          : null}
        <View style={{ gap: t.space.sm }}>
          <FieldLabel>{msg('cop.unpay.reasonLabel')}</FieldLabel>
          <ChoiceTiles testID="unpay-reason" columns={2} value={pick} onChange={setPick} options={options} />
          {pick === 'other' ? <TextField testID="unpay-reason-text" label={msg('cop.unpay.reasonText')} required value={typed} onChangeText={setTyped} /> : null}
        </View>
        {note(
          'unpay-after',
          <Text style={{ ...text, color: t.color.inkSoft, fontSize: t.font.size.bodyLg }}>→</Text>,
          <>
            {msg('cop.unpay.after1')}
            <Text style={bold}>{msg('cop.unpay.after2')}</Text>
            {msg('cop.unpay.after3')}
          </>,
        )}
      </View>
    </BottomSheet>
  );
}
