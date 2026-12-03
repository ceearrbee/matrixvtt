/**
 * "Recent" section for PC and NPC sheets: the last events that involved the
 * sheet's token, read from the log entries already loaded. Names and amounts
 * go in as text, never as markup.
 */

import { h } from 'preact';
import { useMemo } from 'preact/hooks';
import { logVersionSignal } from '../state/ui-signals.js';
import { buildLogItems } from './log-grouping.js';
import { mergeActionCards, cardNames } from './log-action-cards.js';
import { historyForToken, describeHistoryItem, tokenIdForSheet } from './log-token-history.js';

const EMPTY_TEXT = 'No recent events for this token in the loaded log. Older history needs "Load older" in the log.';

function mayViewToken(state, token) {
  return typeof state.isTokenVisibleToPlayer !== 'function' || state.isTokenVisibleToPlayer(token);
}

/**
 * @param {{ ui: any, sheetId: string }} props
 */
export function TokenHistory({ ui, sheetId }) {
  const logVersion = logVersionSignal.value;
  const state = ui.state;
  const tokenId = tokenIdForSheet(state?.tokens, sheetId, state?.selectedToken);
  const token = tokenId ? state.tokens.get(tokenId) : null;

  const lines = useMemo(() => {
    if (!tokenId) return [];
    const { items } = buildLogItems(ui.activityLog, 'all', '');
    return historyForToken(mergeActionCards(items), tokenId)
      .map((item) => describeHistoryItem(item, cardNames(ui, item)));
  }, [logVersion, tokenId, ui.activityLog]);

  if (!token || !mayViewToken(state, token)) return null;

  return h('details', { class: 'sheet-section-collapsible token-history' }, [
    h('summary', { class: 'section-header' }, 'Recent'),
    lines.length === 0
      ? h('p', { class: 'token-history__empty' }, EMPTY_TEXT)
      : h('ul', { class: 'token-history__list' }, lines.map((line, i) =>
          h('li', { class: 'token-history__row', key: `${line.key}-${i}` }, [
            h('span', { class: 'token-history__text' }, [
              h('span', { class: 'token-history__lead' }, line.lead),
              line.detail && `: ${line.detail}`,
            ]),
            h('span', { class: 'log-ts' }, line.ts),
          ]))),
  ]);
}
