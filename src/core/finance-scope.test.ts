import { describe, expect, it } from 'vitest';

import { scopeEvent } from './fixtures';
import { FINANCE_SCOPE, LEGACY_MIN, appBelowMin, compareVersions, hasGroupMin, isSaleScope, minAppOf, minAtLeast, parseVersion } from './finance-scope';
import { MASTER_SCOPE } from './master';

describe('isSaleScope — the reserved scopes are not sales (E01-S28 round 1)', () => {
  it('a sale id is a sale; the master and finance scopes are not', () => {
    expect(isSaleScope('sale-1')).toBe(true);
    expect(isSaleScope(MASTER_SCOPE)).toBe(false);
    expect(isSaleScope(FINANCE_SCOPE)).toBe(false);
  });
});

describe('compareVersions — semver compared part by part as numbers (S28-AC12 round 3)', () => {
  it('orders by major, then minor, then patch, numerically', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBeGreaterThan(0);
    expect(compareVersions('0.2.5', '0.2.10')).toBeLessThan(0);
    expect(compareVersions('1.0.0', '0.99.99')).toBeGreaterThan(0);
    expect(compareVersions('0.2.5', '0.2.5')).toBe(0);
  });

  it('reads only plain x.y.z', () => {
    expect(parseVersion('0.2.5')).toEqual([0, 2, 5]);
    for (const bad of ['0.2', '0.2.5-beta', 'v0.2.5', '', '0.2.x', ' 0.2.5', '01.2.3x']) expect(parseVersion(bad)).toBeNull();
  });
});

describe('minAppOf / appBelowMin — the minimum-version gate (S28-AC12 round 3: semver text)', () => {
  it('no app_min event: no minimum, nothing gated', () => {
    expect(minAppOf([])).toBeNull();
    expect(minAppOf([scopeEvent('f1', 'finance', { t: 'category_added', name: 'ค่าไฟ' })])).toBeNull();
    expect(appBelowMin([], '0.2.5')).toBe(false);
  });

  it('takes the highest minApp, compared as numbers part by part', () => {
    const log = [scopeEvent('m1', 'app_min', { minApp: '0.9.0' }), scopeEvent('m2', 'app_min', { minApp: '0.10.0' }), scopeEvent('m3', 'app_min', { minApp: '0.2.5' })];
    expect(minAppOf(log)).toBe('0.10.0');
  });

  it('a whole-number minApp (round 1 / PR 253) is read as below every semver: it never gates', () => {
    const log = [scopeEvent('m1', 'app_min', { minApp: 2 })];
    expect(minAppOf(log)).toBe(LEGACY_MIN);
    expect(appBelowMin(log, '0.0.1')).toBe(false);
    expect(minAppOf([...log, scopeEvent('m2', 'app_min', { minApp: '0.2.5' })])).toBe('0.2.5');
  });

  it('skips a minApp it cannot read', () => {
    const log = [
      scopeEvent('m1', 'app_min', { minApp: 'x' }),
      scopeEvent('m2', 'app_min', { minApp: 2.5 }),
      scopeEvent('m3', 'app_min', {}),
      scopeEvent('m4', 'app_min', null),
      scopeEvent('m5', 'app_min', { minApp: 0 }),
      scopeEvent('m6', 'app_min', { minApp: '0.2' }),
    ];
    expect(minAppOf(log)).toBeNull();
  });

  it('gates only when the minimum is above this build', () => {
    expect(appBelowMin([scopeEvent('m1', 'app_min', { minApp: '0.2.5' })], '0.2.5')).toBe(false);
    expect(appBelowMin([scopeEvent('m1', 'app_min', { minApp: '0.2.5' })], '0.10.0')).toBe(false);
    expect(appBelowMin([scopeEvent('m1', 'app_min', { minApp: '0.10.0' })], '0.9.9')).toBe(true);
  });

  it('a build whose own version cannot be read is treated as below any minimum (no money shown)', () => {
    expect(appBelowMin([scopeEvent('m1', 'app_min', { minApp: '0.2.5' })], '')).toBe(true);
    expect(appBelowMin([], '')).toBe(false);
  });

  it('atLeast: a minimum counts as written for this build only at this version or higher', () => {
    expect(minAtLeast([scopeEvent('m1', 'app_min', { minApp: '0.2.5' })], '0.2.5')).toBe(true);
    expect(minAtLeast([scopeEvent('m1', 'app_min', { minApp: '0.2.4' })], '0.2.5')).toBe(false);
    expect(minAtLeast([scopeEvent('m1', 'app_min', { minApp: 2 })], '0.2.5')).toBe(false);
    expect(minAtLeast([], '0.2.5')).toBe(false);
  });

  it('hasGroupMin: any semver minimum is the group\'s, lower or higher than this build; a whole number or none is not (answers/s28-gate-bump ก, PR 269 B1)', () => {
    expect(hasGroupMin([scopeEvent('m1', 'app_min', { minApp: '0.2.4' })])).toBe(true);
    expect(hasGroupMin([scopeEvent('m1', 'app_min', { minApp: '0.3.0' })])).toBe(true);
    expect(hasGroupMin([scopeEvent('m1', 'app_min', { minApp: 2 })])).toBe(false);
    expect(hasGroupMin([scopeEvent('m1', 'app_min', { minApp: 'x' })])).toBe(false);
    expect(hasGroupMin([])).toBe(false);
  });
});
