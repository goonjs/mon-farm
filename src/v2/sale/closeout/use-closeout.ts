/**
 * The close-out pages' one way in (E05-S11): the draft the owner is
 * changing (held in memory per sale, across the summary → cash step → payment
 * → back pages, kept after confirm, never written), the plan core computes
 * from it, and the one "ยืนยันยอด" write. Every screen of the flow reads this
 * hook so they agree.
 *
 * The draft is not an event (CO-3: nothing is saved until confirm). If the
 * app is closed before confirm the draft is gone and the proposal shows
 * again; a confirm stopped part-way leaves the workers already written, and
 * re-running writes only what is missing (confirmWrites is idempotent).
 */

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import {
  closeoutInputs,
  closeoutPlan,
  confirmGate,
  confirmWrites,
  planWrite,
  debtPieces,
  recordedDrafts,
  REPAY_ROUTES,
  staleChecks,
  type CloseoutInput,
  type CloseoutWorker,
  type CloseoutWorkerDraft,
  type DebtPiece,
} from '../../../core/finance/closeout';
import { projectDebts } from '../../../core/finance/debts';
import { seenSnapshot } from '../../../core/finance/installments';
import { headOf } from '../../../core/finance/ledger';
import { maxInstallments } from '../../../core/master';
import type { RoundingMode } from '../../../core/finance/deduct';
import { FARM_FUNDS } from '../../../core/finance/types';
import { newId } from '../../../lib/id';
import { saleDay } from '../../../core/sale-list';
import { statusCountsAsClosed } from '../../../core/sale-status';
import { useFinance } from '../../../finance/use-finance';
import { useInFlight } from '../../../finance/use-in-flight';
import { useSaleCounts } from '../../../finance/use-live-sales';
import { lastRepay, lastRounding, localPreferenceStore, rememberCloseout, type PreferenceStore } from '../../../store/closeout-preference';
import { sessionGroupId } from '../../../store/session';
import { useSaleMoney } from '../../money/sale/use-sale-money';
import { useMaster } from '../../farm/pieces';
import { draftKey, readDraft, removeDraft, writeDraft, type DraftStorage } from './draft-storage';

// ── the draft, in memory, per sale ──────────────────────────────────────────

export type OwedChoice = 'hold' | 'net';

export interface CloseoutDraft {
  readonly workers: Readonly<Record<string, CloseoutWorkerDraft>>;
  /** null = recorded rounding for this sale, else this device's last choice (CO-23). */
  readonly rounding: RoundingMode | null;
  /** CO-17: workers whose debt the owner confirmed ("ถูกต้อง", or ✓ on the deduct sheet A22). */
  readonly debtChecked: readonly string[];
  /** CO-17 asking card answered "ไม่มี". */
  readonly debtAnswered: boolean;
  /** CO-26: workers the farm owes, checked; and the asking card answered. */
  readonly owedChecked: readonly string[];
  readonly owedAnswered: boolean;
  readonly owedChoice: Readonly<Record<string, OwedChoice>>;
  /**
   * Review #10: what each worker's figures were when this draft last saw them
   * (balance, this sale's recorded lines, what the farm owes). When they move
   * under the draft — another device synced, or "จดหนี้เพิ่ม" — that worker's
   * checks are dropped so the cards ask again.
   */
  readonly seen: Readonly<Record<string, string>>;
}

const EMPTY_DRAFT: CloseoutDraft = { workers: {}, rounding: null, debtChecked: [], debtAnswered: false, owedChecked: [], owedAnswered: false, owedChoice: {}, seen: {} };

const drafts = new Map<string, CloseoutDraft>();
/** Sales whose saved copy was already looked for this session. */
const looked = new Set<string>();
/** Tests give their own storage; the app uses the browser's. */
let storageOverride: DraftStorage | null | undefined;
export function setDraftStorage(storage: DraftStorage | null | undefined): void {
  storageOverride = storage;
}
/** Forgets what is in memory but not what is saved — what a page reload does. */
export function forgetDraftMemory(): void {
  drafts.clear();
  looked.clear();
}
const keyOf = (saleId: string) => draftKey(groupOr(), saleId);
/** The draft of a sale: in memory, else the copy saved on this device (looked for once), else empty. */
function draftOf(saleId: string): CloseoutDraft {
  const mem = drafts.get(saleId);
  if (mem) return mem;
  if (!saleId || looked.has(saleId)) return EMPTY_DRAFT;
  looked.add(saleId);
  const saved = readDraft(keyOf(saleId), storageOverride);
  if (saved) drafts.set(saleId, saved);
  return saved ?? EMPTY_DRAFT;
}
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function updateDraft(saleId: string, change: (d: CloseoutDraft) => CloseoutDraft): void {
  const next = change(draftOf(saleId));
  drafts.set(saleId, next);
  if (saleId) writeDraft(keyOf(saleId), next, storageOverride);
  notify();
}

/**
 * The draft after a confirm that wrote everything: the checks and answers stay; of the workers, only
 * those the owner set to 0 in the deduct sheet ("ไม่หัก": no line is written, and the sheet stores the
 * lines' signature with it) keep `totalSatang: 0` with that signature, so another device's lines still
 * drop it (B1′). A 0 that was only the proposal (no debt, no share) is not kept. Everything else follows
 * the recorded lines.
 */
export function afterConfirm(d: CloseoutDraft): CloseoutDraft {
  const workers: Record<string, CloseoutWorkerDraft> = {};
  for (const [id, w] of Object.entries(d.workers)) if (w.totalSatang === 0 && w.linesSig !== undefined) workers[id] = { totalSatang: 0, linesSig: w.linesSig };
  return { ...d, workers, rounding: null };
}

export function clearDraft(saleId: string): void {
  drafts.delete(saleId);
  looked.add(saleId);
  if (saleId) removeDraft(keyOf(saleId), storageOverride);
  notify();
}

export function useCloseoutDraft(saleId: string): CloseoutDraft {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => draftOf(saleId),
    () => EMPTY_DRAFT,
  );
}

// ── the hook ────────────────────────────────────────────────────────────────

const groupOr = () => {
  try {
    return sessionGroupId();
  } catch {
    return 'local';
  }
};

export function useCloseout(store: PreferenceStore = localPreferenceStore) {
  const money = useSaleMoney();
  const fin = useFinance();
  const flight = useInFlight();
  /** The last "ยืนยันยอด" stopped (a write threw, or a worker's lines could not be placed): said on screen, never silent. */
  const [failed, setFailed] = useState(false);
  const saleId = money.state.id;
  const draft = useCloseoutDraft(saleId);
  const groupId = groupOr();
  const counts = useSaleCounts();
  // E06-S09: the farm's most instalments (master settings); the default until the master data is read.
  const master = useMaster().state;
  const maxInst = master ? maxInstallments(master) : undefined;
  // This hook's own reader is the one `fin.write` reloads: built from it, a confirm stopped
  // part-way and pressed again sees the lines it already wrote (useSaleMoney's reader does not reload).
  const debts = useMemo(() => projectDebts(fin.events ?? [], counts), [fin.events, counts]);
  /** A completed sale is read-only (review #2): nothing here writes for it. */
  const closed = money.loaded && statusCountsAsClosed(money.state);
  // A finished sale needs no draft: the saved copy goes too (it would only be stale).
  useEffect(() => {
    if (closed && saleId) clearDraft(saleId);
  }, [closed, saleId]);

  const ready = money.loaded && !!money.settlement && fin.events !== null && fin.state !== null;

  const derived = useMemo(() => {
    if (!ready || !money.settlement || !fin.state) return null;
    const s = money.settlement;
    // The one derivation (core): balances as if, owed back, recorded lines, the devices that wrote them, the checks' figures.
    const { inputs, recordedLines, owedOf, mixed, sigs } = closeoutInputs({
      saleId,
      tappers: money.tappers,
      accounts: debts,
      finance: fin.state,
      events: fin.events ?? [],
      ownDeviceId: fin.deviceId,
      maxInstallments: maxInst,
    });
    const rounding = draft.rounding ?? (money.rounding.choice.asked ? money.rounding.choice.mode : lastRounding(store, groupId));
    const planOf = (workers: CloseoutInput['drafts']) =>
      closeoutPlan({
        saleTotalSatang: s.grossSatang,
        ownerShareSatang: s.ownerSatang,
        workers: inputs,
        drafts: workers,
        defaultRoute: (id) => lastRepay(store, groupId, id),
        rounding,
      });
    const plan = planOf(draft.workers);
    /** The recorded lines only (the payment page, and its buyer sheet): nothing recorded = 0, the recorded rounding or none. */
    const recordedPlan = closeoutPlan({
      saleTotalSatang: s.grossSatang,
      ownerShareSatang: s.ownerSatang,
      workers: inputs,
      drafts: recordedDrafts(inputs),
      defaultRoute: () => REPAY_ROUTES[0],
      rounding: money.rounding.choice.asked ? money.rounding.choice.mode : 'none',
    });
    /**
     * Review 3 (NB5): one worker's figures as if `patch` were in the draft, without writing it —
     * the deduct sheet opened on a double shows one device's set this way until a key or ✓ commits it.
     */
    const preview = (id: string, patch: CloseoutWorkerDraft): { w: CloseoutWorker; pieces: DebtPiece[] } | null => {
      const w = planOf({ ...draft.workers, [id]: { ...(draft.workers[id] ?? {}), ...patch } }).workers.find((x) => x.id === id);
      if (!w) return null;
      const account = debts.get(id);
      return { w, pieces: account ? debtPieces(account, saleId, w.totalSatang) : [] };
    };
    const pieces = new Map(money.tappers.flatMap((tp) => { const account = debts.get(tp.id); return account ? [[tp.id, debtPieces(account, saleId, plan.workers.find((w) => w.id === tp.id)?.totalSatang ?? 0)] as const] : []; }));
    const debtors = inputs.filter((w) => w.balanceSatang > 0).map((w) => ({ id: w.id, name: w.name }));
    const owed = inputs.filter((w) => w.owedBackSatang > 0).map((w) => ({ id: w.id, name: w.name, satang: w.owedBackSatang }));
    const gate = confirmGate({
      debtors,
      debtChecked: new Set(draft.debtChecked),
      debtAnswered: draft.debtAnswered,
      owed,
      owedChecked: new Set(draft.owedChecked),
      owedAnswered: draft.owedAnswered,
      plan,
    });
    return { settlement: s, inputs, plan, recordedPlan, preview, pieces, debtors, owed, gate, recordedLines, owedOf, mixed, sigs };
  }, [ready, money, fin.state, fin.events, fin.deviceId, debts, saleId, draft, store, groupId, maxInst]);

  // Review #10: each check remembers the figures it was made on; when they move (another device synced, a new
  // debt or bill), the card asks again. N3: never while a confirm runs; this device's own writes never move them.
  const sigs = useMemo(() => derived?.sigs ?? new Map<string, string>(), [derived]);
  const stale = staleChecks({ sigs, seen: draft.seen ?? {}, debtChecked: draft.debtChecked, owedChecked: draft.owedChecked, busy: flight.busy }).join(',');
  useEffect(() => {
    if (!stale) return;
    const gone = new Set(stale.split(','));
    updateDraft(saleId, (d) => ({
      ...d,
      debtChecked: d.debtChecked.filter((id) => !gone.has(`debt:${id}`)),
      owedChecked: d.owedChecked.filter((id) => !gone.has(`owed:${id}`)),
      seen: Object.fromEntries(Object.entries(d.seen ?? {}).filter(([k]) => !gone.has(k))),
    }));
  }, [stale, saleId]);
  // Review 4 (B1′): amounts / a one-both choice set on lines that have since moved (another device synced) are dropped
  // from the draft (core already ignores them), so nothing reads them as typed; the route stays.
  const linesNow = useMemo(() => new Map((derived?.inputs ?? []).map((x) => [x.id, x.linesSig ?? ''] as const)), [derived]);
  const staleLines = Object.entries(draft.workers)
    .filter(([id, x]) => x.linesSig !== undefined && linesNow.has(id) && x.linesSig !== linesNow.get(id))
    .map(([id]) => id)
    .join(',');
  useEffect(() => {
    if (!staleLines || flight.busy) return;
    updateDraft(saleId, (d) => ({
      ...d,
      workers: Object.fromEntries(
        Object.entries(d.workers).flatMap(([id, x]) =>
          x.linesSig === undefined || !linesNow.has(id) || x.linesSig === linesNow.get(id) ? [[id, x]] : x.route ? [[id, { route: x.route }]] : [],
        ),
      ),
    }));
  }, [staleLines, linesNow, saleId, flight.busy]);
  /** Every draft change; a check just made remembers the figures it was made on. */
  const update = (f: (d: CloseoutDraft) => CloseoutDraft) =>
    updateDraft(saleId, (d) => {
      const n = f(d);
      const seen = { ...(n.seen ?? {}) };
      for (const id of n.debtChecked) if (!d.debtChecked.includes(id) && sigs.has(`debt:${id}`)) seen[`debt:${id}`] = sigs.get(`debt:${id}`)!;
      for (const id of n.owedChecked) if (!d.owedChecked.includes(id) && sigs.has(`owed:${id}`)) seen[`owed:${id}`] = sigs.get(`owed:${id}`)!;
      return { ...n, seen };
    });

  /** "ยืนยันยอด": write each worker's lines (existing event types), then rounding, then remember the choices. */
  const confirm = async (): Promise<boolean> => {
    let done = false;
    await flight.run(async () => {
      if (!derived || derived.gate.kind !== 'ready' || closed) return;
      setFailed(false);
      try {
        done = await writeAll(derived);
      } catch {
        done = false;
      }
      if (!done) {
        // What did land stays (confirmWrites is idempotent); read the log again so the next press writes only the rest.
        // Those lines are this device's own, so the checks' figures do not move (N3): the checks stand and stay tracked.
        setFailed(true);
        fin.reload();
      }
    });
    return done;
  };
  /** Every worker's writes, then the rounding and the remembered choices; false when a worker's lines cannot be placed. */
  const writeAll = async (d: NonNullable<typeof derived>): Promise<boolean> => {
    const farm = { id: FARM_FUNDS, name: '' };
    // E06-S09: what a plan written with this confirm has seen — the log before any of this confirm's writes.
    const events = fin.events ?? [];
    const seen = seenSnapshot(events);
    for (const w of d.plan.workers) {
      const res = confirmWrites({
        saleId,
        date: saleDay(money.state.startedTs, Date.now(), money.state.day),
        worker: { id: w.id, name: w.name },
        farm,
        plan: w,
        recorded: d.recordedLines(w.id),
        owed: d.owedOf(w.id),
        newId,
      });
      if (!res.ok) return false;
      // E06-S09: a count picked, or a new-debt choice, writes the plan with the same confirm — BEFORE the lines
      // (lead, PR-c): the draft lives in memory, so an app killed between the two must never leave lines without
      // their plan. Plan first, the worst case is a plan whose sale has no line yet: not counted, and pressing
      // confirm again proposes the same instalment from it (planWrite skips a plan already landed).
      const input = d.inputs.find((x) => x.id === w.id);
      const plan = input && planWrite({ worker: { id: w.id, name: w.name }, input, draft: draft.workers[w.id], saleId, seen });
      if (plan) {
        const target = `plan-${w.id}`;
        await fin.write(target, headOf(events.filter((e) => e.targetId === target)), plan);
      }
      for (const x of res.writes) {
        if (x.op === 'write') await fin.write(x.id, null, x.payload);
        else if (x.op === 'void-repayment') await fin.write(x.id, x.base, { t: 'repayment_changed', patch: { deleted: true } });
        else await fin.write(x.id, x.base, { t: 'debt_payment_changed', patch: { deleted: true } });
      }
    }
    const r = d.plan.rounding;
    if (d.plan.hasFraction && (!money.rounding.choice.asked || money.rounding.choice.mode !== r)) {
      await fin.write(`sale-rounding-${saleId}`, money.rounding.choice.head, { t: 'sale_rounding_set', saleId, mode: r });
    }
    rememberCloseout(
      store,
      groupId,
      d.plan.workers.filter((w) => w.routeSatang > 0).map((w) => ({ workerId: w.id, route: w.route })),
      d.plan.hasFraction ? r : null,
    );
    // Owner 2026-11-04: ← back from the payment page keeps what was chosen and checked. Only what the
    // recorded lines cannot hold stays (review 1–2): the checks (their figures do not move on this device's
    // own writes, N3) and "ไม่หัก" (0 writes no line). Amounts, routes and rounding follow the recorded lines
    // again, so a later payment-page fix or another device's change is what step 2 shows.
    updateDraft(saleId, afterConfirm);
    fin.reload();
    return true;
  };

  return { ready: !!derived, closed, money, fin, saleId, draft, update, confirm, failed, busy: flight.busy, ...(derived ?? {}) } as const;
}

export type Closeout = ReturnType<typeof useCloseout>;
