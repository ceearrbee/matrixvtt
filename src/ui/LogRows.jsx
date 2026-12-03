/**
 * Standalone log rows: system output (dice, combat, map) and scene cards.
 * LogPanel owns grouping and window state and passes down what each row
 * needs.
 */

import { h } from 'preact';
import { LogKindIcon } from './LogKindIcon.jsx';
import { resolveWikiTokens } from '../utils/wikilinks.js';
import { LOG_KINDS } from '../utils/constants.js';
import { memberDisplayName } from './member-name.js';

/**
 * Log-entry body sink. Entries feed in from `ui._log(icon, html)` and
 * from `loadMoreHistory`'s historical-message replay in log-panel.js.
 * Every producer is responsible for escape-sanitising user-authored
 * fields (sender, body, token name, NPC name, action label) via `esc()`
 * before building the HTML fragment. Lock-in tests live in
 * src/__tests__/logPanelEscaping.test.js. Do not pipe raw user input
 * through this component.
 */
export function TrustedMarkup({ class: cls, html }) {
  // eslint-disable-next-line vtt/no-raw-html-interpolation -- log producers escape user fields with esc() (logPanelEscaping.test.js)
  return h('span', { class: cls, dangerouslySetInnerHTML: { __html: html } });
}

/** Scene-root entry as a chapter card. */
export function SceneCard({ entry: e, ui }) {
  return h('div', {
    class: 'log-scene-card',
    'data-event-id': e.eventId ?? undefined,
  }, [
    h('div', { class: 'log-scene-card__eyebrow' }, 'Scene'),
    h('div', { class: 'log-scene-card__title' }, e.sceneTitle || 'Untitled'),
    // Body may already contain the scene-root wrapper from
    // formatSceneRootBody; render via TrustedMarkup either way.
    h(TrustedMarkup, { class: 'log-scene-card__body', html: resolveWikiTokens(e.html, ui) }),
    h('span', { class: 'log-scene-card__ts' }, e.ts),
  ]);
}

/** Dice, combat and map entry as a tinted system row. */
export function SynthRow({ entry: e, ui, expanded, onToggle }) {
  const bodyClass = `log-body${e.long ? ' log-body--long' : ''}${e.long && expanded ? ' log-body--expanded' : ''}`;
  const roller = e.kind === LOG_KINDS.DICE && e.sender ? memberDisplayName(ui, e.sender) : null;
  return h('div', {
    class: 'log-synth-row',
    'data-event-id': e.eventId ?? undefined,
  }, [
    h(LogKindIcon, { kind: e.kind }),
    roller && h('span', { class: 'log-synth-row__roller' }, roller),
    h(TrustedMarkup, { class: bodyClass, html: resolveWikiTokens(e.html, ui) }),
    e.long && h('button', {
      type: 'button',
      class: 'log-body__more',
      'aria-expanded': String(!!expanded),
      'aria-label': expanded ? 'Show less of this entry' : 'Show more of this entry',
      onClick: onToggle,
    }, expanded ? 'Show less' : 'Show more'),
    h('span', { class: 'log-ts' }, e.ts),
  ]);
}
