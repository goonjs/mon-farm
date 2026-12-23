/**
 * /v2/reports — รายงานการขายย้อนหลัง (E05-S06, mockup e05-s06-history.html): the sales that got to the page
 * waiting to be closed or were closed, newest first, from the local log (offline). A sale still being weighed
 * is not here. Cancelled sales are apart and in no total; deleted ones are behind the link at the end.
 * E13-S08 (mockup e13-spec.html) adds the view tiles, the farm filter and a line at the foot of each month.
 */

import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { farmRows, monthGroups, type HistoryRow } from '../../core/finance/sale-history';
import { formatSaleDate } from '../../core/master';
import { useI18n, useT } from '../../i18n';
import { useTheme } from '../../theme';
import { AppText, Card, CardLabel, cardStyle, ChoiceTiles, CompactMoney, CTA, TapperIcon, TextLink, toneColours, LeafIcon } from '../../ui';
import { FieldLabel } from '../../ui/form';
import { FarmScreen, RowCard, TapRow, useMaster } from '../farm/pieces';
import { HistoryChips, RowHead, useSaleHistory } from './history-row';
import { clearClosing, kgText, tapperTone } from './pieces';
import { FarmPickPage, FarmRow, MonthFoot } from './report-pieces';

type ReportView = 'date' | 'range' | 'calendar';

export function SalesScreen() {
  const t = useTheme();
  const msg = useT();
  const router = useRouter();
  const { era, toggleEra } = useI18n();
  const { history } = useSaleHistory();
  const master = useMaster().state;
  // A sale closed on the way here is done closing.
  useEffect(clearClosing, []);
  const [view, setView] = useState<ReportView>('date');
  const [farmId, setFarmId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);

  const farms = master?.properties.filter((p) => !p.deleted) ?? [];
  // With one farm there is nothing to pick; a farm deleted since it was picked falls back to all.
  const farm = farms.length > 1 ? (farms.find((p) => p.id === farmId) ?? null) : null;
  const rows = history ? (farm ? farmRows(history.rows, farm.id) : history.rows) : [];
  const cancelled = history ? (farm ? farmRows(history.cancelled, farm.id) : history.cancelled) : [];
  const empty = history && history.rows.length === 0 && history.cancelled.length === 0;

  const row = (r: HistoryRow) => (
    <Pressable key={r.id} testID={`sale-row-${r.id}`} accessibilityRole="button" onPress={() => router.push(`/v2/sale/${r.id}/info` as Href)} style={{ paddingVertical: t.space.md, gap: t.space.sm }}>
      <RowHead
        row={r}
        sub={[r.buyer, msg('sales.baskets', { n: r.baskets })].filter(Boolean).join(' · ')}
        date={
          <Pressable accessibilityRole="button" testID={`sale-date-${r.id}`} onPress={toggleEra} style={{ minHeight: t.target.min, justifyContent: 'center', marginVertical: -t.space.sm }}>
            <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.headingMd, fontWeight: t.font.weight.bold, color: t.color.ink }}>
              {r.startedTs ? formatSaleDate(r.startedTs, r.state.day, era) : ''}
            </Text>
          </Pressable>
        }
        side={
          <View testID={`sale-amount-${r.id}`}>
            {r.status !== 'cancelled' && r.amountSatang !== null ? (
              <CompactMoney satang={r.amountSatang} />
            ) : (
              <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>
                {r.status === 'cancelled' ? msg('hist.notCounted') : r.priced ? '' : msg('hist.noPrice')}
              </AppText>
            )}
          </View>
        }
      />
      <View style={{ marginLeft: t.target.min + t.space.md, gap: t.space.sm }}>
        <HistoryChips row={r} prefix={(name) => `sale-${name}-${r.id}`} />
        {r.status !== 'cancelled' && (r.tappers.length || r.unassignedG) ? (
          <View style={{ borderLeftWidth: t.border.thick, borderLeftColor: t.color.ruleFaint, paddingLeft: t.space.md, gap: t.space.xxs }}>
            {[...r.tappers, ...(r.unassignedG ? [{ id: '', name: msg('rec.noTapper'), netG: r.unassignedG }] : [])].map((tp) => (
              <View key={tp.id || 'none'} testID={`sale-tapper-${r.id}-${tp.id || 'none'}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.xs }}>
                {master ? <TapperIcon color={toneColours(t, tapperTone(master, tp.id || null)).fg} size={14} /> : null}
                <Text style={{ flex: 1, fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, fontWeight: t.font.weight.semibold, color: t.color.ink }}>{tp.name}</Text>
                <LeafIcon color={t.color.inkSoft} size={12} />
                <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, fontWeight: t.font.weight.semibold, fontVariant: ['tabular-nums'], color: t.color.ink }}>
                  {msg('v2f.kg', { n: kgText(tp.netG) })}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );

  if (picking && master) {
    return (
      <FarmPickPage
        master={master}
        farms={farms}
        value={farm?.id ?? null}
        onPick={(id) => {
          setFarmId(id);
          setPicking(false);
        }}
        onBack={closePicker}
      />
    );
  }

  return (
    <FarmScreen
      title={msg('v2.reports')}
      fallback={'/v2' as Href}
      testID="sales"
      footer={
        empty ? (
          <CTA testID="sales-start" onPress={() => router.push('/v2/sale/start' as Href)}>
            {msg('v2.saleStart')}
          </CTA>
        ) : null
      }
    >
      <View style={{ gap: t.space.sm }}>
        <FieldLabel>{msg('rep.viewAs')}</FieldLabel>
        <ChoiceTiles<ReportView>
          testID="reports-view"
          columns={3}
          options={[
            { value: 'date', label: msg('rep.byDate') },
            { value: 'range', label: msg('rep.byRange') },
            { value: 'calendar', label: msg('rep.calendar') },
          ]}
          value={view}
          onChange={setView}
        />
      </View>
      {farms.length > 1 && !empty ? <FarmRow name={farm?.name ?? msg('rep.allFarms')} onPress={() => setPicking(true)} /> : null}
      <RowCard>
        <TapRow testID="reports-yield" label={msg('rep.yield')} onPress={() => router.push('/v2/yield' as Href)}>
          <AppText style={{ fontWeight: t.font.weight.bold }}>{msg('rep.yield')}</AppText>
        </TapRow>
      </RowCard>
      {view !== 'date' ? (
        <Card testID="reports-building">
          <CardLabel>{msg('v2.building')}</CardLabel>
        </Card>
      ) : (
        <>
          {history && !rows.length && !cancelled.length ? <AppText variant="bodySm">{msg('v2s.empty')}</AppText> : null}
          {rows.length ? (
            <View testID="sale-rows" style={{ gap: t.space.md }}>
              {monthGroups(rows).map((g) => (
                <View key={g.month} testID={`month-${g.month}`} style={{ ...cardStyle(t), paddingHorizontal: t.space.md }}>
                  {g.rows.map((r, i) => (
                    <View key={r.id} style={i ? { borderTopWidth: t.border.hair, borderTopColor: t.color.ruleFaint } : null}>
                      {row(r)}
                    </View>
                  ))}
                  <MonthFoot group={g} />
                </View>
              ))}
            </View>
          ) : null}
          {cancelled.length ? (
            <View testID="sale-cancelled" style={{ gap: t.space.sm }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.space.sm }}>
                <AppText style={{ fontWeight: t.font.weight.bold }}>{msg('hist.cancelledGroup')}</AppText>
                <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>{msg('hist.cancelledNote')}</AppText>
              </View>
              <RowCard>{cancelled.map(row)}</RowCard>
            </View>
          ) : null}
          {history?.deleted.length ? (
            <TextLink testID="deleted-sales-link" onPress={() => router.push('/v2/deleted-sales' as Href)}>
              {msg('hist.deletedLink', { n: history.deleted.length })}
            </TextLink>
          ) : null}
        </>
      )}
    </FarmScreen>
  );
}
