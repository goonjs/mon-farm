/**
 * E01-S31 (reload badge) and the E01-S19 version line, on the device: what the home row, the device
 * page's "รุ่นแอป" card and the one-off "เป็นรุ่น … แล้ว" message show for each state. The web parts
 * (fetching the page, reloading) are injected; Playwright covers them on the real build.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { APP_VERSION } from '../core/app-version';
import { deviceSettings } from '../store/device-settings';
import { wrap } from '../test/render';
import { AppUpdateRow, AppVersionCard, JustUpdated, RELOAD_FROM_KEY, resetAppUpdate, setAppUpdateDeps } from '../v2/app-update';

// The ui barrel pulls in expo-router's Link; nothing here navigates.
jest.mock('expo-router', () => ({ Link: ({ children }: { children: unknown }) => children, useRouter: () => ({ push: jest.fn() }), router: { push: jest.fn() } }));
jest.mock('../store/device-settings', () => {
  const kept = new Map<string, string>();
  return {
    deviceSettings: {
      get: (k: string) => kept.get(k) ?? null,
      set: (k: string, v: string) => void kept.set(k, v),
      readDuringRender: true,
      __kept: kept,
    },
  };
});
const kept = (deviceSettings as unknown as { __kept: Map<string, string> }).__kept;

/** One step above this build: what a newer deploy would carry. */
const [maj, min, patch] = APP_VERSION.split('.').map(Number);
const NEXT = `${maj}.${min}.${patch + 1}`;

type Fake = {
  online: boolean;
  latest: string | null | Error;
  fetches: number;
  reloads: number;
  onlineCb: ((on: boolean) => void) | null;
  visibleCb: (() => void) | null;
  everyMs: number | null;
  everyCb: (() => void) | null;
};

function fake(init: Partial<Fake> = {}): Fake {
  const f: Fake = { online: true, latest: APP_VERSION, fetches: 0, reloads: 0, onlineCb: null, visibleCb: null, everyMs: null, everyCb: null, ...init };
  setAppUpdateDeps({
    web: true,
    online: () => f.online,
    onOnlineChange: (cb) => {
      f.onlineCb = cb;
      return () => undefined;
    },
    onVisible: (cb) => {
      f.visibleCb = cb;
      return () => undefined;
    },
    every: (ms, cb) => {
      f.everyMs = ms;
      f.everyCb = cb;
      return () => undefined;
    },
    fetchLatest: async () => {
      f.fetches++;
      if (f.latest instanceof Error) throw f.latest;
      return f.latest;
    },
    reload: () => void f.reloads++,
  });
  return f;
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

beforeEach(() => {
  kept.clear();
  resetAppUpdate();
});

describe('home row (RL-1, RL-2, RL-3)', () => {
  it('no row while this page is the newest', async () => {
    fake();
    wrap(<AppUpdateRow />);
    await flush();
    expect(screen.queryByTestId('home-update')).toBeNull();
  });

  it('a newer version on the web: one row, the whole row taps to reload, no confirm', async () => {
    const f = fake({ latest: NEXT });
    wrap(<AppUpdateRow />);
    await flush();
    const row = screen.getByTestId('home-update');
    expect(row).toHaveTextContent(`มีรุ่นใหม่ ${NEXT}`, { exact: false });
    expect(row).toHaveTextContent(`แตะเพื่อโหลดหน้าใหม่ · ตอนนี้ ${APP_VERSION}`, { exact: false });
    fireEvent.press(row);
    expect(f.reloads).toBe(1);
    // Remembered so the reloaded page can say which version it now is (mockup F).
    expect(kept.get(RELOAD_FROM_KEY)).toBe(APP_VERSION);
  });

  it('offline: no check and no row (RL-5)', async () => {
    const f = fake({ online: false, latest: NEXT });
    wrap(<AppUpdateRow />);
    await flush();
    expect(f.fetches).toBe(0);
    expect(screen.queryByTestId('home-update')).toBeNull();
  });

  it('a failed check shows nothing and blocks nothing (RL-5)', async () => {
    fake({ latest: new Error('offline') });
    wrap(<AppUpdateRow />);
    await flush();
    expect(screen.queryByTestId('home-update')).toBeNull();
    expect(screen.toJSON()).toBeNull();
  });

  it('the app on a phone (not the web) never checks and shows no row', async () => {
    const f = fake({ latest: NEXT });
    setAppUpdateDeps({ web: false });
    wrap(<AppUpdateRow />);
    await flush();
    expect(f.fetches).toBe(0);
    expect(screen.queryByTestId('home-update')).toBeNull();
  });
});

describe('when it checks (RL-6)', () => {
  it('on open, on coming back to the tab, every 30 minutes, and when the net comes back', async () => {
    const f = fake({ online: false });
    wrap(<AppUpdateRow />);
    await flush();
    expect(f.fetches).toBe(0);
    expect(f.everyMs).toBe(30 * 60 * 1000);
    f.online = true;
    await act(async () => f.onlineCb?.(true));
    await flush();
    expect(f.fetches).toBe(1);
    await act(async () => f.visibleCb?.());
    await flush();
    expect(f.fetches).toBe(2);
    f.latest = NEXT;
    await act(async () => f.everyCb?.());
    await flush();
    expect(f.fetches).toBe(3);
    expect(screen.getByTestId('home-update')).toBeTruthy();
  });
});

describe('device page "รุ่นแอป" card (RL-4, RL-5; E01-S19 version line)', () => {
  it('newest: "v<n>" and a reload button that works', async () => {
    const f = fake();
    wrap(<AppVersionCard />);
    await flush();
    expect(screen.getByTestId('device-version-line')).toHaveTextContent(new RegExp(`^v${APP_VERSION.replace(/\./g, '\\.')}$`));
    expect(screen.getByTestId('device-reload')).toHaveTextContent('โหลดหน้าใหม่');
    fireEvent.press(screen.getByTestId('device-reload'));
    expect(f.reloads).toBe(1);
  });

  it('a newer version: "v<n> (พร้อมให้อัพเดท v<new>)"', async () => {
    fake({ latest: NEXT });
    wrap(<AppVersionCard />);
    await flush();
    expect(screen.getByTestId('device-version-line')).toHaveTextContent(`v${APP_VERSION} (พร้อมให้อัพเดท v${NEXT})`);
  });

  it('offline, never checked: "v<n>" only, nothing else; the button is shut and says why', async () => {
    const f = fake({ online: false });
    wrap(<AppVersionCard />);
    await flush();
    expect(screen.getByTestId('device-version-line')).toHaveTextContent(new RegExp(`^v${APP_VERSION.replace(/\./g, '\\.')}$`));
    const button = screen.getByTestId('device-reload');
    expect(button).toHaveTextContent('ต่อเน็ตก่อนจึงโหลดใหม่ได้');
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(button);
    expect(f.reloads).toBe(0);
  });

  it('offline after a check found a newer one: the line keeps it (mockup G)', async () => {
    const f = fake({ latest: NEXT });
    wrap(<AppVersionCard />);
    await flush();
    f.online = false;
    await act(async () => f.onlineCb?.(false));
    await flush();
    expect(screen.getByTestId('device-version-line')).toHaveTextContent(`v${APP_VERSION} (พร้อมให้อัพเดท v${NEXT})`);
    expect(screen.getByTestId('device-reload')).toHaveTextContent('ต่อเน็ตก่อนจึงโหลดใหม่ได้');
  });

  it('on a phone (not the web): the version line only, no reload button', async () => {
    fake();
    setAppUpdateDeps({ web: false });
    wrap(<AppVersionCard />);
    await flush();
    expect(screen.getByTestId('device-version-line')).toHaveTextContent(`v${APP_VERSION}`);
    expect(screen.queryByTestId('device-reload')).toBeNull();
  });
});

describe('after the reload (RL-3, mockup F)', () => {
  it('"เป็นรุ่น <n> แล้ว" once, when the page came back on another version', async () => {
    fake();
    kept.set(RELOAD_FROM_KEY, '0.0.1');
    wrap(<JustUpdated />);
    await flush();
    expect(screen.getByTestId('just-updated')).toHaveTextContent(`เป็นรุ่น ${APP_VERSION} แล้ว`);
    expect(kept.get(RELOAD_FROM_KEY) ?? '').toBe('');
    screen.unmount();
    wrap(<JustUpdated />);
    await flush();
    expect(screen.queryByTestId('just-updated')).toBeNull();
  });

  it('nothing when the reload came back on the same version', async () => {
    fake();
    kept.set(RELOAD_FROM_KEY, APP_VERSION);
    wrap(<JustUpdated />);
    await flush();
    expect(screen.queryByTestId('just-updated')).toBeNull();
    expect(kept.get(RELOAD_FROM_KEY) ?? '').toBe('');
  });
});
