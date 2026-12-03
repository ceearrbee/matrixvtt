/**
 * Turn blocks for the log. Combat announcements carry a `vtt_action` payload;
 * a `turn` or `round` payload starts a block and everything logged after it
 * belongs to that block until the next one. Pure helpers, no DOM.
 *
 * Items are newest-first, so a block's marker is the oldest thing in it and
 * a block holds the items newer than its marker.
 */

import { ACTION_TYPES } from '../utils/constants.js';

const MARKER_TYPES = new Set([ACTION_TYPES.TURN, ACTION_TYPES.ROUND]);

function actionType(item) {
  return item.kind === 'action' ? item.entry.action.type : null;
}

function isMarker(item) {
  return MARKER_TYPES.has(actionType(item));
}

// Matrix-backed entries always have an event id; a row logged from shared
// state does not.
function isLocal(item) {
  return item.entry.eventId == null;
}

function sameTurn(a, b) {
  const x = a.entry.action;
  const y = b.entry.action;
  return x.round === y.round && x.turn_token_id === y.turn_token_id;
}

/**
 * A client logs a local turn row from shared state while the room echoes a
 * `turn` announcement for the same turn. Of such a pair the newer marker is
 * dropped, so items logged between the two stay under the header.
 */
function dropLocalDuplicates(items) {
  const at = [];
  items.forEach((item, i) => { if (isMarker(item)) at.push(i); });
  const drop = new Set();
  for (let n = 0; n + 1 < at.length; n++) {
    const newer = items[at[n]];
    const older = items[at[n + 1]];
    if (isLocal(newer) !== isLocal(older) && sameTurn(newer, older)) drop.add(at[n]);
  }
  return drop.size === 0 ? items : items.filter((_, i) => !drop.has(i));
}

function headerBlock(marker, items) {
  const { action } = marker.entry;
  return {
    key: action.action_id,
    hasHeader: true,
    round: action.round ?? null,
    turnTokenId: action.turn_token_id ?? null,
    items,
  };
}

/**
 * Split items into turn blocks. Entries before combat, and after
 * `combat_end`, form blocks with no header.
 * @param {Array<Record<string, any>>} items
 * @param {{ split?: boolean }} [options]  `split: false` keeps one block, for search results
 * @returns {Array<{ key: string, hasHeader: boolean, round: number|null, turnTokenId: string|null, items: Array<Record<string, any>> }>}
 */
export function groupByTurn(items, { split = true } = {}) {
  const blocks = [];
  const addNarrative = (list) => {
    if (list.length === 0) return;
    const last = blocks[blocks.length - 1];
    if (last && !last.hasHeader) {
      last.items.push(...list);
      return;
    }
    blocks.push({ key: `narrative-${blocks.length}`, hasHeader: false, round: null, turnTokenId: null, items: list });
  };

  if (!split) {
    addNarrative([...items]);
    return blocks;
  }

  let open = [];
  for (const item of dropLocalDuplicates(items)) {
    const type = actionType(item);
    if (isMarker(item)) {
      blocks.push(headerBlock(item, open));
      open = [];
    } else if (type === ACTION_TYPES.COMBAT_END) {
      addNarrative(open);
      open = [item];
    } else if (type === ACTION_TYPES.COMBAT_START) {
      addNarrative([...open, item]);
      open = [];
    } else {
      open.push(item);
    }
  }
  addNarrative(open);
  return blocks;
}

/**
 * Cut blocks to a window of `size` items from the newest end. A block cut
 * part way keeps its header, so the header sits above the first visible
 * item. A block with a header and no items counts as one.
 * @param {ReturnType<typeof groupByTurn>} blocks
 * @param {number} size
 * @returns {{ blocks: ReturnType<typeof groupByTurn>, total: number }}
 */
export function windowBlocks(blocks, size) {
  let room = size;
  let total = 0;
  const visible = [];
  for (const block of blocks) {
    const cost = Math.max(block.items.length, 1);
    total += cost;
    if (room <= 0) continue;
    visible.push(cost <= room ? block : { ...block, items: block.items.slice(0, room) });
    room -= cost;
  }
  return { blocks: visible, total };
}
