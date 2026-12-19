/**
 * Pack import: add content to a room without replacing it. A pack is a JSON
 * file `{ vtt_export_type: 'pack', guides?, clocks?, paths?, maps?, pins?,
 * handouts?, npcs?, tables? }`, each a list of entries as the campaign export
 * writes them (with an `id`). Every entry goes through the validator its
 * event type already has. An entry whose id is taken (in the room or earlier
 * in the pack) is skipped, so the pack never overwrites and links between its
 * entries stay intact. Images stay as the entry names them; nothing uploads.
 */

import { EVENT_TYPES } from '../utils/constants.js';
import { isValidEntry } from '../utils/schemas.js';

const PACK_TYPE = 'pack';
// Yjs history is append-only, so a pack cannot be allowed to grow the room without bound.
export const PACK_MAX_PER_COLLECTION = 200;

// Dependency order: pins need their map, paths need their pins.
/** @type {[string, string, string, string][]} */
const KINDS = [
  ['maps', EVENT_TYPES.MAP, 'map', 'maps'],
  ['pins', EVENT_TYPES.PIN, 'pin', 'pins'],
  ['paths', EVENT_TYPES.PATH, 'path', 'paths'],
  ['handouts', EVENT_TYPES.HANDOUT, 'handout', 'handouts'],
  ['npcs', EVENT_TYPES.NPC, 'NPC', 'NPCs'],
  ['tables', EVENT_TYPES.TABLE, 'table', 'tables'],
  ['clocks', EVENT_TYPES.CLOCK, 'clock', 'clocks'],
  ['guides', EVENT_TYPES.GUIDE, 'guide', 'guides'],
];

/** @returns {{ pack?: any, problem?: string }} */
export function readPack(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { problem: 'This file could not be read as a pack.' };
  }
  if (!data || typeof data !== 'object' || data.vtt_export_type !== PACK_TYPE) {
    return { problem: 'This file is not a pack.' };
  }
  return { pack: data };
}

// A pin needs its map and a path needs both pins on its map, in the room or already accepted from the pack.
function linksHold(key, entry, room, accepted) {
  const has = (collection, id) => room[collection].has(id) || accepted.get(collection)?.has(id);
  const pinOn = (id) => room.pins.get(id) ?? accepted.get('pins')?.get(id);
  if (key === 'pins') return has('maps', entry.map_id);
  if (key === 'paths') return [entry.from_pin_id, entry.to_pin_id].every((id) => pinOn(id)?.map_id === entry.map_id);
  return true;
}

/**
 * @param {any} pack a pack from `readPack`
 * @param {Record<string, { has(id: string): boolean, get(id: string): any }> & { settings?: any }} room the room's collections
 * @returns {{ entries: Record<string, any[]>, added: number, skipped: number }}
 */
export function planPackImport(pack, room) {
  const systemConfig = room.settings?.systemConfig ?? null;
  /** @type {Record<string, any[]>} */
  const entries = {};
  const accepted = new Map();
  let added = 0;
  let skipped = 0;
  for (const [key, type] of KINDS) {
    entries[key] = [];
    accepted.set(key, new Map());
    if (pack[key] === undefined) continue;
    if (!Array.isArray(pack[key])) { skipped += 1; continue; }
    for (const entry of pack[key]) {
      const ok = entries[key].length < PACK_MAX_PER_COLLECTION
        && typeof entry?.id === 'string' && entry.id !== ''
        && !room[key].has(entry.id) && !accepted.get(key).has(entry.id)
        && isValidEntry(type, entry, systemConfig)
        && linksHold(key, entry, room, accepted);
      if (!ok) { skipped += 1; continue; }
      entries[key].push(entry);
      accepted.get(key).set(entry.id, entry);
      added += 1;
    }
  }
  return { entries, added, skipped };
}

const count = (n, [, , one, many]) => `${n} ${n === 1 ? one : many}`;
const joinAnd = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]);

export function packSummary({ entries, added, skipped }) {
  const parts = KINDS.filter(([key]) => entries[key].length > 0).map((kind) => count(entries[kind[0]].length, kind));
  const head = added > 0 ? `Pack added ${joinAnd(parts)}.` : 'Pack added nothing.';
  return skipped > 0 ? `${head} Skipped ${skipped} that were invalid or already in this room.` : head;
}
