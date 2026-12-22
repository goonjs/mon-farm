/**
 * E05-S13 · "ดูที่มา" on the payment page, read-only: each tapper's debt at this
 * sale (page 1) and the rubber they tapped, point by point, with how the pay
 * came out (page 2). Cards are the ones the check and summary screens draw;
 * every amount comes from the recorded plan. Nothing here writes.
 */

import { View } from 'react-native';

import { debtPieces, type CloseoutPlan } from '../../../core/finance/closeout';
import type { DebtAccount } from '../../../core/finance/debts';
import type { Settlement } from '../../../core/settle';
import { useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { cardStyle } from '../../../ui';
import { SaleFigures, TapperCards } from '../money-screens';
import { kgText } from '../pieces';
import { DebtRow } from './summary-debt-sheet';
import { shortBaht } from './summary-parts';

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
    if (!zone || !w) return '';
    const parts = [
      msg('co.hist.line', { kg: msg('v2f.kg', { n: kgText(zone.totals.netG) }), price: shortBaht(s.satangPerKg), pct: 100 - zone.ownerPct }),
      ...(w.totalSatang ? [msg('co.hist.debt', { amount: shortBaht(w.totalSatang) })] : []),
      ...(w.nettingSatang ? [msg('co.hist.netting', { amount: shortBaht(w.nettingSatang) })] : []),
      `= ${shortBaht(w.cashSatang)}`,
      ...(w.adjustSatang ? [msg('co.hist.rounded')] : []),
    ];
    return parts.join(' ');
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
