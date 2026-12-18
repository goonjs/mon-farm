import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * No screen decides "what to ask when the position changes" on its own. The
 * answer is `moveQuestion` (src/core/sale-move.ts). `openBasketIn` may be read
 * only where it answers a different question: the counter's "waiting at its
 * own point" and the backfill page's own carried-basket question (E04-S26).
 *
 * Scans every source file under src/ except src/core and tests. The checks are
 * exported-shaped (`offenders`) so one test can plant a bypass and see it caught.
 */
const ALLOWED_OPEN_BASKET_USERS = new Set(['src/v2/sale/count.ts', 'src/v2/sale/backfill-screen.tsx']);
/** `x.pointId === pointId` is the counter's "waiting at its own point"; only there. */
const ALLOWED_SAME_POINT_TEST = new Set(['src/v2/sale/count.ts']);

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const path = join(dir, d.name).replace(/\\/g, '/');
    if (d.isDirectory()) return path === 'src/core' ? [] : files(path);
    return /\.(ts|tsx|js|jsx)$/.test(d.name) && !/\.test\./.test(d.name) && !path.includes('__tests__') ? [path] : [];
  });

const OPEN_BASKET = /\bopenBasketIn\b/; // also catches `import { openBasketIn as x }` and `bridge.openBasketIn`
// `a.pointId !== pointId`, `pointId !== a.pointId`, `!=`, and the `!(a.pointId === pointId)` form
const DIFFERENT_POINT = /(\.pointId\s*!==?\s*pointId\b)|((?<![\w.])pointId\s*!==?\s*\w+\.pointId\b)|(!\(\s*(\w+\.pointId\s*===?\s*pointId\b|(?<![\w.])pointId\s*===?\s*\w+\.pointId\b)\s*\))/;
const SAME_POINT = /(\bopen\w*\.pointId\s*===?\s*pointId\b)|((?<![\w.])pointId\s*===?\s*open\w*\.pointId\b)/;

export function offenders(sources: ReadonlyMap<string, string>) {
  const out: string[] = [];
  for (const [file, text] of sources) {
    if (OPEN_BASKET.test(text) && !ALLOWED_OPEN_BASKET_USERS.has(file)) out.push(`${file}: reads openBasketIn`);
    if (DIFFERENT_POINT.test(text)) out.push(`${file}: re-derives "the open basket is at another point"`);
    else if (SAME_POINT.test(text) && !ALLOWED_SAME_POINT_TEST.has(file)) out.push(`${file}: compares the open basket's point with the destination`);
  }
  return out;
}

const load = () => new Map(files('src').map((f) => [f, readFileSync(f, 'utf8')]));

describe('one decision for the move question', () => {
  it('no screen or store decides it outside moveQuestion', () => {
    const found = offenders(load()); expect(found).toEqual([]);
  });

  it('the counter and the picker take the question from moveQuestion / planMove', () => {
    expect(readFileSync('src/v2/sale/count.ts', 'utf8')).toMatch(/moveQuestion\(/);
    expect(readFileSync('src/v2/sale/point-screen.tsx', 'utf8')).toMatch(/planMove\(/);
    expect(readFileSync('src/v2/sale/move.ts', 'utf8')).toMatch(/planMove\(/);
  });

  describe('the guard itself catches a planted bypass (each form)', () => {
    const planted = (code: string) => offenders(new Map([...load(), ['src/v2/sale/planted.tsx', code]]));
    it.each([
      ['a direct read', "import { openBasketIn } from '../../core/bridge';"],
      ['an import alias', "import { openBasketIn as ob } from '../../core/bridge';"],
      ['a namespace read', "import * as bridge from '../../core/bridge'; bridge.openBasketIn();"],
      ['open.pointId !== pointId', 'const a = open.pointId !== pointId;'],
      ['reversed order', 'const a = pointId !== open.pointId;'],
      ['loose !=', 'const a = open.pointId != pointId;'],
      ['the !(a === b) form', 'const a = !(open.pointId === pointId);'],
      ['open.pointId === pointId outside the counter', 'const w = open.pointId === pointId;'],
      ['the !(b === a) form', 'const a = !(pointId === open.pointId);'],
    ])('%s', (_n, code) => {
      expect(planted(code).some((o) => o.startsWith('src/v2/sale/planted.tsx'))).toBe(true);
    });

    it('a planted file on disk is found by the real scan too (then removed)', () => {
      const dir = mkdtempSync(join(tmpdir(), 'guard-'));
      const file = join(dir, 'x.tsx');
      writeFileSync(file, 'const a = open.pointId !== pointId;');
      expect(offenders(new Map([[file, readFileSync(file, 'utf8')]]))).not.toEqual([]);
    });
  });
});
