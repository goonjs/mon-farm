/**
 * /v2/sale/<id>/info — ข้อมูลการขาย (E05-S06 SH-2, SH-6, mockup e05-s06-history.html): one page that only
 * reads. The head facts, who has been paid and when, the rubber point by point and every pile of money (the
 * same pieces as the payment page's "ดูที่มา"). Ticking stays on the payment page: a row not yet paid goes there.
 */

import { useRouter, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { buyerCheck, saleFigures } from '../../core/finance/buyer-check';
import { sourcesSheet } from '../../core/finance/closeout';
import { formatSatang } from '../../core/finance/money';
import { paymentStatus, type PaymentStatus } from '../../core/finance/payments';
import { buyerOwes } from '../../core/finance/pending-repays';
import { rowConflicts, settled } from '../../core/finance/sale-history';
import { salePiles, type SalePile } from '../../core/finance/sale-unpaid';
import { formatSaleDate } from '../../core/master';
import { useSaleCounts } from '../../finance/use-live-sales';
import { useI18n, useT } from '../../i18n';
import { useTheme } from '../../theme';
import { AlertIcon, AppText, Button, cardStyle, Check, ChevronRight, Chip } from '../../ui';
import { FarmScreen } from '../farm/pieces';
import { PayDebts, PayRubber } from './closeout/pay-history';
import { Heading, SourcesMoney } from './closeout/summary-sources-sheet';
import { useCloseout } from './closeout/use-closeout';
import { Banner, useSaleView } from './pieces';

/** Bangkok clock time, "15:20". */
const clock = (at: number) => new Date(at + 7 * 3_600_000).toISOString().slice(11, 16);

export function SaleInfoScreen() {
  const t = useTheme();
  const msg = useT();
  const router = useRouter();
  const { era } = useI18n();
  const view = useSaleView();
  const co = useCloseout();
  const counts = useSaleCounts();
  const { money, fin } = co;
  const { saleId, state, events, master, nameOf, saleTitle } = view;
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

  const pileTitle = (p: SalePile) => (p.kind === 'owner' ? msg('info.ownerGot') : msg(p.kind === 'cash' ? 'info.payCash' : 'info.repayCash', { name: nameOf(p.workerId) }));
  const sub = (p: SalePile, s: PaymentStatus) => {
    if (s.conflict) return msg('v2s.tickConflict');
    if (!s.done) return msg(p.kind === 'cash' ? 'info.notPaid' : 'info.notReceived');
    return s.at ? `${day(s.at, null)} · ${clock(s.at)}` : '';
  };

  const owes = buyerOwes(log, counts, { ownerTransfer: (id) => (id === saleId ? money.ownerTransferSatang : undefined) }).find((o) => o.saleId === saleId);

  const paidRow = (p: SalePile) => {
    const s = status.get(p.id)!;
    // A row still to tick, or to tick again, leads to the payment page.
    const todo = !settled(s);
    // What the buyer owes today on this row, as on the payment page — never the gap at tick time.
    const owesHere = !s.done ? 0 : p.kind === 'owner' ? (owes?.transferSatang ?? 0) : p.kind === 'repay' ? (owes?.cash.find((c) => c.workerId === p.workerId)?.satang ?? 0) : 0;
    return (
      <Pressable
        key={p.id}
        testID={`paid-row-${p.id}`}
        accessibilityRole="checkbox"
        aria-checked={s.done}
        accessibilityState={{ checked: s.done, disabled: !todo }}
        disabled={!todo}
        onPress={pay}
        style={{
          ...cardStyle(t),
          minHeight: t.target.min,
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.space.md,
          padding: t.space.md,
          borderWidth: s.done ? t.border.thick : t.border.hair,
          borderColor: s.done ? t.color.accept : t.color.ruleStrong,
          backgroundColor: s.done ? t.color.acceptSunk : t.color.surfaceRaised,
        }}
      >
        <View style={{ width: 28, height: 28, borderRadius: t.radius.sm, borderWidth: t.border.thick, borderColor: s.done ? t.color.accept : t.color.ruleStrong, backgroundColor: s.done ? t.color.accept : t.color.surfaceRaised, alignItems: 'center', justifyContent: 'center' }}>
          {s.done ? <Check color={t.color.inkInverse} size={12} /> : null}
        </View>
        <View style={{ flex: 1, gap: t.space.xxs }}>
          <AppText style={{ fontWeight: t.font.weight.bold }}>{pileTitle(p)}</AppText>
          <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>{sub(p, s)}</AppText>
          {owesHere > 0 ? <AppText variant="bodySm" style={{ color: t.color.warn }}>{msg('rp.pay.owes', { amount: formatSatang(owesHere) })}</AppText> : null}
          {s.recheck ? (
            <AppText variant="bodySm" style={{ color: t.color.warn }}>{`${msg('v2s.recheck')} · ${msg('info.nowAmount', { amount: formatSatang(p.satang) })}`}</AppText>
          ) : null}
        </View>
        <Text style={{ flexShrink: 0, fontFamily: t.font.family.sans, fontSize: t.font.size.headingMd, fontWeight: t.font.weight.black, fontVariant: ['tabular-nums'], color: t.color.ink }}>
          {formatSatang(s.done ? (s.amountAtMarkSatang ?? p.satang) : p.satang)}
        </Text>
        {todo ? <ChevronRight color={t.color.inkSoft} size={14} /> : null}
      </Pressable>
    );
  };

  return (
    <FarmScreen
      title={title}
      subtitle={saleTitle}
      fallback={fallback}
      testID="sale-info"
      footer={
        cancelled ? null : (
          <Button testID="info-go-pay" size="large" variant="primary" onPress={pay}>
            {msg('info.goPay')}
          </Button>
        )
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs }}>
        <Chip
          tone={view.closed ? 'accept' : cancelled ? 'neutral' : 'warn'}
          label={msg(cancelled ? 'hist.cancelled' : view.closed ? 'status.closed' : 'hist.waiting')}
          testID="info-status"
        />
        {matched ? <Chip tone="accept" label={msg('hist.matched')} /> : null}
        {piles.length ? (
          <Chip tone={done === piles.length ? 'accept' : 'warn'} label={done === piles.length ? msg('hist.paidAll') : msg('hist.paidN', { done, total: piles.length })} />
        ) : null}
        {conflict ? <Chip tone="reject" label={msg('hist.conflict')} /> : null}
      </View>
      <View testID="info-head" style={{ ...cardStyle(t), padding: t.space.md, gap: t.space.xs }}>
        {facts.map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: t.space.sm }}>
            <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>{label}</AppText>
            <AppText variant="bodySm" style={{ marginLeft: 'auto', fontWeight: t.font.weight.bold }}>{value}</AppText>
          </View>
        ))}
      </View>
      {state.priceConflict ? <Banner tone="bad" icon={(c) => <AlertIcon color={c} size={14} />} title={msg('pc.chip')} lines={[msg('pc.payLine')]} testID="info-price-conflict" /> : null}
      {!state.price && !state.priceConflict ? <AppText variant="bodySm">{msg('hist.noPrice')}</AppText> : null}
      {piles.length ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.space.sm }}>
            <AppText style={{ fontWeight: t.font.weight.bold }}>{msg('info.whoPaid')}</AppText>
            <AppText testID="info-paid-count" variant="bodySm" style={{ color: t.color.inkSoft }}>
              {done === piles.length ? msg('hist.paidAll') : msg('hist.paidN', { done, total: piles.length })}
            </AppText>
          </View>
          {piles.map(paidRow)}
        </>
      ) : null}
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
