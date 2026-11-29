import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// E01-S30 AC13-AC17, AC19: where the version steps sit in the workflows.
const dir = join(resolve(__dirname, '..'), '.github', 'workflows');
const read = (f: string) => readFileSync(join(dir, f), 'utf8').replace(/\s+#.*$/gm, '');

describe('deploy-dev.yml version step', () => {
  const text = read('deploy-dev.yml');
  const version = text.slice(text.indexOf('\n  version:'), text.indexOf('\n  deploy:'));
  const deploy = text.slice(text.indexOf('\n  deploy:'));

  it('has no write token at workflow level', () => {
    expect(text.slice(0, text.indexOf('\njobs:'))).not.toMatch(/contents: write/);
  });
  it('version job: write access, full history, and no npm (review B3)', () => {
    expect(version).toMatch(/contents: write/);
    expect(version).toMatch(/fetch-depth: 0/);
    expect(version).toMatch(/scripts\/version\.mjs apply/);
    expect(version).toMatch(/git push -q origin HEAD:dev/);
    expect(version).toMatch(/chore\(version\): \$\{version\}/);
    expect(version).not.toMatch(/npm /);
  });
  it('stays off until Weight lines exist, tries 3 times, then posts BLOCKED', () => {
    expect(version).toMatch(/version\.mjs weights[\s\S]*= 3 \]/);
    expect(version).toMatch(/for try in 1 2 3/);
    expect(version).toMatch(/notify\.sh alerts --need blocked --mention 398028551888306178/);
  });
  it('deploy job: read only, no stored token, builds dev after the version job (review B3)', () => {
    expect(deploy).toMatch(/needs: version/);
    expect(deploy).toMatch(/contents: read/);
    expect(deploy).not.toMatch(/contents: write/);
    expect(deploy).toMatch(/persist-credentials: false/);
    expect(deploy).toMatch(/ref: dev/);
    expect(deploy.indexOf('run: npm ci')).toBeLessThan(deploy.indexOf('npm run build:web'));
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
  it('checks Weight lines in the changes job, which runs for docs-only PRs too (review on #261)', () => {
    const changes = text.slice(text.indexOf('\n  changes:'), text.indexOf('\n  verify:'));
    expect(changes).toMatch(/node scripts\/version\.mjs weights/);
    expect(changes).not.toMatch(/npm ci/);
    expect(changes).not.toMatch(/\n    if:.*outputs\.code/);
    expect(text.slice(text.indexOf('\n  verify:'))).not.toMatch(/version\.mjs weights/);
  });
  it('checks Weight lines, passing while none exist', () => {
    expect(text).toMatch(/node scripts\/version\.mjs weights \|\| \[ "\$\?" = 3 \]/);
  });
  it('checks a chore/version- PR with the script', () => {
    expect(text).toMatch(/startsWith\(github\.head_ref, 'chore\/version-'\)[\s\S]*?node scripts\/version\.mjs check/);
  });
  it('a chore/version- PR must be titled chore(version): so it is not counted (review N4)', () => {
    expect(text).toMatch(/PR_TITLE: \$\{\{ github\.event\.pull_request\.title \}\}/);
    expect(text).toMatch(/"chore\(version\): "\*\)/);
  });
});
