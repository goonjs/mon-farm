/**
 * /v2/sale/<id>/info — ข้อมูลการขาย (E05-S06 SH-2, SH-7…SH-10, mockup e05-s06-info-order.html): one page that
 * only reads. The sale total, where it stands (closed, paid n/N — a way to the payment page until both are
 * done), the head facts, the rubber point by point and every pile of money (the same pieces as the payment
 * page's "ดูที่มา"). Closed and all paid: ⋮ has the one row that goes back to edit the payment.
 */

import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { buyerCheck, saleFigures } from '../../core/finance/buyer-check';
import { sourcesSheet } from '../../core/finance/closeout';
import { paymentStatus } from '../../core/finance/payments';
import { buyerOwes } from '../../core/finance/pending-repays';
import { rowConflicts, settled } from '../../core/finance/sale-history';
import { salePiles } from '../../core/finance/sale-unpaid';
import { formatSaleDate } from '../../core/master';
import { saleListRows } from '../../core/sale-list';
import { closedTs } from '../../core/sale-status';
import { useSaleCounts } from '../../finance/use-live-sales';
import { useI18n, useT } from '../../i18n';
import { useTheme } from '../../theme';
import { AlertIcon, AppText, BottomSheet, cardStyle, Check, ChevronRight, Chip, DotsIcon, FarmMateArt } from '../../ui';
import { FarmScreen } from '../farm/pieces';
import { PayDebts, PayRubber } from './closeout/pay-history';
import { baht } from './closeout/summary-parts';
import { Heading, SourcesMoney } from './closeout/summary-sources-sheet';
import { useCloseout } from './closeout/use-closeout';
import { Banner, kgText, useSaleView } from './pieces';
import { MENU_ART, MenuRow } from './sale-menu';

/** Bangkok clock time, "15:20". */
const clock = (at: number) => new Date(at + 7 * 3_600_000).toISOString().slice(11, 16);

/** ◐ of the mockup, drawn: the glyph is a thin sliver in the app's font. */
function Half({ color }: { color: string }) {
  return (
    <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: color, overflow: 'hidden' }}>
      <View style={{ width: 6, height: 12, backgroundColor: color }} />
    </View>
  );
}

export function SaleInfoScreen() {
  const t = useTheme();
  const msg = useT();
  const router = useRouter();
  const { era } = useI18n();
  const view = useSaleView();
  const co = useCloseout();
  const counts = useSaleCounts();
  const [menu, setMenu] = useState(false);
  const { money, fin } = co;
  const { saleId, state, events, master, saleTitle } = view;
  const title = msg('info.title');
  const fallback = '/v2/reports' as Href;
  const log = fin.events;
  if (!view.ready || !master || !money.loaded || log === null) return <FarmScreen title={title} subtitle={saleTitle} fallback={fallback} />;

  const settlement = state.priceConflict ? null : money.settlement;
  const plan = settlement ? (co.recordedPlan ?? null) : null;
  const cancelled = state.saleStatus === 'cancelled';
  const piles = settlement && !cancelled ? (salePiles({ events, state, fin: log, master, deviceId: fin.deviceId ?? '', counts }) ?? []) : [];
  const status = new Map(piles.map((p) => [p.id, paymentStatus(log, saleId, p.id, p.satang)]));
  const done = piles.filter((p) => settled(status.get(p.id)!)).length;
  const check = settlement ? buyerCheck(log, saleId, saleFigures(settlement)) : null;
  const matched = check?.status === 'weight' || check?.status === 'total';
  const conflict = !!state.priceConflict || (!!settlement && rowConflicts(log, saleId, piles).length > 0);
  const pay = () => router.push(`/v2/sale/${saleId}/payment` as Href);
  const day = (at: number, picked: string | null) => formatSaleDate(at, picked, era);

  const facts: [string, string][] = [
    [msg('info.started'), state.startedTs === null ? '' : `${day(state.startedTs, state.day)} · ${clock(state.startedTs)}`],
    [msg('info.buyer'), state.parties?.buyer ?? ''],
    [msg('info.where'), state.parties ? msg(state.parties.where === 'buyer' ? 'info.atBuyer' : 'info.atFarm') : ''],
    [msg('info.check'), msg(matched ? 'hist.matched' : check?.status === 'diff' ? 'info.checkDiff' : 'info.checkPending')],
  ];

  const owes = buyerOwes(log, counts, { ownerTransfer: (id) => (id === saleId ? money.ownerTransferSatang : undefined) }).find((o) => o.saleId === saleId);

  const netG = saleListRows([{ id: saleId, events }], master, { withDeleted: true })[0]?.netG ?? 0;
  const satangPerKg = settlement?.satangPerKg ?? state.price?.satangPerKg ?? null;
  const totals: [string, string][] = [
    [msg('info.date'), state.startedTs === null ? '' : day(state.startedTs, state.day)],
    [msg('v2s.weight'), msg('v2f.kg', { n: kgText(netG) })],
    [msg('info.pricePerKg'), state.priceConflict ? msg('pc.chip') : satangPerKg === null ? msg('hist.noPrice') : msg('v2s.perKg', { price: baht(satangPerKg) })],
  ];

  const closed = view.closed && !cancelled;
  const closedAt = closed ? closedTs(events) : null;
  // Read only once it is closed, settles, has no ticks standing against each other and every pile is ticked.
  const complete = closed && !!settlement && !conflict && done === piles.length;
  const allPaid = piles.length > 0 && done === piles.length;
  const latest = Math.max(0, ...[...status.values()].map((v) => v.at ?? 0));
  const stamp = (at: number) => `${day(at, null)} · ${clock(at)}`;

  const line = (ok: boolean, text: string, sub: string) => (
    <View style={{ flexDirection: 'row', gap: t.space.sm }}>
      <View aria-hidden style={{ width: 20, alignItems: 'center', paddingTop: t.space.xs }}>
        {ok ? <Check color={t.color.accept} size={12} /> : <Half color={t.color.warn} />}
      </View>
      <View style={{ flex: 1 }}>
        <AppText style={{ fontWeight: t.font.weight.bold, color: ok ? t.color.accept : t.color.warn }}>{text}</AppText>
        {sub ? <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>{sub}</AppText> : null}
      </View>
    </View>
  );
  const goes = !cancelled && !complete;
  const statusStyle = { ...cardStyle(t), minHeight: t.target.min, flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.md } as const;
  const statusBody = (
    <>
      <View style={{ flex: 1, gap: t.space.sm }}>
        {cancelled ? (
          line(false, msg('info.cancelledSale'), msg('hist.cancelledNote'))
        ) : (
          <>
            {closed ? line(true, msg('info.closedSale'), closedAt === null ? '' : stamp(closedAt)) : line(false, msg('info.notClosed'), msg('hist.waiting'))}
            {piles.length
              ? allPaid
                ? line(true, msg('info.paidComplete', { done, total: piles.length }), latest ? msg('info.latest', { at: stamp(latest) }) : '')
                : line(false, msg('info.paidOpen', { done, total: piles.length }), msg('info.left', { n: piles.length - done }))
              : null}
            {conflict ? (
              <View style={{ flexDirection: 'row' }}>
                <Chip tone="reject" label={msg('hist.conflict')} />
              </View>
            ) : null}
          </>
        )}
      </View>
      {goes ? (
        <View testID="info-status-go">
          <View aria-hidden>
            <ChevronRight color={t.color.inkSoft} size={18} />
          </View>
        </View>
      ) : null}
    </>
  );

  return (
    <FarmScreen
      title={title}
      subtitle={saleTitle}
      fallback={fallback}
      testID="sale-info"
      right={
        complete ? (
          <Pressable testID="info-menu" accessibilityRole="button" accessibilityLabel={msg('rec.menu')} onPress={() => setMenu(true)} style={{ minWidth: t.target.min, minHeight: t.target.min, alignItems: 'center', justifyContent: 'center' }}>
            <DotsIcon color={t.color.appBarInk} size={18} />
          </Pressable>
        ) : undefined
      }
      overlay={
        <BottomSheet open={complete && menu} onClose={() => setMenu(false)} title={msg('rec.menu')} testID="info-menu-sheet">
          <MenuRow
            testID="info-edit-pay"
            tone="neutral"
            icon={() => <FarmMateArt id="finance.otherCost" size={MENU_ART} />}
            onPress={() => {
              setMenu(false);
              pay();
            }}
          >
            {msg('info.editPay')}
          </MenuRow>
        </BottomSheet>
      }
    >
      <View testID="info-total" style={{ backgroundColor: t.color.action, borderRadius: t.radius.lg, padding: t.space.lg, gap: t.space.xs }}>
        <AppText style={{ color: t.color.inkInverse, fontWeight: t.font.weight.black, fontSize: t.font.size.headingMd }}>{msg('info.saleTotal')}</AppText>
        {totals.map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: t.space.sm }}>
            <AppText style={{ color: t.color.inkInverse }}>{label}</AppText>
            <AppText style={{ marginLeft: 'auto', color: t.color.inkInverse, fontWeight: t.font.weight.bold }}>{value}</AppText>
          </View>
        ))}
        {settlement ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'flex-end', columnGap: t.space.sm, marginTop: t.space.sm, paddingTop: t.space.sm, borderTopWidth: t.border.hair, borderTopColor: t.color.inkInverse }}>
            <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.figure, fontWeight: t.font.weight.black, fontVariant: ['tabular-nums'], color: t.color.inkInverse }}>{baht(settlement.grossSatang)}</Text>
            <AppText style={{ color: t.color.inkInverse }}>{msg('info.baht')}</AppText>
          </View>
        ) : null}
      </View>
      {goes ? (
        <Pressable testID="info-status-card" accessibilityRole="button" onPress={pay} style={statusStyle}>
          {statusBody}
        </Pressable>
      ) : (
        <View testID="info-status-card" style={statusStyle}>
          {statusBody}
        </View>
      )}
      {state.priceConflict ? <Banner tone="bad" icon={(c) => <AlertIcon color={c} size={14} />} title={msg('pc.chip')} lines={[msg('pc.payLine')]} testID="info-price-conflict" /> : null}
      <View testID="info-head" style={{ ...cardStyle(t), padding: t.space.md, gap: t.space.xs }}>
        {facts.map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: t.space.sm }}>
            <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>{label}</AppText>
            <AppText variant="bodySm" style={{ marginLeft: 'auto', fontWeight: t.font.weight.bold }}>{value}</AppText>
          </View>
        ))}
      </View>
      {settlement && plan ? (
        <>
          <Heading text={msg('co.src.secRubber')} />
          <PayRubber s={settlement} plan={plan} />
          <Heading text={msg('co.src.secMoney')} />
          <SourcesMoney
            past
            src={sourcesSheet(plan, settlement.grossSatang, settlement.ownerSatang)}
            plan={plan}
            saleTotalSatang={settlement.grossSatang}
            owes={owes}
            debt={<PayDebts plan={plan} saleId={saleId} debts={money.debts} />}
          />
        </>
      ) : null}
    </FarmScreen>
  );
}
