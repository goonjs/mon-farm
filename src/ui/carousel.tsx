/**
 * Carousel (E05-S13, owner 2026-12-22): pages swiped left and right, with a
 * mark under each page's name. The names are tap targets too — a mouse cannot
 * swipe on the web, and not everyone knows to try. Every page stays mounted;
 * the height follows the page on screen, so a short page leaves no blank tail.
 * Meant for a place that already scrolls down (a sheet, a screen). Tokens only.
 */
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { useTheme } from '../theme';

export interface CarouselPage {
  readonly key: string;
  readonly title: string;
  readonly content: ReactNode;
}

export function Carousel({ pages, testID = 'carousel' }: { pages: readonly CarouselPage[]; testID?: string }) {
  const t = useTheme();
  const pager = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const height = heights[pages[index]?.key ?? ''];
  const go = (i: number) => {
    setIndex(i);
    pager.current?.scrollTo({ x: i * width, animated: true });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index && i >= 0 && i < pages.length) setIndex(i);
  };

  return (
    <View testID={testID} style={{ gap: t.space.sm }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: t.space.sm }}>
        {pages.map((p, i) => {
          const on = i === index;
          return (
            <Pressable
              key={p.key}
              testID={`${testID}-tab-${p.key}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              onPress={() => go(i)}
              style={{ flex: 1, minHeight: t.target.min, alignItems: 'center', justifyContent: 'center', gap: t.space.xs }}
            >
              <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, textAlign: 'center', fontWeight: on ? t.font.weight.bold : t.font.weight.regular, color: on ? t.color.ink : t.color.inkSoft }}>
                {p.title}
              </Text>
              <View aria-hidden style={{ width: on ? t.space.xl : t.space.sm, height: t.space.sm, borderRadius: t.radius.pill, backgroundColor: on ? t.color.action : t.color.rule }} />
            </Pressable>
          );
        })}
      </View>
      <ScrollView
        ref={pager}
        testID={`${testID}-pager`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={height ? { height } : undefined}
        contentContainerStyle={{ alignItems: 'flex-start' }}
      >
        {pages.map((p) => (
          <View
            key={p.key}
            onLayout={(e) => {
              const h = e.nativeEvent.layout.height;
              setHeights((old) => (old[p.key] === h ? old : { ...old, [p.key]: h }));
            }}
            style={{ width: width || undefined, gap: t.space.md }}
          >
            {p.content}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
