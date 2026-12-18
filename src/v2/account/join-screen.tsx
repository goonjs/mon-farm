/**
 * E02-S03 INV-3 / INV-4 / INV-9 · เข้าร่วมกลุ่มฟาร์ม (mockup e02-spec I4, I5): the person types the six-digit code a
 * member gave them, on the app's own pad. The account that is signed in is said first (owner 2026-12-16: "ล็อกอินเข้ากลุ่ม
 * ด้วย name@gmail.com"), because the code binds to whichever account sends it. Every refusal is a Thai reason; the code
 * stays so it can be fixed. The call itself is the caller's: `onSubmit` returns why it failed, or null.
 */

import { useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';

import { CODE_LENGTH, isCompleteCode, pasteCode, pressCodeKey } from '../../core/invite-code';
import type { EntryKey } from '../../core/number-entry';
import { useT, type MessageId } from '../../i18n';
import type { InviteFailure } from '../../sync/invite-failure';
import { useTheme } from '../../theme';
import { AppText, CTA, FieldError, NumberPad, ScreenHeader, TextLink } from '../../ui';

const PROBLEM: Record<InviteFailure, MessageId> = {
  'not-found': 'acct.join.err.notFound',
  expired: 'acct.join.err.expired',
  used: 'acct.join.err.used',
  'already-member': 'acct.join.err.alreadyMember',
  'too-many-attempts': 'acct.join.err.tooMany',
  offline: 'acct.join.err.offline',
  'signed-out': 'acct.join.err.signedOut',
  unknown: 'acct.join.err.unknown',
};

export function JoinScreen({
  email,
  onSubmit,
  onBack,
}: {
  email: string | null;
  /** Resolves with why the join failed, or null when it worked. */
  onSubmit: (code: string) => Promise<InviteFailure | null>;
  onBack: () => void;
}) {
  const t = useTheme();
  const msg = useT();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<InviteFailure | null>(null);
  // Set at once: two taps in one frame must send one call.
  const inFlight = useRef(false);

  const change = (next: string) => {
    setCode(next);
    setProblem(null);
  };
  const onKey = (k: EntryKey) => change(pressCodeKey(code, k));

  const submit = async () => {
    if (inFlight.current || !isCompleteCode(code)) return;
    inFlight.current = true;
    setBusy(true);
    setProblem(null);
    const failure = await onSubmit(code);
    // On success the gate moves on; only a failure comes back here.
    inFlight.current = false;
    setBusy(false);
    if (failure) setProblem(failure);
  };

  const canPaste = Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;
  const paste = async () => {
    try {
      change(pasteCode(await navigator.clipboard.readText()));
    } catch {
      // Refused or empty clipboard: the pad still works.
    }
  };

  return (
    <View testID="join" style={{ flex: 1, backgroundColor: t.color.surface }}>
      <ScreenHeader title={msg('acct.join.title')} back={{ label: msg('v2.back'), onPress: onBack, testID: 'join-back' }} />
      <ScrollView contentContainerStyle={{ padding: t.layout.screenPaddingX, gap: t.space.md }} keyboardShouldPersistTaps="handled">
        {email ? (
          <AppText testID="join-account" variant="bodySm" style={{ color: t.color.inkSoft }}>
            {msg('acct.join.account', { email })}
          </AppText>
        ) : null}
        <AppText variant="label" style={{ color: t.color.ink }}>
          {msg('acct.join.label')}
        </AppText>
        <View style={{ flexDirection: 'row', gap: t.space.xs }} accessibilityLabel={msg('acct.join.label')}>
          {Array.from({ length: CODE_LENGTH }, (_, i) => (
            <View
              key={i}
              testID={`join-cell-${i}`}
              style={{
                flex: 1,
                height: 54,
                borderRadius: t.radius.md,
                borderWidth: i === code.length ? t.border.thick : t.border.hair,
                borderColor: i === code.length ? t.color.action : t.color.ruleStrong,
                backgroundColor: t.color.surfaceRaised,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="title" style={{ color: t.color.ink, fontVariant: ['tabular-nums'] }}>
                {code[i] ?? ''}
              </AppText>
            </View>
          ))}
        </View>
        {problem ? <FieldError testID="join-problem">{msg(PROBLEM[problem])}</FieldError> : null}
        <AppText variant="bodySm" style={{ color: t.color.inkSoft }}>
          {msg('acct.join.hint')}
        </AppText>
        {canPaste ? (
          <TextLink testID="join-paste" onPress={() => void paste()}>
            {msg('acct.join.paste')}
          </TextLink>
        ) : null}
        <NumberPad variant="int" testID="join-pad" onKey={onKey} onDone={() => void submit()} doneDisabled={!isCompleteCode(code) || busy} />
      </ScrollView>
      <View style={{ padding: t.layout.screenPaddingX }}>
        <CTA testID="join-go" onPress={() => void submit()} disabled={!isCompleteCode(code) || busy}>
          {busy ? msg('acct.join.going') : isCompleteCode(code) ? msg('acct.join.go') : msg('acct.join.needAll')}
        </CTA>
      </View>
    </View>
  );
}
