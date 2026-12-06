import { screen } from '@testing-library/react-native';

import { tokens } from '../../design/tokens';
import { ConfirmSheet as FarmConfirm } from '../v2/farm/pieces';
import { ConfirmSheet as OrderConfirm } from '../v2/money/order-detail/parts';
import { wrap } from '../test/render';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true }, Link: 'Link', useRouter: () => ({}) }));

// Owner answer 2026-12-05 to E03-q-confirm-sheet-shape, option ก: every confirm sheet's two buttons are
// rounded rectangles (radius 12) and the red one has no icon.
const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
const noop = () => undefined;

function expectRectNoIcon(id: string) {
  for (const suffix of ['yes', 'no']) {
    const btn = screen.getByTestId(`${id}-${suffix}`);
    expect(flat(btn.props.style).borderRadius).toBe(tokens.radius.md);
    expect(tokens.radius.md).toBe(12);
    // No icon: Button wraps an icon in an aria-hidden View; there must be none inside.
    expect(btn.findAll((n) => n.props?.['aria-hidden'] === true)).toHaveLength(0);
  }
}

describe('ConfirmSheet shape (option ก)', () => {
  it('farm ConfirmSheet (points, farms, people, buyers): both buttons rect, no trash icon', () => {
    wrap(<FarmConfirm open title="ลบ" lines={['a', 'b']} confirmLabel="ลบ" onConfirm={noop} onClose={noop} testID="cs" />);
    expectRectNoIcon('cs');
  });

  it('order-detail ConfirmSheet (fertilizing, cards page, order detail): both buttons rect, no icon', () => {
    wrap(<OrderConfirm testID="oc" title="ลบ" body="b" confirmLabel="ลบ" cancelLabel="ไม่ลบ" onConfirm={noop} onClose={noop} />);
    expectRectNoIcon('oc');
  });
});
