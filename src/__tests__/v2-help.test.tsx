import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { messages } from '../i18n/messages';
import { financeStore as mockFinance } from '../store/finance';
import { peopleStore as mockPeople } from '../store/people';
import { store as mockStore } from '../store/store';
import { wrap } from '../test/render';
import { V2Help } from '../v2/help-screen';
import { V2Home } from '../v2/home-screen';

/**
 * E01-S29 สอนใช้แอป: the one-time "ดูวิธีใช้ไหม" on the home (TU-2, TU-8, TU-12), the "วิธีใช้" row under
 * "ช่วยเหลือ" at the end of the ☰ menu (TU-8, T-X1 ก), and the read-only "วิธีใช้" page (TU-9, TU-10, TU-11).
 * Mockup: docs/ux/mockups/flow-tutorial.html.
 */

jest.mock('../store/finance', () => {
  const { MemoryFinanceStore } = jest.requireActual('../store/finance-memory');
  return { financeStore: new MemoryFinanceStore() };
});
jest.mock('../store/people', () => {
  const { MemoryPeopleStore } = jest.requireActual('../store/people-memory');
  return { peopleStore: new MemoryPeopleStore() };
});
jest.mock('../store/store', () => {
  const { MemoryStore } = jest.requireActual('../store/memory-store');
  return { store: new MemoryStore() };
});
jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual('react');
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
  return {
    Link: ({ children, href }: { children: ReactElement<{ onPress?: () => void }>; href: string }) =>
      cloneElement(children, { onPress: () => router.push(href) }),
    useFocusEffect: () => undefined,
    useLocalSearchParams: () => ({}),
    useRouter: () => router,
    router,
  };
});
jest.mock('../v2/home-cover', () => {
  const { View } = jest.requireActual('react-native');
  return { HomeCover: () => <View testID="home-cover" /> };
});
const { router: mockRouter } = jest.requireMock('expo-router') as { router: { push: jest.Mock; back: jest.Mock } };

const stored = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
});
beforeEach(() => {
  stored.clear();
  mockRouter.push.mockClear();
});

const KEY = 'mon-farm:help-ask';

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe('ดูวิธีใช้ไหม on the home (TU-2, TU-8, TU-12)', () => {
  it('a device already in use (nothing noted) is not asked (T-Q7 ข)', async () => {
    wrap(<V2Home />);
    await flush();
    expect(screen.queryByTestId('help-ask')).toBeNull();
  });

  it('after the first group on this device: asked once, with ไม่ดู and ดู, under the three main buttons', async () => {
    stored.set(KEY, 'ask');
    wrap(<V2Home />);
    await flush();
    const ask = screen.getByTestId('help-ask');
    expect(within(ask).getByText('ดูวิธีใช้ไหม')).toBeTruthy();
    expect(within(ask).getByText('การขาย ทีละขั้น ตั้งแต่เริ่มการขายจนจ่ายเงิน')).toBeTruthy();
    expect(within(ask).getByTestId('help-ask-skip')).toHaveTextContent('ไม่ดู');
    expect(within(ask).getByTestId('help-ask-view')).toHaveTextContent('ดู');
  });

  it('ไม่ดู closes it and the device is not asked again', async () => {
    stored.set(KEY, 'ask');
    const view = wrap(<V2Home />);
    await flush();
    fireEvent.press(screen.getByTestId('help-ask-skip'));
    expect(screen.queryByTestId('help-ask')).toBeNull();
    expect(mockRouter.push).not.toHaveBeenCalled();
    view.unmount();
    wrap(<V2Home />);
    await flush();
    expect(screen.queryByTestId('help-ask')).toBeNull();
  });

  it('ดู opens the วิธีใช้ page and the device is not asked again', async () => {
    stored.set(KEY, 'ask');
    const view = wrap(<V2Home />);
    await flush();
    fireEvent.press(screen.getByTestId('help-ask-view'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/v2/help');
    expect(screen.queryByTestId('help-ask')).toBeNull();
    view.unmount();
    wrap(<V2Home />);
    await flush();
    expect(screen.queryByTestId('help-ask')).toBeNull();
  });
});

describe('☰ menu: วิธีใช้ under ช่วยเหลือ, at the end (TU-8, T-X1 ก)', () => {
  it('the last section is ช่วยเหลือ with one row วิธีใช้ · การขาย ทีละขั้น, which opens the page', async () => {
    wrap(<V2Home />);
    await flush();
    fireEvent.press(screen.getByTestId('open-menu'));
    const drawer = screen.getByTestId('drawer');
    const titles = ['ของกลุ่ม · ทุกเครื่องเห็นเหมือนกัน', 'เฉพาะเครื่องนี้ · ไม่ส่งไปเครื่องอื่น', 'ช่วยเหลือ'];
    for (const t of titles) expect(within(drawer).getByText(t)).toBeTruthy();
    const help = within(drawer).getByTestId('nav-help');
    expect(within(help).getByText('วิธีใช้')).toBeTruthy();
    expect(within(help).getByText('การขาย ทีละขั้น')).toBeTruthy();
    // The help row is the last row of the menu.
    const rows = within(drawer).getAllByTestId(/^nav-/);
    expect(rows.at(-1)!.props.testID).toBe('nav-help');
    fireEvent.press(help);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/v2/help');
  });
});

describe('the วิธีใช้ page (TU-9, TU-10, TU-11)', () => {
  const TOPICS = ['เริ่มการขาย', 'นับเข่ง · กดค้าง', 'เข่งไม่เต็ม', 'ย้อนกลับ', 'ปิดการขายและจ่ายเงิน'];

  it('one page, five sale topics in order, all closed', async () => {
    wrap(<V2Help />);
    await flush();
    expect(screen.getByTestId('screen-title')).toHaveTextContent('วิธีใช้');
    expect(screen.getByText('การขาย ทีละขั้น')).toBeTruthy();
    expect(screen.getByText('แตะหัวข้อเพื่อเปิดอ่าน')).toBeTruthy();
    TOPICS.forEach((title, i) => {
      const topic = screen.getByTestId(`help-topic-${i + 1}`);
      expect(topic).toHaveTextContent(`${i + 1}${title}`);
      expect(topic.props.accessibilityState).toMatchObject({ expanded: false });
    });
    expect(screen.queryAllByTestId(/^help-body-/)).toHaveLength(0);
  });

  it('a tap opens one topic: its text and a picture from the real app; a tap again closes it', async () => {
    wrap(<V2Help />);
    await flush();
    fireEvent.press(screen.getByTestId('help-topic-2'));
    const body = screen.getByTestId('help-body-2');
    expect(within(body).getByText('กดค้างที่ปุ่ม "กดค้างเพื่อนับเข่งเต็ม" จนแถบวิ่งสุด แอปนับหนึ่งเข่ง ปล่อยก่อนแถบสุดไม่นับ')).toBeTruthy();
    expect(within(body).getByTestId('help-picture-2')).toBeTruthy();
    expect(within(body).getByText('ภาพจากแอปจริง')).toBeTruthy();
    expect(screen.getByTestId('help-topic-2').props.accessibilityState).toMatchObject({ expanded: true });
    fireEvent.press(screen.getByTestId('help-topic-2'));
    expect(screen.queryByTestId('help-body-2')).toBeNull();
  });

  it('opening another topic closes the one that was open (one at a time)', async () => {
    wrap(<V2Help />);
    await flush();
    fireEvent.press(screen.getByTestId('help-topic-1'));
    fireEvent.press(screen.getByTestId('help-topic-5'));
    expect(screen.queryByTestId('help-body-1')).toBeNull();
    expect(screen.getByTestId('help-body-5')).toBeTruthy();
  });

  it('every topic has text and a picture, and nothing to record or try', async () => {
    wrap(<V2Help />);
    await flush();
    for (let i = 1; i <= TOPICS.length; i++) {
      fireEvent.press(screen.getByTestId(`help-topic-${i}`));
      expect(within(screen.getByTestId(`help-body-${i}`)).getByTestId(`help-picture-${i}`)).toBeTruthy();
    }
    // Read only (T-Q4 ค): the only things to press are the back arrow and the topic rows.
    const pressable = screen.UNSAFE_root.findAll((n) => typeof n.props.onPress === 'function' && typeof n.type === 'string');
    const ids = new Set(pressable.map((n) => n.props.testID));
    for (const id of ids) expect(String(id)).toMatch(/^(v2-back|help-topic-\d)$/);
  });

  it('opening, reading and leaving writes nothing: no event in any store, nothing to send (TU-3, TU-10)', async () => {
    const before = [(await mockStore.pending()).length, (await mockFinance.load()).length, JSON.stringify(await mockPeople.state())];
    wrap(<V2Help />);
    await flush();
    for (let i = 1; i <= TOPICS.length; i++) fireEvent.press(screen.getByTestId(`help-topic-${i}`));
    fireEvent.press(screen.getByTestId('v2-back'));
    await flush();
    expect([(await mockStore.pending()).length, (await mockFinance.load()).length, JSON.stringify(await mockPeople.state())]).toEqual(before);
    expect([...stored.keys()].filter((k) => k !== KEY)).toEqual([]);
  });
});

describe('the words (TU-5, TU-7)', () => {
  const ours = Object.entries(messages.th).filter(([id]) => id.startsWith('help.'));

  it('every string this story adds is Thai and lives in the catalogue', () => {
    expect(ours.length).toBeGreaterThan(10);
    for (const [, s] of ours) expect(s).toMatch(/[ก-๙]/);
  });

  it('no "in case you forgot" hint (summary-lines §3)', () => {
    const banned = ['เผื่อลืม', 'อย่าลืม', 'บางทีเพิ่งนึกได้', 'ยังไม่ได้บันทึกจนกด', 'ลืม'];
    for (const [id, s] of ours) for (const b of banned) expect(`${id}: ${s}`).not.toContain(b);
  });
});
