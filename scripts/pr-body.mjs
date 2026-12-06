#!/usr/bin/env node
// Builds a PR description from a small JSON spec (owner rules 2026-12-05).
// Usage: node scripts/pr-body.mjs spec.json > body.md
// Spec (all optional except why):
//   story, critical,
//   decisions: [{what, why, options}]  // owner decisions in plain words, never a bare id or "ก (แนะนำ)"
//   why, how: [], what: [],
//   ac: [{text, done, proof: ["text" | {text, url}]}],
//   evidence: {before: [], after: [], notes: []},  // markdown: text, ![img](url), mermaid
//   not_covered: []
import { readFileSync } from 'node:fs';

if (!process.argv[2]) {
  console.error('usage: node scripts/pr-body.mjs <spec.json>');
  process.exit(2);
}
const s = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const list = (a) => (a && a.length ? a.map((x) => `- ${x}`).join('\n') : '- none');
const link = (p) => (typeof p === 'string' ? p : p.url ? `[${p.text}](${p.url})` : p.text);
// A ✔️ on every proof line (owner on #358, 2026-12-06: "Check are in each proof").
const proof = (ps) => {
  const a = (ps || []).map(link);
  return (a.length ? a : ['done']).map((x) => `✔️ ${x}`).join('<br>\n   ');
};
const ac = (s.ac || []).map((a, i) =>
  `${i + 1}. ${a.text}\n\n   ${a.done ? proof(a.proof) : '❌ **not met**'}`);
const open = (s.ac || []).filter((a) => !a.done).length;
const dec = (s.decisions || []).map((d) =>
  `- **${d.what}**${d.why ? `\n  Why: ${d.why}` : ''}${d.options ? `\n  Options weighed: ${d.options}` : ''}`);
const ev = s.evidence || {};

const out = [
  `**Story:** ${s.story || '?'} · **Critical:** ${s.critical || 'no'}`,
  '',
  '## Why', s.why || '?', '',
  ...(dec.length ? ['## Owner decisions this builds on', dec.join('\n'), ''] : []),
  '## How', list(s.how), '',
  '## What', list(s.what), '',
  `## Acceptance criteria${open ? ` (${open} not met)` : ''}`, ac.join('\n\n') || 'none', '',
  '## Evidence',
  '🕕 **Before**', '', (ev.before || ['none']).join('\n\n'), '',
  '✔️ **After**', '', (ev.after || ['none']).join('\n\n'), '',
  ...(ev.notes && ev.notes.length ? ['ℹ️ ' + ev.notes.join('\n\nℹ️ '), ''] : []),
  '## Not covered', list(s.not_covered),
];
process.stdout.write(out.join('\n') + '\n');
