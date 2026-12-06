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

  it('the two buttons call back; confirm passes the reason picked', () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    wrap(<UnpaySheet {...base} onConfirm={onConfirm} onClose={onClose} />);
    act(() => fireEvent.press(screen.getByTestId('unpay-reason-count')));
    act(() => fireEvent.press(screen.getByTestId('unpay-confirm')));
    act(() => fireEvent.press(screen.getByTestId('unpay-close')));
    expect(onConfirm).toHaveBeenCalledWith('ปรับแก้จำนวน');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers กดผิด / ปรับแก้จำนวน / ปรับแก้ราคาต่อ กก. / อื่นๆ, and confirm waits for a reason', () => {
    const onConfirm = jest.fn();
    wrap(<UnpaySheet {...base} onConfirm={onConfirm} />);
    for (const [id, text] of [['wrong', 'กดผิด'], ['count', 'ปรับแก้จำนวน'], ['price', 'ปรับแก้ราคาต่อ กก.'], ['other', 'อื่นๆ']]) {
      expect(screen.getByTestId(`unpay-reason-${id}`)).toHaveTextContent(text);
    }
    expect(screen.queryByTestId('unpay-reason-text')).toBeNull();
    act(() => fireEvent.press(screen.getByTestId('unpay-confirm')));
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => fireEvent.press(screen.getByTestId('unpay-reason-price')));
    act(() => fireEvent.press(screen.getByTestId('unpay-confirm')));
    expect(onConfirm).toHaveBeenCalledWith('ปรับแก้ราคาต่อ กก.');
  });

  it('อื่นๆ is free text: confirm waits for the typed reason, which is passed trimmed', () => {
    const onConfirm = jest.fn();
    wrap(<UnpaySheet {...base} onConfirm={onConfirm} />);
    act(() => fireEvent.press(screen.getByTestId('unpay-reason-other')));
    act(() => fireEvent.press(screen.getByTestId('unpay-confirm')));
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => fireEvent.changeText(screen.getByTestId('unpay-reason-text'), '   '));
    act(() => fireEvent.press(screen.getByTestId('unpay-confirm')));
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => fireEvent.changeText(screen.getByTestId('unpay-reason-text'), '  จ่ายผิดคน '));
    act(() => fireEvent.press(screen.getByTestId('unpay-confirm')));
    expect(onConfirm).toHaveBeenCalledWith('จ่ายผิดคน');
  });
});
