/**
 * E13-S08 · the pieces of the sales report around its cards: the farm row and the full page that picks one, and the
 * line at the foot of each month (mockup e13-spec.html §E13-S08).
 */

import { useEffect } from 'react';
import { BackHandler, Pressable, Text, View } from 'react-native';
import type { Href } from 'expo-router';

import type { MonthGroup } from '../../core/finance/sale-history';
import { activePoints, formatThaiMonth, type MasterState, type PropertyRecord } from '../../core/master';
import { useI18n, useT } from '../../i18n';
import { useTheme } from '../../theme';
import { AppText, Check, CompactMoney, FarmMateArt, IconTile } from '../../ui';
import { FarmScreen, RowCard, TapRow } from '../farm/pieces';
import { kgText } from './pieces';

const farmArt = () => <FarmMateArt id="farm.treeCondition" />;

export function FarmRow({ name, onPress }: { name: string; onPress: () => void }) {
  const t = useTheme();
  const msg = useT();
  return (
    <RowCard>
      <TapRow testID="reports-farm" label={msg('rep.pickFarm')} onPress={onPress}>
        <IconTile tone="action" icon={farmArt} />
        <View style={{ flex: 1 }}>
          <AppText variant="caption">{msg('rep.farm')}</AppText>
          <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold, color: t.color.ink }}>{name}</Text>
        </View>
      </TapRow>
    </RowCard>
  );
}

/** A full page (phone-form-ux 12); Back, on screen or Android's, leaves the choice as it was. */
export function FarmPickPage({ master, farms, value, onPick, onBack }: { master: MasterState; farms: readonly PropertyRecord[]; value: string | null; onPick: (id: string | null) => void; onBack: () => void }) {
  const t = useTheme();
  const msg = useT();
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const rows = [
    { id: null, name: msg('rep.allFarms'), sub: msg('farmData.propertiesCount', { n: farms.length }) },
    ...farms.map((f) => ({ id: f.id, name: f.name, sub: msg('v2f.pointsN', { n: activePoints(master, f.id).length }) })),
  ];
  return (
    <FarmScreen title={msg('rep.pickFarm')} subtitle={msg('rep.pickFarmSub')} fallback={'/v2/reports' as Href} onBack={onBack} testID="reports-farm-page">
      <RowCard>
        {rows.map((r) => (
          // No chevron: the row picks and returns (mockup pH2), it does not open another page.
          <Pressable
            key={r.id ?? 'all'}
            testID={`reports-farm-${r.id ?? 'all'}`}
            accessibilityRole="button"
            accessibilityState={{ selected: r.id === value }}
            onPress={() => onPick(r.id)}
            style={{ minHeight: t.target.min, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm }}
          >
            {r.id === value ? <IconTile tone="action" icon={() => <Check color={t.color.action} size={20} />} /> : <IconTile tone="neutral" icon={farmArt} />}
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold, color: t.color.ink }}>{r.name}</Text>
              <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>{r.sub}</AppText>
            </View>
          </Pressable>
        ))}
      </RowCard>
    </FarmScreen>
  );
}

/** The month's name, then what its closed sales add up to and the farm's part of it; only the name with none closed. */
export function MonthFoot({ group }: { group: MonthGroup }) {
  const t = useTheme();
  const msg = useT();
  const { era } = useI18n();
  const { month, sum } = group;
  const bold = { fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold, fontVariant: ['tabular-nums' as const], color: t.color.ink };
  return (
    <View style={{ borderTopWidth: t.border.thick, borderTopColor: t.color.ruleFaint, paddingVertical: t.space.md, gap: t.space.xxs }}>
      <Text testID={`month-name-${month}`} style={{ ...bold, fontSize: t.font.size.headingMd }}>
        {formatThaiMonth(month, era)}
      </Text>
      {sum ? (
        <Text testID={`month-sum-${month}`} style={bold}>
          {`Σ ${msg('rep.monthSum', { n: sum.sales, kg: kgText(sum.netG) })}`}
          {sum.amountSatang !== null ? (
            <>
              {' · '}
              <CompactMoney satang={sum.amountSatang} pill />
            </>
          ) : null}
        </Text>
      ) : null}
      {sum && sum.ownerSatang !== null ? (
        <Text testID={`month-owner-${month}`} style={{ ...bold, fontSize: t.font.size.bodyMd, fontWeight: t.font.weight.regular }}>
          {`${msg('v2s.farmPart')} `}
          <CompactMoney satang={sum.ownerSatang} pill />
        </Text>
      ) : null}
    </View>
  );
}
