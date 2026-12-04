/**
 * E01-S07 REL-3: a thin yellow strip, "preview version", at the top of every
 * page of the test sites — dev, preview, and every Firebase preview channel —
 * so nobody mistakes them for the app the farm uses. The real site and the
 * phone app never show it.
 *
 * Decided at runtime from the address the page was opened at: one build
 * serves every site, so nothing in the build, env or deploy changes. Anything
 * not recognised as a test site (the real site, localhost, a custom domain)
 * shows no strip. It sits in the page flow above everything else, so it
 * pushes content down and covers nothing (mockup e01-s07-release-banner A–D).
 */

import { Platform, View } from 'react-native';

import { useT } from '../i18n';
import { useTheme } from '../theme';
import { AppText, FlagIcon } from '../ui';

/** Firebase Hosting sites that are test sites. The real site is `mon-farm-prod`. */
const TEST_SITES = new Set(['mon-farm-dev', 'mon-farm-preview']);

/**
 * True for a test site's address: `<site>.web.app` / `<site>.firebaseapp.com`
 * for a test site, or any preview channel `<site>--<channel>.web.app` (a
 * channel is never the real site, whichever site it hangs off).
 */
export function isPreviewHost(hostname: string): boolean {
  const m = /^([a-z0-9-]+)\.(?:web\.app|firebaseapp\.com)$/.exec(hostname.toLowerCase());
  if (!m) return false;
  const site = m[1];
  return site.includes('--') || TEST_SITES.has(site);
}

function currentHostname(): string {
  return typeof window !== 'undefined' && window.location ? window.location.hostname : '';
}

export function PreviewBanner({ hostname }: { hostname?: string } = {}) {
  const t = useTheme();
  const msg = useT();
  if (Platform.OS !== 'web') return null;
  if (!isPreviewHost(hostname ?? currentHostname())) return null;
  // brandYellow stays light in both themes, so the text keeps a dark ink on it.
  const ink = t.scheme === 'dark' ? t.color.inkInverse : t.color.ink;
  return (
    <View
      testID="preview-banner"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        minHeight: 28,
        paddingVertical: 3,
        paddingHorizontal: 12,
        backgroundColor: t.color.brandYellow,
      }}
    >
      <FlagIcon color={ink} size={16} />
      <AppText variant="label" style={{ color: ink, fontWeight: t.font.weight.bold, textAlign: 'center', flexShrink: 1 }}>
        {msg('release.previewBanner')}
      </AppText>
    </View>
  );
}
