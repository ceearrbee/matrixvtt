/**
 * What a wikilink may resolve for this reader. A target the reader cannot
 * find is left out, so it renders as a dead link, the same as one that
 * does not exist. The GM resolves everything.
 */
import { renderWikilinks } from '../utils/wikilinks.js';
import { readableHandoutTitles } from './handout-readers.js';
import { findableItems, findableNpcs } from './findable.js';

/** The shape `renderWikilinks` and `renderChatBody` take. */
export function wikilinkTargets(state, { fallback = false } = {}) {
  const refs = {
    characters: state?.characters,
    npcs: new Map(findableNpcs(state ?? {})),
    items: new Map(findableItems(state ?? {})),
    spells: state?.spells,
    // Players are never offered a map, so a link must not name one.
    maps: state?.isGM?.() ? state.maps : new Map(),
    fallback,
  };
  return { titleToId: readableHandoutTitles(state), tables: state?.tables, refs };
}

export function resolveWikiTokens(html, ui, opts = { fallback: true }) {
  if (typeof html !== 'string' || !html.includes('[[')) return html;
  const { titleToId, tables, refs } = wikilinkTargets(ui?.state, { fallback: opts?.fallback ?? true });
  return renderWikilinks(html, titleToId, tables, refs, opts);
}
