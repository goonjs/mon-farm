/**
 * BottomSheet — the v1.1.0 mockups' sheet: a raised panel rising from the
 * bottom with large top corners and a grab handle, over the `scrim` at
 * `opacity.scrim` (the story's darker scrim, which keeps the sheet clear in
 * sun). Tapping the scrim closes it; the scrim is named for screen readers.
 *
 * Modal (review S1): a transparent RN Modal moves focus into the panel,
 * hides what is behind from screen readers, and closes on Android back.
 * Gesture drag-to-dismiss is not included (YAGNI until a screen needs it).
 *
 * Escape on the web (review on PR 251): react-native-web's Modal only listens
 * for Escape after an effect marks it active, a moment after the sheet is
 * already on screen, so an Escape pressed right after opening did nothing.
 * The sheet listens itself from a layout effect, which runs before the sheet
 * is painted; only the topmost open sheet closes.
 */

import { useLayoutEffect, useRef } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { ActionButton, type HeaderPrimaryAction } from './action-button';
import { Plus } from './icons';
import { useT } from '../i18n';
import { useTheme } from '../theme';

/** Open sheets, oldest first: Escape closes only the last one. */
const openSheets: symbol[] = [];

function useEscapeToClose(open: boolean, onClose: () => void) {
  const latest = useRef(onClose);
  useLayoutEffect(() => {
    latest.current = onClose;
  });
  useLayoutEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const me = Symbol('sheet');
    openSheets.push(me);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || openSheets[openSheets.length - 1] !== me) return;
      // Capture on window, before react-native-web's own listener on document: one Escape, one close.
      e.stopPropagation();
      latest.current();
    };
    window.addEventListener('keyup', onKey, true);
    return () => {
      window.removeEventListener('keyup', onKey, true);
      openSheets.splice(openSheets.indexOf(me), 1);
    };
  }, [open]);
}

export function BottomSheet({
  open,
  onClose,
  title,
  action,
  children,
  testID = 'sheet',
  closeLabel,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** Save for a form in the sheet: top-right of the title row, clear of the keyboard. */
  action?: HeaderPrimaryAction;
  children: React.ReactNode;
  testID?: string;
  /** Optional ✕ at the top-right of the title row (a 48 target), spoken by this label. Off by default. */
  closeLabel?: string;
  /** Buttons pinned under the scrolling body: a tall body (large text, a warning) never pushes them off the screen. */
  footer?: React.ReactNode;
}) {
  const t = useTheme();
  const msg = useT();
  useEscapeToClose(open, onClose);
  if (!open) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View
        testID={testID}
        role="dialog"
        aria-modal
        accessibilityViewIsModal
        accessibilityLabel={title}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          justifyContent: 'flex-end',
        }}
      >
        <Pressable
          testID={`${testID}-scrim`}
          accessibilityRole="button"
          accessibilityLabel={msg('common.cancel')}
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: t.color.scrim,
            opacity: t.opacity.scrim,
          }}
        />
        <View
          testID={`${testID}-panel`}
          style={{
            maxHeight: '85%',
            backgroundColor: t.color.surfaceRaised,
            borderTopLeftRadius: t.radius.xxl,
            borderTopRightRadius: t.radius.xxl,
            paddingTop: t.space.sm,
            boxShadow: `0px -${t.shadow.floating.y}px ${t.shadow.floating.blur}px ${t.shadow.floating.color}`,
          }}
        >
          <View
            testID={`${testID}-handle`}
            aria-hidden
            style={{
              alignSelf: 'center',
              width: 40,
              height: 4,
              borderRadius: t.radius.pill,
              backgroundColor: t.color.rule,
              marginBottom: t.space.sm,
            }}
          />
          {title ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.space.sm,
                paddingHorizontal: t.layout.screenPaddingX,
                paddingBottom: t.space.sm,
              }}
            >
              <Text
                accessibilityRole="header"
                style={{
                  flex: 1,
                  fontFamily: t.font.family.sans,
                  fontSize: t.font.size.headingMd,
                  fontWeight: t.font.weight.bold,
                  color: t.color.ink,
                }}
              >
                {title}
              </Text>
              {action ? <ActionButton action={action} /> : null}
              {closeLabel ? (
                <Pressable
                  testID={`${testID}-close`}
                  accessibilityRole="button"
                  accessibilityLabel={closeLabel}
                  onPress={onClose}
                  style={{ width: t.target.min, height: t.target.min, marginRight: -t.space.sm, alignItems: 'center', justifyContent: 'center' }}
                >
                  <View style={{ transform: [{ rotate: '45deg' }] }}>
                    <Plus color={t.color.inkSoft} size={20} />
                  </View>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: t.layout.screenPaddingX,
              paddingBottom: t.space.xl,
              gap: t.space.md,
            }}
          >
            {children}
          </ScrollView>
          {footer ? (
            <View testID={`${testID}-footer`} style={{ paddingHorizontal: t.layout.screenPaddingX, paddingTop: t.space.sm, paddingBottom: t.space.lg }}>
              {footer}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
