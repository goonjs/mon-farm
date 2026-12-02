/**
 * /v2/help — "วิธีใช้" (E01-S29, mockup docs/ux/mockups/flow-tutorial.html screens 3 and 4).
 *
 * One page, read only (T-Q1 ข, T-Q4 ค): the sale, step by step (T-Q3 ก) — five topics, all closed; a tap
 * opens one (and closes the one that was open), a tap again closes it. Each topic is short text that grows
 * with the text size, and a screenshot of the real build (T-Q5 ก; its own letters do not grow — accepted).
 * Nothing here records anything: no event, nothing to send (TU-3, TU-10). Back returns to where it opened.
 *
 * The pictures ship inside the app (Android) and are handed to the service worker when the web app first
 * opens (`help-pictures` → `keepHelpPicturesOffline`), so they show offline even if never opened online (TU-1).
 * They are made by `HELP_PICTURES=1` in e2e/v2-home.spec.ts; take them again when those sale screens change.
 */

import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Image, Pressable, Text, View } from 'react-native';

import { useT } from '../i18n';
import type { MessageId } from '../i18n/messages';
import { useTheme } from '../theme';
import { AppText, cardStyle, ChevronRight } from '../ui';
import { FarmScreen } from './farm/pieces';
import { HELP_PICTURES, HELP_PICTURE_RATIO } from './help-pictures';
import { V2_HOME } from './routes';

interface Topic {
  readonly title: MessageId;
  readonly lines: readonly MessageId[];
}

/** TU-9: start → count (hold, short basket, undo) → close and pay. Pictures in the same order. */
const TOPICS: readonly Topic[] = [
  { title: 'help.t1.title', lines: ['help.t1.p1', 'help.t1.p2'] },
  { title: 'help.t2.title', lines: ['help.t2.p1', 'help.t2.p2'] },
  { title: 'help.t3.title', lines: ['help.t3.p1', 'help.t3.p2'] },
  { title: 'help.t4.title', lines: ['help.t4.p1', 'help.t4.p2'] },
  { title: 'help.t5.title', lines: ['help.t5.p1', 'help.t5.p2', 'help.t5.p3'] },
];

/** The picture is never wider than this, as in the mockup (a phone inside a phone stays readable, not huge). */
const PICTURE_MAX = 280;

export function V2Help() {
  const t = useTheme();
  const msg = useT();
  const [open, setOpen] = useState<number | null>(null);

  return (
    <FarmScreen title={msg('help.title')} subtitle={msg('help.sub')} fallback={V2_HOME} testID="help">
      <AppText variant="bodySm">{msg('help.tapToOpen')}</AppText>
      <View style={{ ...cardStyle(t), paddingHorizontal: t.space.md, paddingVertical: t.space.xs }}>
        {TOPICS.map((topic, i) => {
          const n = i + 1;
          const expanded = open === n;
          const title = msg(topic.title);
          return (
            <View key={n} style={i > 0 ? { borderTopWidth: t.border.hair, borderTopColor: t.color.ruleFaint } : undefined}>
              <Pressable
                testID={`help-topic-${n}`}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setOpen(expanded ? null : n)}
                style={{ minHeight: t.target.min, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm }}
              >
                <View
                  aria-hidden
                  style={{
                    minWidth: 28,
                    minHeight: 28,
                    borderRadius: t.radius.sm,
                    backgroundColor: t.color.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: t.space.xs,
                  }}
                >
                  <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodySm, fontWeight: t.font.weight.bold, color: t.color.ink }}>{n}</Text>
                </View>
                <Text style={{ flex: 1, fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold, color: t.color.ink }}>
                  {title}
                </Text>
                <View aria-hidden style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}>
                  <ChevronRight color={t.color.inkSoft} />
                </View>
              </Pressable>
              {expanded ? (
                <View testID={`help-body-${n}`} style={{ paddingLeft: 28 + t.space.sm, paddingBottom: t.space.md, gap: t.space.sm }}>
                  {topic.lines.map((id) => (
                    <AppText key={id}>{msg(id)}</AppText>
                  ))}
                  <HelpPicture n={n} title={title} />
                  <AppText variant="bodySm">{msg('help.picture')}</AppText>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </FarmScreen>
  );
}

/**
 * One picture at an exact size in pixels: as wide as the text column, at most PICTURE_MAX, and as tall as its
 * ratio says. (A percentage width with `aspectRatio` drew a box taller than the picture on the web.) Until the
 * column is measured it has no size: drawn at PICTURE_MAX first, it stuck out past a 320 px screen for a frame.
 */
function HelpPicture({ n, title }: { n: number; title: string }) {
  const t = useTheme();
  const msg = useT();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.min(e.nativeEvent.layout.width, PICTURE_MAX));
  return (
    <View onLayout={onLayout} style={{ width: '100%' }}>
      <Image
        testID={`help-picture-${n}`}
        source={HELP_PICTURES[n - 1]}
        accessibilityLabel={msg('help.pictureA11y', { title })}
        resizeMode="contain"
        style={{
          width,
          height: width / HELP_PICTURE_RATIO,
          borderRadius: t.radius.md,
          borderWidth: t.border.hair,
          borderColor: t.color.ruleStrong,
        }}
      />
    </View>
  );
}
