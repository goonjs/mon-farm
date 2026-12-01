/**
 * E03-S01 / E11-S02 · a new name typed in "+ คนอื่น" also asks who they are,
 * one extra tap (owner `E03-q-payer-people-list-2` 2026-12-01: "ข · ตอนพิมพ์ชื่อ
 * ให้แตะเลือกด้วยว่าเป็นใคร (เจ้าของสวน ผู้จัดการ คนงาน …) — แตะเพิ่ม 1 ครั้ง").
 * Mockup: docs/ux/mockups/e03-s01-new-name-role.html pN1–pN3.
 */

import { act, fireEvent, screen } from '@testing-library/react-native';

import type { Payer } from '../../core/finance/types';
import { peopleStore as mockPeople } from '../../store/people';
import { expectChoiceTile } from '../../test/choice-shape';
import { wrap } from '../../test/render';
import { PayerPicker } from './pieces';

jest.mock('../../store/people', () => {
  const { MemoryPeopleStore } = jest.requireActual('../../store/people-memory');
  return { peopleStore: new MemoryPeopleStore() };
});
jest.mock('../../store/store', () => {
  const { MemoryStore } = jest.requireActual('../../store/memory-store');
  return { store: new MemoryStore() };
});

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: unknown }) => children,
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({}),
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false },
}));

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

const ROLES = ['owner', 'manager', 'assistant', 'tapper', 'worker', 'tenant'] as const;

describe('"+ คนอื่น": a typed name also picks who they are (E03-S01, E11-S02)', () => {
  it('asks "เป็นใคร" under the name with the people-form roles as tiles, no ผู้จ่าย; save waits for a pick', async () => {
    const onChange = jest.fn();
    wrap(<PayerPicker testID="pp" value={null} onChange={onChange} />);
    await flush();
    fireEvent.press(screen.getByTestId('pp-add'));
    fireEvent.changeText(screen.getByTestId('pp-name'), 'ลุงชัย');

    expect(screen.getByTestId('pp-role-label')).toHaveTextContent('เป็นใคร');
    for (const r of ROLES) expectChoiceTile(screen.getByTestId(`pp-role-${r}`), 'mark');
    expect(screen.queryByTestId('pp-role-payer')).toBeNull();
    expect(screen.getByTestId('pp-add-save').props.accessibilityState).toMatchObject({ disabled: true });

    await act(async () => fireEvent.press(screen.getByTestId('pp-add-save')));
    expect(await mockPeople.list()).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('one tap picks one role, another tap switches; save stores the person with that role and picks them', async () => {
    const onChange = jest.fn();
    wrap(<PayerPicker testID="pp" value={null} onChange={onChange} />);
    await flush();
    fireEvent.press(screen.getByTestId('pp-add'));
    fireEvent.changeText(screen.getByTestId('pp-name'), 'ลุงชัย');
    fireEvent.press(screen.getByTestId('pp-role-owner'));
    fireEvent.press(screen.getByTestId('pp-role-manager'));
    expect(screen.getByTestId('pp-role-manager').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('pp-role-owner').props.accessibilityState).toMatchObject({ selected: false });

    await act(async () => fireEvent.press(screen.getByTestId('pp-add-save')));
    await flush();
    const people = await mockPeople.list();
    expect(people.map((p) => [p.name, p.roles])).toEqual([['ลุงชัย', ['manager']]]);
    const picked = onChange.mock.calls.at(-1)?.[0] as Payer;
    expect(picked).toEqual({ id: people[0].id, name: 'ลุงชัย' });
    expect(screen.queryByTestId('pp-role-label')).toBeNull();
  });

  it('a picker that already knows the role (เงินช่วยคนงาน → คนงาน) does not ask', async () => {
    const onChange = jest.fn();
    wrap(<PayerPicker testID="aid" role="worker" value={null} onChange={onChange} />);
    await flush();
    fireEvent.press(screen.getByTestId('aid-add'));
    fireEvent.changeText(screen.getByTestId('aid-name'), 'แดง');
    expect(screen.queryByTestId('aid-role-label')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('aid-add-save')));
    await flush();
    expect((await mockPeople.list()).find((p) => p.name === 'แดง')?.roles).toEqual(['worker']);
  });
});
