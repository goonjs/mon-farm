import { act, fireEvent, screen } from '@testing-library/react-native';

import { JoinScreen } from './join-screen';
import type { InviteFailure } from '../../sync/invite-failure';
import { wrap } from '../../test/render';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: unknown }) => children }));

/**
 * E02-S03 INV-3 / INV-4 / INV-9 (mockup e02-spec I4, I5; owner 2026-12-16 for the account line): six digits on the
 * app's own pad, the account that is signed in said before the code, a Thai reason for every refusal.
 */
const flush = () => act(async () => void (await Promise.resolve()));
const key = (k: string) => act(() => fireEvent.press(screen.getByTestId(`join-pad-key-${k}`)));
const type = async (digits: string) => {
  for (const d of digits) await key(d);
};

function mount(over: Partial<{ email: string | null; onSubmit: (c: string) => Promise<InviteFailure | null>; onBack: () => void }> = {}) {
  const onSubmit = over.onSubmit ?? jest.fn(async () => null);
  const onBack = over.onBack ?? jest.fn();
  wrap(<JoinScreen email={over.email === undefined ? 'somchai@gmail.com' : over.email} onSubmit={onSubmit} onBack={onBack} />);
  return { onSubmit, onBack };
}

describe('JoinScreen', () => {
  it('says which account is signed in, before the code (owner 2026-12-16)', () => {
    mount();
    expect(screen.getByTestId('join-account')).toHaveTextContent('ล็อกอินเข้ากลุ่มด้วย somchai@gmail.com');
  });

  it('with no known account there is no such line', () => {
    mount({ email: null });
    expect(screen.queryByTestId('join-account')).toBeNull();
  });

  it('the button is shut and says why until six digits are in; digits fill the boxes; ⌫ takes one off', async () => {
    mount();
    expect(screen.getByTestId('join-go')).toHaveTextContent('ใส่รหัสให้ครบ 6 ตัว');
    expect(screen.getByTestId('join-go').props.accessibilityState).toMatchObject({ disabled: true });
    await type('482');
    expect(screen.getByTestId('join-cell-0')).toHaveTextContent('4');
    expect(screen.getByTestId('join-cell-2')).toHaveTextContent('2');
    expect(screen.getByTestId('join-cell-3')).toHaveTextContent('');
    await key('back');
    expect(screen.getByTestId('join-cell-2')).toHaveTextContent('');
    await type('29157');
    expect(screen.getByTestId('join-cell-5')).toHaveTextContent('5');
    expect(screen.getByTestId('join-go')).toHaveTextContent('เข้าร่วมกลุ่ม');
    expect(screen.getByTestId('join-go').props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('sends the six digits once, even when pressed twice at once', async () => {
    let finish: (v: InviteFailure | null) => void = () => undefined;
    const onSubmit = jest.fn(() => new Promise<InviteFailure | null>((r) => (finish = r)));
    mount({ onSubmit });
    await type('482915');
    act(() => fireEvent.press(screen.getByTestId('join-go')));
    act(() => fireEvent.press(screen.getByTestId('join-go')));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('482915');
    expect(screen.getByTestId('join-go')).toHaveTextContent('กำลังเข้าร่วม…');
    await act(async () => finish(null));
  });

  const THAI: [InviteFailure, RegExp][] = [
    ['not-found', /ไม่พบรหัสนี้/],
    ['expired', /หมดอายุ/],
    ['used', /ถูกใช้ไปแล้ว/],
    ['already-member', /อยู่ในกลุ่มนี้แล้ว/],
    ['too-many-attempts', /ลองผิดหลายครั้ง/],
    ['offline', /ต้องต่อเน็ต/],
    ['signed-out', /ล็อกอิน/],
    ['unknown', /ไม่สำเร็จ/],
  ];
  it.each(THAI)('%s → a Thai reason, the code stays so it can be fixed', async (reason, text) => {
    mount({ onSubmit: jest.fn(async () => reason) });
    await type('482915');
    act(() => fireEvent.press(screen.getByTestId('join-go')));
    await flush();
    expect(screen.getByTestId('join-problem')).toHaveTextContent(text);
    expect(screen.getByTestId('join-cell-5')).toHaveTextContent('5');
  });

  it('typing again clears the reason; there is never a "group full" message', async () => {
    mount({ onSubmit: jest.fn(async () => 'not-found' as const) });
    await type('482915');
    act(() => fireEvent.press(screen.getByTestId('join-go')));
    await flush();
    expect(screen.queryByText(/เต็ม/)).toBeNull();
    await key('back');
    expect(screen.queryByTestId('join-problem')).toBeNull();
  });

  it('back goes back', () => {
    const { onBack } = mount();
    act(() => fireEvent.press(screen.getByTestId('join-back')));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
