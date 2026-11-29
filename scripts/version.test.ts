import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkWeights,
  isCountedPr,
  levelOf,
  parseDoc,
  scoreOf,
  setVersion,
  totalOf,
  versionOf,
} from './versioning.mjs';

// E01-S30: the app version is 0.<level>.<PRs since the level last rose>,
// where the level is every 10% of the release weight that is Done.

describe('parseDoc', () => {
  it('reads Status and Weight', () => {
    expect(parseDoc('# Story: x\n\nStatus: Done (merged #1)\nWeight: 2.5\n')).toEqual({ status: 'Done', weight: 2.5 });
  });
  it('reads Weight 0 with the after-1.0 note', () => {
    expect(parseDoc('Status: Draft\nWeight: 0 (หลัง 1.0)\n')).toEqual({ status: 'Draft', weight: 0 });
  });
  it('gives null when there is no Weight line', () => {
    expect(parseDoc('Status: Ready\n').weight).toBeNull();
  });
  it('reads the Thai epic status line', () => {
    expect(parseDoc('# Epic\n\nสถานะ: Draft\nWeight: 20\n')).toEqual({ status: 'Draft', weight: 20 });
  });
});

const epic = (id: string, weight: number | null) => ({ id, weight });
const story = (id: string, status: string, weight: number | null) => ({ id, epic: id.slice(0, 3), status, weight });

describe('scoreOf', () => {
  it('counts Done stories only', () => {
    const stories = [story('e01-s01', 'Done', 10), story('e01-s02', 'Review', 10), story('e02-s01', 'Done', 3.25)];
    expect(scoreOf(stories)).toBe(13.25);
  });
});

describe('levelOf', () => {
  it('is every 10%', () => {
    expect(levelOf(0, 100)).toBe(0);
    expect(levelOf(9.99, 100)).toBe(0);
    expect(levelOf(10, 100)).toBe(1);
    expect(levelOf(23, 100)).toBe(2);
    expect(levelOf(99.99, 100)).toBe(9);
    expect(levelOf(100, 100)).toBe(10);
  });
  it('does not lose a level to floating point', () => {
    expect(levelOf(0.1 + 0.2 + 9.7, 100)).toBe(1);
  });
  it('divides by the epic total read from the files, not a fixed 100', () => {
    expect(levelOf(30, 150)).toBe(2);
    expect(levelOf(150, 150)).toBe(10);
    expect(levelOf(0, 0)).toBe(0);
  });
});

describe('versionOf', () => {
  it('is 0.<level>.<patch> before 1.0', () => {
    expect(versionOf(2, 14)).toBe('0.2.14');
  });
  it('is 1.0.<patch> at 100%', () => {
    expect(versionOf(10, 3)).toBe('1.0.3');
  });
});

describe('isCountedPr', () => {
  it('counts squash and merge-commit PRs', () => {
    expect(isCountedPr('feat(e04-s26): backfill any time, per point (#239)')).toBe(true);
    expect(isCountedPr('Merge pull request #12 from goonjs/feature/x')).toBe(true);
  });
  it('skips direct commits', () => {
    expect(isCountedPr('fix: hand commit')).toBe(false);
  });
  it('skips version-only commits and PRs (S30-Q5)', () => {
    expect(isCountedPr('chore(version): 0.3.4')).toBe(false);
    expect(isCountedPr('chore(version): 0.3.4 (#300)')).toBe(false);
  });
  it('skips the Deploy Prod release commit', () => {
    expect(isCountedPr('chore(release): v0.3.4')).toBe(false);
  });
  it('skips hotfix back-merges (S30-Q5)', () => {
    expect(isCountedPr('chore: back-merge main into dev (#301)')).toBe(false);
    expect(isCountedPr('chore: back-merge main into dev (conflicts) (#302)')).toBe(false);
    expect(isCountedPr('Merge pull request #303 from goonjs/main')).toBe(false);
  });
});

describe('checkWeights', () => {
  const epics = [epic('e01', 60), epic('e02', 40), epic('e07', 0)];
  const ok = [
    story('e01-s01', 'Done', 30),
    story('e01-s02', 'Draft', 30),
    story('e01-s03', 'Cancelled', 0),
    story('e02-s01', 'Ready', 40),
    story('e07-s01', 'Draft', 0),
  ];
  it('passes a valid set', () => {
    expect(checkWeights(epics, ok)).toEqual([]);
  });
  it('allows 0.01 of rounding per epic', () => {
    const thirds = [story('e01-s01', 'Done', 20), story('e01-s02', 'Done', 20), story('e01-s03', 'Draft', 19.99), story('e02-s01', 'Ready', 40)];
    expect(checkWeights(epics, thirds)).toEqual([]);
  });
  it('takes any epic total from the files (a new epic is a data-only PR)', () => {
    const more = [...epics, epic('e17', 20)];
    expect(checkWeights(more, [...ok, story('e17-s01', 'Draft', 20)])).toEqual([]);
  });
  it('lets an epic with no story yet pass: 0% of it, still in the total (lead 7, 2026-11-29)', () => {
    expect(checkWeights([...epics, epic('e17', 6)], ok)).toEqual([]);
    expect(levelOf(scoreOf(ok), totalOf([...epics, epic('e17', 6)]))).toBe(2);
  });
  it('still needs an epic with one story or more to add up', () => {
    expect(checkWeights([...epics, epic('e17', 6)], [...ok, story('e17-s01', 'Draft', 0)]).join()).toMatch(/e17/);
  });
  it('needs a total above 0', () => {
    expect(checkWeights([epic('e01', 0)], [story('e01-s01', 'Draft', 0)]).join()).toMatch(/total/);
  });
  it('needs a Weight line in every epic and story', () => {
    expect(checkWeights([epic('e01', null), epic('e02', 40)], ok).join()).toMatch(/e01.*Weight/);
    expect(checkWeights(epics, [...ok, story('e02-s02', 'Draft', null)]).join()).toMatch(/e02-s02.*Weight/);
  });
  it('needs stories to add up to their epic', () => {
    expect(checkWeights(epics, ok.map((s) => (s.id === 'e01-s02' ? { ...s, weight: 20 } : s))).join()).toMatch(/e01/);
  });
  it('keeps Cancelled, Superseded and Deferred at 0', () => {
    for (const status of ['Cancelled', 'Superseded', 'Deferred']) {
      const bad = [...ok.filter((s) => s.id !== 'e01-s02'), story('e01-s02', status, 30)];
      expect(checkWeights(epics, bad).join(), status).toMatch(/e01-s02/);
    }
  });
  it('rejects a story whose epic has no file', () => {
    expect(checkWeights(epics, [...ok, story('e99-s01', 'Draft', 0)]).join()).toMatch(/e99/);
  });
});

describe('setVersion', () => {
  it('changes only the version lines', () => {
    const pkg = '{\n  "name": "mon-farm",\n  "version": "0.1.0",\n  "dependencies": {\n    "x": "0.1.0"\n  }\n}\n';
    expect(setVersion(pkg, '0.4.2')).toBe(pkg.replace('"version": "0.1.0"', '"version": "0.4.2"'));
  });
  it('changes the two root lines of a lockfile and nothing else', () => {
    const lock = '{\n  "name": "mon-farm",\n  "version": "0.1.0",\n  "packages": {\n    "": {\n      "name": "mon-farm",\n      "version": "0.1.0"\n    },\n    "node_modules/a": {\n      "version": "0.1.0"\n    }\n  }\n}\n';
    const out = JSON.parse(setVersion(lock, '0.4.2', 2));
    expect(out.version).toBe('0.4.2');
    expect(out.packages[''].version).toBe('0.4.2');
    expect(out.packages['node_modules/a'].version).toBe('0.1.0');
  });
});

// The CLI against a throwaway git repo: history, idempotence, apply, check.
const cli = resolve(__dirname, 'version.mjs');

describe('version.mjs on a git repo', () => {
  let dir: string;
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const run = (...args: string[]) => execFileSync('node', [cli, ...args], { cwd: dir, encoding: 'utf8' }).trim();
  const runFail = (...args: string[]) => {
    try {
      execFileSync('node', [cli, ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
      return null;
    } catch (e) {
      return e as { status: number; stderr: string };
    }
  };
  const write = (path: string, text: string) => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const commit = (subject: string) => {
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', subject);
  };
  const storyFile = (status: string, weight: number) => `# Story\n\nStatus: ${status}\nWeight: ${weight}\n`;
  const json = (path: string) => JSON.parse(readFileSync(join(dir, path), 'utf8'));

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'version-'));
    git('init', '-q', '-b', 'dev');
    git('config', 'user.email', 't@example.com');
    git('config', 'user.name', 't');
    write('package.json', '{\n  "name": "mon-farm",\n  "version": "0.1.0"\n}\n');
    write('app.json', '{\n  "expo": {\n    "name": "x",\n    "version": "0.1.0"\n  }\n}\n');
    write('package-lock.json', '{\n  "name": "mon-farm",\n  "version": "0.1.0",\n  "packages": {\n    "": {\n      "version": "0.1.0"\n    },\n    "node_modules/a": {\n      "version": "1.2.3"\n    }\n  }\n}\n');
    write('docs/epics/e01-a.md', '# Epic\n\nสถานะ: Draft\nWeight: 100\n');
    write('docs/epics/README.md', '# Epics\n');
    write('docs/stories/README.md', '# Stories\n');
    for (let i = 1; i <= 10; i++) write(`docs/stories/e01-s${String(i).padStart(2, '0')}-x.md`, storyFile('Draft', 10));
    commit('docs: weights');
  });

  const done = (n: number, subject: string) => {
    write(`docs/stories/e01-s${String(n).padStart(2, '0')}-x.md`, storyFile('Done', 10));
    commit(subject);
  };

  it('weights passes on the fixture', () => {
    expect(run('weights')).toMatch(/ok/);
  });

  it('counts PRs since the level last rose, and resets on a rise', () => {
    expect(run('compute')).toBe('0.0.0');
    commit('feat: a (#2)');
    commit('fix: b (#3)');
    commit('fix: direct commit');
    expect(run('compute')).toBe('0.0.2');
    done(1, 'docs: s01 done (#4)');
    expect(run('compute')).toBe('0.1.0');
    commit('feat: c (#5)');
    expect(run('compute')).toBe('0.1.1');
  });

  it('is the same on every run, and ignores its own bump commit', () => {
    commit('feat: a (#2)');
    const first = run('compute');
    expect(run('compute')).toBe(first);
    run('apply');
    commit(`chore(version): ${first}`);
    expect(run('compute')).toBe(first);
  });

  it('keeps the level when a Done story is reopened (S30-AC5)', () => {
    done(1, 'docs: s01 done (#2)');
    done(2, 'docs: s02 done (#3)');
    commit('feat: a (#4)');
    expect(run('compute')).toBe('0.2.1');
    write('docs/stories/e01-s02-x.md', storyFile('In Progress', 10));
    commit('docs: reopen s02 (#5)');
    expect(run('compute')).toBe('0.2.2');
  });

  it('counts the first-parent line only', () => {
    git('switch', '-q', '-c', 'feature/x');
    commit('feat: inside a branch');
    commit('fix: inside a branch too');
    git('switch', '-q', 'dev');
    git('merge', '-q', '--no-ff', 'feature/x', '-m', 'Merge pull request #2 from goonjs/feature/x');
    expect(run('compute')).toBe('0.0.1');
  });

  it('adds a new epic from the files alone: the total grows, the level holds', () => {
    done(1, 'docs: s01 done (#2)');
    done(2, 'docs: s02 done (#3)');
    done(3, 'docs: s03 done (#4)');
    expect(run('compute')).toBe('0.3.0');
    write('docs/epics/e17-new.md', '# Epic\n\nสถานะ: Draft\nWeight: 50\n');
    for (let i = 1; i <= 5; i++) write(`docs/stories/e17-s0${i}-x.md`, storyFile('Draft', 10));
    commit('docs: add e17 (#5)');
    expect(run('weights')).toMatch(/ok/);
    expect(run('compute')).toBe('0.3.1');
    for (let i = 4; i <= 6; i++) done(i, `docs: s0${i} done (#${i + 2})`);
    for (let i = 1; i <= 2; i++) {
      write(`docs/stories/e17-s0${i}-x.md`, storyFile('Done', 10));
      commit(`docs: e17-s0${i} done (#${i + 8})`);
    }
    // 80 of 150 is 53%: level 5.
    expect(run('compute')).toBe('0.5.0');
  });

  it('an epic with no story keeps its points in the total, so the level is lower (review, epic with no story)', () => {
    write('docs/epics/e17-new.md', '# Epic\n\nสถานะ: Draft\nWeight: 100\n');
    commit('docs: add e17 without stories (#2)');
    expect(run('weights')).toMatch(/ok/);
    done(1, 'docs: s01 done (#3)');
    done(2, 'docs: s02 done (#4)');
    // 20 of 200 is 10%: level 1 (it would be 2 if e17 were left out of the total).
    expect(run('compute')).toBe('0.1.0');
  });

  it('reaches 1.0 at 100%', () => {
    for (let i = 1; i <= 10; i++) done(i, `docs: s${i} done (#${i + 1})`);
    commit('feat: after (#20)');
    expect(run('compute')).toBe('1.0.1');
  });

  it('apply writes the three files', () => {
    commit('feat: a (#2)');
    run('apply');
    expect(json('package.json').version).toBe('0.0.1');
    expect(json('app.json').expo.version).toBe('0.0.1');
    expect(json('package-lock.json').version).toBe('0.0.1');
    expect(json('package-lock.json').packages[''].version).toBe('0.0.1');
  });

  it('check passes a version-only change with the computed number', () => {
    commit('feat: a (#2)');
    const base = git('rev-parse', 'HEAD');
    run('apply');
    commit('chore(version): 0.0.1');
    expect(runFail('check', `${base}..HEAD`)).toBeNull();
  });

  it('check fails when anything but a version line changes', () => {
    commit('feat: a (#2)');
    const base = git('rev-parse', 'HEAD');
    run('apply');
    write('package.json', readFileSync(join(dir, 'package.json'), 'utf8').replace('"name": "mon-farm"', '"name": "other"'));
    commit('chore(version): 0.0.1');
    const err = runFail('check', `${base}..HEAD`);
    expect(err?.status).toBe(1);
    expect(err?.stderr).toMatch(/version line/);
  });

  it('check fails when another file changes', () => {
    commit('feat: a (#2)');
    const base = git('rev-parse', 'HEAD');
    run('apply');
    write('src.ts', 'x');
    commit('chore(version): 0.0.1');
    expect(runFail('check', `${base}..HEAD`)?.stderr).toMatch(/src\.ts/);
  });

  it('check fails when a dependency version in the lockfile changes too (review B1)', () => {
    commit('feat: a (#2)');
    const base = git('rev-parse', 'HEAD');
    run('apply');
    write('package-lock.json', readFileSync(join(dir, 'package-lock.json'), 'utf8').replace('"version": "1.2.3"', '"version": "9.9.9"'));
    commit('chore(version): 0.0.1');
    const err = runFail('check', `${base}..HEAD`);
    expect(err?.status).toBe(1);
    expect(err?.stderr).toMatch(/package-lock\.json/);
  });

  it('check compares with the merge base when dev moved on (review N3)', () => {
    commit('feat: a (#2)');
    const base = git('rev-parse', 'HEAD');
    git('switch', '-q', '-c', 'chore/version-0.0.1');
    run('apply');
    commit('chore(version): 0.0.1');
    git('switch', '-q', 'dev');
    write('other.ts', 'x');
    commit('feat: b (#3)');
    const devTip = git('rev-parse', 'HEAD');
    expect(runFail('check', `${devTip}..chore/version-0.0.1`)).toBeNull();
    expect(base).not.toBe(devTip);
  });

  it('refuses a shallow clone instead of giving a wrong number (review B2)', () => {
    commit('feat: a (#2)');
    commit('feat: b (#3)');
    const shallow = mkdtempSync(join(tmpdir(), 'version-shallow-'));
    execFileSync('git', ['clone', '-q', '--depth', '1', `file://${dir}`, shallow]);
    let err: { status: number; stderr: string } | null = null;
    try {
      execFileSync('node', [cli, 'compute'], { cwd: shallow, encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      err = e as { status: number; stderr: string };
    }
    expect(err?.status).toBe(1);
    expect(err?.stderr).toMatch(/git fetch --unshallow/);
  });

  it('a commit whose Weight lines are broken does not move the level (review N1)', () => {
    write('docs/epics/e01-a.md', '# Epic\n\nสถานะ: Draft\nWeight: 20\n');
    done(1, 'docs: broken total (#2)');
    expect(runFail('weights')?.status).toBe(1);
    expect(run('compute')).toBe('0.0.1');
    write('docs/epics/e01-a.md', '# Epic\n\nสถานะ: Draft\nWeight: 100\n');
    commit('docs: fix total (#3)');
    expect(run('compute')).toBe('0.1.0');
  });

  it('check fails when the number is not the computed one', () => {
    commit('feat: a (#2)');
    const base = git('rev-parse', 'HEAD');
    for (const f of ['package.json', 'app.json', 'package-lock.json']) {
      write(f, readFileSync(join(dir, f), 'utf8').replaceAll('"version": "0.1.0"', '"version": "0.9.0"'));
    }
    commit('chore(version): 0.9.0');
    expect(runFail('check', `${base}..HEAD`)?.stderr).toMatch(/0\.0\.1/);
  });

  it('weights exits 3 before any Weight line exists, 1 when the lines are wrong', () => {
    write('docs/epics/e01-a.md', '# Epic\n\nสถานะ: Draft\n');
    for (let i = 1; i <= 10; i++) write(`docs/stories/e01-s${String(i).padStart(2, '0')}-x.md`, '# Story\n\nStatus: Draft\n');
    commit('docs: no weights');
    expect(runFail('weights')?.status).toBe(3);
    write('docs/epics/e01-a.md', '# Epic\n\nสถานะ: Draft\nWeight: 90\n');
    commit('docs: half weights');
    expect(runFail('weights')?.status).toBe(1);
  });
});
