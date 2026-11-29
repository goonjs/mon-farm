/**
 * E01-S30: the app version from git, the same answer on every run.
 *
 *   node scripts/version.mjs compute             prints the version for HEAD
 *   node scripts/version.mjs apply               writes it into the 3 version files
 *   node scripts/version.mjs check <base>..<head>  exit 1 unless the range changes
 *                                                only version lines, to the computed number
 *   node scripts/version.mjs weights             exit 1 on a broken Weight rule,
 *                                                3 when no file has a Weight line yet
 *
 * Plain git and node, no GitHub API: runs in a GitHub Action or a cloud
 * session alike (owner, 2026-11-29). Rules live in versioning.mjs.
 *
 * Level history: walk the first-parent commits that touched docs/epics or
 * docs/stories, oldest first, reading only the files each one changed. The
 * level never goes down (S30-AC5): it is the highest level reached so far, and
 * patch counts the PRs after the commit that first reached it.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { checkWeights, isCountedPr, levelOf, parseDoc, scoreOf, setVersion, totalOf, versionOf } from './versioning.mjs';

const git = (args, input) =>
  execFileSync('git', args, { encoding: 'utf8', input, maxBuffer: 512 * 1024 * 1024 });

const DOCS = ['docs/epics', 'docs/stories'];
const EPIC = /^docs\/epics\/(e\d\d)-[^/]*\.md$/;
const STORY = /^docs\/stories\/((e\d\d)-[^/]*)\.md$/;
/** File -> how many leading `"version"` lines are the app's own. */
const VERSION_FILES = { 'package.json': 1, 'app.json': 1, 'package-lock.json': 2 };

const isDoc = (path) => EPIC.test(path) || STORY.test(path);

function toSets(docs) {
  const epics = [];
  const stories = [];
  for (const [path, d] of docs) {
    const e = EPIC.exec(path);
    if (e) epics.push({ id: e[1], ...d });
    const s = STORY.exec(path);
    if (s) stories.push({ id: s[1], epic: s[2], ...d });
  }
  return { epics, stories };
}

function levelNow(docs) {
  const { epics, stories } = toSets(docs);
  return levelOf(scoreOf(stories), totalOf(epics));
}

/** Blob text for each `<rev>:<path>`, in one git process. */
function readBlobs(specs) {
  if (specs.length === 0) return [];
  const out = execFileSync('git', ['cat-file', '--batch'], { input: specs.join('\n') + '\n', maxBuffer: 512 * 1024 * 1024 });
  const texts = [];
  let at = 0;
  for (let i = 0; i < specs.length; i++) {
    const nl = out.indexOf(10, at);
    const header = out.subarray(at, nl).toString();
    const size = Number(header.split(' ')[2]);
    texts.push(out.subarray(nl + 1, nl + 1 + size).toString('utf8'));
    at = nl + 1 + size + 1;
  }
  return texts;
}

/** The commit that first reached the highest level on HEAD's first-parent line. */
function levelHistory(rev) {
  const log = git(['log', '--first-parent', '--diff-merges=first-parent', '--reverse', '--no-renames',
    '--format=%x1e%H', '--name-status', rev, '--', ...DOCS]);
  const docs = new Map();
  let best = 0;
  let anchor = null;
  for (const block of log.split('\x1e').filter((b) => b.trim())) {
    const [sha, ...lines] = block.trim().split('\n');
    const changed = lines.map((l) => l.split('\t')).filter(([, p]) => p && isDoc(p));
    for (const [st, p] of changed) if (st === 'D') docs.delete(p);
    const reads = changed.filter(([st]) => st !== 'D').map(([, p]) => p);
    readBlobs(reads.map((p) => `${sha}:${p}`)).forEach((text, i) => docs.set(reads[i], parseDoc(text)));
    // A commit whose Weight lines break the rules does not count: the level
    // never comes down, so one bad commit must not lift it for good.
    const { epics, stories } = toSets(docs);
    if (checkWeights(epics, stories).length > 0) continue;
    const level = levelNow(docs);
    if (level > best) {
      best = level;
      anchor = sha;
    }
  }
  return { level: best, anchor, docs };
}

function compute(rev = 'HEAD') {
  // A shallow clone hides older history and gives a smaller patch number.
  if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') {
    console.error('version: this is a shallow clone, the number would be wrong. Run: git fetch --unshallow');
    process.exit(1);
  }
  const { level, anchor, docs } = levelHistory(rev);
  const raw = levelNow(docs);
  if (raw < level) console.error(`version: score is at level ${raw}, keeping level ${level} (S30-AC5)`);
  const subjects = git(['log', '--first-parent', '--format=%s', anchor ? `${anchor}..${rev}` : rev]).split('\n');
  return versionOf(level, subjects.filter(isCountedPr).length);
}

function weightsOnDisk() {
  const paths = git(['ls-files', ...DOCS]).split('\n').filter(isDoc);
  return toSets(paths.map((p) => [p, parseDoc(readFileSync(p, 'utf8'))]));
}

/** `text` with the app's own version fields set to `version`; throws if they are not where expected. */
function withVersion(file, text, version) {
  const next = setVersion(text, version, VERSION_FILES[file]);
  const j = JSON.parse(next);
  const got = file === 'app.json' ? [j.expo?.version] : file === 'package-lock.json' ? [j.version, j.packages?.['']?.version] : [j.version];
  if (got.some((v) => v !== version)) throw new Error(`${file}: version lines are not where expected`);
  return next;
}

function apply(version) {
  for (const file of Object.keys(VERSION_FILES)) writeFileSync(file, withVersion(file, readFileSync(file, 'utf8'), version));
}

/**
 * Passes only when head is the merge base with the app's version fields set
 * to the computed number, byte for byte (review B1: any other "version" line,
 * such as a dependency's in the lockfile, fails). The merge base, not the
 * base tip, so dev moving on is not a failure (review N3).
 */
function check(range) {
  const [base, head] = range.split('..');
  const errors = [];
  const mb = git(['merge-base', base, head]).trim();
  const files = git(['diff', '--name-only', mb, head]).split('\n').filter(Boolean);
  if (files.length === 0) errors.push('nothing changed');
  for (const f of files) if (!(f in VERSION_FILES)) errors.push(`${f}: not a version file`);
  const want = compute(head);
  for (const file of Object.keys(VERSION_FILES)) {
    let expected;
    try {
      expected = withVersion(file, git(['show', `${mb}:${file}`]), want);
    } catch (e) {
      errors.push(e.message);
      continue;
    }
    if (git(['show', `${head}:${file}`]) !== expected) {
      errors.push(`${file}: must change only the app's version lines, to ${want}`);
    }
  }
  return errors;
}

const [cmd, arg] = process.argv.slice(2);

if (cmd === 'compute') {
  console.log(compute());
} else if (cmd === 'apply') {
  const v = compute();
  apply(v);
  console.log(v);
} else if (cmd === 'check') {
  const errors = check(arg ?? '');
  errors.forEach((e) => console.error(`version check: ${e}`));
  if (errors.length === 0) console.log('version check: ok');
  process.exit(errors.length ? 1 : 0);
} else if (cmd === 'weights') {
  const { epics, stories } = weightsOnDisk();
  if ([...epics, ...stories].every((d) => d.weight === null)) {
    console.error('weights: no Weight lines yet');
    process.exit(3);
  }
  const errors = checkWeights(epics, stories);
  errors.forEach((e) => console.error(`weights: ${e}`));
  if (errors.length === 0) console.log('weights: ok');
  process.exit(errors.length ? 1 : 0);
} else {
  console.error('usage: version.mjs compute | apply | check <base>..<head> | weights');
  process.exit(2);
}
