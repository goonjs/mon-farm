/**
 * /v2/deleted-sales — การขายที่ลบ (E05-S06 SH-4 · SYNC-10): every soft-deleted sale, one deleted while still
 * weighing too. A tap asks before the `restore` event is written.
 */

import type { Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { HistoryRow } from '../../core/finance/sale-history';
import { formatSaleDate } from '../../core/master';
import { useI18n, useT } from '../../i18n';
import { setDeleted } from '../../store/record';
import { useTheme } from '../../theme';
import { AppText, BottomSheet, Button, Undo } from '../../ui';
import { FarmScreen, RowCard } from '../farm/pieces';
import { RowHead, useSaleHistory } from './history-row';
import { kgText } from './pieces';

export function DeletedSalesScreen() {
  const t = useTheme();
  const msg = useT();
  const { era } = useI18n();
  const { history, reload } = useSaleHistory();
  const [asking, setAsking] = useState<HistoryRow | null>(null);
  const [failed, setFailed] = useState(false);

  const dateOf = (r: HistoryRow) => (r.startedTs ? formatSaleDate(r.startedTs, r.state.day, era) : '');
  /** "3 พ.ย.": the day it was deleted, without the year. */
  const deletedOn = (ts: number) => formatSaleDate(ts, null, era).replace(/\s\d{4}$/, '');

  const restore = async (r: HistoryRow) => {
    setAsking(null);
    setFailed(false);
    try {
      await setDeleted(r.id, false);
    } catch (err) {
      console.error('Sale could not be restored.', err);
      setFailed(true);
    }
    reload();
  };

  return (
    <FarmScreen
      title={msg('hist.deletedTitle')}
      subtitle={msg('hist.deletedSub')}
      fallback={'/v2/reports' as Href}
      testID="deleted-sales"
      failed={failed}
      overlay={
        asking ? (
          <BottomSheet open onClose={() => setAsking(null)} title={msg('hist.restoreTitle', { date: dateOf(asking) })} testID="restore-sheet" closeLabel={msg('hist.keep')}>
            <AppText variant="bodySm">{[msg('v2f.kg', { n: kgText(asking.netG) }), msg('sales.baskets', { n: asking.baskets }), asking.buyer].filter(Boolean).join(' · ')}</AppText>
            <AppText variant="bodySm">{msg(asking.reached || asking.status === 'cancelled' ? 'hist.restoreBack' : 'hist.restoreOpen')}</AppText>
            <View style={{ gap: t.space.sm }}>
              <Button testID="restore-confirm" size="large" variant="primary" icon={(c) => <Undo color={c} size={14} />} onPress={() => void restore(asking)}>
                {msg('hist.restore')}
              </Button>
              <Button testID="restore-cancel" size="large" onPress={() => setAsking(null)}>
                {msg('hist.keep')}
              </Button>
            </View>
          </BottomSheet>
        ) : null
      }
    >
      {history?.deleted.length ? (
        <RowCard testID="deleted-rows">
          {history.deleted.map((r) => (
            <Pressable key={r.id} testID={`deleted-row-${r.id}`} accessibilityRole="button" onPress={() => setAsking(r)} style={{ paddingVertical: t.space.md }}>
              <RowHead
                row={r}
                sub={[r.buyer, msg('sales.baskets', { n: r.baskets })].filter(Boolean).join(' · ')}
                date={<Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.headingMd, fontWeight: t.font.weight.bold, color: t.color.ink }}>{dateOf(r)}</Text>}
                side={<AppText variant="bodySm" style={{ color: t.color.inkSoft }}>{msg('hist.deletedOn', { date: deletedOn(r.deletedTs!) })}</AppText>}
              />
            </Pressable>
          ))}
        </RowCard>
      ) : null}
    </FarmScreen>
  );
}
