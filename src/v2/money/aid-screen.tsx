/**
 * ช่วยเหลือคนงาน · รวมต่อคน (E11-S05 AID-4, mockup m3-e03-e11-spec pC2).
 *
 * Worker aid per worker for a period (เดือนนี้ / ปีนี้ / ทั้งหมด): one row per
 * worker (people only → one per line), its count and short money, and the
 * total on its own line led by Σ (summary-lines). The whole row is the tap
 * target (owner rule 11): it opens that worker's items, newest first, and an
 * item opens its expense. Aid is a gift and never touches a sale (AID-2).
 */

import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { aidByWorker, aidOfWorker, aidRange, type AidPeriod } from '../../core/finance/plan';
import { todayIso } from '../../core/finance/money';
import { useFinance } from '../../finance/use-finance';
import { useT } from '../../i18n';
import { useSyncStatus } from '../../sync/use-sync-status';
import { useTheme } from '../../theme';
import { AppText, Card, ChevronRight, ChoiceTiles, CompactMoney, FarmMateArt, IconTile, ScreenHeader, personArt } from '../../ui';
import { FieldLabel } from '../../ui/form';
import { useMaster } from '../farm/pieces';
import { Day } from './pieces';

const PERIODS: readonly AidPeriod[] = ['month', 'year', 'all'];

export function AidScreen() {
  const t = useTheme();
  const msg = useT();
  const sync = useSyncStatus();
  const fin = useFinance();
  const master = useMaster().state;
  const params = useLocalSearchParams<{ worker?: string; period?: string }>();
  const [period, setPeriod] = useState<AidPeriod>(PERIODS.includes(params.period as AidPeriod) ? (params.period as AidPeriod) : 'year');
  const workerId = params.worker || null;
  const { from, to } = aidRange(period, todayIso());

  const rows = fin.state ? aidByWorker(fin.state, from, to) : null;
  const items = fin.state && workerId ? aidOfWorker(fin.state, workerId, from, to) : null;
  const workerName = workerId ? (items?.[0]?.worker?.name ?? master?.people.find((p) => p.id === workerId)?.name ?? '') : '';
  const total = workerId ? (items ?? []).reduce((s, x) => s + (x.amountSatang ?? 0), 0) : (rows ?? []).reduce((s, r) => s + r.totalSatang, 0);
  const empty = workerId ? items?.length === 0 : rows?.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: t.color.surface }}>
      <ScreenHeader
        title={workerId ? workerName || msg('aid.page.title') : msg('aid.page.title')}
        subtitle={workerId ? msg('aid.page.title') : msg('aid.page.sub')}
        back={workerId ? { label: msg('v2.back'), href: { pathname: '/v2/aid', params: { period } } as Href, testID: 'aid-back' } : { label: msg('v2.back'), href: '/v2/expenses' as Href, testID: 'aid-back' }}
        sync={sync}
      />
      <ScrollView contentContainerStyle={{ padding: t.layout.screenPaddingX, gap: t.space.md, paddingBottom: t.space[16] * 2 }}>
        <View style={{ gap: t.space.sm }}>
          <FieldLabel>{msg('aid.period')}</FieldLabel>
          <ChoiceTiles testID="aid-period" columns={3} value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p, label: msg(`aid.period.${p}`) }))} />
        </View>

        {fin.state === null ? (
          <AppText variant="bodySm">{msg('counter.loading')}</AppText>
        ) : empty ? (
          <AppText variant="bodySm" testID="aid-empty">{msg('aid.empty')}</AppText>
        ) : (
          <>
            <Card style={{ gap: 0, paddingVertical: t.space.xs }}>
              {workerId
                ? (items ?? []).map((x, i) => (
                    <Row
                      key={x.id}
                      testID={`aid-item-${x.id}`}
                      first={i === 0}
                      art={personArt(master?.people.find((p) => p.id === workerId)?.roles ?? ['tapper'])}
                      title={x.aidKind ? msg(`aid.kind.${x.aidKind}`) : msg('aid.page.title')}
                      sub={<Day iso={x.date} />}
                      satang={x.amountSatang ?? 0}
                      onPress={() => router.push({ pathname: '/v2/expense/[id]', params: { id: x.id } })}
                    />
                  ))
                : (rows ?? []).map((r, i) => (
                    <Row
                      key={r.worker.id}
                      testID={`aid-row-${r.worker.id}`}
                      first={i === 0}
                      art={personArt(master?.people.find((p) => p.id === r.worker.id)?.roles ?? ['tapper'])}
                      title={r.worker.name}
                      sub={<AppText variant="bodySm">{msg('aid.times', { n: r.ids.length })}</AppText>}
                      satang={r.totalSatang}
                      onPress={() => router.push({ pathname: '/v2/aid', params: { worker: r.worker.id, period } })}
                    />
                  ))}
            </Card>
            <Card testID="aid-sum" style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm }}>
              <AppText style={{ fontWeight: t.font.weight.bold }}>{`Σ ${msg('aid.sum')}`}</AppText>
              <CompactMoney satang={total} pill />
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Row({ testID, first, art, title, sub, satang, onPress }: { testID: string; first: boolean; art: Parameters<typeof FarmMateArt>[0]['id']; title: string; sub: ReactNode; satang: number; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.target.comfortable, paddingVertical: t.space.sm, borderTopWidth: first ? 0 : t.border.hair, borderTopColor: t.color.ruleFaint }}
    >
      <IconTile tone="category3" size="sm" icon={() => <FarmMateArt id={art} />} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontWeight: t.font.weight.bold }}>{title}</AppText>
        {sub}
      </View>
      <CompactMoney satang={satang} pill />
      <ChevronRight color={t.color.inkSoft} />
    </Pressable>
  );
}
