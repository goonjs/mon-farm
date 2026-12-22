/**
 * E05-S13 · "ดูที่มา" on the payment page, read-only: the rubber each tapper
 * tapped, point by point, with how the pay came out, then in the money part
 * each tapper's debt at this sale. Cards are the ones the check and summary screens draw;
 * every amount comes from the recorded plan. Nothing here writes.
 */

import { View } from 'react-native';

import { debtPieces, type CloseoutPlan, type CloseoutWorker } from '../../../core/finance/closeout';
import type { DebtAccount } from '../../../core/finance/debts';
import type { Settlement } from '../../../core/settle';
import { useT, type Translate } from '../../../i18n';
import { useTheme } from '../../../theme';
import { cardStyle } from '../../../ui';
import { SaleFigures, TapperCards } from '../money-screens';
import { kgText } from '../pieces';
import { DebtRow } from './summary-debt-sheet';
import { shortBaht } from './summary-parts';

/** "350 กก. × 52.50 × 50% − หนี้ 3,250 = 5,938 (ปัด)". A double or invalid deduction gets no result: it would not add up. */
export function payLine(
  msg: Translate,
  sale: { netG: number; satangPerKg: number; ownerPct: number },
  w: Pick<CloseoutWorker, 'totalSatang' | 'nettingSatang' | 'cashSatang' | 'adjustSatang' | 'doubled' | 'invalid'>,
): string {
  const share = msg('co.hist.line', { kg: msg('v2f.kg', { n: kgText(sale.netG) }), price: shortBaht(sale.satangPerKg), pct: 100 - sale.ownerPct });
  if (w.doubled || w.invalid) return share;
  return [
    share,
    ...(w.totalSatang ? [msg('co.hist.debt', { amount: shortBaht(w.totalSatang) })] : []),
    ...(w.nettingSatang ? [msg('co.hist.netting', { amount: shortBaht(w.nettingSatang) })] : []),
    `= ${shortBaht(w.cashSatang)}`,
    ...(w.adjustSatang ? [msg('co.hist.rounded')] : []),
  ].join(' ');
}

export function PayDebts({ plan, saleId, debts }: { plan: CloseoutPlan; saleId: string; debts: ReadonlyMap<string, DebtAccount> }) {
  return (
    <>
      {plan.workers.map((w) => {
        const account = debts.get(w.id);
        if (!account || (w.totalSatang === 0 && w.debtLeftSatang === 0)) return null;
        return <DebtRow key={w.id} w={w} pieces={debtPieces(account, saleId, w.totalSatang)} />;
      })}
    </>
  );
}

export function PayRubber({ s, plan }: { s: Settlement; plan: CloseoutPlan }) {
  const t = useTheme();
  const msg = useT();
  const note = (personId: string) => {
    const zone = s.perZone.find((z) => z.personId === personId);
    const w = plan.workers.find((x) => x.id === personId);
    return zone && w ? payLine(msg, { netG: zone.totals.netG, satangPerKg: s.satangPerKg, ownerPct: zone.ownerPct }, w) : '';
  };
  return (
    <>
      <View style={{ ...cardStyle(t), padding: t.space.md, gap: t.space.xxs }}>
        <SaleFigures s={s} prefix="src" />
      </View>
      <TapperCards s={s} prefix="src" note={note} />
    </>
  );
}
