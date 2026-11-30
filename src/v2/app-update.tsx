/**
 * E01-S31 — the reload badge — and the E01-S19 version line.
 *
 * A web tab keeps running the build it loaded until it is reloaded. This module learns the newest
 * version on the web by reading the `app-version` meta of the site's own `/` (`?version-check`,
 * no-store: one small page from Hosting, no Firestore, no live listener — RL-7), and compares it with
 * this build (`APP_VERSION`). It checks when the app opens, when the tab comes back into view, every
 * 30 minutes while it stays open, and when the net comes back — never while offline (RL-5, RL-6).
 * Each tab checks for itself. A failed or slow check changes nothing and shows nothing.
 *
 * - `AppUpdateRow`: the home row "มีรุ่นใหม่ …", under the cover only (RL-1, RL-2); a tap reloads at once.
 * - `AppVersionCard`: the device page's top card: "v<n>" and, when the web is newer,
 *   " (พร้อมให้อัพเดท v<new>)"; a reload button, shut while offline (RL-4, RL-5).
 * - `JustUpdated`: after a reload that changed the version, "เป็นรุ่น <n> แล้ว" once (RL-3).
 *
 * The app on a phone (APK) has no page to reload: no check, no row, the card shows the line only.
 * Reloading touches neither the local store nor the outbox: they live in IndexedDB, not in the page.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { APP_VERSION, newerVersion, versionFromHtml } from '../core/app-version';
import { useT } from '../i18n';
import { deviceSettings } from '../store/device-settings';
import { useTheme } from '../theme';
import { Button, Card, CardLabel, Check, ChevronRight, DeviceIcon, IconTile, RefreshIcon } from '../ui';

/** Device setting: the version a reload started from, so the reloaded page can say what it became. */
export const RELOAD_FROM_KEY = 'mon-farm:reload-from';
const EVERY_MS = 30 * 60 * 1000;

export interface AppUpdateDeps {
  readonly web: boolean;
  online(): boolean;
  onOnlineChange(cb: (online: boolean) => void): () => void;
  onVisible(cb: () => void): () => void;
  every(ms: number, cb: () => void): () => void;
  /** The newest version on the web, or null when the page names none. Rejects when it cannot be read. */
  fetchLatest(): Promise<string | null>;
  reload(): void;
}

const browserDeps: AppUpdateDeps = {
  web: Platform.OS === 'web',
  online: () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
  onOnlineChange: (cb) => {
    if (typeof window === 'undefined') return () => undefined;
    const on = () => cb(true);
    const off = () => cb(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  },
  onVisible: (cb) => {
    if (typeof document === 'undefined') return () => undefined;
    const listener = () => document.visibilityState === 'visible' && cb();
    document.addEventListener('visibilitychange', listener);
    return () => document.removeEventListener('visibilitychange', listener);
  },
  every: (ms, cb) => {
    const id = setInterval(cb, ms);
    return () => clearInterval(id);
  },
  fetchLatest: async () => {
    const res = await fetch('/?version-check', { cache: 'no-store' });
    if (!res.ok) throw new Error(`version check: ${res.status}`);
    return versionFromHtml(await res.text());
  },
  reload: () => {
    if (typeof window !== 'undefined') window.location.reload();
  },
};

let deps: AppUpdateDeps = browserDeps;

interface State {
  /** The newest version the last successful check read (kept while offline: mockup G). */
  readonly latest: string | null;
  readonly online: boolean;
}

let state: State = { latest: null, online: true };
let started = false;
let stops: (() => void)[] = [];
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

async function check() {
  if (!deps.web || !deps.online()) return;
  try {
    const latest = await deps.fetchLatest();
    set({ latest });
  } catch {
    // RL-5: a failed check blocks nothing and says nothing; the last result stands.
  }
}

function start() {
  if (started || !deps.web) return;
  started = true;
  set({ online: deps.online() });
  stops = [
    deps.onOnlineChange((online) => {
      set({ online });
      if (online) void check();
    }),
    deps.onVisible(() => void check()),
    deps.every(EVERY_MS, () => void check()),
  ];
  void check();
}

/** Tests: replace the browser parts. */
export function setAppUpdateDeps(next: Partial<AppUpdateDeps>): void {
  deps = { ...deps, ...next };
}

/** Tests: forget everything and stop listening. */
export function resetAppUpdate(): void {
  for (const s of stops) s();
  stops = [];
  started = false;
  state = { latest: null, online: true };
  deps = browserDeps;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Reload the page, remembering the version it starts from (RL-3). */
function reloadPage() {
  deviceSettings.set(RELOAD_FROM_KEY, APP_VERSION);
  deps.reload();
}

export function useAppUpdate(): { newer: string | null; online: boolean; web: boolean; reload: () => void } {
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(start, []);
  return { newer: deps.web ? newerVersion(APP_VERSION, s.latest) : null, online: s.online, web: deps.web, reload: reloadPage };
}

/** The home row under the cover (RL-1, mockup A): the whole row reloads, with › at the end. */
export function AppUpdateRow() {
  const t = useTheme();
  const msg = useT();
  const { newer, online, reload } = useAppUpdate();
  if (!newer || !online) return null;
  const soft = { fontFamily: t.font.family.sans, fontSize: t.font.size.bodySm, color: t.color.inkSoft };
  return (
    // Mockup A `.upd`: a 2 px action border and the new version in the action colour.
    <Card style={{ paddingHorizontal: t.space.md, paddingVertical: t.space.xs, borderWidth: 2, borderColor: t.color.action }}>
      <Pressable
        testID="home-update"
        accessibilityRole="button"
        onPress={reload}
        style={{ minHeight: t.target.min, paddingVertical: t.space.sm, flexDirection: 'row', alignItems: 'center', gap: t.space.md }}
      >
        <IconTile tone="action" icon={(c) => <RefreshIcon color={c} size={20} />} />
        <View style={{ flex: 1, minWidth: 0, gap: t.space.xxs }}>
          <Text style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyLg, fontWeight: t.font.weight.semibold, color: t.color.action }}>
            {msg('appUpdate.newer', { v: newer })}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.xs }}>
            <DeviceIcon color={t.color.inkSoft} size={14} />
            <Text style={{ ...soft, flex: 1 }}>{msg('appUpdate.tapToReload', { v: APP_VERSION })}</Text>
          </View>
        </View>
        <ChevronRight color={t.color.inkFaint} />
      </Pressable>
    </Card>
  );
}

/** The device page's top card (RL-4, RL-5; the E01-S19 version line): mockup C, D, E, G. */
export function AppVersionCard() {
  const t = useTheme();
  const msg = useT();
  const { newer, online, web, reload } = useAppUpdate();
  return (
    <Card testID="device-version">
      <CardLabel>{msg('appUpdate.card')}</CardLabel>
      <View style={{ gap: t.space.sm }}>
        <Text testID="device-version-line" style={{ fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, color: t.color.ink }}>
          <Text style={{ fontWeight: t.font.weight.bold }}>{msg('appUpdate.line', { v: APP_VERSION })}</Text>
          {newer ? (
            <>
              {msg('appUpdate.readyOpen')}
              <Text style={{ fontWeight: t.font.weight.bold }}>{msg('appUpdate.line', { v: newer })}</Text>
              {')'}
            </>
          ) : null}
        </Text>
        {web ? (
          <Button
            testID="device-reload"
            variant={newer && online ? 'primary' : 'ghost'}
            disabled={!online}
            onPress={online ? reload : undefined}
            icon={online ? (c) => <RefreshIcon color={c} size={18} /> : undefined}
          >
            {online ? msg('appUpdate.reload') : msg('appUpdate.offline')}
          </Button>
        ) : null}
      </View>
    </Card>
  );
}

/** "เป็นรุ่น <n> แล้ว", once, after a reload that changed the version (RL-3, mockup F). */
export function JustUpdated() {
  const t = useTheme();
  const msg = useT();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const from = deviceSettings.get(RELOAD_FROM_KEY);
    if (!from) return;
    deviceSettings.set(RELOAD_FROM_KEY, '');
    if (from === APP_VERSION) return;
    let live = true;
    // Read after mount (the static page knows nothing of this device), shown on the next tick.
    void Promise.resolve().then(() => live && setShow(true));
    const id = setTimeout(() => live && setShow(false), 6000);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, []);
  if (!show) return null;
  return (
    <View
      testID="just-updated"
      accessibilityRole="alert"
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: t.layout.screenPaddingX,
        right: t.layout.screenPaddingX,
        bottom: t.space.xl * 2,
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.space.sm,
        paddingHorizontal: t.space.md,
        paddingVertical: t.space.sm,
        borderRadius: t.radius.md,
        backgroundColor: t.color.action,
      }}
    >
      <Check color={t.color.inkInverse} size={14} />
      <Text style={{ flex: 1, fontFamily: t.font.family.sans, fontSize: t.font.size.bodyMd, fontWeight: t.font.weight.semibold, color: t.color.inkInverse }}>
        {msg('appUpdate.done', { v: APP_VERSION })}
      </Text>
    </View>
  );
}
