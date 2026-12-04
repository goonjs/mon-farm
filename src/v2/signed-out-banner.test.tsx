import { act, fireEvent, screen } from '@testing-library/react-native';

import { SignedOutBanner } from './signed-out-banner';
import { setEngineStatus, setSyncNudge } from '../sync/changed';
import { wrap } from '../test/render';
import { SignInAgainProvider } from './account/sign-in-again';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: unknown }) => children }));

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

/** E02 SO-1, SO-2 (mockup e02-so-signed-out-banner A, B, D). */
describe('SignedOutBanner', () => {
  afterEach(() => {
    act(() => setEngineStatus(null));
    setSyncNudge(null);
  });

  it('shows nothing while sync is fine, or only offline (B: "รอส่ง n", no banner)', () => {
    wrap(<SignedOutBanner />);
    expect(screen.queryByTestId('signed-out-banner')).toBeNull();
    act(() => setEngineStatus({ state: 'pending', pending: 5 }));
    expect(screen.queryByTestId('signed-out-banner')).toBeNull();
  });

  it('the sign-in is gone: the red row with both lines (A)', () => {
    wrap(<SignedOutBanner />);
    act(() => setEngineStatus({ state: 'pending', pending: 5, signedOut: true }));
    expect(screen.getByTestId('signed-out-banner')).toHaveTextContent(/ส่งข้อมูลไม่ได้ — เข้าสู่ระบบอีกครั้ง/);
    expect(screen.getByTestId('signed-out-banner')).toHaveTextContent(/แตะเพื่อเข้าสู่ระบบ Google/);
  });

  it('a tap starts the Google sign-in at once, then asks sync to send now (SO-2)', async () => {
    const signIn = jest.fn().mockResolvedValue(undefined);
    const nudge = jest.fn();
    setSyncNudge(nudge);
    wrap(
      <SignInAgainProvider value={signIn}>
        <SignedOutBanner />
      </SignInAgainProvider>,
    );
    act(() => setEngineStatus({ state: 'pending', pending: 5, signedOut: true }));
    await act(async () => fireEvent.press(screen.getByTestId('signed-out-banner')));
    await flush();
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(nudge).toHaveBeenCalledTimes(1);
  });

  it('goes once a run succeeds (D)', () => {
    wrap(<SignedOutBanner />);
    act(() => setEngineStatus({ state: 'pending', pending: 5, signedOut: true }));
    act(() => setEngineStatus({ state: 'synced', pending: 0 }));
    expect(screen.queryByTestId('signed-out-banner')).toBeNull();
  });
});
