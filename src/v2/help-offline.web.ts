/**
 * E01-S29 TU-1 on the web: the "วิธีใช้" pictures open offline even in a browser that never opened the page
 * online. When the app starts, it hands their URLs to the service worker (public/sw.js), the same way the page
 * hands over the files it loaded (src/app/+html.tsx): the worker keeps each one it does not have yet. A browser
 * without service workers, or a worker not active yet, just skips it; the next start tries again.
 */
import { useEffect } from 'react';

import { HELP_PICTURES } from './help-pictures';

/** On the web build `require()` of a PNG gives `{ uri }`. */
export function helpPictureUrls(): string[] {
  return HELP_PICTURES.map((p) => new URL((p as { uri: string }).uri, globalThis.location?.href).href);
}

export function keepHelpPicturesOffline(sw: ServiceWorkerContainer | undefined = globalThis.navigator?.serviceWorker): void {
  if (!sw) return;
  sw.ready.then((reg) => reg.active?.postMessage({ keep: helpPictureUrls() })).catch(() => undefined);
}

export function KeepHelpOffline(): null {
  useEffect(() => keepHelpPicturesOffline(), []);
  return null;
}
