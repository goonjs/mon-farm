/**
 * The money end of a v2 sale that the close-out (E05-S11, `closeout/`) did
 * not replace, on MONEY's logic (`use-sale-money`, the finance log):
 *
 * - CheckScreen (page 16, E05-S03, D-72): our figures for the buyer, one tap
 *   "ตรงกันทั้งหมด" or "ไม่ตรงกัน" + a reason. Settling waits for a price and
 *   for a tapper on every weighed point (D-63).
 * - ShowAccountScreen (page 17b/17c): the transfer, full screen, for the buyer.
 *
 * The settlement, rounding, tally and payment pages (17, 17a, 18, 18a, 19)
 * are now `closeout/` (summary, cash step, buyer view, pay page).
 * Every write is an event in the sale log or the finance log; offline.
 */

import { useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { projectAccounts } from '../../core/finance/accounts';
import { pricePayload } from '../../core/price';
import { buyerCheck, buyerCheckPayload, buyerCheckTarget, saleFigures } from '../../core/finance/buyer-check';
import type { Settlement } from '../../core/settle';
import { formatSatang } from '../../core/finance/money';
import { BANKS } from '../../core/finance/promptpay';
import { tapperOn } from '../../core/master';
import { settlePoints, unassignedPoints } from '../../core/point-settle';
import { saleTotals } from '../../core/totals';
import { basketList, saleRollup } from '../../core/sale-points';
import { useFinance } from '../../finance/use-finance';
import { useInFlight } from '../../finance/use-in-flight';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import {
  AlertIcon,
  AppText,
  BankIcon,
  BottomSheet,
  Button,
  cardStyle,
  Check,
  ChevronLeft,
  ChevronRight,
  Chip,
  CTA,
  IconTile,
  MoneyField,
  PinIcon,
  TextField,
  UsersIcon,
  FarmMateArt,
} from '../../ui';
import { useSaleMoney } from '../money/sale/use-sale-money';
import { FarmScreen } from '../farm/pieces';
import { Banner, IconLine, Kv, kgText, tapperTone, useSaleView } from './pieces';
import { conflictTappers, PickPriceRow, PriceConflictSheet } from './price-conflict';
import { PRICE_MAX_SATANG } from './sale-options';

const baht = formatSatang;

/** Remounts its child after a finance write, so every money hook reads the log again. */
function Fresh({ children }: { children: (bump: () => void) => ReactNode }) {
  const [v, setV] = useState(0);
  return <View key={v} style={{ flex: 1 }}>{children(() => setV((x) => x + 1))}</View>;
}

function Big({ value, unit, testID, size = 24, tone }: { value: string; unit?: string; testID?: string; size?: number; tone?: string }) {
  const t = useTheme();
  return (
    <Text testID={testID} style={{ fontFamily: t.font.family.sans, fontSize: Math.round(size * t.textScale), fontWeight: t.font.weight.black, fontVariant: ['tabular-nums'], color: tone ?? t.color.ink }}>
      {value}
      {unit ? <Text style={{ fontSize: t.font.size.bodySm, fontWeight: t.font.weight.regular, color: t.color.inkSoft }}> {unit}</Text> : null}
    </Text>
  );
}

function TotalRow({ label, value, unit, testID, size }: { label: string; value: string; unit?: string; testID?: string; size?: number }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', borderTopWidth: t.border.hair, borderTopColor: t.color.ruleFaint, paddingTop: t.space.sm, marginTop: t.space.xs }}>
      <AppText style={{ flexShrink: 1, fontWeight: t.font.weight.bold }}>{unit ? `${label} (${unit})` : label}</AppText>
      <Big value={value} testID={testID} size={size} />
    </View>
  );
}

function LinkRow({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  const t = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="link" onPress={onPress} style={{ minHeight: t.target.min, flexDirection: 'row', alignItems: 'center', gap: t.space.xs }}>
      <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodySm, fontWeight: t.font.weight.bold, color: t.color.action, textDecorationLine: 'underline' }}>{label}</Text>
      <ChevronRight color={t.color.action} size={7} />
    </Pressable>
  );
}

/**
 * Our figures for the sale (pages 16 and 18a): weight, price, baskets, the short
 * baskets and where each was weighed, then the sale total. Straight from the
 * settlement (D-15). `prefix` names the test ids so a screen's ids stay its own.
 */
export function SaleFigures({ s, prefix, children }: { s: Settlement; prefix: string; children?: ReactNode }) {
  const msg = useT();
  const { events, master, day, nameOf } = useSaleView();
  const shorts = basketList(events).filter((r) => r.status === 'live' && r.short);
  // A basket made of parts (topped up, or split between two points) is full but not one weighing: say where each part was.
  const joined = basketList(events).filter((r) => r.status === 'live' && !r.short && !r.part && (r.partsG?.length ?? 0) > 1);
  const placeOf = (pointId: string) => {
    const pt = master?.points.find((p) => p.id === pointId);
    return `${master?.properties.find((f) => f.id === pt?.propertyId)?.name ?? ''} ${pt?.name ?? ''}`;
  };
  const ownerOf = (pointId: string) => {
    const id = master ? tapperOn(master, pointId, day) : null;
    return id ? nameOf(id) : '';
  };
  return (
    <>
      <Kv label={msg('v2s.weight')} value={msg('v2f.kg', { n: kgText(s.totals.netG) })} testID={`${prefix}-weight`} />
      <Kv label={msg('v2s.priceLabel')} value={msg('v2s.perKg', { price: baht(s.satangPerKg) })} />
      <Kv label={msg('v2s.basketCount')} value={msg('sales.baskets', { n: s.totals.baskets })} testID={`${prefix}-baskets`} />
      <Kv label={msg('v2s.shortCount', { n: s.totals.shortBaskets })} value={msg('v2f.kg', { n: kgText(s.totals.shortNetG) })} testID={`${prefix}-short`} />
      {shorts.map((r) => (
        <Kv key={r.id} testID={`${prefix}-short-row`} indent tone="muted" label={ownerOf(r.pointId) ? msg('v2s.shortAtBy', { place: placeOf(r.pointId), n: r.basketNo, name: ownerOf(r.pointId) }) : msg('v2s.shortAt', { place: placeOf(r.pointId), n: r.basketNo })} value={msg('v2f.kg', { n: kgText(r.netG) })} />
      ))}
      {joined.length ? <Kv label={msg('v2s.joinedCount', { n: joined.length })} value={msg('v2f.kg', { n: kgText(joined.reduce((a, r) => a + r.netG, 0)) })} testID={`${prefix}-joined`} /> : null}
      {joined.map((r) => (
        <Kv
          key={r.id}
          testID={`${prefix}-joined-row`}
          indent
          tone="muted"
          label={msg('v2s.joinedAt', { n: r.basketNo, parts: (r.partsG ?? []).map((g, i) => msg('v2s.joinedPart', { point: master?.points.find((p) => p.id === r.partPoints?.[i])?.name ?? '', kg: kgText(g) })).join(' + ') })}
          value={msg('v2f.kg', { n: kgText(r.netG) })}
        />
      ))}
      {children}
      <TotalRow label={msg('v2s.saleTotal')} value={baht(s.grossSatang)} unit={msg('v2s.bahtUnit')} testID={`${prefix}-total`} size={26} />
    </>
  );
}

/** The top card of pages 16 and 17: title, then our figures (owner 2026-10-17, "the top card is very good"). */
function SaleCard({ s, title, subtitle, prefix, testID, children }: { s: Settlement; title: string; subtitle?: string; prefix: string; testID: string; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View testID={testID} style={{ ...cardStyle(t), padding: t.space.lg, gap: t.space.xxs }}>
      <AppText style={{ fontWeight: t.font.weight.bold, fontSize: t.font.size.headingMd }}>{title}</AppText>
      {subtitle ? <AppText variant="label">{subtitle}</AppText> : null}
      <SaleFigures s={s} prefix={prefix} />
      {children}
    </View>
  );
}

/** Each tapper's card: kg and money, then each point. `note` (E05-S13) adds how the pay was worked out. */
export function TapperCards({ s, prefix, note }: { s: Settlement; prefix: string; note?: (personId: string) => string }) {
  const t = useTheme();
  const msg = useT();
  const { events, master, day, nameOf } = useSaleView();
  if (!master) return null;
  const rollup = saleRollup(events, master, day);
  return (
    <View style={{ ...cardStyle(t), paddingHorizontal: t.space.lg }}>
      {s.perZone.map((z, i) => {
        const points = [...rollup.byPoint.entries()].filter(([p]) => tapperOn(master, p, day) === z.personId);
        return (
          <View key={z.zoneId} testID={`${prefix}-tapper-${z.personId}`} style={{ paddingVertical: t.space.sm, borderTopWidth: i ? t.border.hair : 0, borderTopColor: t.color.ruleFaint }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md }}>
              <IconTile tone={tapperTone(master, z.personId)} icon={() => <FarmMateArt id="people.tapper" />} />
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: t.font.weight.bold }}>{nameOf(z.personId)}</AppText>
                <IconLine icon={(c) => <PinIcon color={c} size={12} />}>{msg('pick.points', { n: points.length })}</IconLine>
              </View>
              {/* E05-S12: kg, then this tapper's own money on its own line (full baht, 2 decimals — compared with the buyer's slip, so no k/m). */}
              <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                <Big testID={`${prefix}-tapper-kg-${z.personId}`} value={msg('v2f.kg', { n: kgText(z.totals.netG) })} size={20} />
                <Text
                  testID={`${prefix}-tapper-money-${z.personId}`}
                  style={{ fontFamily: t.font.family.sans, fontSize: Math.round(16 * t.textScale), fontWeight: t.font.weight.bold, fontVariant: ['tabular-nums'], color: t.color.ink }}
                >
                  {msg('v2s.tapperMoney', { n: baht(z.grossSatang) })}
                </Text>
              </View>
            </View>
            {note ? (
              <AppText testID={`${prefix}-tapper-note-${z.personId}`} variant="bodySm" style={{ color: t.color.inkSoft, textAlign: 'right' }}>
                {note(z.personId ?? '')}
              </AppText>
            ) : null}
            {points.map(([pid, tot]) => {
              // Slip-style: point name + total kg, then indented rows "full N baskets … kg" and
              // "short N baskets … kg" in the same right-hand kg column (words, not colour, mark short).
              const num = { fontFamily: t.font.family.sans, fontVariant: ['tabular-nums' as const] };
              const sub = (key: 'v2s.chkFull' | 'v2s.chkShort', n: number, g: number, id: string) => (
                <View key={id} testID={`${id}-${pid}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.space.md, paddingLeft: t.space.xl }}>
                  <AppText variant="label" style={{ flex: 1 }}>{msg(key, { n })}</AppText>
                  <Text style={{ ...num, fontSize: t.font.size.bodySm, color: t.color.inkSoft }}>{msg('v2f.kg', { n: kgText(g) })}</Text>
                </View>
              );
              return (
                <View key={pid} testID={`${prefix}-point-${pid}`} style={{ paddingTop: t.space.sm, paddingLeft: t.space.xs, gap: t.space.xs }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.space.md }}>
                    <AppText variant="bodySm" style={{ flex: 1, color: t.color.ink }}>{master.points.find((x) => x.id === pid)?.name ?? ''}</AppText>
                    <Text style={{ ...num, fontSize: t.font.size.bodySm, fontWeight: t.font.weight.bold, color: t.color.ink }}>{msg('v2f.kg', { n: kgText(tot.netG) })}</Text>
                  </View>
                  {tot.standardBaskets ? sub('v2s.chkFull', tot.standardBaskets, tot.standardNetG, `${prefix}-full`) : null}
                  {tot.shortBaskets ? sub('v2s.chkShort', tot.shortBaskets, tot.shortNetG, `${prefix}-short`) : null}
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

// ── 16 · ตรวจยอดกับคนรับซื้อยาง ───────────────────────────────────────────────

export function CheckScreen() {
  return <Fresh>{(bump) => <CheckBody bump={bump} />}</Fresh>;
}

function CheckBody({ bump }: { bump: () => void }) {
  const t = useTheme();
  const msg = useT();
  const router = useRouter();
  const view = useSaleView();
  const money = useSaleMoney();
  const fin = useFinance();
  // One money write at a time: a double tap must not write twice (review #4).
  const flight = useInFlight();
  const { saleId, events, state, master, day, append, nameOf, saleTitle } = view;
  const [price, setPrice] = useState<number | null>(null);
  const [diffOpen, setDiffOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [pcOpen, setPcOpen] = useState(false);
  const base = `/v2/sale/${saleId}`;
  const shell = (children?: ReactNode, footer?: ReactNode, overlay?: ReactNode) => (
    <FarmScreen title={msg('v2s.checkTitle')} subtitle={saleTitle} fallback={`${base}/counter` as Href} testID="check" footer={footer} overlay={overlay}>
      {children}
    </FarmScreen>
  );
  if (!view.ready || !master || !money.loaded || fin.events === null) return shell();

  const missing = unassignedPoints(events, master, day);
  // E04-S11 PC (mockup C1): two phones set different prices from the same base. No money is worked
  // out from either (PC-3); the check waits for a price to be picked, which settles both (PC-2).
  if (state.priceConflict) {
    const heads = state.priceConflict;
    const totals = saleTotals(events);
    const totalAt = (satangPerKg: number) => settlePoints(events, { ...state, price: { satangPerKg, indexRef: '' }, priceConflict: null }, master, day).grossSatang;
    const wait = msg('pc.wait');
    return shell(
      <>
        <View testID="check-card" style={{ ...cardStyle(t), padding: t.space.lg, gap: t.space.xxs }}>
          <AppText style={{ fontWeight: t.font.weight.bold, fontSize: t.font.size.headingMd }}>{msg('v2s.buyerGotThis')}</AppText>
          <Kv label={msg('v2s.weight')} value={msg('v2f.kg', { n: kgText(totals.netG) })} testID="check-weight" />
          <Kv
            label={msg('v2s.priceLabel')}
            value={
              // Mockup C1: a solid red badge, the warning glyph beside the words (never colour alone).
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.xs, backgroundColor: t.color.reject, borderRadius: t.radius.md, paddingHorizontal: t.space.sm, paddingVertical: t.space.xxs }}>
                <AlertIcon color={t.color.inkInverse} size={14} />
                <Text testID="check-price-conflict" style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, fontWeight: t.font.weight.bold, color: t.color.inkInverse }}>
                  {msg('pc.chip')}
                </Text>
              </View>
            }
          />
          <Kv label={msg('v2s.basketCount')} value={msg('sales.baskets', { n: totals.baskets })} testID="check-baskets" />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: t.space.md, paddingTop: t.space.sm, borderTopWidth: t.border.hair, borderTopColor: t.color.ruleFaint }}>
            <AppText style={{ flexShrink: 1, fontWeight: t.font.weight.bold }}>{`${msg('v2s.saleTotal')} (${msg('v2s.bahtUnit')})`}</AppText>
            <Text testID="check-total" style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold, color: t.color.inkSoft }}>
              {wait}
            </Text>
          </View>
          <PickPriceRow n={heads.length} onPress={() => setPcOpen(true)} />
        </View>
        <View style={{ ...cardStyle(t), paddingHorizontal: t.space.lg }}>
          {conflictTappers(events, master, day).map(({ id: who, ...v }, i) => (
            <View key={who} testID={`check-tapper-${who}`} style={{ paddingVertical: t.space.sm, borderTopWidth: i ? t.border.hair : 0, borderTopColor: t.color.ruleFaint, flexDirection: 'row', alignItems: 'center', gap: t.space.md }}>
              <IconTile tone={tapperTone(master, who)} icon={() => <FarmMateArt id="people.tapper" />} />
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: t.font.weight.bold }}>{nameOf(who)}</AppText>
                <IconLine icon={(c) => <PinIcon color={c} size={12} />}>{msg('pick.points', { n: v.points })}</IconLine>
              </View>
              <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                <Big testID={`check-tapper-kg-${who}`} value={msg('v2f.kg', { n: kgText(v.netG) })} size={20} />
                <AppText testID={`check-tapper-money-${who}`} variant="bodySm" style={{ color: t.color.inkSoft }}>
                  {wait}
                </AppText>
              </View>
            </View>
          ))}
        </View>
      </>,
      <Button testID="pc-blocked" size="large" shape="rect" variant="primary" disabled onPress={() => undefined}>
        {msg('pc.blocked')}
      </Button>,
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
      ) : null,
    );
  }
  if (!state.price && !view.closed) {
    // E01-S20 row 19: the app number pad, up to 999.99 ฿/kg (NP-14).
    return shell(
      <View style={{ ...cardStyle(t), padding: t.space.lg, gap: t.space.sm }}>
        <AppText style={{ fontWeight: t.font.weight.bold, fontSize: t.font.size.headingMd }}>{msg('v2s.priceFirst')}</AppText>
        <MoneyField
          testID="check-price"
          label={msg('v2s.price')}
          satang={price}
          onChange={setPrice}
          unit={msg('npsale.perKg')}
          minSatang={1}
          maxSatang={PRICE_MAX_SATANG}
          words={false}
        />
        <CTA
          testID="check-price-save"
          disabled={price === null}
          onPress={() => {
            if (price !== null) append({ kind: 'sys', payload: pricePayload(state, price) });
          }}
        >
          {msg('common.save')}
        </CTA>
      </View>,
    );
  }
  if (missing.length || !money.settlement) {
    return shell(
      <>
        <Banner tone="bad" icon={(c) => <AlertIcon color={c} size={14} />} title={msg('v2s.cannotSettle')} lines={[msg('v2s.allNeedTapper')]} testID="check-unassigned" />
        {missing.map((id) => {
          const pt = master.points.find((p) => p.id === id);
          const fm = master.properties.find((f) => f.id === pt?.propertyId);
          return (
            <View key={id} style={{ ...cardStyle(t), padding: t.space.md, gap: t.space.xs }}>
              <Chip tone="warn" label={msg('rec.noTapper')} />
              <AppText>{msg('v2s.place', { farm: fm?.name ?? '', point: pt?.name ?? '' })}</AppText>
              <LinkRow testID={`assign-${id}`} label={msg('v2s.assign')} onPress={() => router.push(`/v2/point/${id}?plan=1` as Href)} />
            </View>
          );
        })}
      </>,
      <CTA testID="to-settlement" disabled onPress={() => undefined}>
        {msg('v2s.toSettlement')}
      </CTA>,
    );
  }

  const s = money.settlement;
  const ours = saleFigures(s);
  const check = buyerCheck(fin.events, saleId, ours);
  const record = (status: 'total' | 'diff') =>
    flight.run(async () => {
      await fin.write(buyerCheckTarget(saleId), check.head, buyerCheckPayload(saleId, status, ours, null, status === 'diff' ? reason : ''));
      setDiffOpen(false);
      bump();
    });
  const done = check.status === 'total' || check.status === 'weight' || check.status === 'diff';
  // A closed sale is read-only (review #2): its result shows, nothing is asked.
  const closed = view.closed;

  return shell(
    <>
      <SaleCard s={s} title={msg('v2s.buyerGotThis')} subtitle={msg('v2s.computed')} prefix="check" testID="check-card">
        {state.parties?.buyer ? <IconLine icon={(c) => <UsersIcon color={c} size={13} />}>{state.parties.buyer}</IconLine> : null}
        {done || closed ? (
          <View style={{ marginTop: t.space.sm }}>
            <Chip tone={check.status === 'diff' ? 'warn' : done ? 'accept' : 'neutral'} label={msg(check.status === 'diff' ? 'v2s.diffFound' : done ? 'v2s.matched' : 'v2s.notChecked')} testID="check-status" />
          </View>
        ) : (
          <View style={{ gap: t.space.sm, marginTop: t.space.sm }}>
            <Button testID="check-match" variant="primary" icon={(c) => <Check color={c} size={12} />} onPress={() => void record('total')}>
              {msg('v2s.allMatch')}
            </Button>
            <Button testID="check-diff" onPress={() => setDiffOpen(true)}>
              {msg('v2s.noMatch')}
            </Button>
          </View>
        )}
      </SaleCard>
      <TapperCards s={s} prefix="check" />
    </>,
    done ? (
      <CTA testID="to-settlement" onPress={() => router.push(`${base}/settlement` as Href)}>
        {msg('v2s.toSettlement')}
      </CTA>
    ) : null,
    <BottomSheet open={diffOpen} onClose={() => setDiffOpen(false)} title={msg('v2s.noMatch')} testID="diff-sheet">
      <IconLine>{msg('v2s.diffHint')}</IconLine>
      <TextField testID="diff-reason" label={msg('v2s.diffReason')} required value={reason} onChangeText={setReason} />
      <CTA testID="diff-save" disabled={!reason.trim() || flight.busy} onPress={() => void record('diff')}>
        {msg('v2s.diffSave')}
      </CTA>
    </BottomSheet>,
  );
}

// ── 17b / 17c · ให้คนรับซื้อยางดูบัญชี ────────────────────────────────────────

export function ShowAccountScreen() {
  const t = useTheme();
  const msg = useT();
  const router = useRouter();
  const view = useSaleView();
  const money = useSaleMoney();
  const fin = useFinance();
  const { saleId } = view;
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/v2/sale/${saleId}/settlement` as Href));
  const accounts = fin.events ? projectAccounts(fin.events) : null;
  const choice = accounts?.choiceFor(saleId);
  const account = choice?.kind === 'account' ? accounts?.accounts.find((a) => a.id === choice.accountId) : undefined;
  const field = (k: string, v: string, size = 24, testID?: string) => (
    <View style={{ alignItems: 'center', gap: t.space.xxs }}>
      <AppText variant="bodySm">{k}</AppText>
      <Text testID={testID} style={{ fontFamily: t.font.family.sans, fontSize: Math.round(size * t.textScale), fontWeight: t.font.weight.black, color: t.color.ink, textAlign: 'center' }}>
        {v}
      </Text>
    </View>
  );
  const grouped = (n: string) => (n.length === 10 ? `${n.slice(0, 3)}-${n.slice(3, 4)}-${n.slice(4, 9)}-${n.slice(9)}` : n.length === 12 ? `${n.slice(0, 4)}-${n.slice(4, 8)}-${n.slice(8)}` : n);
  const pp = account?.promptPay;
  const ppText = pp ? (pp.type === 'mobile' && pp.id.length === 10 ? `${pp.id.slice(0, 3)}-${pp.id.slice(3, 6)}-${pp.id.slice(6)}` : pp.id) : '';

  return (
    <View testID="show-account-screen" style={{ flex: 1, backgroundColor: t.color.stage }}>
      <View style={{ padding: t.space.md, alignItems: 'flex-start' }}>
        <Button testID="show-back" icon={(c) => <ChevronLeft color={c} size={10} />} onPress={back}>
          {msg('v2.back')}
        </Button>
      </View>
      {account && money.loaded ? (
        <View style={{ flex: 1, alignItems: 'center', gap: t.space.lg, paddingHorizontal: t.layout.screenPaddingX }}>
          <AppText variant="bodySm">{msg('v2s.transferToOwner')}</AppText>
          <Text testID="show-amount" style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.figure, fontWeight: t.font.weight.black, fontVariant: ['tabular-nums'], color: t.color.numeral }}>
            {baht(money.ownerTransferSatang)}
            <Text style={{ fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.regular }}> {msg('v2s.bahtUnit')}</Text>
          </Text>
          {pp ? (
            <>
              <IconLine strong icon={(c) => <BankIcon color={c} size={14} />}>{msg('v2s.payPromptPay')}</IconLine>
              {field(msg(pp.type === 'mobile' ? 'v2s.ppMobile' : 'v2s.ppId'), ppText, 32, 'show-promptpay')}
              {field(msg('v2s.accountName'), account.accountName, 22)}
            </>
          ) : (
            <>
              <IconLine strong icon={(c) => <BankIcon color={c} size={14} />}>{msg('v2s.payBank')}</IconLine>
              {field(msg('v2s.bank'), BANKS.find((b) => b.code === account.bankCode)?.name ?? account.label, 28)}
              {field(msg('v2s.accountNo'), grouped(account.accountNo), 32, 'show-account-no')}
              {field(msg('v2s.accountName'), account.accountName, 22)}
              <IconLine>{msg('v2s.noPromptPayHere')}</IconLine>
            </>
          )}
        </View>
      ) : (
        <View style={{ padding: t.layout.screenPaddingX }}>
          <AppText>{msg('v2s.noneChosen')}</AppText>
        </View>
      )}
    </View>
  );
}
