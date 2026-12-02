/**
 * บันทึกค่าใช้จ่าย — simple design E1 (owner 2026-10-23; E11-S01, E11-S02,
 * E11-S05 aid, E11-S06 trip), on src/ui (D-82). One phone screen: the
 * amount big, the category as tiles (most used first, the rest under
 * "อื่น ๆ"), who paid first, the share row for sharing categories, and
 * "เพิ่มรายละเอียด" (date, stage, farm, item, note) in a sheet. Category
 * upkeep sits behind "จัดการหมวด". Save is pinned at the bottom.
 *
 * - Only amount + date are required (D-62); the stage starts at เกิดจริง; a
 *   planned expense may say ไม่ทราบ instead of an amount (SYNC-12).
 * - The payer starts as this device's last payer; anyone other than farm
 *   funds is owed the money back once it is actual (previewed here).
 * - An edit writes only the fields that changed, naming the head it saw, so
 *   a concurrent edit merges or surfaces as a conflict to pick (D-30).
 * - Derived expenses (a fertilizer debt's owner share, a salary month) keep
 *   their amount and date from the source; a fertilizer purchase (sacks,
 *   details) is shown only, and edited in its own flow.
 * - A share and its net amount are always written together (E11-S10).
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { checkExpense, defaultPayer, headOf, isDerivedExpense, type Expense } from '../../core/finance/ledger';
import { formatDate, formatSatang, parseBahtToSatang, satangToInput, todayIso } from '../../core/finance/money';
import { checkTrip } from '../../core/finance/plan';
import { checkShare, splitShare } from '../../core/finance/share';
import { FARM_FUNDS, type AidKind, type ExpenseFields, type ExpensePatch, type ExpenseShare, type Payer, type Stage, type Trip, type TripCostKind } from '../../core/finance/types';
import { useFinance } from '../../finance/use-finance';
import { useInFlight } from '../../finance/use-in-flight';
import { useI18n, useT } from '../../i18n';
import { newId } from '../../lib/id';
import { useSyncStatus } from '../../sync/use-sync-status';
import { useTheme } from '../../theme';
import { AppText, DateField, BottomSheet, Button, Card, Check, ChevronRight, CTA, FactRow, FarmMateArt, type FarmMateArtId, MoneyField, PersonIcon, PinnedActions, Plus, ReceiptIcon, ScreenHeader, SegmentedControl, TagIcon, TextField, TextLink, TileGrid, ChoiceTile } from '../../ui';
import { useFarms } from './expenses-screen';
import { ORDER_NEW, orderHref } from './order-routes';
import { PayerPage } from './payer-page';
import { NotRecordedPill, PayerPicker, SectionLabel } from './pieces';
import { CategoryShareSheet, draftOf, shareOf, ShareSheet, type ShareDraft } from './share-sheet';

const FERTILIZER = 'cat-fertilizer';
const SALARY = 'cat-salary';

const STAGES: readonly Stage[] = ['actual', 'committed', 'planned'];
const AID_KINDS: readonly AidKind[] = ['accident', 'general', 'food', 'other'];
const TRIP_KINDS: readonly TripCostKind[] = ['fuel', 'toll', 'lodging', 'food', 'other'];
const LIST = '/v2/expenses' as const;

export function ExpenseFormScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const fin = useFinance();
  const msg = useT();
  const t = useTheme();
  const sync = useSyncStatus();

  const existing = id && id !== 'new' ? fin.state?.expenses.find((x) => x.id === id) ?? null : null;
  const ready = fin.state !== null && (id === 'new' || existing !== null) && fin.deviceId !== null;

  // pC1 (E11-S05): worker aid names its category under the title.
  const header = (subtitle?: string) => (
    <ScreenHeader
      title={msg(existing ? 'fin.form.titleEdit' : 'fin.form.titleNew')}
      subtitle={subtitle}
      back={{ label: msg('v2.back'), onPress: leave, testID: 'expense-back' }}
      sync={sync}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.color.surface }}>
      {ready ? <Form key={existing?.headEventId ?? 'new'} existing={existing} fin={fin} header={header} /> : (
        <>
          {header()}
          <AppText variant="bodySm" style={{ padding: t.space.lg }}>{msg('counter.loading')}</AppText>
        </>
      )}
    </View>
  );
}

function Form({ existing, fin, header }: { existing: Expense | null; fin: ReturnType<typeof useFinance>; header: (subtitle?: string) => ReactNode }) {
  const t = useTheme();
  const msg = useT();
  const { era } = useI18n();
  const state = fin.state!;
  const farmsList = useFarms();

  // Same payer as last time on this device; the first time, farm funds (AC A, D-62).
  const lastPayer = useMemo(() => defaultPayer(fin.events ?? [], fin.deviceId ?? ''), []); // eslint-disable-line react-hooks/exhaustive-deps -- taken once
  const initialPayer = useMemo<Payer | null>(
    () => (existing ? existing.payer : (lastPayer ?? { id: FARM_FUNDS, name: msg('fin.payer.farm') })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the default is taken once, when the form opens
    [],
  );

  // A shared expense stores the net bill; the form edits the bill (E11-S10).
  const shownAmount = existing?.share ? existing.share.billSatang : existing?.amountSatang;
  const [amount, setAmount] = useState(shownAmount != null ? satangToInput(shownAmount) : '');
  const [unknownWanted, setUnknown] = useState(existing ? existing.amountSatang === null : false);
  const [date, setDate] = useState(existing?.date ?? todayIso());
  const [stage, setStage] = useState<Stage>(existing?.stage ?? 'actual');
  // From the salary page's "ลงเป็นรายการเดียว" link: a plain expense on that category, never sent back there (lead 10).
  const { category: startCategory } = useLocalSearchParams<{ category?: string }>();
  const oneOffSalary = !existing && startCategory === SALARY;
  const [categoryId, setCategoryId] = useState<string | null>(existing?.categoryId ?? (oneOffSalary ? SALARY : null));
  const [propertyId, setPropertyId] = useState<string | null>(existing?.propertyId ?? null);
  const [payer, setPayer] = useState<Payer | null>(initialPayer);
  const [item, setItem] = useState(existing?.item ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [worker, setWorker] = useState<Payer | null>(existing?.worker ?? null);
  const [aidKind, setAidKind] = useState<AidKind>(existing?.aidKind ?? 'general');
  const [tripFrom, setTripFrom] = useState(existing?.trip?.from ?? '');
  const [tripTo, setTripTo] = useState(existing?.trip?.to ?? '');
  const [purposes, setPurposes] = useState((existing?.trip?.purposes ?? []).join(', '));
  const [farms, setFarms] = useState((existing?.trip?.farms ?? []).map((f) => f.name).join(', '));
  const [lines, setLines] = useState<Record<TripCostKind, string>>(() => {
    const out = { fuel: '', toll: '', lodging: '', food: '', other: '' } as Record<TripCostKind, string>;
    for (const l of existing?.trip?.lines ?? []) out[l.kind] = satangToInput(l.satang);
    return out;
  });
  const [split, setSplit] = useState<Record<string, string> | null>(() =>
    existing?.trip?.split ? Object.fromEntries(existing.trip.split.map((x) => [x.farmId, satangToInput(x.satang)])) : null,
  );
  const [shareDraft, setShareDraft] = useState<ShareDraft>(() => draftOf(existing?.share, state.categories.find((c) => c.id === existing?.categoryId)?.workerPct ?? null));
  const [shareOpen, setShareOpen] = useState(false);
  const [catShareOpen, setCatShareOpen] = useState(false);
  const [addingCat, setAddingCat] = useState<'add' | 'rename' | null>(null);
  const [catSheet, setCatSheet] = useState(false);
  const [payerSheet, setPayerSheet] = useState(false);
  const [detailsSheet, setDetailsSheet] = useState(false);
  const [catName, setCatName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const inFlight = useInFlight();
  const derived = !!existing && isDerivedExpense(existing.id);
  // A fertilizer purchase is edited in its flow only: this form cannot carry sacks or details,
  // and saving here would drop the share (and void its debts).
  const fertLocked = !!existing && (!!existing.fertilizer || existing.share?.totalSacks != null);

  const unknown = stage === 'planned' && unknownWanted;
  const isAid = categoryId === 'cat-worker-aid';
  // PR 292 (owner E11-q-salary-entry-recipient ก): a typed salary names its manager, in the same worker field.
  const isSalary = categoryId === SALARY;
  const isTrip = categoryId === 'cat-travel';
  const tripLines = TRIP_KINDS.map((k) => ({ kind: k, satang: parseBahtToSatang(lines[k]) ?? 0 })).filter((l) => l.satang > 0);
  const tripFarms = farms.split(',').map((f) => f.trim()).filter(Boolean).map((name) => ({ id: `farm:${name}`, name }));
  const fromLines = isTrip && tripLines.length > 0;
  const amountSatang = fromLines ? tripLines.reduce((a, l) => a + l.satang, 0) : unknown ? null : parseBahtToSatang(amount);
  const trip: Trip | undefined = isTrip
    ? {
        from: tripFrom.trim(),
        to: tripTo.trim(),
        purposes: purposes.split(',').map((x) => x.trim()).filter(Boolean),
        farms: tripFarms,
        lines: tripLines,
        split: split ? tripFarms.map((f) => ({ farmId: f.id, satang: parseBahtToSatang(split[f.id] ?? '') ?? 0 })) : null,
      }
    : undefined;
  const tripProblems = trip && amountSatang !== null ? checkTrip(trip, amountSatang).filter((p) => p !== 'lines-total' || fromLines) : [];
  const category = state.categories.find((c) => c.id === categoryId) ?? null;
  // A share already stored stays editable even if the category stopped sharing since.
  const sharable = !!category && (category.workerPct !== null || !!existing?.share) && category.id !== FERTILIZER && !isTrip && !isAid;
  const share = sharable && amountSatang !== null ? shareOf(shareDraft, amountSatang) : null;
  const shareProblems = share ? checkShare(share) : [];
  // No tapper but a discount typed (or kept from a removed share): the amount is still the net.
  const draftDiscount = sharable && !share && shareDraft.discount.trim() ? parseBahtToSatang(shareDraft.discount) : null;
  const unsharedNet = draftDiscount !== null && amountSatang !== null && draftDiscount <= amountSatang ? amountSatang - draftDiscount : null;
  // A discount that cannot apply is refused, not silently dropped.
  const badDiscount = sharable && !share && shareDraft.discount.trim() !== '' && amountSatang !== null && unsharedNet === null;
  const amountTyped = !unknown && amount.trim() !== '';
  // A derived row (salary, owner share) has no date field: a future date is not the user's to fix (review of PR 194 B1).
  const problems = checkExpense({ amountSatang, date, stage }, derived ? undefined : todayIso()).map((p) => (p === 'amount-required' && amountTyped ? 'amount-invalid' : p));

  const knownPayers = useMemo(() => {
    const seen = new Map<string, Payer>();
    for (const x of state.expenses) if (x.payer && x.payer.id !== FARM_FUNDS) seen.set(x.payer.id, x.payer);
    return [...seen.values()];
  }, [state.expenses]);

  // Aid always names who received it, so the per-worker page adds up (owner E11-q-aid-recipient-required ก, 2026-12-02).
  const needsWorker = isAid && !worker;

  const save = async () => {
    setShowErrors(true);
    if (needsWorker || fertLocked || problems.length || tripProblems.length || shareProblems.length || badDiscount) return;
    setFailed(false);
    const fields: ExpenseFields = {
      amountSatang: share ? share.billSatang - share.discountSatang : (unsharedNet ?? amountSatang),
      date,
      stage,
      categoryId,
      propertyId,
      item: item.trim(),
      note: note.trim(),
      payer,
      // Leaving aid/travel clears what belonged to it — null, since a stored key cannot be removed.
      ...(isAid && worker
        ? { worker, aidKind }
        : isSalary && worker
          ? { worker, ...(existing?.aidKind ? { aidKind: null } : {}) }
          : existing?.worker
            ? { worker: null, aidKind: null }
            : {}),
      ...(trip ? { trip } : existing?.trip ? { trip: null } : {}),
      ...(share ? { share } : existing?.share ? { share: null } : {}),
    };
    try {
      if (!existing) {
        await fin.write(newId('exp-'), null, { t: 'expense_created', fields });
      } else {
        const patch: Record<string, unknown> = {};
        for (const k of Object.keys(fields) as (keyof ExpenseFields)[]) {
          if (JSON.stringify(fields[k]) !== JSON.stringify(existing[k])) patch[k] = fields[k];
        }
        // The share and the net amount travel together, so a concurrent edit conflicts on both or neither.
        if (('share' in patch || 'amountSatang' in patch) && (fields.share || existing.share)) {
          patch.share = fields.share ?? null;
          patch.amountSatang = fields.amountSatang;
        }
        if (Object.keys(patch).length) await fin.write(existing.id, existing.headEventId, { t: 'expense_changed', patch: patch as ExpensePatch });
      }
      leave();
    } catch (err) {
      console.error('Expense could not be stored.', err);
      setFailed(true);
    }
  };

  const setDeleted = async (deleted: boolean) => {
    if (!existing) return;
    await fin.write(existing.id, existing.headEventId, { t: 'expense_changed', patch: { deleted } });
    if (deleted) leave();
  };

  const pickConflict = async (field: string, value: unknown) => {
    if (!existing) return;
    const others = existing.heads.filter((h) => h !== existing.headEventId);
    // Picking a share picks its net amount too (E11-S10 review).
    const v = value as ExpenseShare | null;
    const patch = (field === 'share' ? { share: v, amountSatang: v ? v.billSatang - v.discountSatang : existing.amountSatang } : { [field]: value }) as ExpensePatch;
    await fin.write(existing.id, existing.headEventId, { t: 'expense_changed', patch, alsoBasedOn: others });
  };

  const pickCategory = (id: string) => {
    // The fertilizer category is the shop order (E11-S11): what was typed goes with it.
    // Replaced, not pushed: after saving there the user is not sent back to this half-filled form.
    if (id === FERTILIZER && !existing) {
      router.replace({
        pathname: ORDER_NEW,
        params: { date, ...(stage === 'committed' || stage === 'actual' ? { stage } : {}), payerId: payer?.id ?? 'none', payerName: payer?.name ?? '', amount },
      } as never);
      return;
    }
    // E11-S04 SAL-1 (lead 10): the manager's salary is set once on its own page, while no rule exists yet.
    if (id === SALARY && !existing && !oneOffSalary && !(fin.events ?? []).some((e) => e.payload.t === 'salary_set')) {
      router.replace('/v2/salary');
      return;
    }
    if (id !== categoryId) setShareDraft((d) => ({ ...d, pct: String(state.categories.find((c) => c.id === id)?.workerPct ?? d.pct) }));
    // Aid takes workers, salary takes managers: a person picked for one is never kept for the other.
    if (id !== categoryId) setWorker(null);
    setCategoryId(categoryId === id ? null : id);
  };

  const saveCategoryShare = async (pct: number | null) => {
    if (!categoryId) return;
    const prior = (fin.events ?? []).filter((e) => e.targetId === categoryId && e.payload.t === 'category_share_set');
    await fin.write(categoryId, prior.length ? headOf(prior) : null, { t: 'category_share_set', workerPct: pct });
    if (pct !== null) setShareDraft((d) => ({ ...d, pct: String(pct) }));
    setCatShareOpen(false);
  };

  const saveCategory = async () => {
    const name = catName.trim();
    if (!name) return;
    if (addingCat === 'rename' && categoryId) {
      await fin.write(categoryId, null, { t: 'category_renamed', name });
    } else {
      const cid = newId('cat-');
      await fin.write(cid, null, { t: 'category_added', name });
      setCategoryId(cid);
    }
    setAddingCat(null);
    setCatName('');
  };

  const owed = payer && payer.id !== FARM_FUNDS;
  const fieldLabel = (f: string) => (f === 'amountSatang' ? msg('fin.field.amountSatang') : f === 'stage' ? msg('fin.field.stage') : f === 'share' ? msg('fin.field.share') : msg('fin.field.payer'));
  const shareLabel = (v: ExpenseShare | null) =>
    v
      ? msg('xshare.summary', { bill: formatSatang(v.billSatang), discount: formatSatang(v.discountSatang), lines: v.lines.map((l) => msg('xshare.summaryLine', { name: l.worker.name, pct: l.workerPct })).join(', ') })
      : msg('xshare.none');
  const valueLabel = (f: string, v: unknown) =>
    f === 'amountSatang'
      ? v === null ? msg('fin.row.unknown') : formatSatang(v as number)
      : f === 'stage' ? msg(`fin.stage.${v as Stage}`) : f === 'share' ? shareLabel(v as ExpenseShare | null) : ((v as Payer | null)?.name ?? msg('fin.form.payerLater'));
  // A share conflict carries its amount: one card, resolved together.
  const conflicts = (existing?.conflicts ?? []).filter((c) => !(c.field === 'amountSatang' && existing?.conflicts.some((o) => o.field === 'share')));
  const err = (key: 'amount-required' | 'amount-invalid' | 'date-required' | 'date-future') => (showErrors && (problems as string[]).includes(key) ? msg(`fin.form.err.${key}`) : undefined);
  const amountErr = err('amount-required') ?? err('amount-invalid');

  // Five tiles, most used first (the chosen one always among them); the rest one tap away.
  const topTiles = useMemo(() => {
    const uses = new Map<string, number>();
    for (const x of state.expenses) if (x.categoryId) uses.set(x.categoryId, (uses.get(x.categoryId) ?? 0) + 1);
    const order = [...state.categories].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
    return order.slice(0, TILES);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the order is taken when the form opens, so tiles do not jump while choosing
  }, [state.categories.length]);
  // The chosen one is always among the tiles: it takes the last tile's place.
  const picked = state.categories.find((c) => c.id === categoryId);
  const tiles = picked && !topTiles.some((c) => c.id === picked.id) ? [...topTiles.slice(0, TILES - 1), picked] : topTiles;
  const farmName = farmsList.find((f) => f.id === propertyId)?.name;
  const sameAsLast = !existing && !!lastPayer && !!payer && payer.id === lastPayer.id;

  // "ใครจ่ายไปก่อน" is its own full page, not a sheet (owner rv245-07, 2026-11-23: "แอ็คชั่นนี้สเต็ปนี้ขอให้ขึ้นเต็มจอ").
  if (payerSheet) {
    return (
      <PayerPage
        onBack={() => setPayerSheet(false)}
        hint={!existing ? msg('fin.form.payerHint') : undefined}
        picker={<PayerPicker testID="expense-payer" value={payer} onChange={setPayer} extra={knownPayers} allowNone />}
        owed={
          owed ? (
            <Card testID="owed-preview" style={{ backgroundColor: t.color.surfaceSunk }}>
              <FactRow icon={(c) => <PersonIcon color={c} size={14} />}>{msg('v2m.owedTo', { name: payer!.name })}</FactRow>
              <FactRow icon={(c) => <ReceiptIcon color={c} size={14} />}>
                {stage === 'actual' && amountSatang !== null ? `${formatSatang(amountSatang)} ${msg('v2m.baht')}` : msg('fin.form.owedLater', { name: payer!.name })}
              </FactRow>
              <AppText variant="caption">{msg('v2m.owedWhy', { name: payer!.name })}</AppText>
            </Card>
          ) : null
        }
      />
    );
  }

  return (
    <>
      {header(isAid ? state.categories.find((c) => c.id === categoryId)?.name : undefined)}
      <ScrollView contentContainerStyle={{ padding: t.layout.screenPaddingX, gap: t.space.md, paddingBottom: t.space.lg }}>
        {existing?.deleted ? (
          <Card style={{ backgroundColor: t.color.warnSunk }}>
            <AppText testID="expense-deleted">{msg('fin.form.deleted')}</AppText>
            <Button testID="expense-restore" onPress={() => void setDeleted(false)}>{msg('fin.form.restore')}</Button>
          </Card>
        ) : null}

        {conflicts.map((c) => (
          <Card key={c.field} testID={`conflict-${c.field}`} style={{ backgroundColor: t.color.rejectSunk }}>
            <AppText>{msg('fin.form.conflict', { field: fieldLabel(c.field) })}</AppText>
            {/* Commands, not choices: underlined links (rule 11, E01-S25). */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space.lg }}>
              {c.values.map((v, i) => (
                <TextLink key={i} testID={`conflict-${c.field}-${i}`} onPress={() => void pickConflict(c.field, v)}>
                  {msg('fin.form.pick', { value: valueLabel(c.field, v) })}
                </TextLink>
              ))}
            </View>
          </Card>
        ))}

        {fertLocked && existing ? (
          <Card testID="fert-locked" style={{ backgroundColor: t.color.surfaceSunk }}>
            <AppText>{existing.fertilizer?.formula || existing.item}</AppText>
            <AppText variant="bodySm">{`${existing.amountSatang === null ? msg('fin.row.unknown') : formatSatang(existing.amountSatang)} · ${formatDate(existing.date, era)} · ${msg(`fin.stage.${existing.stage}`)}`}</AppText>
            {!existing.deleted ? <Button testID="expense-open-fert" variant="primary" onPress={() => router.push(orderHref(existing.orderId ?? existing.id))}>{msg('fert.openFlow')}</Button> : null}
          </Card>
        ) : derived ? (
          <Card testID="owner-share-locked" style={{ backgroundColor: t.color.surfaceSunk }}>
            <AppText>{msg('fin.form.ownerShareLocked')}</AppText>
            <AppText variant="bodySm">{`${amountSatang === null ? msg('fin.row.unknown') : formatSatang(amountSatang)} · ${formatDate(date, era)}`}</AppText>
          </Card>
        ) : (
          <View style={{ gap: t.space.sm }}>
            {unknown ? (
              <View style={{ gap: t.space.xs }}>
                <SectionLabel required>{msg('fin.form.amountQ')}</SectionLabel>
                <AppText testID="amount-unknown">{msg('fin.row.unknown')}</AppText>
              </View>
            ) : (
              <View style={{ gap: t.space.xs }}>
                {/* E01-S20 row 1: typed on the app's pad; kept as money text ("3,500.00", what leaving the old box wrote), so the parser and the order param read it as before. */}
                <MoneyField testID="expense-amount" label={msg('fin.form.amountQ')} unit={msg('v2m.baht')} satang={moneyOf(amount)} onChange={(v) => setAmount(formatSatang(v))} />
                {amountErr ? <AppText testID="expense-amount-error" variant="bodySm" style={{ color: t.color.reject }}>{amountErr}</AppText> : null}
              </View>
            )}
            {stage === 'planned' ? (
              <TileGrid columns={1}>
                <ChoiceTile kind="check" multi testID="expense-unknown" label={msg('fin.form.amountUnknown')} selected={unknown} onPress={() => setUnknown((u) => !u)} />
              </TileGrid>
            ) : null}
          </View>
        )}

        {fertLocked ? null : (
          <>
            <View style={{ gap: t.space.sm }}>
              <SectionLabel>{msg('fin.form.categoryQ')}</SectionLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm }}>
                {tiles.map((c) => <CategoryTile key={c.id} testID={`expense-cat-${c.id}`} label={c.name} on={categoryId === c.id} glyph={categoryGlyph(c.id, t.color.ink)} onPress={() => pickCategory(c.id)} />)}
                <CategoryTile testID="expense-cat-more" label={msg('fin.form.moreCategories', { n: state.categories.length - tiles.length })} glyph={<FarmMateArt id="nav.more" size={CATEGORY_ART_SIZE} />} onPress={() => setCatSheet(true)} />
              </View>
            </View>

            {/* pC1 (E11-S05): ให้ใคร and เรื่องอะไร come before ใครจ่ายไปก่อน. */}
            {isAid ? (
              <Card testID="aid-section">
                <SectionLabel>{msg('aid.worker')}</SectionLabel>
                <PayerPicker testID="aid-worker" role="worker" workersOnly value={worker} onChange={setWorker} />
                <SectionLabel>{msg('aid.kind')}</SectionLabel>
                <TileGrid columns={2}>
                  {AID_KINDS.map((k) => <ChoiceTile key={k} kind="fill" testID={`aid-kind-${k}`} label={msg(`aid.kind.${k}`)} selected={aidKind === k} onPress={() => setAidKind(k)} />)}
                </TileGrid>
                <AppText variant="caption">{msg('aid.note')}</AppText>
              </Card>
            ) : null}
            {isSalary ? (
              <Card testID="salary-entry-section">
                <SectionLabel>{msg('salary.recipient')}</SectionLabel>
                <PayerPicker testID="salary-entry-worker" role="manager" onlyRoles={['manager']} value={worker} onChange={setWorker} />
              </Card>
            ) : null}

            <Card style={{ gap: 0, paddingVertical: t.space.xs }}>
              <Pressable testID="expense-payer-row" accessibilityRole="button" onPress={() => setPayerSheet(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.target.comfortable }}>
                <FarmMateArt id="finance.expense" size={ROW_ART} />
                <View style={{ flex: 1 }}>
                  <AppText variant="caption">{msg('fin.form.payerQ')}</AppText>
                  <AppText style={{ fontWeight: t.font.weight.bold }}>{payer?.name ?? msg('fin.form.payerLater')}</AppText>
                </View>
                {sameAsLast ? <AppText variant="caption">{msg('fert.sameAsLast')}</AppText> : null}
                <ChevronRight color={t.color.inkFaint} />
              </Pressable>
              {sharable ? (
                <Pressable testID="share-row" accessibilityRole="button" onPress={() => setShareOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.target.comfortable, borderTopWidth: t.border.hair, borderTopColor: t.color.ruleFaint }}>
                  <FarmMateArt id="people.tapper" size={ROW_ART} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="caption">{msg('xshare.row')}</AppText>
                    <AppText style={{ fontWeight: t.font.weight.bold }}>
                      {shareDraft.worker
                        ? share && !shareProblems.length
                          ? msg('xshare.rowAmount', { name: shareDraft.worker.name, amount: formatSatang(splitShare(share).lines[0].workerSatang), settle: msg(`xshare.settle.${shareDraft.settle}`) })
                          : msg('xshare.rowOn', { name: shareDraft.worker.name, pct: shareDraft.pct, settle: msg(`xshare.settle.${shareDraft.settle}`) })
                        : msg('xshare.rowOff')}
                    </AppText>
                    {shareDraft.worker ? (
                      <AppText variant="caption">
                        {share?.discountSatang ? msg('xshare.rowSub', { discount: formatSatang(share.discountSatang), name: shareDraft.worker.name, pct: shareDraft.pct }) : msg('xshare.rowPct', { name: shareDraft.worker.name, pct: shareDraft.pct })}
                      </AppText>
                    ) : null}
                    {unsharedNet !== null ? <AppText testID="share-unshared-net" variant="caption">{msg('xshare.unsharedNet', { net: formatSatang(unsharedNet) })}</AppText> : null}
                    {showErrors && (shareProblems.length || badDiscount) ? <AppText testID="share-err" style={{ color: t.color.reject }}>{msg(badDiscount || shareProblems.includes('discount-over') ? 'xshare.err.discount' : 'xshare.err.pct')}</AppText> : null}
                  </View>
                  <ChevronRight color={t.color.inkFaint} />
                </Pressable>
              ) : null}
            </Card>


            {isTrip ? (
              <Card testID="trip-section">
                <SectionLabel>{msg('trip.title')}</SectionLabel>
                <TextField testID="trip-from" label={msg('trip.from')} value={tripFrom} onChangeText={setTripFrom} />
                <TextField testID="trip-to" label={msg('trip.to')} value={tripTo} onChangeText={setTripTo} />
                <TextField testID="trip-purposes" label={msg('trip.purposes')} value={purposes} onChangeText={setPurposes} />
                <TextField testID="trip-farms" label={msg('trip.farms')} value={farms} onChangeText={setFarms} />
                <SectionLabel>{msg('trip.lines')}</SectionLabel>
                {TRIP_KINDS.map((k) => (
                  <MoneyField key={k} testID={`trip-line-${k}`} label={msg(`trip.kind.${k}`)} unit={msg('v2m.baht')} words={false} compact satang={moneyOf(lines[k])} onChange={(v) => setLines((l) => ({ ...l, [k]: satangToInput(v) }))} />
                ))}
                {fromLines ? <AppText testID="trip-total">{msg('trip.total', { amount: formatSatang(amountSatang ?? 0) })}</AppText> : null}
                {tripFarms.length ? (
                  <TileGrid columns={2}>
                    <ChoiceTile kind="check" testID="trip-unsplit" label={msg('trip.unsplit')} selected={split === null} onPress={() => setSplit(null)} />
                    <ChoiceTile kind="check" testID="trip-split" label={msg('trip.split')} selected={split !== null} onPress={() => setSplit(split ?? {})} />
                  </TileGrid>
                ) : null}
                {split
                  ? tripFarms.map((f) => (
                      <MoneyField key={f.id} testID={`trip-split-${f.name}`} label={f.name} unit={msg('v2m.baht')} words={false} compact satang={moneyOf(split[f.id] ?? '')} onChange={(v) => setSplit((x) => ({ ...(x ?? {}), [f.id]: satangToInput(v) }))} />
                    ))
                  : null}
                {showErrors && tripProblems.includes('split-total') ? <AppText testID="trip-err-split" style={{ color: t.color.reject }}>{msg('trip.err.split-total')}</AppText> : null}
              </Card>
            ) : null}

            <Pressable testID="expense-details" accessibilityRole="button" onPress={() => setDetailsSheet(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.md, borderRadius: t.radius.lg, backgroundColor: t.color.surfaceSunk }}>
              <Plus color={t.color.inkSoft} />
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: t.font.weight.bold }}>{msg('fert.details')}</AppText>
                <AppText testID="expense-details-line" variant="caption">
                  {farmName ? msg('fin.form.detailsFarm', { date: formatDate(date, era), stage: msg(`fin.stage.${stage}`), farm: farmName }) : msg('fin.form.detailsNoFarm', { date: formatDate(date, era), stage: msg(`fin.stage.${stage}`) })}
                </AppText>
                <AppText variant="caption">{msg('fin.form.detailsWhat')}</AppText>
                {err('date-required') ?? err('date-future') ? <AppText testID="expense-date-row-error" style={{ color: t.color.reject }}>{err('date-required') ?? err('date-future')}</AppText> : null}
              </View>
              <ChevronRight color={t.color.inkFaint} />
            </Pressable>
          </>
        )}

        {failed ? <AppText testID="save-failed" style={{ color: t.color.reject }}>{msg('fin.form.saveFailed')}</AppText> : null}

        {existing && existing.history.length > 1 ? (
          <View testID="expense-history" style={{ gap: t.space.xs }}>
            <SectionLabel>{msg('fin.form.history')}</SectionLabel>
            <AppText variant="bodySm">{existing.history.map((h) => msg(`fin.stage.${h.stage}`)).filter((s, i, a) => i === 0 || a[i - 1] !== s).join(' → ')}</AppText>
          </View>
        ) : null}

        {existing && !existing.deleted && !derived ? (
          confirmDelete ? (
            <View style={{ flexDirection: 'row', gap: t.space.sm }}>
              <Button testID="expense-delete-cancel" variant="ghost" onPress={() => setConfirmDelete(false)}>{msg('fin.form.cancel')}</Button>
              <Button testID="expense-delete-confirm" variant="destructive" onPress={() => void setDeleted(true)}>{msg('fin.form.deleteConfirm')}</Button>
            </View>
          ) : (
            <Button testID="expense-delete" variant="destructive" onPress={() => setConfirmDelete(true)}>{msg('fin.form.delete')}</Button>
          )
        ) : null}
      </ScrollView>
      {fertLocked ? null : (
        <PinnedActions testID="expense-actions">
          <CTA testID="expense-save" icon={(c) => <Check color={c} />} disabled={inFlight.busy || needsWorker} onPress={() => void inFlight.run(save)}>{msg('fin.form.save')}</CTA>
        </PinnedActions>
      )}

      {shareOpen && category ? (
        <ShareSheet open onClose={() => setShareOpen(false)} billSatang={amountSatang ?? 0} title={category.name} draft={shareDraft} onChange={setShareDraft} stage={stage} />
      ) : null}

      {catSheet ? (
        <BottomSheet open onClose={() => { setCatSheet(false); setAddingCat(null); }} testID="expense-cat-sheet" title={msg('fin.form.categoryQ')}>
          <View style={{ gap: t.space.md }}>
            <TileGrid columns={2}>
              {state.categories.map((c) => (
                <ChoiceTile key={c.id} kind="check" testID={`expense-catall-${c.id}`} label={c.name} selected={categoryId === c.id} onRepeat={() => setCatSheet(false)} onPress={() => { setCatSheet(false); pickCategory(c.id); }} />
              ))}
            </TileGrid>
            <SectionLabel>{msg('fin.form.manageCategories')}</SectionLabel>
            <TileGrid columns={2}>
              <ChoiceTile dashed kind="check" testID="expense-cat-add" label={msg('fin.form.addCategory')} onPress={() => { setAddingCat('add'); setCatName(''); }} />
            </TileGrid>
            {/* Commands, not choices: underlined links (rule 11, E01-S25). */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space.lg }}>
              {categoryId ? (
                <TextLink testID="expense-cat-rename" onPress={() => { setAddingCat('rename'); setCatName(state.categories.find((c) => c.id === categoryId)?.name ?? ''); }}>
                  {msg('fin.form.renameCategory')}
                </TextLink>
              ) : null}
              {categoryId && categoryId !== FERTILIZER ? (
                <TextLink testID="expense-cat-share" onPress={() => { setCatSheet(false); setCatShareOpen(true); }}>
                  {msg('xshare.catSettings')}
                </TextLink>
              ) : null}
            </View>
            {addingCat ? (
              <View style={{ gap: t.space.sm }}>
                <TextField testID="expense-cat-name" label={msg('fin.form.categoryPlaceholder')} value={catName} onChangeText={setCatName} />
                <Button testID="expense-cat-save" onPress={() => void saveCategory()}>{msg('common.save')}</Button>
              </View>
            ) : null}
          </View>
        </BottomSheet>
      ) : null}
      {catShareOpen && category ? (
        <CategoryShareSheet open onClose={() => setCatShareOpen(false)} name={category.name} pct={category.workerPct} onSave={saveCategoryShare} />
      ) : null}

      {detailsSheet ? (
        <BottomSheet open onClose={() => setDetailsSheet(false)} testID="expense-details-sheet" title={msg('fert.details')}>
          <View style={{ gap: t.space.md }}>
            {!derived ? (
              <>
                <DateField testID="expense-date" label={msg('fin.form.date').replace(' *', '')} required value={date} onChange={setDate} error={err('date-required') ?? err('date-future')} max={stage === 'planned' ? undefined : todayIso()} />
                <View style={{ gap: t.space.xs }}>
                  <SectionLabel>{msg('fin.form.stage')}</SectionLabel>
                  <SegmentedControl testID="expense-stage" value={stage} onChange={setStage} options={STAGES.map((x) => ({ value: x, label: msg(`fin.stage.${x}`) }))} />
                  {stage === 'planned' ? <AppText variant="caption">{msg('v2m.plannedHint')}</AppText> : null}
                </View>
              </>
            ) : null}
            <View style={{ gap: t.space.xs }}>
              <SectionLabel hint={msg('v2m.optional')}>{msg('v2m.farm')}</SectionLabel>
              {/* F, pick one; the farm is optional, so tapping the picked one clears it as before. */}
              <TileGrid columns={2}>
                {farmsList.map((f) => <ChoiceTile key={f.id} kind="check" clearable testID={`expense-farm-${f.id}`} label={f.name} selected={propertyId === f.id} onPress={() => setPropertyId(propertyId === f.id ? null : f.id)} />)}
              </TileGrid>
              {propertyId === null ? <NotRecordedPill testID="expense-farm-none" /> : null}
            </View>
            <TextField testID="expense-item" label={msg('fin.form.item')} value={item} onChangeText={setItem} placeholder={msg('fin.form.itemPlaceholder')} />
            <TextField testID="expense-note" label={msg('fin.form.note')} value={note} onChangeText={setNote} placeholder={msg('fin.form.notePlaceholder')} />
            <CTA testID="expense-details-done" onPress={() => setDetailsSheet(false)}>{msg('fert.done')}</CTA>
          </View>
        </BottomSheet>
      ) : null}
    </>
  );
}

const TILES = 5;

/** The amount a money text holds, null while empty (the pad card shows 0.00 faint). */
const moneyOf = (text: string) => (text.trim() ? parseBahtToSatang(text) : null);

/** A big category tile: icon over the name; chosen = action edge and tint. */
function CategoryTile({ label, on, onPress, glyph, testID }: { label: string; on?: boolean; onPress: () => void; glyph: ReactNode; testID: string }) {
  const t = useTheme();
  // Chosen = ✓ in the corner as well as the edge and tint (never colour alone).
  const tick = on ? (
    <View testID={`${testID}-check`} style={{ position: 'absolute', top: t.space.xs, right: t.space.xs, width: 20, height: 20, borderRadius: t.radius.pill, backgroundColor: t.color.action, alignItems: 'center', justifyContent: 'center' }}>
      <Check color={t.color.inkInverse} size={10} />
    </View>
  ) : null;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={{ flexBasis: '31%', flexGrow: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: t.space.xs, padding: t.space.sm, borderRadius: t.radius.lg, borderWidth: on ? t.border.thick : t.border.hair, borderColor: on ? t.color.action : t.color.ruleStrong, backgroundColor: on ? t.color.actionSunk : t.color.surfaceRaised }}
    >
      {tick}
      <View aria-hidden>{glyph}</View>
      {/* Wraps rather than cutting with … (no clipped content): น้ำมันตัดหญ้า at 360 px, text L. */}
      <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodySm, fontWeight: t.font.weight.semibold, color: t.color.ink, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

/** The traced FarmMate original for each built-in category (E03-S11); a category without one keeps the tag line icon. */
const CATEGORY_ART: Record<string, FarmMateArtId> = {
  'cat-fertilizer': 'farmwork.fertilize',
  'cat-labour': 'finance.workerPay',
  'cat-fuel': 'materials.fuel',
  'cat-herbicide': 'materials.pesticide',
  'cat-travel': 'people.transporter',
  'cat-salary': 'people.manager',
  'cat-worker-aid': 'people.workerInfo',
  'cat-repair': 'farmwork.maintenance',
};

/** A category tile's picture: the original when the category has one. */
function categoryGlyph(id: string, ink: string): ReactNode {
  const art = CATEGORY_ART[id];
  return art ? <FarmMateArt id={art} size={CATEGORY_ART_SIZE} /> : <TagIcon color={ink} />;
}

const CATEGORY_ART_SIZE = 28;
/** An original leading a card row (who paid, the share). */
const ROW_ART = 28;

/** Back to where the user came from — replacing would stack a second copy of that screen. */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace(LIST);
}
