import { Stack } from 'expo-router';
import { View } from 'react-native';

import { I18nProvider } from '../i18n';
import { SpeechProvider } from '../speech';
import { ThemeProvider } from '../theme';
import { FaviconOnStart } from '../ui/favicon/FaviconCard';
import { AccountGate } from '../v2/account/account-gate';
import { JustUpdated } from '../v2/app-update';
import { KeepHelpOffline } from '../v2/help-offline';
import { PreviewBanner } from '../v2/preview-banner';
import { StorageWarning } from '../v2/storage-warning';

/**
 * Root layout. Theme, language, and speech — device preferences, not sale
 * data, so they sit above every route. Before any route renders, the account
 * gate (E02) asks for a Google sign-in and a farm group; only then does the app
 * open on the splash at `/`, which hands over to the v2 home (`/v2`). The
 * storage warning (E01-S03) sits above whatever screen is showing, the gate
 * included, except the gate's "cannot read the device" screen.
 */
export default function RootLayout() {
  return (
    // Light is the default and the field mode — see docs/ux/design-system.md §3.
    // Thai is the default for the same kind of reason: this is an app for a
    // Thai farm, and the device's locale is not evidence about who is holding
    // it (see src/i18n/index.tsx). Speech defaults on — FR-11 is half the
    // cross-check the product exists for.
    <ThemeProvider initial="light">
      <I18nProvider initial="th">
        <SpeechProvider initial>
          <View style={{ flex: 1 }}>
            <FaviconOnStart />
            {/* E01-S29 TU-1: the วิธีใช้ pictures kept for offline on the web, before anyone opens the page. */}
            <KeepHelpOffline />
            {/* E01-S07 REL-3: "preview version" on the test sites, above every page (the gate's too); never on the real site or native. */}
            <PreviewBanner />
            {/* Inside the gate: it is held back over "cannot read the device" (lead review, 2026-11-08). */}
            <AccountGate banner={<StorageWarning />}>
              <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
            </AccountGate>
            {/* E01-S31 RL-3: after a reload onto a new version, say so once, over whatever screen opened. */}
            <JustUpdated />
          </View>
        </SpeechProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
