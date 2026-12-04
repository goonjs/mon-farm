/**
 * E04-S11 PC-2/PC-3 · ราคาขัดกัน — pick the price (mockup e04-s11-price-conflict
 * C2, C2b). Each standing price as an equal rounded tile: ฿/กก., who set it and
 * when, and the sale total at that price. Nothing is picked for the user (no
 * guessing, PC-3): the main button stays "เลือกราคาก่อน" until a tile is tapped,
 * then reads "ใช้ ฿x / กก.". The choice is written by the caller as a new
 * price_set naming every standing price (`pricePayload`), offline too.
 */

import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { formatSatang } from '../../core/finance/money';
import { tapperOn, type MasterState } from '../../core/master';
import { saleRollup } from '../../core/sale-points';
import type { PriceHead, SaleEvent } from '../../core/types';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { AlertIcon, BottomSheet, Button, Check, ChevronRight } from '../../ui';

/** Each tapper's kg and points on the sale, without a price (C1, C4: the money waits for the pick). */
export function conflictTappers(events: readonly SaleEvent[], master: MasterState, day: string): { id: string; netG: number; points: number }[] {
  const by = new Map<string, { id: string; netG: number; points: number }>();
  for (const [pid, tot] of saleRollup(events, master, day).byPoint.entries()) {
    const who = tapperOn(master, pid, day);
    if (!who) continue;
    const cur = by.get(who) ?? { id: who, netG: 0, points: 0 };
    by.set(who, { id: who, netG: cur.netG + tot.netG, points: cur.points + 1 });
  }
  return [...by.values()];
}

/** Bangkok clock time, "09:12". */
const clock = (ts: number) => new Date(ts + 7 * 3_600_000).toISOString().slice(11, 16);

export function PriceConflictSheet({
  heads,
  totalAt,
  deviceId,
  onChoose,
  onClose,
}: {
  heads: readonly PriceHead[];
  /** The sale total at a price, as the settlement would work it out. */
  totalAt: (satangPerKg: number) => number;
  /** This device, to say "เครื่องนี้" or "อีกเครื่อง". */
  deviceId: string | null;
  onChoose: (satangPerKg: number) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const msg = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = heads.find((h) => h.id === picked) ?? null;
  // Newest last on the log is not a choice; show them oldest first, as set.
  const shown = [...heads].sort((a, b) => a.ts - b.ts);
  const text = { fontFamily: t.font.family.sans, color: t.color.ink };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={msg('pc.title')}
      testID="pc-sheet"
      footer={
        <View style={{ gap: t.space.sm }}>
          <Button testID="pc-use" variant="primary" size="large" shape="rect" disabled={!chosen} onPress={() => chosen && onChoose(chosen.satangPerKg)}>
            {chosen ? msg('pc.use', { price: formatSatang(chosen.satangPerKg) }) : msg('pc.pickFirst')}
          </Button>
          <Button testID="pc-close" size="large" shape="rect" onPress={onClose}>
            {msg('pc.close')}
          </Button>
        </View>
      }
    >
      <View style={{ gap: t.space.sm }}>
        <Text style={{ ...text, fontSize: t.font.size.bodyMd, color: t.color.inkSoft }}>{msg('pc.count', { n: heads.length })}</Text>
        {shown.map((h) => {
          const on = h.id === picked;
          return (
            <Pressable
              key={h.id}
              testID={`pc-price-${h.id}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setPicked(h.id)}
              style={{
                minHeight: t.target.min,
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.space.md,
                padding: t.space.md,
                borderRadius: t.radius.md,
                borderWidth: t.border.thick,
                borderColor: on ? t.color.action : t.color.ruleStrong,
                backgroundColor: on ? t.color.actionSunk : t.color.surfaceRaised,
              }}
            >
              <View style={{ flex: 1, gap: t.space.xxs }}>
                <Text style={{ ...text, fontSize: t.font.size.headingLg, fontWeight: t.font.weight.black, fontVariant: ['tabular-nums'] }}>
                  {`฿${formatSatang(h.satangPerKg)}`}
                  <Text style={{ fontSize: t.font.size.bodyMd, fontWeight: t.font.weight.regular, color: t.color.inkSoft }}>{` ${msg('pc.perKg')}`}</Text>
                </Text>
                <Text style={{ ...text, fontSize: t.font.size.bodySm, color: t.color.inkSoft }}>
                  {msg(h.actor.deviceId === deviceId ? 'pc.byMe' : 'pc.byOther', { time: clock(h.ts) })}
                </Text>
                <Text style={{ ...text, fontSize: t.font.size.bodySm, fontVariant: ['tabular-nums'] }}>{msg('pc.total', { amount: formatSatang(totalAt(h.satangPerKg)) })}</Text>
              </View>
              <View
                aria-hidden
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: t.radius.sm,
                  borderWidth: t.border.thick,
                  borderColor: on ? t.color.action : t.color.ruleStrong,
                  backgroundColor: on ? t.color.action : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {on ? <Check color={t.color.inkInverse} size={12} /> : null}
              </View>
            </Pressable>
          );
        })}
        <Text style={{ ...text, fontSize: t.font.size.bodySm, color: t.color.inkSoft }}>{msg('pc.note')}</Text>
      </View>
    </BottomSheet>
  );
}

/** "เลือกราคาก่อน (N ราคา)": the whole red row opens the pick (mockup C1, C4; no round word button). */
export function PickPriceRow({ n, onPress, divider = true }: { n: number; onPress: () => void; divider?: boolean }) {
  const t = useTheme();
  const msg = useT();
  return (
    <Pressable
      testID="pc-open"
      accessibilityRole="button"
      onPress={onPress}
      style={{
        minHeight: t.target.min,
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.space.sm,
        ...(divider ? { marginTop: t.space.xs, paddingTop: t.space.sm, borderTopWidth: t.border.hair, borderTopColor: t.color.ruleFaint } : {}),
      }}
    >
      <AlertIcon color={t.color.reject} size={20} />
      <Text style={{ flex: 1, fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold, color: t.color.reject }}>{msg('pc.pick', { n })}</Text>
      <ChevronRight color={t.color.reject} />
    </Pressable>
  );
}
