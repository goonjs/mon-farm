/**
 * "ดูวิธีใช้ไหม" — the one-time question on the home (E01-S29 TU-2, TU-8, TU-12; mockup flow-tutorial.html
 * screen 1): under the three main buttons, only after the first farm group was entered on this device
 * (`markJoinedOnDevice` in the account gate). ดู opens "วิธีใช้"; ไม่ดู closes it. Either way this device is not
 * asked again (kept in "เครื่องนี้", never synced). The home is the only place it shows: never in the gate,
 * never in a sale. The label sits on its own line above two equal rectangle buttons (phone-form-ux rules 11, 13).
 */
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useT } from '../i18n';
import { deviceSettings } from '../store/device-settings';
import { answerHelpAsk, shouldAskHelp } from '../store/help-ask';
import { useTheme } from '../theme';
import { AppText, Button, cardStyle } from '../ui';

export const HELP_HREF = '/v2/help' as Href;

export function HelpAsk() {
  const t = useTheme();
  const msg = useT();
  const router = useRouter();
  // Web is static-rendered: read "เครื่องนี้" after mount (E01-S19 DS-4); native reads it at once.
  const [ask, setAsk] = useState(() => deviceSettings.readDuringRender && shouldAskHelp());
  useEffect(() => {
    if (deviceSettings.readDuringRender) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) setAsk(shouldAskHelp());
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!ask) return null;

  const answer = (a: 'view' | 'skip') => {
    answerHelpAsk(a);
    setAsk(false);
    if (a === 'view') router.push(HELP_HREF);
  };

  return (
    <View testID="help-ask" style={{ ...cardStyle(t), borderWidth: t.border.thick, borderColor: t.color.action, padding: t.space.md, gap: t.space.xs }}>
      <AppText variant="heading" accessibilityRole="header">
        {msg('help.ask.title')}
      </AppText>
      <AppText variant="bodySm">{msg('help.ask.sub')}</AppText>
      <View style={{ flexDirection: 'row', gap: t.space.sm, marginTop: t.space.xs }}>
        <View style={{ flex: 1 }}>
          <Button testID="help-ask-skip" shape="rect" onPress={() => answer('skip')}>
            {msg('help.ask.skip')}
          </Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button testID="help-ask-view" variant="primary" shape="rect" onPress={() => answer('view')}>
            {msg('help.ask.view')}
          </Button>
        </View>
      </View>
    </View>
  );
}
