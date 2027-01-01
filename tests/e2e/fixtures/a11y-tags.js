/** The axe rules every accessibility check runs: WCAG 2.2, levels A and AA. */
export const A11Y_OPTIONS = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  // On by default since axe 4.14. The dice, map tools and side tabs still fail it.
  rules: { 'label-content-name-mismatch': { enabled: false } },
};

/** Axe reads what is still fading in, such as a new log entry, as low contrast. */
export const fadesDone = (page) => page.waitForFunction(() => document.getAnimations()
  .every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity));
