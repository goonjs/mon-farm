import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { tokens } from '../../design/tokens';
import { APP_VERSION } from '../core/app-version';

/**
 * The web HTML shell. Static-rendered at export time, so this runs in Node and
 * never in the browser.
 *
 * The height rule matters more than it looks: without it the root element is
 * only as tall as its content, so the counter stage — which sizes the public
 * numeral as a fraction of its own height — collapses. The numeral would then
 * be sized against nothing, which is the failure the whole §4 constraint exists
 * to prevent.
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="th">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        {/* Landscape phone, and a count that must not be rescaled by the browser
            or pinched by accident mid-sale. interactive-widget: the on-screen
            keyboard shrinks the page, so a form's Save pinned at the foot
            (owner 2026-11-07) rides above it instead of under it. */}
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content"
        />
        <title>mon-farm</title>
        {/* E01-S31: this build's version, read by tabs still running an older one (src/v2/app-update.tsx). */}
        <meta name="app-version" content={APP_VERSION} />

        {/* E01-S23: installable on a phone, and the app's files kept on the device so it opens offline. */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content={tokens.color.light.action} />
        <script dangerouslySetInnerHTML={{ __html: SW_REGISTER }} />

        {/* Resets react-native-web's ScrollView so it scrolls the container
            rather than the document body. */}
        <ScrollViewStyleReset />

        <style dangerouslySetInnerHTML={{ __html: BODY_CSS }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

/**
 * Registers `public/sw.js` once the page has loaded, then hands it what this page already loaded (bundle, fonts)
 * so a first visit is enough to open offline. A browser without service workers just skips it.
 */
const SW_REGISTER = `if ('serviceWorker' in navigator) window.addEventListener('load', function () {
  navigator.serviceWorker.register('/sw.js').catch(function () {});
  navigator.serviceWorker.ready.then(function (reg) {
    var keep = [location.href].concat(performance.getEntriesByType('resource').map(function (e) { return e.name; }));
    if (reg.active) reg.active.postMessage({ keep: keep });
  });
});`;

const BODY_CSS = `
html, body, #root {
  height: 100%;
  margin: 0;
  padding: 0;
}
body {
  overflow: hidden;
  overscroll-behavior: none;
  /* A long-press on the stage must not raise the text-selection callout or the
     iOS magnifier -- the hold is a three-second press, which is exactly the
     gesture those are looking for. */
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
`;
