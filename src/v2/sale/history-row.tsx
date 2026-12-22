/**
 * E05-S06 · what the history list, the deleted sales and one sale's page share: reading every sale's history
 * from the local log, one row's head lines, and the chips that say where it stands.
 */

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { saleHistory, type HistoryRow, type SaleHistory } from '../../core/finance/sale-history';
import { useT } from '../../i18n';
import { deviceClock } from '../../store/record';
import { financeStore } from '../../store/finance';
import { peopleStore } from '../../store/people';
import { store } from '../../store/store';
import { onSyncChanged } from '../../sync/changed';
import { useTheme } from '../../theme';
import { Chip, ChevronRight, FarmMateArt, IconTile, LeafIcon } from '../../ui';
import { kgText } from './pieces';

export function useSaleHistory(): { history: SaleHistory | null; reload: () => void } {
  const [history, setHistory] = useState<SaleHistory | null>(null);
  const reload = useCallback(() => {
    (async () => {
      const [master, fin, ids, deviceId] = await Promise.all([peopleStore.state(), financeStore.load(), store.listSales(), deviceClock.load()]);
      const sales = await Promise.all(ids.map(async (id) => ({ id, events: await store.load(id) })));
      setHistory(saleHistory({ sales, master, fin, deviceId }));
    })().catch((err) => console.error('Sales could not be read.', err));
  }, []);
  useEffect(reload, [reload]);
  useFocusEffect(reload);
  useEffect(() => onSyncChanged(reload), [reload]);
  return { history, reload };
}

/** One row's head: the tile, the date, one line under it, the weight and what stands to its right. */
export function RowHead({ row, date, sub, side }: { row: HistoryRow; date: ReactNode; sub: string; side: ReactNode }) {
  const t = useTheme();
  const msg = useT();
  return (
    <View style={{ flexDirection: 'row', gap: t.space.md }}>
      <IconTile tone="accept" icon={() => <FarmMateArt id="sale.sale" />} />
      <View style={{ flex: 1, gap: t.space.xxs }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space.sm }}>
          {date}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.xs, marginLeft: 'auto' }}>
            <LeafIcon color={t.color.inkSoft} size={14} />
            <Text testID={`sale-kg-${row.id}`} style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.headingMd, fontWeight: t.font.weight.bold, fontVariant: ['tabular-nums'], color: t.color.ink }}>
              {msg('v2f.kg', { n: kgText(row.netG) })}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space.sm }}>
          <Text style={{ flexShrink: 1, fontFamily: t.font.family.sans, fontSize: t.font.size.bodySm, color: t.color.inkSoft }}>{sub}</Text>
          <View style={{ marginLeft: 'auto' }}>{side}</View>
        </View>
      </View>
      <View aria-hidden style={{ paddingTop: t.space.xs }}>
        <ChevronRight color={t.color.inkSoft} size={14} />
      </View>
    </View>
  );
}

export function HistoryChips({ row, prefix }: { row: HistoryRow; prefix: (name: string) => string }) {
  const t = useTheme();
  const msg = useT();
  const status = row.status === 'closed' ? 'status.closed' : row.status === 'cancelled' ? 'hist.cancelled' : 'hist.waiting';
  const paid = row.paid;
  const all = !!paid && paid.done === paid.total;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs }}>
      <Chip tone={row.status === 'closed' ? 'accept' : row.status === 'cancelled' ? 'neutral' : 'warn'} label={msg(status)} testID={prefix('status')} />
      {row.status !== 'cancelled' ? (
        <>
          {row.matched ? <Chip tone="accept" label={msg('hist.matched')} testID={prefix('matched')} /> : null}
          {paid ? <Chip tone={all ? 'accept' : 'warn'} label={all ? msg('hist.paidAll') : msg('hist.paidN', { done: paid.done, total: paid.total })} testID={prefix('paid')} /> : null}
          {row.conflict ? <Chip tone="reject" label={msg('hist.conflict')} testID={prefix('conflict')} /> : null}
        </>
      ) : null}
    </View>
  );
}
