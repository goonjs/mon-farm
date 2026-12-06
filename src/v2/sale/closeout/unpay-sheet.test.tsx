import { act, fireEvent, screen } from '@testing-library/react-native';

import { UnpaySheet } from './unpay-sheet';
import { wrap } from '../../../test/render';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: unknown }) => children }));

/** E05-S05 UP-1: summary-lines money in the sheet — short, the full figure a tap away. */
describe('UnpaySheet (UP-1)', () => {
  const base = { name: 'แดง', paidSatang: 1_254_000, paidAt: '03:19', repaySatang: 0, onConfirm: jest.fn(), onClose: jest.fn() };

  it('shows short figures; a tap shows the full amount', () => {
    wrap(<UnpaySheet {...base} />);
    expect(screen.getByTestId('unpay-paid-amt')).toHaveTextContent(/12\.54k/);
    act(() => fireEvent.press(screen.getByTestId('unpay-paid-amt')));
    expect(screen.getByTestId('unpay-paid-amt')).toHaveTextContent('12,540.00');
  });

  it('shows only what was paid: no new amount, no diff (owner 2026-12-06: nothing changes once anything is paid)', () => {
    wrap(<UnpaySheet {...base} />);
    expect(screen.queryByTestId('unpay-new')).toBeNull();
    expect(screen.queryByTestId('unpay-new-why')).toBeNull();
    expect(screen.queryByText(/ยอดใหม่|เท่าเดิม|หลังแก้การขาย|น้อยลง|มากขึ้น/)).toBeNull();
  });

  it('the two buttons call back', () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    wrap(<UnpaySheet {...base} onConfirm={onConfirm} onClose={onClose} />);
    act(() => fireEvent.press(screen.getByTestId('unpay-confirm')));
    act(() => fireEvent.press(screen.getByTestId('unpay-close')));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
