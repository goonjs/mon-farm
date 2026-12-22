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
    expect(screen.getByText('เนื้อหาสอง', { includeHiddenElements: true })).toBeTruthy();
    expect([selected('a'), selected('b')]).toEqual([true, false]);
  });

  it('a tap on a page name moves the mark', () => {
    wrap(<Carousel testID="car" pages={pages} />);
    fireEvent.press(screen.getByTestId('car-tab-b'));
    expect([selected('a'), selected('b')]).toEqual([false, true]);
  });

  it('the scroll a tap starts does not flick the mark back', () => {
    wrap(<Carousel testID="car" pages={pages} />);
    const pager = screen.getByTestId('car-pager');
    fireEvent(pager, 'layout', { nativeEvent: { layout: { width: 300, height: 100 } } });
    fireEvent.press(screen.getByTestId('car-tab-b'));
    fireEvent.scroll(pager, { nativeEvent: { contentOffset: { x: 40, y: 0 } } });
    expect([selected('a'), selected('b')]).toEqual([false, true]);
    // once it has arrived, a swipe back is followed again
    fireEvent.scroll(pager, { nativeEvent: { contentOffset: { x: 300, y: 0 } } });
    fireEvent.scroll(pager, { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    expect(selected('a')).toBe(true);
  });

  it('only the page on screen is read out', () => {
    wrap(<Carousel testID="car" pages={pages} />);
    expect(screen.getByTestId('car-page-b', { includeHiddenElements: true }).props['aria-hidden']).toBe(true);
    expect(screen.getByTestId('car-page-a').props['aria-hidden']).toBe(false);
  });

  it('a swipe moves the mark', () => {
    wrap(<Carousel testID="car" pages={pages} />);
    fireEvent(screen.getByTestId('car-pager'), 'layout', { nativeEvent: { layout: { width: 300, height: 100 } } });
    fireEvent.scroll(screen.getByTestId('car-pager'), { nativeEvent: { contentOffset: { x: 300, y: 0 } } });
    expect(selected('b')).toBe(true);
  });
});
