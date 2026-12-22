import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { wrap } from '../test/render';
import { Carousel } from './carousel';

const pages = [
  { key: 'a', title: 'หน้าหนึ่ง', content: <Text>เนื้อหาหนึ่ง</Text> },
  { key: 'b', title: 'หน้าสอง', content: <Text>เนื้อหาสอง</Text> },
];
const selected = (key: string) => screen.getByTestId(`car-tab-${key}`).props.accessibilityState.selected;

describe('Carousel', () => {
  it('names every page, mounts them all and starts on the first', () => {
    wrap(<Carousel testID="car" pages={pages} />);
    expect(screen.getByText('หน้าหนึ่ง')).toBeTruthy();
    expect(screen.getByText('หน้าสอง')).toBeTruthy();
    expect(screen.getByText('เนื้อหาสอง')).toBeTruthy();
    expect([selected('a'), selected('b')]).toEqual([true, false]);
  });

  it('a tap on a page name moves the mark', () => {
    wrap(<Carousel testID="car" pages={pages} />);
    fireEvent.press(screen.getByTestId('car-tab-b'));
    expect([selected('a'), selected('b')]).toEqual([false, true]);
  });

  it('a swipe moves the mark', () => {
    wrap(<Carousel testID="car" pages={pages} />);
    fireEvent(screen.getByTestId('car-pager'), 'layout', { nativeEvent: { layout: { width: 300, height: 100 } } });
    fireEvent.scroll(screen.getByTestId('car-pager'), { nativeEvent: { contentOffset: { x: 300, y: 0 } } });
    expect(selected('b')).toBe(true);
  });
});
