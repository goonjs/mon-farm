import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable } from 'react-native';

import { writeHoldMs } from '../store/hold-preference';
import { useHold } from '../v2/sale/hold';

/**
 * E03-S07 (D-7, owner 2026-10-03: the hold time is the device's own): a hold counts after the time
 * set on this device, not a fixed 700 ms. Review gap on dev a113a21 (reviewer 2, lead 10 2026-12-02).
 */

// Device settings are kept in localStorage, as on web; React Native's test env has none.
const mockStorage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => mockStorage.get(k) ?? null,
    setItem: (k: string, v: string) => void mockStorage.set(k, v),
    removeItem: (k: string) => void mockStorage.delete(k),
    clear: () => mockStorage.clear(),
  },
});

function Harness({ onHold }: { onHold: (input: 'hold' | 'hold-kbd') => void }) {
  const { pressableProps } = useHold({ onHold });
  return <Pressable testID="count" {...pressableProps} />;
}

describe('hold time comes from the device setting', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockStorage.clear();
  });
  afterEach(() => jest.useRealTimers());

  it('set to 0.9 s: nothing at 0.7 s, one count at 0.9 s', () => {
    writeHoldMs(900);
    const onHold = jest.fn();
    render(<Harness onHold={onHold} />);
    fireEvent(screen.getByTestId('count'), 'pressIn');
    act(() => jest.advanceTimersByTime(700));
    expect(onHold).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(200));
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(onHold).toHaveBeenCalledWith('hold');
  });

  it('set to 0.5 s: counts at 0.5 s', () => {
    writeHoldMs(500);
    const onHold = jest.fn();
    render(<Harness onHold={onHold} />);
    fireEvent(screen.getByTestId('count'), 'pressIn');
    act(() => jest.advanceTimersByTime(499));
    expect(onHold).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(onHold).toHaveBeenCalledTimes(1);
  });
});
