import { describe, expect, it } from 'vitest';

import app from '../../app.json';
import { APP_VERSION, newerVersion, versionFromHtml } from './app-version';

describe('E01-S31 · the version this page runs and the one on the web', () => {
  it('this build is the app.json version (E01-S30 keeps it equal to package.json, RL-4)', () => {
    expect(APP_VERSION).toBe(app.expo.version);
  });

  it('reads the version from the static page head (app-version meta)', () => {
    expect(versionFromHtml('<html><head><meta name="app-version" content="0.3.12"/></head></html>')).toBe('0.3.12');
    expect(versionFromHtml('<meta content="0.4.0" name="app-version">')).toBe('0.4.0');
    expect(versionFromHtml('<html><head></head></html>')).toBeNull();
    expect(versionFromHtml('<meta name="app-version" content="soon">')).toBeNull();
  });

  it('newer only when the web version is above this one, part by part as numbers', () => {
    expect(newerVersion('0.3.11', '0.3.12')).toBe('0.3.12');
    expect(newerVersion('0.9.0', '0.10.0')).toBe('0.10.0');
    expect(newerVersion('0.3.11', '0.3.11')).toBeNull();
    expect(newerVersion('0.3.11', '0.3.9')).toBeNull();
    expect(newerVersion('0.3.11', null)).toBeNull();
    expect(newerVersion('0.3.11', 'x')).toBeNull();
  });
});
