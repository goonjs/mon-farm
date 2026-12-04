/**
 * E02 SO-1 · ส่งข้อมูลไม่ได้ — เข้าสู่ระบบอีกครั้ง (mockup e02-so-signed-out-banner
 * A, F). Shown under the home's header only when the sync engine's last run was
 * refused as `unauthenticated` — the Google sign-in is gone. No internet is not
 * this case (the header's "รอส่ง n" says that, B), nor is "denied". The whole
 * red row is the tap target (no round word button): it starts the Google
 * sign-in at once (SO-2), then asks sync to send now. Recording goes on as
 * usual meanwhile (SO-4); the row sits in the page flow and covers nothing.
 */

import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useT } from '../i18n';
import { engineStatus, nudgeSync, onSyncChanged } from '../sync/changed';
import { useTheme } from '../theme';
import { ChevronRight, PersonIcon } from '../ui';
import { useSignInAgain } from './account/sign-in-again';

export function SignedOutBanner() {
  const t = useTheme();
  const msg = useT();
  const signIn = useSignInAgain();
  const [out, setOut] = useState(() => engineStatus()?.signedOut === true);
  useEffect(() => onSyncChanged(() => setOut(engineStatus()?.signedOut === true)), []);
  if (!out) return null;

  const tap = () => {
    if (!signIn) return;
    signIn()
      .then(() => nudgeSync())
      .catch((err) => console.warn('Signing in again did not complete.', err));
  };
  return (
    <Pressable
      testID="signed-out-banner"
      accessibilityRole="button"
      onPress={tap}
      style={{
        minHeight: t.target.min,
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.space.md,
        padding: t.space.md,
        borderRadius: t.radius.lg,
        backgroundColor: t.color.rejectSunk,
        borderWidth: t.border.hair,
        borderColor: t.color.reject,
      }}
    >
      <View aria-hidden style={{ width: 36, height: 36, borderRadius: t.radius.md, backgroundColor: t.color.reject, alignItems: 'center', justifyContent: 'center' }}>
        <PersonIcon color={t.color.inkInverse} size={18} />
      </View>
      <View style={{ flex: 1, gap: t.space.xxs }}>
        <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.bold, color: t.color.reject }}>{msg('so.title')}</Text>
        <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodySm, color: t.color.ink }}>{msg('so.tap')}</Text>
      </View>
      <ChevronRight color={t.color.reject} />
    </Pressable>
  );
}
