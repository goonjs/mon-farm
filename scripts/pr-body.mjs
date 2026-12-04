#!/usr/bin/env node
// Builds a PR description from a small JSON spec (owner rule 2026-12-05).
// Usage: node scripts/pr-body.mjs spec.json > body.md
// Spec: {story, critical, agreement, why, how:[], what:[],
//        ac:[{text, done, proof}], evidence:[], tests:[], not_covered:[]}
import { readFileSync } from 'node:fs';

if (!process.argv[2]) {
  console.error('usage: node scripts/pr-body.mjs <spec.json>');
  process.exit(2);
}
const spec = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const list = (a) => (a || []).map((x) => `- ${x}`).join('\n') || '- none';
const ac = (spec.ac || [])
  .map((a) => (a.done ? `- ~~${a.text}~~ — ${a.proof || 'proven'}` : `- [ ] ${a.text} — **not met**`))
  .join('\n');
const open = (spec.ac || []).filter((a) => !a.done).length;

const out = [
  `**Story:** ${spec.story || '?'} · **Critical:** ${spec.critical || 'no'}`,
  spec.agreement ? `**Owner agreement:** ${spec.agreement}` : '',
  '',
  '## Why', spec.why || '?', '',
  '## How', list(spec.how), '',
  '## What', list(spec.what), '',
  `## Acceptance criteria${open ? ` (${open} not met)` : ''}`, ac || '- none', '',
  '## Evidence', list([...(spec.evidence || []), ...(spec.tests || [])]), '',
  '## Not covered', list(spec.not_covered),
].filter((l, i, a) => !(l === '' && a[i - 1] === ''));
process.stdout.write(out.join('\n') + '\n');
