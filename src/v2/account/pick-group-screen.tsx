/**
 * E02-S04 PSL-1 · เลือกกลุ่มฟาร์ม (mockup e02-spec P1): shown every time the app opens for a user in two or more
 * groups, and when the person switches group from the ☰ menu (PSL-2). The group used last is on top, then the
 * others newest first (M6); a group shows what still waits to be sent from this device. One tap opens a group.
 * "Create a group" is not here: it lives in the ☰ group page only (owner E02-q-create-group-placement).
 */

import { Pressable, ScrollView, View } from 'react-native';

import type { Membership } from '../../core/group';
import type { GroupId } from '../../core/types';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { AppText, Card, Chip, ChevronRight, ScreenHeader } from '../../ui';

export function PickGroupScreen({
  groups,
  lastUsed,
  waiting,
  email,
  onPick,
}: {
  /** Already in picker order. */
  groups: readonly Membership[];
  lastUsed: GroupId | null;
  waiting: ReadonlyMap<GroupId, number>;
  /** The address signed in with (owner 2026-12-06): one line under the title; none when not known. */
  email: string | null;
  onPick: (groupId: GroupId) => void;
}) {
  const t = useTheme();
  const msg = useT();
  return (
    <View testID="group-pick" style={{ flex: 1, backgroundColor: t.color.surface }}>
      <ScreenHeader title={msg('acct.pick.title')} />
      <ScrollView contentContainerStyle={{ padding: t.layout.screenPaddingX, gap: t.space.md }}>
        {email ? (
          <AppText testID="group-pick-email" variant="bodySm" style={{ color: t.color.inkSoft }}>
            {msg('acct.email', { email })}
          </AppText>
        ) : null}
        <AppText variant="body" style={{ color: t.color.inkSoft }}>
          {msg('acct.pick.hint')}
        </AppText>
        <Card style={{ padding: t.space.xs, gap: 0 }}>
          {groups.map((g) => {
            const n = waiting.get(g.groupId) ?? 0;
            return (
              <Pressable
                key={g.groupId}
                testID={`group-pick-${g.groupId}`}
                accessibilityRole="button"
                onPress={() => onPick(g.groupId)}
                style={{ minHeight: t.target.comfortable, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm, paddingHorizontal: t.space.sm }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: t.space.xxs }}>
                  <AppText variant="label" style={{ color: t.color.ink }}>
                    {g.name}
                  </AppText>
                  {g.groupId === lastUsed || n > 0 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs }}>
                      {g.groupId === lastUsed ? <Chip tone="accept" label={msg('acct.pick.last')} /> : null}
                      {n > 0 ? <Chip tone="warn" label={msg('acct.pick.waiting', { n })} /> : null}
                    </View>
                  ) : null}
                </View>
                <View aria-hidden>
                  <ChevronRight color={t.color.inkFaint} />
                </View>
              </Pressable>
            );
          })}
        </Card>
      </ScrollView>
    </View>
  );
}
