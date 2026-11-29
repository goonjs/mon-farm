import { act, fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Modal, Platform, Text } from 'react-native';

import { BottomSheet } from './bottom-sheet';
import { wrap } from '../test/render';
import { tokens } from '../../design/tokens';

const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
const c = tokens.color.light;

describe('BottomSheet (E01-S17 X7)', () => {
  it('renders nothing while closed', () => {
    wrap(
      <BottomSheet open={false} onClose={() => {}} title="เปลี่ยนจุด">
        <Text>body</Text>
      </BottomSheet>,
    );
    expect(screen.queryByText('body')).toBeNull();
  });

  it('a raised panel with large top corners and a handle, over a scrim that closes it', () => {
    const onClose = jest.fn();
    wrap(
      <BottomSheet open onClose={onClose} title="เปลี่ยนจุด" testID="sheet">
        <Text>body</Text>
      </BottomSheet>,
    );
    expect(flat(screen.getByTestId('sheet-panel').props.style)).toMatchObject({
      backgroundColor: c.surfaceRaised,
      borderTopLeftRadius: tokens.radius.xxl,
      borderTopRightRadius: tokens.radius.xxl,
    });
    expect(flat(screen.getByTestId('sheet-handle', { includeHiddenElements: true }).props.style).backgroundColor).toBe(
      c.rule,
    );
    expect(flat(screen.getByText('เปลี่ยนจุด').props.style)).toMatchObject({ color: c.ink, fontSize: tokens.font.size.headingMd });
    const scrim = screen.getByTestId('sheet-scrim');
    expect(flat(scrim.props.style)).toMatchObject({ backgroundColor: c.scrim, opacity: tokens.opacity.scrim });
    fireEvent.press(scrim);
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByText('body')).toBeTruthy();
  });
});

describe('BottomSheet is modal (review S1)', () => {
  it('sits in a transparent Modal whose back request (Android back) closes it', () => {
    const onClose = jest.fn();
    wrap(
      <BottomSheet open onClose={onClose} title="เปลี่ยนจุด" testID="sheet">
        <Text>body</Text>
      </BottomSheet>,
    );
    const modal = screen.UNSAFE_getByType(Modal);
    expect(modal.props.transparent).toBe(true);
    expect(modal.props.visible).toBe(true);
    modal.props.onRequestClose();
    expect(onClose).toHaveBeenCalled();
  });

  it('the overlay is a modal dialog that takes focus and hides what is behind', () => {
    const onClose = jest.fn();
    wrap(
      <BottomSheet open onClose={onClose} title="เปลี่ยนจุด" testID="sheet">
        <Text>body</Text>
      </BottomSheet>,
    );
    const panel = screen.getByTestId('sheet');
    expect(panel.props.accessibilityViewIsModal).toBe(true);
    expect(panel.props['aria-modal']).toBe(true);
    expect(panel.props.role).toBe('dialog');
    expect(panel.props.accessibilityLabel).toBeTruthy();
  });
});

describe('BottomSheet action (Save in the title row)', () => {
  it('shows the action next to the title and fires it', () => {
    const onPress = jest.fn();
    wrap(
      <BottomSheet open onClose={jest.fn()} title="เพิ่ม" testID="sheet" action={{ label: 'บันทึก', testID: 'sheet-save', onPress }}>
        <Text>body</Text>
      </BottomSheet>,
    );
    expect(screen.getByTestId('sheet-save').props.accessibilityLabel).toBe('บันทึก');
    fireEvent.press(screen.getByTestId('sheet-save'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('BottomSheet · optional ✕ close (E05-S11 A2, A5, A8, A11)', () => {
  it('no ✕ unless asked', () => {
    wrap(
      <BottomSheet open onClose={() => {}} title="t" testID="sheet">
        <Text>body</Text>
      </BottomSheet>,
    );
    expect(screen.queryByTestId('sheet-close')).toBeNull();
  });

  it('closeLabel puts a 48 target ✕ top-right of the title, spoken by that label, that closes the sheet', () => {
    const onClose = jest.fn();
    wrap(
      <BottomSheet open onClose={onClose} title="t" testID="sheet" closeLabel="ปิด">
        <Text>body</Text>
      </BottomSheet>,
    );
    const x = screen.getByTestId('sheet-close');
    expect(x.props.accessibilityLabel).toBe('ปิด');
    expect(x.props.accessibilityRole).toBe('button');
    expect(flat(x.props.style)).toMatchObject({ width: tokens.target.min, height: tokens.target.min });
    fireEvent.press(x);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('BottomSheet footer (E01-S20 NP-9: the buttons stay on screen)', () => {
  it('a footer sits below the scrolling body, pinned, so a tall body never pushes it off the screen', () => {
    const { ScrollView } = jest.requireActual('react-native');
    wrap(
      <BottomSheet open onClose={() => {}} title="เข่งไม่เต็ม" testID="sheet" footer={<Text testID="foot">บันทึก</Text>}>
        <Text>body</Text>
      </BottomSheet>,
    );
    const scroller = screen.UNSAFE_getByType(ScrollView);
    const inScroller = (id: string) => {
      for (let n = screen.getByTestId(id).parent; n; n = n.parent) if (n === scroller) return true;
      return false;
    };
    expect(screen.getByText('body')).toBeTruthy();
    expect(inScroller('foot')).toBe(false);
    expect(screen.getByTestId('sheet-footer')).toBeTruthy();
  });

  it('no footer: nothing extra is drawn', () => {
    wrap(
      <BottomSheet open onClose={() => {}} title="เปลี่ยนจุด" testID="sheet">
        <Text>body</Text>
      </BottomSheet>,
    );
    expect(screen.queryByTestId('sheet-footer')).toBeNull();
  });
});

describe('BottomSheet · Escape on the web closes only the top sheet (PR 251 review)', () => {
  type Listener = (e: { key: string; stopPropagation: () => void }) => void;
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
    // The native test environment has a `window` without DOM events: give it just the two the sheet uses.
    const w = window as unknown as Record<string, unknown>;
    w.addEventListener = (type: string, l: Listener) => {
      if (type === 'keyup') listeners.push(l);
    };
    w.removeEventListener = (type: string, l: Listener) => {
      if (type === 'keyup') listeners = listeners.filter((x) => x !== l);
    };
  });

  afterEach(() => {
    // Unmount while the fakes still exist: the sheets remove their listeners on the way out.
    unmount();
    expect(listeners).toEqual([]);
    const w = window as unknown as Record<string, unknown>;
    delete w.addEventListener;
    delete w.removeEventListener;
  });

  /** A sheet opened over another; closing the top one really closes it (its own state), as a screen does. */
  function Stack({ onOuter, onInner }: { onOuter: () => void; onInner: () => void }) {
    const [inner, setInner] = useState(true);
    return (
      <>
        <BottomSheet open onClose={onOuter} title="ชั้นล่าง">
          <Text>outer</Text>
        </BottomSheet>
        <BottomSheet open={inner} onClose={() => { onInner(); setInner(false); }} title="ชั้นบน">
          <Text>inner</Text>
        </BottomSheet>
      </>
    );
  }

  it('two sheets open: one Escape closes the top one only, once; then the next Escape closes the one below', () => {
    const onOuter = jest.fn();
    const onInner = jest.fn();
    unmount = wrap(<Stack onOuter={onOuter} onInner={onInner} />).unmount;

    let first!: ReturnType<typeof press>;
    act(() => void (first = press('Escape')));
    expect(onInner).toHaveBeenCalledTimes(1);
    expect(onOuter).not.toHaveBeenCalled();
    expect(first.stopPropagation).toHaveBeenCalledTimes(1);

    expect(screen.queryByText('inner')).toBeNull();
    act(() => void press('Escape'));
    expect(onOuter).toHaveBeenCalledTimes(1);
    expect(onInner).toHaveBeenCalledTimes(1);
  });

  it('another key closes nothing', () => {
    const onOuter = jest.fn();
    const onInner = jest.fn();
    unmount = wrap(<Stack onOuter={onOuter} onInner={onInner} />).unmount;
    press('Enter');
    expect(onOuter).not.toHaveBeenCalled();
    expect(onInner).not.toHaveBeenCalled();
  });
});
