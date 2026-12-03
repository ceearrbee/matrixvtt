/**
 * Fog of war in the Yjs doc. `fog` holds each map's settings (its mode)
 * keyed by map id. `fogCells` holds one key per revealed cell,
 * "<mapId>|<col>,<row>", so revealing or hiding a cell sends that cell
 * alone instead of the map's whole revealed list.
 */

import { FOG_MODES } from '../utils/ui-constants.js';

const SEPARATOR = '|';

function cellKey(mapId, cell) {
  return `${mapId}${SEPARATOR}${cell}`;
}

function splitCellKey(key) {
  const at = key.lastIndexOf(SEPARATOR);
  return { mapId: key.slice(0, at), cell: key.slice(at + 1) };
}

function cellsOfMap(yjs, mapId) {
  const prefix = `${mapId}${SEPARATOR}`;
  return [...yjs.fogCellsMap.keys()].filter((key) => key.startsWith(prefix));
}

/**
 * Store a map's fog: its settings plus exactly the revealed cells listed.
 * Cells not in `revealed` are hidden again.
 */
export function writeFog(yjs, mapId, fog) {
  const { revealed, base_version: _a, version: _b, ...settings } = fog ?? {};
  const cells = Array.isArray(revealed) ? revealed : [];
  const wanted = new Set(cells.map((cell) => cellKey(mapId, cell)));
  yjs.doc.transact(() => {
    yjs.fogMap.set(mapId, settings);
    for (const key of cellsOfMap(yjs, mapId)) {
      if (!wanted.has(key)) yjs.fogCellsMap.delete(key);
    }
    for (const key of wanted) {
      if (!yjs.fogCellsMap.has(key)) yjs.fogCellsMap.set(key, true);
    }
  });
}

export function addFogCells(yjs, mapId, cells) {
  yjs.doc.transact(() => {
    for (const cell of cells) {
      const key = cellKey(mapId, cell);
      if (!yjs.fogCellsMap.has(key)) yjs.fogCellsMap.set(key, true);
    }
  });
}

export function deleteFog(yjs, mapId) {
  yjs.doc.transact(() => {
    yjs.fogMap.delete(mapId);
    for (const key of cellsOfMap(yjs, mapId)) yjs.fogCellsMap.delete(key);
  });
}

/** @returns {Map<string, { mode: string, revealed: string[] }>} */
export function readFog(yjs) {
  const fog = new Map();
  const revealedByMap = new Map();
  for (const [mapId, settings] of yjs.fogMap.entries()) {
    // Rooms written before 1.3.0 keep their revealed cells inside this entry.
    const { revealed: legacyRevealed, ...rest } = settings ?? {};
    fog.set(mapId, { mode: FOG_MODES.HIDDEN, ...rest, revealed: [] });
    revealedByMap.set(mapId, new Set(Array.isArray(legacyRevealed) ? legacyRevealed : []));
  }
  for (const key of yjs.fogCellsMap.keys()) {
    const { mapId, cell } = splitCellKey(key);
    if (!fog.has(mapId)) {
      fog.set(mapId, { mode: FOG_MODES.HIDDEN, revealed: [] });
      revealedByMap.set(mapId, new Set());
    }
    revealedByMap.get(mapId).add(cell);
  }
  for (const [mapId, cells] of revealedByMap) fog.get(mapId).revealed = [...cells];
  return fog;
}
