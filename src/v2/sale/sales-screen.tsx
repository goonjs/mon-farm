/**
 * /v2/reports — รายงานการขายย้อนหลัง (E05-S06, mockup e05-s06-history.html): the sales that got to the page
 * waiting to be closed or were closed, newest first, from the local log (offline). A sale still being weighed
 * is not here. Cancelled sales are apart and in no total; deleted ones are behind the link at the end.
 */

import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { HistoryRow } from '../../core/finance/sale-history';
import { formatSaleDate } from '../../core/master';
import { useI18n, useT } from '../../i18n';
import { useTheme } from '../../theme';
import { AppText, CompactMoney, CTA, TapperIcon, TextLink, toneColours, LeafIcon } from '../../ui';
import { FarmScreen, RowCard, useMaster } from '../farm/pieces';
import { HistoryChips, RowHead, useSaleHistory } from './history-row';
import { clearClosing, kgText, tapperTone } from './pieces';

export function SalesScreen() {
  const t = useTheme();
  const msg = useT();
  const router = useRouter();
  const { era, toggleEra } = useI18n();
  const { history } = useSaleHistory();
  const master = useMaster().state;
  // A sale closed on the way here is done closing.
  useEffect(clearClosing, []);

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
      {empty ? <AppText variant="bodySm">{msg('v2s.empty')}</AppText> : null}
      {history?.rows.length ? <RowCard testID="sale-rows">{history.rows.map(row)}</RowCard> : null}
      {history?.cancelled.length ? (
        <View testID="sale-cancelled" style={{ gap: t.space.sm }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.space.sm }}>
            <AppText style={{ fontWeight: t.font.weight.bold }}>{msg('hist.cancelledGroup')}</AppText>
            <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>{msg('hist.cancelledNote')}</AppText>
          </View>
          <RowCard>{history.cancelled.map(row)}</RowCard>
        </View>
      ) : null}
      {history?.deleted.length ? (
        <TextLink testID="deleted-sales-link" onPress={() => router.push('/v2/deleted-sales' as Href)}>
          {msg('hist.deletedLink', { n: history.deleted.length })}
        </TextLink>
      ) : null}
    </FarmScreen>
  );
}
