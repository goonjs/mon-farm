import { act, fireEvent, screen } from '@testing-library/react-native';

import { PriceConflictSheet } from './price-conflict';
import type { PriceHead } from '../../core/types';
import { wrap } from '../../test/render';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: unknown }) => children }));

const T = Date.parse('2026-12-03T02:12:00Z');
const heads: PriceHead[] = [
  { id: 'x', satangPerKg: 5250, indexRef: '', ts: T, actor: { userId: 'u1', deviceId: 'dev-me' } },
  { id: 'y', satangPerKg: 5300, indexRef: '', ts: T + 18 * 60_000, actor: { userId: 'u2', deviceId: 'dev-other' } },
];

/** E04-S11 PC-2/PC-3 (mockup C2, C2b): pick one of the standing prices; nothing is picked for you. */
describe('PriceConflictSheet', () => {
  it('lists each price with who set it, when, and the sale total at it; nothing is picked', () => {
    wrap(<PriceConflictSheet heads={heads} totalAt={(s: number) => Math.round((150_000 * s) / 1000)} deviceId="dev-me" onChoose={jest.fn()} onClose={jest.fn()} />);
    expect(screen.getByTestId('pc-sheet')).toHaveTextContent(/ราคาขัดกัน · ใช้ราคาไหน\?/);
    expect(screen.getByTestId('pc-price-x')).toHaveTextContent(/52\.50/);
    expect(screen.getByTestId('pc-price-x')).toHaveTextContent(/เครื่องนี้ตั้ง · 09:12/);
    expect(screen.getByTestId('pc-price-x')).toHaveTextContent(/ยอดขาย ฿7,875\.00/);
    expect(screen.getByTestId('pc-price-y')).toHaveTextContent(/อีกเครื่องตั้ง · 09:30/);
    expect(screen.getByTestId('pc-price-y')).toHaveTextContent(/ยอดขาย ฿7,950\.00/);
    expect(screen.getByTestId('pc-use')).toHaveTextContent('เลือกราคาก่อน');
    expect(screen.getByTestId('pc-use').props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('a tap picks a price; the button then says it and chooses it', () => {
    const onChoose = jest.fn();
    wrap(<PriceConflictSheet heads={heads} totalAt={(s: number) => Math.round((150_000 * s) / 1000)} deviceId="dev-me" onChoose={onChoose} onClose={jest.fn()} />);
    act(() => fireEvent.press(screen.getByTestId('pc-price-x')));
    expect(screen.getByTestId('pc-price-x').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('pc-use')).toHaveTextContent('ใช้ ฿52.50 / กก.');
    act(() => fireEvent.press(screen.getByTestId('pc-price-y')));
    expect(screen.getByTestId('pc-use')).toHaveTextContent('ใช้ ฿53.00 / กก.');
    act(() => fireEvent.press(screen.getByTestId('pc-use')));
    expect(onChoose).toHaveBeenCalledWith(5300);
  });

  it('ปิด closes without choosing', () => {
    const onChoose = jest.fn();
    const onClose = jest.fn();
    wrap(<PriceConflictSheet heads={heads} totalAt={(s: number) => Math.round((150_000 * s) / 1000)} deviceId="dev-me" onChoose={onChoose} onClose={onClose} />);
    act(() => fireEvent.press(screen.getByTestId('pc-close')));
    expect(onClose).toHaveBeenCalled();
    expect(onChoose).not.toHaveBeenCalled();
  });
});
