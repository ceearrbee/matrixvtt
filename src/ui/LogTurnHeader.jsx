/**
 * Heading above the entries of one combat turn. Names resolve from the
 * room's tokens at render time and go in as text, never as markup.
 */

import { h } from 'preact';

function parts(block, name) {
  const out = [];
  if (block.round != null) out.push(h('span', { class: 'log-turn-header__round' }, `Round ${block.round}`));
  if (name) out.push(h('span', { class: 'log-turn-header__name' }, `${name}'s turn`));
  return out.length > 0 ? out : ['Turn'];
}

/**
 * @param {{ block: { round: number|null, turnTokenId: string|null }, ui: any }} props
 */
export function LogTurnHeader({ block, ui }) {
  const name = block.turnTokenId ? ui.state?.tokens?.get?.(block.turnTokenId)?.name : null;
  const children = parts(block, name).flatMap((part, i) => (i === 0 ? [part] : [' ', part]));
  return h('h3', {
    class: 'log-turn-header',
    'data-turn-token-id': block.turnTokenId ?? undefined,
  }, children);
}
