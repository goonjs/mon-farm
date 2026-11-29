/**
 * E01-S30 version rules, pure: no git, no files. `version.mjs` feeds them.
 *
 * The app version is 0.<level>.<patch>:
 * - level = every 10% of the release weight whose stories are Done; 100% is
 *   1.0. The total is the sum of the epic Weight lines, read from the files,
 *   so adding an epic is a data-only PR (lead, 2026-11-29).
 * - patch = PRs merged into dev since the level last rose.
 *
 * Every epic and story file carries `Weight: <points>`; only `Status: Done`
 * counts. Cancelled, Superseded and Deferred stay at 0 (story S30-AC1..AC3).
 */

const TOLERANCE = 0.01;
const ZERO_STATUSES = ['Cancelled', 'Superseded', 'Deferred'];

/** Status word and Weight of one epic or story file. Weight is null when the line is missing. */
export function parseDoc(text) {
  const status = /^(?:Status|สถานะ):\s*([A-Za-z]+)/m.exec(text)?.[1] ?? null;
  const w = /^Weight:\s*([0-9]+(?:\.[0-9]+)?)/m.exec(text);
  return { status, weight: w ? Number(w[1]) : null };
}

/** Hundredths, so sums of 2-decimal weights do not drift. */
const cents = (n) => Math.round(n * 100);

export function scoreOf(stories) {
  return cents(stories.filter((s) => s.status === 'Done').reduce((sum, s) => sum + (s.weight ?? 0), 0)) / 100;
}

/** Sum of the epic weights: the 100% mark. */
export function totalOf(epics) {
  return cents(epics.reduce((sum, e) => sum + (e.weight ?? 0), 0)) / 100;
}

/** 0..9 before 1.0, 10 at 100% of `total`. No total yet = 0. */
export function levelOf(score, total) {
  if (!(total > 0)) return 0;
  return Math.min(10, Math.floor((cents(score) * 10) / cents(total) + 1e-9));
}

export function versionOf(level, patch) {
  return level >= 10 ? `1.0.${patch}` : `0.${level}.${patch}`;
}

/**
 * A first-parent commit on dev that is a merged PR and counts toward patch.
 * Not counted (S30-Q5 ก): version-only commits and PRs, the Deploy Prod
 * release commit, and hotfix back-merges (main -> dev).
 */
export function isCountedPr(subject) {
  if (/^chore\(version\):/.test(subject) || /^chore\(release\):/.test(subject)) return false;
  if (/^chore: back-merge main into dev\b/.test(subject)) return false;
  if (/^Merge pull request #\d+ from [^/\s]+\/main$/.test(subject)) return false;
  return /\(#\d+\)$/.test(subject) || /^Merge pull request #\d+ /.test(subject);
}

/** Every broken Weight rule, as readable lines. Empty = valid. */
export function checkWeights(epics, stories) {
  const errors = [];
  const byEpic = new Map(epics.map((e) => [e.id, e]));
  for (const e of epics) if (e.weight === null) errors.push(`${e.id}: epic has no Weight line`);
  if (!(totalOf(epics) > 0)) errors.push('epic total is 0: no release weight to count');

  const sums = new Map();
  for (const s of stories) {
    if (!byEpic.has(s.epic)) errors.push(`${s.id}: no epic file for ${s.epic}`);
    if (s.weight === null) {
      errors.push(`${s.id}: story has no Weight line`);
      continue;
    }
    if (ZERO_STATUSES.includes(s.status) && s.weight > 0) errors.push(`${s.id}: ${s.status} must be Weight 0`);
    sums.set(s.epic, (sums.get(s.epic) ?? 0) + s.weight);
  }
  // An epic with no story file yet passes: its points wait at 0% but stay in
  // the total (lead 7, 2026-11-29). Once it has one story, they must add up.
  const withStories = new Set(stories.map((s) => s.epic));
  for (const e of epics) {
    if (e.weight === null || !withStories.has(e.id)) continue;
    const sum = cents(sums.get(e.id) ?? 0) / 100;
    if (Math.abs(sum - e.weight) > TOLERANCE + 1e-9) errors.push(`${e.id}: stories add up to ${sum}, epic is ${e.weight}`);
  }
  return errors;
}

/** Replace the first `count` `"version": "…"` values, leaving every other byte alone. */
export function setVersion(text, version, count = 1) {
  let left = count;
  return text.replace(/"version": "[^"]*"/g, (m) => (left-- > 0 ? `"version": "${version}"` : m));
}
