/**
 * E01-S31: which version this page runs, and whether the web has a newer one.
 *
 * This build's version is `expo.version` in `app.json`, which the version script (E01-S30) keeps equal
 * to `package.json`; it is read at build time so `core/` stays free of expo imports. The web's newest
 * version is the `app-version` meta that `src/app/+html.tsx` writes into every static page.
 */
import app from '../../app.json';

/** This build's version, `x.y.z`. */
export const APP_VERSION: string = app.expo.version;

function parse(v: string): [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** The `app-version` meta of a static page, or null when it has none (or it is not `x.y.z`). */
export function versionFromHtml(html: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/name\s*=\s*["']app-version["']/i.test(tag)) continue;
    const v = /content\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '';
    return parse(v) ? v : null;
  }
  return null;
}

/** `latest` when it is above `current`, part by part as numbers (`0.10.0` > `0.9.0`); else null. */
export function newerVersion(current: string, latest: string | null): string | null {
  const a = parse(current);
  const b = latest === null ? null : parse(latest);
  if (!a || !b) return null;
  const d = b[0] - a[0] || b[1] - a[1] || b[2] - a[2];
  return d > 0 ? latest : null;
}
