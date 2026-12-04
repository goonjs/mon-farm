/**
 * E04-V2 OS-2 · เริ่มการขาย with a sale still open asks first (mockup
 * e04-os2-open-sales A1/A2, as the owner changed it 2026-12-03): the heading
 * "การขายที่ยังไม่ปิด N รายการ", one card per open sale (date · buyer, kg ·
 * baskets, where it is), "หรือ" in the middle, then a full-width
 * "เปิดการขายใหม่" right after the last card. A card goes on with that sale;
 * the button opens the start form. Nothing is written here.
 */

import type { Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import type { SaleLine } from '../../core/home';
import { formatSaleDate, formatThaiDay } from '../../core/master';
import { formatKg } from '../../core/settle';
import { useI18n, useT } from '../../i18n';
import { useTheme } from '../../theme';
import { BasketIcon, Button, cardStyle, Chip, ChevronRight, IconTile, Plus } from '../../ui';
import { FarmScreen } from '../farm/pieces';

/** Where an open sale is, for its chip. */
export type OpenSaleStage = 'weighing' | 'clearing' | 'open';

export function OpenSalesAsk({
  sales,
  stage,
  now,
  onPick,
  onNew,
}: {
  /** Newest first. */
  sales: readonly SaleLine[];
  stage: (id: string) => OpenSaleStage;
  now: number;
  onPick: (sale: SaleLine) => void;
  onNew: () => void;
}) {
  const t = useTheme();
  const msg = useT();
  const { era } = useI18n();
  const text = { fontFamily: t.font.family.sans, color: t.color.ink };
  const chipLabel = { weighing: 'sales.weighing', clearing: 'sales.clearing', open: 'status.open' } as const;

  return (
    <FarmScreen title={msg('start.title')} subtitle={formatThaiDay(now, era)} fallback={'/v2' as Href} testID="sale-ask">
      <Text testID="sale-ask-title" accessibilityRole="header" style={{ ...text, fontSize: t.font.size.headingLg, fontWeight: t.font.weight.bold }}>
        {msg('osa.title', { n: sales.length })}
      </Text>
      <View style={{ gap: t.space.sm }}>
        {sales.map((s) => {
          const date = s.ts === null ? '' : formatSaleDate(s.ts, s.day, era);
          const head = [date, s.buyer].filter(Boolean).join(' · ');
          return (
            <Pressable
              key={s.id}
              testID={`sale-ask-${s.id}`}
              accessibilityRole="link"
              onPress={() => onPick(s)}
              style={{
                ...cardStyle(t),
                borderColor: t.color.ruleStrong,
                borderWidth: t.border.thick,
                borderRadius: t.radius.md,
                minHeight: t.target.min,
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.space.md,
                padding: t.space.md,
              }}
            >
              <IconTile tone="action" icon={(c) => <BasketIcon color={c} size={20} />} />
              <View style={{ flex: 1, minWidth: 0, gap: t.space.xxs }}>
                <Text style={{ ...text, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold }}>{head}</Text>
                <Text style={{ ...text, fontSize: t.font.size.bodyMd, color: t.color.inkSoft }}>{msg('osa.kgBaskets', { kg: formatKg(s.netG), n: s.baskets })}</Text>
                <View style={{ alignSelf: 'flex-start' }}>
                  <Chip tone="warn" label={msg(chipLabel[stage(s.id)])} />
                </View>
              </View>
              <ChevronRight color={t.color.inkFaint} />
            </Pressable>
          );
        })}
      </View>
      <Text testID="sale-ask-or" style={{ ...text, textAlign: 'center', fontSize: t.font.size.bodyMd, color: t.color.inkSoft }}>
        {msg('osa.or')}
      </Text>
      <Button testID="sale-ask-new" variant="primary" size="large" icon={(c) => <Plus color={c} />} onPress={onNew}>
        {msg('osa.new')}
      </Button>
    </FarmScreen>
  );
}
