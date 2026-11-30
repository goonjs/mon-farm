/**
 * PR 251 (owner answer answers/pr251-vs-263, 2026-11-30: only the Escape fix
 * stays): on the web, Escape closes a sheet as soon as it is open.
 * react-native-web's Modal starts listening only after an effect marks it
 * active, so an Escape pressed right after opening did nothing; the sheet
 * listens on `window` itself from a layout effect.
 */

import { act } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';

import { BottomSheet } from './bottom-sheet';
import { wrap } from '../test/render';

type Listener = (e: { key: string; stopPropagation: () => void }) => void;

describe('BottomSheet · Escape on the web (PR 251)', () => {
  let listeners: Listener[];
  let unmount: () => void = () => {};
  const press = (key: string) => {
    const e = { key, stopPropagation: jest.fn() };
    for (const l of [...listeners]) l(e);
    return e;
  };

  beforeEach(() => {
    listeners = [];
    jest.replaceProperty(Platform, 'OS', 'web');
    // The native test environment's `window` has no DOM events: give it the two the sheet uses.
    const w = window as unknown as Record<string, unknown>;
    w.addEventListener = (type: string, l: Listener) => {
      if (type === 'keyup') listeners.push(l);
    };
    w.removeEventListener = (type: string, l: Listener) => {
      if (type === 'keyup') listeners = listeners.filter((x) => x !== l);
    };
  });

  afterEach(() => {
    unmount();
    unmount = () => {};
    // No key listener is left behind once the sheet is gone.
    expect(listeners).toEqual([]);
    const w = window as unknown as Record<string, unknown>;
    delete w.addEventListener;
    delete w.removeEventListener;
  });

  it('an Escape pressed right after the sheet opens closes it, once', () => {
    const onClose = jest.fn();
    unmount = wrap(
      <BottomSheet open onClose={onClose} title="เปลี่ยนจุด">
        <Text>body</Text>
      </BottomSheet>,
    ).unmount;
    let e!: ReturnType<typeof press>;
    act(() => void (e = press('Escape')));
    expect(onClose).toHaveBeenCalledTimes(1);
    // One Escape, one close: react-native-web's own Modal listener does not also fire.
    expect(e.stopPropagation).toHaveBeenCalledTimes(1);
  });

  it('another key closes nothing', () => {
    const onClose = jest.fn();
    unmount = wrap(
      <BottomSheet open onClose={onClose} title="เปลี่ยนจุด">
        <Text>body</Text>
      </BottomSheet>,
    ).unmount;
    act(() => void press('Enter'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a closed sheet listens for nothing', () => {
    const onClose = jest.fn();
    unmount = wrap(
      <BottomSheet open={false} onClose={onClose} title="เปลี่ยนจุด">
        <Text>body</Text>
      </BottomSheet>,
    ).unmount;
    press('Escape');
    expect(onClose).not.toHaveBeenCalled();
    expect(listeners).toEqual([]);
  });

  it('on native nothing listens on window (Android back goes through the Modal)', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const onClose = jest.fn();
    unmount = wrap(
      <BottomSheet open onClose={onClose} title="เปลี่ยนจุด">
        <Text>body</Text>
      </BottomSheet>,
    ).unmount;
    press('Enter');
    press('Escape');
    expect(onClose).not.toHaveBeenCalled();
    expect(listeners).toEqual([]);
  });
});
