/**
 * E05-S05 UP-1 · ยกเลิกจ่าย, confirmed (mockup e05-up1-unpay-confirm U2–U4).
 *
 * Tapping a tapper's cash row that is ticked opens this sheet instead of
 * unticking at once: who, what was paid, the amount now (the same, or how it
 * moved after the sale was edited), and what happens next. Nothing is written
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
import { BottomSheet, Button, CoinIcon, CompactMoney, Undo } from '../../../ui';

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

export function UnpaySheet({
  name,
  paidSatang,
  nowSatang,
  paidAt,
  repaySatang,
  onConfirm,
  onClose,
}: {
  name: string;
  /** What the tick carried when it was made. */
  paidSatang: number;
  /** The row's amount today. */
  nowSatang: number;
  /** The tick's time, "03:19", or '' when unknown. */
  paidAt: string;
  /** The cash-from-share repayment ticked with this cash (A20) that goes too; 0 = none. */
  repaySatang: number;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const msg = useT();
  const diff = nowSatang - paidSatang;
  const why = diff === 0 ? msg('cop.unpay.same') : msg(diff < 0 ? 'cop.unpay.less' : 'cop.unpay.more', { amount: shortBaht(Math.abs(diff)) });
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
          <Button testID="unpay-confirm" variant="danger" size="large" shape="rect" icon={(c) => <Undo color={c} size={16} />} onPress={onConfirm}>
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
          <View aria-hidden style={{ height: t.border.hair, backgroundColor: t.color.ruleFaint }} />
          {line('unpay-new', msg('cop.unpay.now'), why, 'unpay-new-why', nowSatang, 'unpay-new-amt')}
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
