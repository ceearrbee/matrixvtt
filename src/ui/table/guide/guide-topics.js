/** Which guide topics a person gets, and the search through them. */
import { PLAY_CHAPTERS } from './topics/play.js';
import { TABLE_CHAPTERS } from './topics/table.js';
import { GM_CHAPTERS, SETTINGS_CHAPTERS } from './topics/gm.js';

/**
 * @typedef {{ anchor: string, pane: import('../phone-panes.js').PhonePane, phoneAnchor?: string }} GuideTarget
 * `anchor` is a `data-tour` id. `phoneAnchor` replaces it where a phone keeps the part in a menu.
 * @typedef {{ id: string, title: string, text: string[], words?: string, for?: 'gm' | 'player',
 *   needs?: (rules: import('./guide-needs.js').GuideRules) => boolean, show?: GuideTarget, waits?: string }} Topic
 * @typedef {{ id: string, title: string, for?: 'gm', topics: Topic[] }} Chapter
 */

/** @type {Chapter[]} */
export const CHAPTERS = [...PLAY_CHAPTERS, ...TABLE_CHAPTERS, ...GM_CHAPTERS, ...SETTINGS_CHAPTERS];

/**
 * A GM gets the topics for players in a last chapter of their own.
 * @param {{ isGM: boolean, system?: string, ruleset?: any }} viewer
 * @returns {Chapter[]}
 */
export function chaptersFor({ isGM, system, ruleset }) {
  const other = isGM ? 'player' : 'gm';
  const fits = (topic) => !topic.needs || topic.needs({ system, ruleset });
  const own = CHAPTERS.filter((c) => c.for !== other)
    .map((c) => ({ ...c, topics: c.topics.filter((t) => t.for !== other && fits(t)) }));
  if (isGM) {
    const theirs = CHAPTERS.flatMap((c) => c.topics).filter((t) => t.for === 'player' && fits(t));
    own.push({ id: 'players', title: 'What your players see', topics: theirs.map(({ show: _show, waits: _waits, ...t }) => t) });
  }
  return own.filter((c) => c.topics.length > 0);
}

/** Topics that hold every word of the query. Matches in a title come first. */
export function searchTopics(chapters, query) {
  const wanted = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (wanted.length === 0) return [];
  const has = (text) => wanted.every((w) => text.toLowerCase().includes(w));
  const hits = chapters.flatMap((c) => c.topics).filter((t) => has([t.title, t.words ?? '', ...t.text].join(' ')));
  return [...hits.filter((t) => has(t.title)), ...hits.filter((t) => !has(t.title))];
}
