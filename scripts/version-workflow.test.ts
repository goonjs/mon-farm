import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// E01-S30 AC13-AC17, AC19: where the version steps sit in the workflows.
const dir = join(resolve(__dirname, '..'), '.github', 'workflows');
const read = (f: string) => readFileSync(join(dir, f), 'utf8').replace(/\s+#.*$/gm, '');

describe('deploy-dev.yml version step', () => {
  const text = read('deploy-dev.yml');
  const at = (s: string) => text.indexOf(s);

  it('sets the version before npm ci and the build', () => {
    expect(at('scripts/version.mjs apply')).toBeGreaterThan(-1);
    expect(at('scripts/version.mjs apply')).toBeLessThan(at('run: npm ci'));
    expect(at('run: npm ci')).toBeLessThan(at('npm run build:web'));
  });
  it('can push the version commit and reads full history', () => {
    expect(text).toMatch(/contents: write/);
    expect(text).toMatch(/fetch-depth: 0/);
    expect(text).toMatch(/git push -q origin HEAD:dev/);
    expect(text).toMatch(/chore\(version\): \$\{version\}/);
  });
  it('stays off until Weight lines exist, tries 3 times, then posts BLOCKED', () => {
    expect(text).toMatch(/version\.mjs weights[\s\S]*= 3 \]/);
    expect(text).toMatch(/for try in 1 2 3/);
    expect(text).toMatch(/notify\.sh alerts --need blocked --mention 398028551888306178/);
  });
});

describe('deploy-prod.yml', () => {
  const text = read('deploy-prod.yml');
  it('commits the changelog only: the version comes from package.json (S30-Q4)', () => {
    expect(text).toMatch(/git add CHANGELOG\.md\n/);
    expect(text).not.toMatch(/git add package\.json/);
  });
});

describe('ci.yml', () => {
  const text = read('ci.yml');
  it('checks Weight lines, passing while none exist', () => {
    expect(text).toMatch(/node scripts\/version\.mjs weights \|\| \[ "\$\?" = 3 \]/);
  });
  it('checks a chore/version- PR with the script', () => {
    expect(text).toMatch(/startsWith\(github\.head_ref, 'chore\/version-'\)[\s\S]*?node scripts\/version\.mjs check/);
  });
});
