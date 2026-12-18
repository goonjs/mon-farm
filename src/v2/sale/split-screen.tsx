/**
 * /v2/sale/<id>/split?basket= — แบ่งเข่ง (E04-S27, owner 2026-12-18): a basket
 * counted full at point B was really short at point A. One question: how much
 * rubber was at A (kg, like the short-basket tool). A is the same tapper's
 * previous point, picked by `splitSource`; the rest becomes the top-up at B.
 * Works on a finished sale too; once money is being cleared it asks to confirm
 * first (the total weight is unchanged, so the money is).
 */

import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { applySplit, splitPlan, splitSource } from '../../core/basket-split';
import { clearingStarted } from '../../core/home-tiles';
import { saleSkewG } from '../../core/scale-check';
import { tapperOn } from '../../core/master';
import { useFinance } from '../../finance/use-finance';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { AppText, BottomSheet, Button, cardStyle, Chip, CTA } from '../../ui';
import { FarmScreen } from '../farm/pieces';
import { Banner, kgText, useSaleView } from './pieces';
import { TypedReading } from './short-reading';

export function SplitScreen() {
  const t = useTheme();
  const msg = useT();
  const router = useRouter();
  const { basket = '' } = useLocalSearchParams<{ basket?: string }>();
  const view = useSaleView();
  const fin = useFinance();
  const { saleId, events, state, master, day, mode, append, nameOf, saleTitle } = view;
  // What the scale reads (kg) once something is typed; the net rubber at A follows from it (E04-S16 typing mode).
  const [readingKg, setReadingKg] = useState<number | null>(null);
  const [typed, setTyped] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const saving = useRef(false);
  const back = `/v2/sale/${saleId}/history` as Href;

  if (!view.ready || !master || fin.events === null) return <FarmScreen title={msg('split.title', { n: '' })} subtitle={saleTitle} fallback={back} />;
  const src = splitSource(events, state, master, day, mode, basket);
  if (!src.ok) {
    return (
      <FarmScreen title={msg('split.cannot')} subtitle={saleTitle} fallback={back} testID="split">
        <View testID="split-cannot">
          <Banner tone="warn" lines={[msg('split.cannot')]} />
        </View>
      </FarmScreen>
    );
  }
  const { source } = src;
  const pointName = (id: string) => master.points.find((p) => p.id === id)?.name ?? '';
  const tapperName = nameOf(tapperOn(master, source.bPointId, day));
  const skewG = saleSkewG(events);
  const offsetG = source.aTareG + skewG;
  const keptG = typed && readingKg !== null ? Math.round(readingKg * 1000) - offsetG : null;
  const plan = keptG === null ? null : splitPlan(events, state, master, day, mode, basket, keptG, skewG);
  const ok = plan?.ok === true;
  const bad = keptG !== null && !ok;

  const run = () => {
    if (saving.current || !plan?.ok) return;
    saving.current = true;
    applySplit(plan, (w) => append(w));
    router.replace(back);
  };
  const go = () => (clearingStarted(fin.events ?? [], saleId) ? setConfirm(true) : run());

  return (
    <FarmScreen
      title={msg('split.title', { n: source.basketNo })}
      subtitle={saleTitle}
      fallback={back}
      testID="split"
      footer={
        <CTA testID="split-go" disabled={!ok} onPress={go}>
          {msg('split.go', { n: source.basketNo })}
        </CTA>
      }
    >
      <View style={{ ...cardStyle(t), padding: t.space.md, gap: t.space.sm }}>
        <AppText variant="label" style={{ color: t.color.inkSoft }}>{msg('split.where', { n: source.basketNo })}</AppText>
        <View testID="split-a" style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, borderWidth: t.border.hair, borderColor: t.color.rule, borderRadius: t.radius.md, padding: t.space.sm }}>
          <View style={{ flex: 1 }}>
            <AppText variant="heading">{pointName(source.aPointId)}</AppText>
            <AppText variant="caption">{msg('split.whereAuto', { name: tapperName })}</AppText>
          </View>
          <Chip label={msg('split.auto')} />
        </View>
      </View>
      <View style={{ ...cardStyle(t), padding: t.space.md, gap: t.space.sm }}>
        <AppText variant="label" style={{ color: t.color.inkSoft }}>{msg('split.kgLabel', { point: pointName(source.aPointId) })}</AppText>
        <TypedReading
          startKg={Math.round((offsetG + source.netG * 0.7) / 1000)}
          offsetKg={offsetG / 1000}
          onChange={(kg) => {
            setReadingKg(kg);
            setTyped(true);
          }}
        />
        {bad ? <AppText testID="split-bad" variant="bodySm" style={{ color: t.color.reject }}>{msg('split.bad', { kg: kgText(source.netG) })}</AppText> : null}
      </View>
      {plan?.ok ? (
        <View testID="split-sum" style={{ backgroundColor: t.color.surfaceSunk, borderRadius: t.radius.md, padding: t.space.md, gap: t.space.xxs }}>
          <AppText variant="body">{msg('split.sumA', { point: pointName(source.aPointId), n: source.basketNo, kg: kgText(plan.keptG) })}</AppText>
          <AppText variant="body">{msg('split.sumB', { point: pointName(source.bPointId), kg: kgText(plan.restG), full: kgText(source.netG) })}</AppText>
        </View>
      ) : null}
      <BottomSheet open={confirm} onClose={() => setConfirm(false)} title={msg('split.confirmTitle')} testID="split-confirm">
        <AppText variant="body">{msg('split.confirmBody', { name: tapperName, n: source.basketNo })}</AppText>
        <Button testID="split-confirm-go" variant="primary" onPress={run}>
          {msg('split.confirmGo', { n: source.basketNo })}
        </Button>
        <Button testID="split-confirm-back" variant="ghost" onPress={() => setConfirm(false)}>
          {msg('split.confirmBack')}
        </Button>
      </BottomSheet>
    </FarmScreen>
  );
}
