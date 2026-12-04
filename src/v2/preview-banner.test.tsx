import { screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { isPreviewHost, PreviewBanner } from './preview-banner';
import { wrap } from '../test/render';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: unknown }) => children }));

/**
 * E01-S07 REL-3: the test sites (dev, preview, and every Firebase preview
 * channel) carry a thin "preview version" strip on every page; the real site
 * and the phone app never do. Decided from the address the page was opened
 * at, so one build serves every site (no build or env change).
 */
describe('isPreviewHost (E01-S07 REL-3)', () => {
  it.each([
    'mon-farm-dev.web.app',
    'mon-farm-preview.web.app',
    'mon-farm-dev.firebaseapp.com',
    'mon-farm-preview.firebaseapp.com',
    'mon-farm-dev--pr-12-abc123.web.app',
    'mon-farm-preview--pr-7-x9.web.app',
    'mon-farm-prod--try-it-q1w2.web.app',
  ])('shows the strip on the test site %s', (host) => {
    expect(isPreviewHost(host)).toBe(true);
  });

  it.each([
    'mon-farm-prod.web.app',
    'mon-farm-prod.firebaseapp.com',
    'localhost',
    '127.0.0.1',
    '',
    'example.com',
    'mon-farm-dev.web.app.evil.com',
  ])('shows no strip on %s', (host) => {
    expect(isPreviewHost(host)).toBe(false);
  });
});

describe('PreviewBanner (E01-S07 REL-3)', () => {
  const realOS = Platform.OS;
  afterEach(() => {
    Platform.OS = realOS;
  });

  it('reads "preview version" on a test site, on the web', () => {
    Platform.OS = 'web';
    wrap(<PreviewBanner hostname="mon-farm-dev.web.app" />);
    expect(screen.getByTestId('preview-banner')).toBeTruthy();
    expect(screen.getByText('preview version')).toBeTruthy();
  });

  it('is not there on the real site', () => {
    Platform.OS = 'web';
    wrap(<PreviewBanner hostname="mon-farm-prod.web.app" />);
    expect(screen.queryByTestId('preview-banner')).toBeNull();
  });

  it('is never there in the phone app', () => {
    Platform.OS = 'android';
    wrap(<PreviewBanner hostname="mon-farm-dev.web.app" />);
    expect(screen.queryByTestId('preview-banner')).toBeNull();
  });
});
