import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

// E01-S30 (S30-Q4 ก): Deploy Prod no longer computes the version. It tags the
// number already in package.json and still writes the changelog.
const cli = resolve(__dirname, 'release.mjs');

describe('release.mjs plan/apply', () => {
  let dir: string;
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const run = (...args: string[]) => execFileSync('node', [cli, ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();
  const pkg = (v: string) => `{\n  "name": "mon-farm",\n  "version": "${v}"\n}\n`;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'release-'));
    git('init', '-q', '-b', 'dev');
    git('config', 'user.email', 't@example.com');
    git('config', 'user.name', 't');
    writeFileSync(join(dir, 'package.json'), pkg('0.3.4'));
    git('add', '-A');
    git('commit', '-q', '-m', 'feat: first (#1)');
  });

  it('plans the version that is in package.json, even after a feat', () => {
    expect(run('plan')).toBe('version=0.3.4\nprevious=');
  });

  it('refuses when that version is already tagged', () => {
    git('tag', '-a', 'v0.3.4', '-m', 'v0.3.4');
    git('commit', '-q', '--allow-empty', '-m', 'fix: later (#2)');
    expect(() => run('plan')).toThrow(/v0\.3\.4/);
  });

  it('apply writes the changelog and leaves package.json alone', () => {
    git('commit', '-q', '--allow-empty', '-m', 'feat(sale): add total (#2)');
    run('apply');
    expect(readFileSync(join(dir, 'package.json'), 'utf8')).toBe(pkg('0.3.4'));
    expect(readFileSync(join(dir, 'CHANGELOG.md'), 'utf8')).toMatch(/## 0\.3\.4[\s\S]*add total/);
    expect(existsSync(join(dir, 'RELEASE_NOTES.md'))).toBe(true);
  });
});
