import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * No screen decides "what to ask when the position changes" on its own. The
 * answer is `moveQuestion` (src/core/sale-move.ts). `openBasketIn` may be read
 * only where it answers a different question: the counter's "waiting at its
 * own point" and the backfill page's own carried-basket question (E04-S26).
 */
const ALLOWED_OPEN_BASKET_USERS = new Set(['src/v2/sale/count.ts', 'src/v2/sale/backfill-screen.tsx']);

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : /\.tsx?$/.test(d.name) && !/\.test\./.test(d.name) ? [join(dir, d.name)] : []));

describe('one decision for the move question', () => {
  const v2 = files('src/v2').concat(files('src/app'));
  it('no screen calls openBasketIn outside the two allowed places', () => {
    const offenders = v2.filter((f) => /\bopenBasketIn\(/.test(readFileSync(f, 'utf8')) && !ALLOWED_OPEN_BASKET_USERS.has(f.replace(/\\/g, '/')));
    expect(offenders).toEqual([]);
  });
  it('the counter and the picker take the question from moveQuestion / planMove', () => {
    expect(readFileSync('src/v2/sale/count.ts', 'utf8')).toMatch(/moveQuestion\(/);
    expect(readFileSync('src/v2/sale/point-screen.tsx', 'utf8')).toMatch(/planMove\(/);
    expect(readFileSync('src/v2/sale/move.ts', 'utf8')).toMatch(/planMove\(/);
  });
  it('no screen re-derives it by comparing the open basket\'s point with the destination', () => {
    const offenders = v2.filter((f) => /open\w*\.pointId\s*!==\s*pointId/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
