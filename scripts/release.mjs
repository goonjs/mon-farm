/**
 * CLI around conventional.mjs, used by CI and the Deploy Prod workflow.
 *
 *   node scripts/release.mjs lint <base>..<head>   exit 1 on any bad commit
 *   node scripts/release.mjs plan                  prints the version to release
 *   node scripts/release.mjs apply                 writes CHANGELOG.md + RELEASE_NOTES.md
 *
 * The version is the one already in package.json (E01-S30, S30-Q4 ก: Deploy
 * Dev sets it from scripts/version.mjs; Deploy Prod no longer bumps it). The
 * changelog still comes from the commits since the latest v* tag (or all
 * history before the first release). `plan` refuses when that version is
 * already tagged. Stdout of `plan` is `KEY=value` lines, so a workflow can
 * append it straight to $GITHUB_OUTPUT.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { changelog, lintCommit } from './conventional.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

const SEP = '\x1e';
const END = '\x1f';

function commitsIn(range) {
  const raw = git('log', '--no-merges', `--format=%s${SEP}%b${END}`, range);
  return raw
    .split(END)
    .map((r) => r.replace(/^\n/, ''))
    .filter(Boolean)
    .map((r) => {
      const [subject, body = ''] = r.split(SEP);
      return { subject, body: body.trim() };
    });
}

const lastTag = () => {
  try {
    return git('describe', '--tags', '--abbrev=0', '--match', 'v*');
  } catch {
    return null;
  }
};

const sinceLastTag = () => {
  const tag = lastTag();
  return { tag, commits: commitsIn(tag ? `${tag}..HEAD` : 'HEAD') };
};

const [cmd, arg] = process.argv.slice(2);

if (cmd === 'lint') {
  const errors = commitsIn(arg).flatMap((c) => lintCommit(c));
  errors.forEach((e) => console.error(`commit lint: ${e}`));
  process.exit(errors.length ? 1 : 0);
}

if (cmd === 'plan' || cmd === 'apply') {
  const { tag, commits } = sinceLastTag();
  if (commits.length === 0) {
    console.error('nothing to release: no commits since ' + (tag ?? 'start'));
    process.exit(1);
  }
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  if (git('tag', '--list', `v${version}`)) {
    console.error(`nothing to release: v${version} is already tagged`);
    process.exit(1);
  }
  if (cmd === 'plan') {
    console.log(`version=${version}\nprevious=${tag ?? ''}`);
  } else {
    const entry = changelog(version, new Date().toISOString().slice(0, 10), commits);
    writeFileSync('RELEASE_NOTES.md', entry);
    const head = '# Changelog\n\n';
    const prev = existsSync('CHANGELOG.md') ? readFileSync('CHANGELOG.md', 'utf8').replace(head, '') : '';
    writeFileSync('CHANGELOG.md', head + entry + '\n' + prev);
  }
  process.exit(0);
}

console.error('usage: release.mjs lint <range> | plan | apply');
process.exit(2);
