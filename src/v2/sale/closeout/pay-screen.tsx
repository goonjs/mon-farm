/**
 * E05-S11 · จ่ายเงิน · ปิดการขาย (CO-10, CO-25; mockup A9, A19, A20).
 *
 * The deductions are recorded by now ("ยืนยันยอด"), so the plan is built
 * from the recorded lines (no draft) and every amount a tick carries comes
 * from `useSaleMoney`, as PaymentBody (money-screens.tsx, E05-S05/S10) did.
 * Every rule of that page is kept here:
 *
 * - one tick per pile with real money; payee ids are the tapper id,
 *   OWNER_PAYEE and `debt-cash-<tapperId>` (buyer-split / cash-from-share);
 *   a tick is a `payment_mark_set` (paymentMarkPayload) at paymentTarget;
 * - "ต้องตรวจใหม่" when the amount changed since the tick;
 * - ticks in conflict lock every tick and the close (D-29), counting only
 *   rows on the page; a worker deducted over the share locks their tick, the
 *   owner's and the close (D-61) — and so does a double deduction from two
 *   devices, or recorded lines the plan calls invalid (the debt deleted
 *   after; owner 2026-11-01 (A), `payBlocks`): the summary fixes each;
 * - close only when the piles add up and the rounding was answered; closing
 *   with unticked rows is allowed (SET-6); ticks stay open after close;
 * - closing marks the sale closing, sets it completed and dismisses to the
 *   list in one navigation.
 *
 * New (CO-10/CO-25): a worker with no cash today gets an info line, not a
 * tick (Q5); the transfer says "ส่วนสวน + ↘ คืนหนี้" apart (D-85); unticked
 * repayments carry "รอรับโอน" / "รอรับเงินสด"; a cash-from-share repayment
 * ticks together with that worker's cash (and can be unticked alone, A20).
 *
 * E06-S08 (P1, P2 · PR-16, PR-17, PR-20 · D-87): under the owner's transfer
 * and each buyer-split repayment, "ได้น้อยกว่านี้ ›" records what really came
 * in (the tick keeps the row amount, plus `receivedSatang`); a short tick
 * carries "คนซื้อค้างสวน ฿ X". A cash-from-share repayment instead gets
 * "ไม่ได้หยิบ / หยิบไม่ครบ ›", which shrinks the deduction itself
 * (`debt_payment_changed`), so the worker's ticks ask for a recheck. ดูที่มา
 * opens the summary's sources sheet with this sale's คนซื้อค้างสวน.
 */

import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { projectAccounts } from '../../../core/finance/accounts';
import { payBlocks, pendingRepays, sourcesSheet, type CloseoutPlan } from '../../../core/finance/closeout';
import { projectDebts } from '../../../core/finance/debts';
import { buyerOwes, routeFixWrites } from '../../../core/finance/pending-repays';
import { financeStore } from '../../../store/finance';
import { compactMoneyParts } from '../../../core/compact-money';
import { overDeducted, pilesCheck } from '../../../core/finance/deduct';
import { formatSatang } from '../../../core/finance/money';
import { OWNER_PAYEE, paymentMarkPayload, paymentStatus, paymentTarget, salePaymentConflicts } from '../../../core/finance/payments';
import { BANKS } from '../../../core/finance/promptpay';
import { formatSaleDate } from '../../../core/master';
import type { DebtPaymentMethod } from '../../../core/finance/types';
import { canComplete } from '../../../core/sale-status';
import { useInFlight } from '../../../finance/use-in-flight';
import { useSaleCounts } from '../../../finance/use-live-sales';
import { useI18n, useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { AlertIcon, AppText, BankIcon, BottomSheet, Button, cardStyle, Check, Chip, ClockIcon, CompactMoney, InfoIcon } from '../../../ui';
import { PickAmountSheet, ReceivedAmountSheet } from '../../money/received-sheet';
import type { TapperMoney } from '../../money/sale/use-sale-money';
import { FarmScreen } from '../../farm/pieces';
import { V2_HOME } from '../../routes';
import { Banner, IconLine, markClosing, useSaleView } from '../pieces';
import { SourcesPill } from './summary-cards';
import { PayDebts, PayRubber } from './pay-history';
import { SourcesSheet } from './summary-sources-sheet';
import { WarnMark } from './summary-parts';
import { useShareSplit } from './cash-pieces';
import { UnpaySheet } from './unpay-sheet';
import { pricePayload } from '../../../core/price';
import { conflictTappers, PickPriceRow, PriceConflictSheet } from '../price-conflict';
import { settlePoints } from '../../../core/point-settle';
import { useCloseout } from './use-closeout';

const baht = formatSatang;
const signedBaht = (s: number) => `${s < 0 ? '−' : '+'}${baht(Math.abs(s))}`;
/** "8,500" / "12.54k": the chip's short figure (summary-lines). */
const short = (s: number) => {
  const p = compactMoneyParts(s);
  return `${p.sign}${p.digits}${p.unit}`;
};

/** Remounts its child after a finance write, so every money hook reads the log again. */
function Fresh({ children }: { children: (bump: () => void) => ReactNode }) {
  const [v, setV] = useState(0);
  return <View key={v} style={{ flex: 1 }}>{children(() => setV((x) => x + 1))}</View>;
}

export function CloseoutPayScreen() {
  return <Fresh>{(bump) => <PayBody bump={bump} />}</Fresh>;
}

type Row =
  | { readonly kind: 'cash'; readonly id: string; readonly tp: TapperMoney; readonly satang: number }
  | { readonly kind: 'info'; readonly id: string; readonly tp: TapperMoney }
  | { readonly kind: 'repay'; readonly id: string; readonly tp: TapperMoney; readonly satang: number; readonly picked: boolean }
  | { readonly kind: 'owner'; readonly id: string; readonly satang: number };

/** Ledger links (`?fix=`) already acted on: the page remounts after each write (Fresh), so this lives outside it. */
const spentFix = new Set<string>();

function PayBody({ bump }: { bump: () => void }) {
  const t = useTheme();
  const msg = useT();
  const router = useRouter();
  const view = useSaleView();
  const co = useCloseout();
  const { money, fin } = co;
  // One money write at a time: a double tap must not write twice (review #4).
  const flight = useInFlight();
  const [sources, setSources] = useState(false);
  const { era } = useI18n();
  // E06-S08: the "ได้น้อยกว่านี้" sheet (by payee id) and the pick-fix sheet (by worker id).
  const [lessFor, setLessFor] = useState<string | null>(null);
  /** PR-17 / PR-19: the repayment stayed with this worker — picked (from the pile) or handed (the buyer gave it). */
  const [fixFor, setFixFor] = useState<{ workerId: string; mode: 'picked' | 'handed'; methods: readonly DebtPaymentMethod[] } | null>(null);
  /** The owner's transfer carried several workers' repayments: whom did the buyer hand it to? */
  const [chooseFix, setChooseFix] = useState(false);
  // E05-S05 UP-1: the tapper whose ticked cash asks before it is unticked.
  const [unpayFor, setUnpayFor] = useState<string | null>(null);
  // E04-S11 PC (C4): the price pick, while two prices stand.
  const [pcOpen, setPcOpen] = useState(false);
  const counts = useSaleCounts();
  // From the ledger (M10 / PR-19): `?fix=<workerId>&how=<transfer|cash|picked>` opens the fix sheet once.
  const params = useLocalSearchParams<{ fix?: string; how?: string; at?: string }>();
  const paramKey = params.fix ? `${view.saleId}|${params.fix}|${params.how ?? ''}|${params.at ?? ''}` : '';
  const paramDone = !paramKey || spentFix.has(paramKey);
  const shareSplit = useShareSplit();
  const { saleId, state, master, append, saleTitle } = view;
  const title = msg('cop.payPageTitle');
  const subtitle = state.saleStatus === 'draft' ? msg('v2s.draftOf', { title: saleTitle }) : saleTitle;
  const settlement = money.settlement;
  const roundingMode = money.rounding.choice.asked ? money.rounding.choice.mode : 'none';
  // The truth on this page: the plan from the recorded lines only (no draft; nothing recorded = 0).
  const plan: CloseoutPlan | null = co.recordedPlan ?? null;
  // E04-S11 PC-3 (mockup C4): while two prices stand there is no money to tick or close on — not even
  // after close, when the second price arrived late (E05-S05 PM-6). The pick settles it, here too.
  if (view.ready && master && state.priceConflict) {
    const heads = state.priceConflict;
    const { events: saleEvents, day, nameOf } = view;
    const totalAt = (satangPerKg: number) => settlePoints(saleEvents, { ...state, price: { satangPerKg, indexRef: '' }, priceConflict: null }, master, day).grossSatang;
    const dim = (id: string, label: string) => (
      <Pressable
        key={id}
        testID={`tick-${id}`}
        accessibilityRole="checkbox"
        aria-checked={false}
        disabled
        accessibilityState={{ checked: false, disabled: true }}
        style={{ ...cardStyle(t), minHeight: t.target.min, flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.md, borderWidth: t.border.hair, borderColor: t.color.ruleStrong, opacity: 0.6 }}
      >
        <View style={{ width: 28, height: 28, borderRadius: t.radius.sm, borderWidth: t.border.thick, borderColor: t.color.ruleStrong }} />
        <View style={{ flex: 1, gap: t.space.xxs }}>
          <AppText style={{ fontWeight: t.font.weight.bold }}>{label}</AppText>
          <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>{msg('pc.wait')}</AppText>
        </View>
        <Text testID={`tick-amt-${id}`} style={{ flexShrink: 0, fontFamily: t.font.family.sans, fontSize: t.font.size.headingMd, fontWeight: t.font.weight.black, color: t.color.inkSoft }}>
          —
        </Text>
      </Pressable>
    );
    return (
      <FarmScreen
        title={title}
        subtitle={subtitle}
        fallback={'/v2/sales' as Href}
        testID="payment"
        footer={
          <View testID="pay-footer" style={{ gap: t.space.sm }}>
            <Button testID="pay-buyer-view" size="large" onPress={() => router.push(`/v2/sale/${saleId}/buyer-view?recorded=1` as Href)}>
              {msg('cop.showBuyer')}
            </Button>
            <Button testID="pc-blocked" size="large" shape="rect" variant="primary" disabled onPress={() => undefined}>
              {msg('pc.blocked')}
            </Button>
          </View>
        }
        overlay={
          pcOpen ? (
            <PriceConflictSheet
              heads={heads}
              totalAt={totalAt}
              deviceId={fin.deviceId}
              onChoose={(satang) => {
                setPcOpen(false);
                append({ kind: 'sys', payload: pricePayload(state, satang) });
              }}
              onClose={() => setPcOpen(false)}
            />
          ) : null
        }
      >
        <Banner tone="bad" icon={(c) => <AlertIcon color={c} size={14} />} title={msg('pc.chip')} lines={[msg('pc.payLine')]} testID="pay-price-conflict" />
        <PickPriceRow n={heads.length} divider={false} onPress={() => setPcOpen(true)} />
        {conflictTappers(saleEvents, master, day).map((tp) => dim(tp.id, msg('cop.paidCash', { name: nameOf(tp.id) })))}
        {dim(OWNER_PAYEE, msg('cop.ownerGot'))}
      </FarmScreen>
    );
  }
  const ready = view.ready && master && money.loaded && settlement && fin.events !== null && plan;
  if (!ready || !settlement || fin.events === null || !plan) return <FarmScreen title={title} subtitle={subtitle} fallback={'/v2/sales' as Href} />;
  const events = fin.events;

  const s = settlement;
  const accounts = projectAccounts(events);
  const choice = accounts.choiceFor(saleId);
  const account = choice?.kind === 'account' ? accounts.accounts.find((a) => a.id === choice.accountId) : undefined;
  const isOver = (tp: TapperMoney) => overDeducted(tp.debtDeductedSatang + tp.nettedSatang, tp.shareSatang, tp.nettedSatang);
  // Owner 2026-11-01 (A): a double deduction (two devices) or recorded lines the plan calls invalid lock like D-61.
  const blocks = payBlocks(plan);
  const bad = (tp: TapperMoney) => isOver(tp) || blocks.some((b) => b.id === tp.id);
  const over = money.tappers.some(bad);
  // The D-61 banner for an over-deduction that is not a double (a double says so in its own banner).
  const overBanner = money.tappers.some((tp) => isOver(tp) && !blocks.some((b) => b.id === tp.id && b.why === 'double'));
  const lines = (id: string) => (money.debts.get(id)?.payments ?? []).filter((x) => x.saleId === saleId && !x.deleted && x.counts);
  const cashRepaid = (id: string) => lines(id).filter((x) => x.method === 'cash-from-share' || x.method === 'buyer-split');

  const rows: Row[] = [
    ...money.tappers.flatMap((tp): Row[] => {
      const ps = cashRepaid(tp.id);
      const own: Row = tp.cashSatang > 0 ? { kind: 'cash', id: tp.id, tp, satang: tp.cashSatang } : { kind: 'info', id: tp.id, tp };
      return ps.length
        ? [own, { kind: 'repay', id: `debt-cash-${tp.id}`, tp, satang: ps.reduce((a, x) => a + x.amountSatang, 0), picked: ps.some((x) => x.method === 'cash-from-share') }]
        : [own];
    }),
    { kind: 'owner', id: OWNER_PAYEE, satang: money.ownerTransferSatang },
  ];
  const payees = rows.filter((r): r is Exclude<Row, { kind: 'info' }> => r.kind !== 'info');
  const status = new Map(payees.map((p) => [p.id, paymentStatus(events, saleId, p.id, p.satang)]));
  const st = (id: string) => status.get(id)!;
  // Only rows on the page block: a hidden zero-cash row or a gone repayment must not keep the sale from closing.
  const conflicts = salePaymentConflicts(events, saleId).filter((id) => payees.some((p) => p.id === id));

  const sum = (m: DebtPaymentMethod) => money.tappers.reduce((a, tp) => a + lines(tp.id).filter((x) => x.method === m).reduce((y, x) => y + x.amountSatang, 0), 0);
  const piles = pilesCheck([...money.tappers.map((tp) => ({ satang: tp.cashSatang })), { satang: money.ownerTransferSatang }, { satang: sum('cash-from-share') }, { satang: sum('buyer-split') }], s.grossSatang);
  const canClose = piles.ok && money.rounding.ready && conflicts.length === 0 && !over;
  const closed = view.closed;
  const closeSale = () => {
    if (!canClose) return;
    // E15-S07 HE-3: home at once, where the start tile shows S4 or S5. One navigation, no timing:
    // home is not in the sale's stack, so dismissTo pops the whole sale and back never reaches a
    // live counter (review #2, N3).
    markClosing(saleId);
    if (canComplete(state)) append({ kind: 'sys', payload: { t: 'sale_status_set', status: 'completed' } });
    router.dismissTo(V2_HOME);
  };

  const mark = async (id: string, amount: number, done: boolean, unpayReason?: string) => {
    const cur = st(id);
    await fin.write(paymentTarget(saleId, id), cur.head, paymentMarkPayload(saleId, id, done, amount, undefined, unpayReason));
  };
  /** The repayment that unticks with this tapper's cash (A20), or undefined. */
  const pairedRepay = (wid: string) => {
    const repay = payees.find((p) => p.kind === 'repay' && p.tp.id === wid && p.picked);
    return repay && st(repay.id).done && !st(repay.id).conflict ? repay : undefined;
  };
  /** Bangkok clock time of a tick, "03:19". */
  const clock = (at: number) => new Date(at + 7 * 3_600_000).toISOString().slice(11, 16);
  /** A tap on a tick card: a tapper's ticked cash asks first (UP-1); everything else ticks at once. */
  const tap = (row: Exclude<Row, { kind: 'info' }>) => {
    if (row.kind === 'cash' && st(row.id).done) return setUnpayFor(row.id);
    void tick(row, !st(row.id).done);
  };
  const tick = (row: Exclude<Row, { kind: 'info' }>, done: boolean, unpayReason?: string) =>
    flight.run(async () => {
      await mark(row.id, row.satang, done, unpayReason);
      // A20: the farm lifts the repayment out while paying the worker — both tick together.
      if (row.kind === 'cash') {
        const repay = payees.find((p) => p.kind === 'repay' && p.tp.id === row.id && p.picked);
        if (repay && st(repay.id).done !== done && !st(repay.id).conflict) await mark(repay.id, repay.satang, done, unpayReason);
      }
      bump();
    });
  // Ticks stay open after close (owner 2026-10-10); none while ticks conflict (D-29) or for a
  // tapper deducted over the share (D-61). The owner's tick waits on any over-deducted tapper:
  // route-3 repayments ride on his transfer (review F6).
  const locked = (row: Exclude<Row, { kind: 'info' }>) => conflicts.length > 0 || flight.busy || (row.kind === 'owner' ? over : bad(row.tp));

  const pending = pendingRepays(plan, { owner: st(OWNER_PAYEE).done, debtCash: (wid) => status.get(`debt-cash-${wid}`)?.done ?? false });
  const pendingTransfer = pending.filter((p) => p.how === 'transfer').reduce((a, p) => a + p.satang, 0);
  const pendingCash = (wid: string) => pending.filter((p) => p.how === 'cash' && p.workerId === wid).reduce((a, p) => a + p.satang, 0);
  const transferOn = plan.workers.filter((w) => w.route === 'transfer-with-owner' && w.routeSatang > 0);
  const repayName = transferOn.length === 1 ? transferOn[0].name : '';
  const src = sourcesSheet(plan, s.grossSatang, s.ownerSatang);
  // Today's transfer is known here, so the buyer owes against it (review 2026-11-01); cancelled sales owe nothing.
  const owes = buyerOwes(events, counts, { ownerTransfer: (id) => (id === saleId ? money.ownerTransferSatang : undefined) }).find((o) => o.saleId === saleId);
  const dateText = state.startedTs === null ? '' : formatSaleDate(state.startedTs, state.day, era);
  const balance = (wid: string) => money.debts.get(wid)?.balanceSatang ?? 0;
  const routeLines = (wid: string, methods: readonly DebtPaymentMethod[]) => lines(wid).filter((x) => methods.includes(x.method));
  // The owner's transfer carries every transfer-with-owner repayment: one worker is named, several are chosen from.
  const transferWorker = transferOn.length === 1 ? { id: transferOn[0].id, name: transferOn[0].name } : null;
  const transferNames = transferOn.map((w) => w.name).join(msg('co.and'));
  const buyerName = state.parties?.buyer ?? '';

  const saveLess = (row: Exclude<Row, { kind: 'info' }>, received: number) =>
    flight.run(async () => {
      await fin.write(paymentTarget(saleId, row.id), st(row.id).head, paymentMarkPayload(saleId, row.id, true, row.satang, received));
      setLessFor(null);
      bump();
    });
  const saveFix = (wid: string, methods: readonly DebtPaymentMethod[], kept: number) =>
    flight.run(async () => {
      // Heads read fresh from the store: a sync may have moved the lines since this page read them.
      const fresh = projectDebts(await financeStore.load(), counts).get(wid);
      const ls = (fresh?.payments ?? [])
        .filter((x) => x.saleId === saleId && !x.deleted && x.counts && methods.includes(x.method))
        .map((x) => ({ id: x.id, headEventId: x.headEventId, amountSatang: x.amountSatang }));
      for (const w of routeFixWrites(ls, kept)) await fin.write(w.id, w.base, w.payload);
      closeFix();
      bump();
    });
  /** PR-19: the buyer handed the repayment to the worker — shrink that worker's deduction on its route (D-87). */
  const handedTo = (wid: string, methods: readonly DebtPaymentMethod[]) => {
    setLessFor(null);
    setChooseFix(false);
    if (routeLines(wid, methods).length) setFixFor({ workerId: wid, mode: 'handed', methods });
  };
  const fixAtSale = (row: Exclude<Row, { kind: 'info' }>) => {
    if (row.kind === 'repay') return handedTo(row.tp.id, ['buyer-split', 'cash-from-share']);
    if (transferWorker) return handedTo(transferWorker.id, ['transfer-with-owner']);
    setLessFor(null);
    if (transferOn.length > 1) setChooseFix(true);
  };
  const fromParams: typeof fixFor =
    !params.fix || paramDone
      ? null
      : params.how === 'picked'
        ? { workerId: params.fix, mode: 'picked', methods: ['cash-from-share'] }
        : params.how === 'transfer'
          ? { workerId: params.fix, mode: 'handed', methods: ['transfer-with-owner'] }
          : params.how === 'cash'
            ? { workerId: params.fix, mode: 'handed', methods: ['buyer-split', 'cash-from-share'] }
            : null;
  const activeFix = fixFor ?? fromParams;
  /** Close the fix sheet; the ledger's params are spent, so a remount (bump) does not open it again. */
  const closeFix = () => {
    setFixFor(null);
    if (paramKey) spentFix.add(paramKey);
  };

  const cashSub = (tp: TapperMoney) => {
    const w = plan.workers.find((x) => x.id === tp.id);
    const picked = lines(tp.id).some((x) => x.method === 'cash-from-share');
    const base = !tp.debtDeductedSatang
      ? msg('cop.subShare', { share: baht(tp.shareSatang) })
      : picked
        ? msg('cop.subPicked', { name: tp.name, pile: baht(tp.shareSatang), debt: baht(tp.debtDeductedSatang) })
        : msg('cop.subDebt', { share: baht(tp.shareSatang), debt: baht(tp.debtDeductedSatang) });
    const adjust = money.rounding.choice.asked ? tp.adjustSatang : 0;
    if (adjust) return `${base} ${msg('cop.subRound', { amount: signedBaht(adjust) })}`;
    if (money.rounding.choice.asked && roundingMode === 'none' && (w?.cashBeforeSatang ?? tp.cashBeforeSatang) % 100 !== 0) return `${base} ${msg('cop.subNoRound')}`;
    return base;
  };

  const sub = (text: string, testID: string, tone?: string) => (
    <Text testID={testID} style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, color: tone ?? t.color.inkSoft }}>
      {text}
    </Text>
  );
  const chip = (text: string, testID: string) => (
    <View testID={testID} style={{ alignSelf: 'flex-start', backgroundColor: t.color.warnSunk, borderRadius: t.radius.pill, paddingHorizontal: t.space.sm, paddingVertical: t.space.xxs }}>
      <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodySm, fontWeight: t.font.weight.bold, color: t.color.warn }}>{text}</Text>
    </View>
  );

  const owesChip = (satang: number, testID: string) => (
    <View testID={testID} style={{ alignSelf: 'flex-start', backgroundColor: t.color.warnSunk, borderRadius: t.radius.pill, paddingHorizontal: t.space.sm, paddingVertical: t.space.xxs }}>
      <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold, color: t.color.warn }}>
        {`${msg('rp.pay.owes', { amount: '' }).trim()} `}
        <CompactMoney satang={satang} color={t.color.warn} />
      </Text>
    </View>
  );
  /** A small text link under a tick card: its own 48-tall target, outside the checkbox. */
  const linkUnder = (label: string, testID: string, disabled: boolean, onPress: () => void) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={{ alignSelf: 'flex-start', minHeight: t.target.min, justifyContent: 'center', paddingHorizontal: t.space.md }}
    >
      <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, fontWeight: t.font.weight.bold, color: disabled ? t.color.inkFaint : t.color.action }}>{label}</Text>
    </Pressable>
  );

  const card = (row: Exclude<Row, { kind: 'info' }>) => {
    const ps = st(row.id);
    const titleText =
      row.kind === 'cash' ? msg('cop.paidCash', { name: row.tp.name }) : row.kind === 'repay' ? msg('cop.gotRepayCash', { name: row.tp.name }) : msg('cop.ownerGot');
    const body: ReactNode[] = [];
    if (row.kind === 'cash') {
      body.push(sub(cashSub(row.tp), `pay-sub-${row.id}`));
      // Owner Q4: netting under the tapper's tick, ↗ orange (CO-15 / D-85).
      if (row.tp.nettedSatang > 0) body.push(sub(`↗ ${msg('cop.netted', { amount: short(row.tp.nettedSatang) })}`, `pay-net-${row.id}`, t.color.debtOut));
    }
    if (row.kind === 'repay') {
      body.push(sub(row.picked ? msg('cop.viaPicked', { dir: '↘', name: row.tp.name }) : msg('cop.viaSplit', { dir: '↘' }), `pay-sub-${row.id}`, t.color.debtIn));
      const wait = pendingCash(row.tp.id);
      if (!ps.done && wait) body.push(chip(msg('cop.waitCash', { dir: '↘', amount: short(wait) }), `pay-chip-${row.id}`));
      if (ps.done && row.picked && status.get(row.tp.id)?.done) body.push(sub(msg('cop.tickedWith', { name: row.tp.name }), `pay-with-${row.id}`));
    }
    if (row.kind === 'owner') {
      if (money.rounding.transferInSatang) {
        // A9: the repayment on its own line, blue — never broken inside a word.
        // the "+" leads the repay line, so it never hangs alone at the end of the share line
        body.push(sub(shareSplit(s.ownerSatang, money.rounding.result.ownerSatang - s.ownerSatang), `pay-sub-${row.id}`));
        body.push(sub(`+ ${msg('cop.ownerSplitRepay', { dir: '↘', name: repayName, repay: baht(money.rounding.transferInSatang) })}`, `pay-sub-${row.id}-repay`, t.color.debtIn));
      }
      if (!ps.done && pendingTransfer) body.push(chip(msg('cop.waitTransfer', { dir: '↘', amount: short(pendingTransfer) }), `pay-chip-${row.id}`));
      if (account) {
        body.push(
          <IconLine key="acct" icon={(c) => <BankIcon color={c} size={12} />}>
            {`${BANKS.find((b) => b.code === account.bankCode)?.name ?? account.label} ••${account.accountNo.slice(-4)}`}
          </IconLine>,
        );
      }
    }
    if (ps.done && ps.at) {
      body.push(
        <IconLine key="at" icon={(c) => <ClockIcon color={c} size={12} />}>
          {msg('cop.tickedAt', { time: clock(ps.at) })}
        </IconLine>,
      );
    }
    if (ps.recheck) body.push(<IconLine key="re" icon={(c) => <AlertIcon color={c} size={12} />}>{msg('v2s.recheck')}</IconLine>);
    // E06-S08 P2: what the buyer still owes on this tick (never on a cash-from-share repayment).
    const receivable = row.kind === 'owner' || (row.kind === 'repay' && !row.picked);
    // What the buyer owes TODAY on this row (buyerOwes, re-review B3) — never the stale gap at tick time.
    const owesHere = row.kind === 'owner' ? (owes?.transferSatang ?? 0) : row.kind === 'repay' ? (owes?.cash.find((c) => c.workerId === row.tp.id)?.satang ?? 0) : 0;
    if (receivable && ps.done && owesHere > 0) body.push(owesChip(owesHere, `pay-owes-${row.id}`));
    const off = locked(row);
    const link = receivable
      ? linkUnder(`${msg('rp.pay.less')} ›`, `pay-less-${row.id}`, off, () => setLessFor(row.id))
      : row.kind === 'repay' && row.picked
        ? linkUnder(`${msg('rp.pay.pickFix')} ›`, `pay-pickfix-${row.id}`, off, () => setFixFor({ workerId: row.tp.id, mode: 'picked', methods: ['cash-from-share'] }))
        : null;
    return (
      <View key={row.id} style={{ gap: t.space.xxs }}>
      <Pressable
        testID={`tick-${row.id}`}
        accessibilityRole="checkbox"
        aria-checked={ps.done}
        disabled={off}
        accessibilityState={{ checked: ps.done, disabled: off }}
        onPress={() => tap(row)}
        style={{
          ...cardStyle(t),
          minHeight: t.target.min,
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.space.md,
          padding: t.space.md,
          borderWidth: ps.done ? t.border.thick : t.border.hair,
          borderColor: ps.done ? t.color.accept : t.color.ruleStrong,
          backgroundColor: ps.done ? t.color.acceptSunk : t.color.surfaceRaised,
        }}
      >
        <View style={{ width: 28, height: 28, borderRadius: t.radius.sm, borderWidth: t.border.thick, borderColor: ps.done ? t.color.accept : t.color.ruleStrong, backgroundColor: ps.done ? t.color.accept : t.color.surfaceRaised, alignItems: 'center', justifyContent: 'center' }}>
          {ps.done ? <Check color={t.color.inkInverse} size={12} /> : null}
        </View>
        <View style={{ flex: 1, gap: t.space.xxs }}>
          <AppText style={{ fontWeight: t.font.weight.bold }}>{titleText}</AppText>
          {body.map((b, k) => (
            <View key={k}>{b}</View>
          ))}
        </View>
        <Text testID={`tick-amt-${row.id}`} style={{ flexShrink: 0, fontFamily: t.font.family.sans, fontSize: t.font.size.headingMd, fontWeight: t.font.weight.black, fontVariant: ['tabular-nums'], color: t.color.ink }}>
          {baht(row.satang)}
        </Text>
      </Pressable>
      {link}
      </View>
    );
  };

  return (
    <FarmScreen
      title={title}
      subtitle={subtitle}
      fallback={'/v2/sales' as Href}
      testID="payment"
      footer={
        <View testID="pay-footer" style={{ gap: t.space.sm }}>
          {/* Owner 2026-11-04: the buyer sheet (CO-20) opens from this page too; its กลับ comes back here, ticks are events.
              Owner 2026-11-07: a full-width button just above ปิดการขาย (style C), the same large size as on the cash page;
              no "ยังไม่ติ๊ก N รายการ" line (ticks were never required to close: canClose is the tally, rounding and locks). */}
          <Button testID="pay-buyer-view" size="large" onPress={() => router.push(`/v2/sale/${saleId}/buyer-view?recorded=1` as Href)}>
            {msg('cop.showBuyer')}
          </Button>
          {closed ? null : (
            <Button testID="close-sale" size="large" variant="primary" disabled={!canClose} icon={(c) => <Check color={c} size={14} />} onPress={closeSale}>
              {msg('cop.closeSale')}
            </Button>
          )}
        </View>
      }
      overlay={(() => {
        const unpayRow = unpayFor ? payees.find((p) => p.id === unpayFor) : undefined;
        if (unpayRow && unpayRow.kind === 'cash' && st(unpayRow.id).done) {
          const ps = st(unpayRow.id);
          return (
            <UnpaySheet
              name={unpayRow.tp.name}
              paidSatang={ps.amountAtMarkSatang ?? unpayRow.satang}
              paidAt={ps.at ? clock(ps.at) : ''}
              repaySatang={pairedRepay(unpayRow.id)?.satang ?? 0}
              onConfirm={(reason) => {
                setUnpayFor(null);
                void tick(unpayRow, false, reason);
              }}
              onClose={() => setUnpayFor(null)}
            />
          );
        }
        if (sources) return <SourcesSheet src={src} plan={plan} saleTotalSatang={s.grossSatang} owes={owes} history={{ debt: <PayDebts plan={plan} saleId={saleId} debts={money.debts} />, rubber: <PayRubber s={s} plan={plan} /> }} onClose={() => setSources(false)} />;
        const lessRow = lessFor ? payees.find((p) => p.id === lessFor) : undefined;
        if (lessRow && lessRow.kind !== 'cash') {
          const who = lessRow.kind === 'repay' ? { id: lessRow.tp.id, name: lessRow.tp.name } : transferWorker;
          // Owner row: nobody's repayment on the transfer → no "gave it to …"; several → named in the chooser.
          const name = who ? who.name : transferOn.length > 1 ? transferNames : null;
          return (
            <ReceivedAmountSheet
              kind={lessRow.kind === 'owner' ? 'transfer' : 'cash'}
              name={name}
              dateText={dateText}
              expectedSatang={lessRow.satang}
              debtSatang={who ? balance(who.id) : 0}
              buyer={lessRow.kind === 'owner' ? buyerName : undefined}
              names={lessRow.kind === 'owner' ? transferNames : undefined}
              onSave={(received) => void saveLess(lessRow, received)}
              onFixAtSale={() => fixAtSale(lessRow)}
              onClose={() => setLessFor(null)}
            />
          );
        }
        if (chooseFix) {
          return (
            <BottomSheet open onClose={() => setChooseFix(false)} title={msg('rp.fix.choose')} testID="pay-fix-choose" closeLabel={msg('rp.sheet.close')}>
              <View style={{ gap: t.space.sm }}>
                {transferOn.map((w) => (
                  <Button key={w.id} testID={`pay-fix-choose-${w.id}`} size="large" onPress={() => handedTo(w.id, ['transfer-with-owner'])}>
                    {w.name}
                  </Button>
                ))}
              </View>
            </BottomSheet>
          );
        }
        const fixTp = activeFix ? money.tappers.find((tp) => tp.id === activeFix.workerId) : undefined;
        // The page's locks hold for the fix too (conflicting ticks D-29, double / over-deducted D-61): fix those first.
        if (activeFix && fixTp && routeLines(fixTp.id, activeFix.methods).length && conflicts.length === 0 && !bad(fixTp)) {
          return (
            <PickAmountSheet
              mode={activeFix.mode}
              name={fixTp.name}
              dateText={dateText}
              deductedSatang={routeLines(fixTp.id, activeFix.methods).reduce((a, x) => a + x.amountSatang, 0)}
              debtNowSatang={balance(fixTp.id)}
              onSave={(kept) => void saveFix(fixTp.id, activeFix.methods, kept)}
              onClose={closeFix}
            />
          );
        }
        return null;
      })()}
    >
      <View testID="pay-step" style={{ gap: t.space.xs }}>
        <AppText variant="bodySm" style={{ fontWeight: t.font.weight.bold }}>{msg('cop.step')}</AppText>
        <View aria-hidden style={{ height: t.space.sm, borderRadius: t.radius.pill, backgroundColor: t.color.accept }} />
      </View>
      <View
        testID="pay-tally"
        style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, borderRadius: t.radius.lg, paddingLeft: t.space.md, paddingRight: t.space.xs, backgroundColor: piles.ok ? t.color.acceptSunk : t.color.warnSunk }}
      >
        {piles.ok ? <Check color={t.color.accept} size={14} /> : <WarnMark color={t.color.warn} size={14} />}
        <AppText style={{ flex: 1, fontWeight: t.font.weight.bold, color: piles.ok ? t.color.ink : t.color.warn }}>
          {piles.ok ? msg('cop.tallyOk') : msg('cop.tallyOff', { how: msg(piles.diffSatang < 0 ? 'cop.short' : 'cop.over'), amount: baht(Math.abs(piles.diffSatang)) })}
        </AppText>
        <SourcesPill testID="pay-sources-open" label={msg('cop.sources')} onPress={() => setSources(true)} />
      </View>
      {conflicts.length ? <Banner tone="bad" icon={(c) => <AlertIcon color={c} size={14} />} title={msg('v2s.tickConflict')} lines={[msg('v2s.tickConflictLine')]} testID="pay-conflict" /> : null}
      {overBanner ? <Banner tone="bad" icon={(c) => <AlertIcon color={c} size={14} />} title={msg('v2s.overTitle')} lines={[msg('v2s.overLine')]} testID="pay-over" /> : null}
      {blocks
        .filter((b) => b.why !== 'over')
        .map((b) => (
          <Banner
            key={b.id}
            tone="bad"
            icon={(c) => <AlertIcon color={c} size={14} />}
            title={b.why === 'double' ? msg('cop.doubleTitle', { name: b.name, n: b.devices }) : msg('cop.invalidTitle', { name: b.name })}
            lines={[msg('v2s.overLine')]}
            testID={`pay-${b.why}-${b.id}`}
          />
        ))}
      {rows.map((row) =>
        row.kind === 'info' ? (
          <View key={row.id} testID={`pay-info-${row.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingHorizontal: t.space.xs }}>
            <InfoIcon color={t.color.inkSoft} size={16} />
            <AppText variant="bodySm" style={{ flex: 1 }}>{msg('cop.noCash', { name: row.tp.name })}</AppText>
          </View>
        ) : (
          card(row)
        ),
      )}
      {closed ? <Chip tone="accept" label={msg('status.closed')} testID="sale-closed" /> : null}
    </FarmScreen>
  );
}
