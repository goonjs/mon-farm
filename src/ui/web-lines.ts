/**
 * How many lines a laid-out text takes on the web, counted from the DOM.
 * react-native-web never calls `onTextLayout`, so wrap checks (E01-S26
 * PS26-9) read the rendered line boxes after layout instead. 0 off the web.
 */
export function webLines(el: unknown): number {
  if (typeof Element === 'undefined' || !(el instanceof Element)) return 0;
  const range = document.createRange();
  range.selectNodeContents(el);
  return new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
}
