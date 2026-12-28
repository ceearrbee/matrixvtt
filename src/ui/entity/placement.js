/**
 * Drop an existing character/NPC sheet onto the map
 * as a token, and create a GM NPC from a built-in template.
 */

import { VTTError, ErrorType, showErrorNotification } from '../../utils/errorHandling.js';
import { LOG_KINDS, EVENT_TYPES, ENTITY_TYPES, DISPOSITIONS } from '../../utils/constants.js';
import { TOKEN_COLORS } from '../../utils/ui-constants.js';
import { allocateEntityId } from '../../utils/stable-id.js';
import { poolFields } from '../../state/rulesets.js';
import { esc } from '../../utils/domHelpers.js';
import { saveEntity } from './_save.js';

/** Cells between a cell and the edge of a token: 0 or less is under it, 1 touches it. */
const gapTo = (token, { col, row }) => {
  const last = (token.size || 1) - 1;
  return Math.max(token.col - col, col - token.col - last, token.row - row, row - token.row - last);
};

/**
 * The free cell nearest the start. A character starts at the party and keeps
 * clear of foes, further for the first one. Anything else starts at the middle.
 */
function openCell(state, isCharacter) {
  const cols = state.map?.width_cells || 10;
  const rows = state.map?.height_cells || 10;
  const tokens = [...state.tokens.values()].filter((t) => t.map_id === state.activeMapId);
  const party = isCharacter && tokens.find((t) => t.type === ENTITY_TYPES.PC);
  const start = party || { col: Math.floor(cols / 2), row: Math.floor(rows / 2) };
  const foes = isCharacter ? tokens.filter((t) => t.disposition === DISPOSITIONS.HOSTILE) : [];
  const foeGap = party ? 1 : 2;

  const cells = Array.from({ length: cols * rows }, (_, i) => ({ col: i % cols, row: Math.floor(i / cols) }))
    .filter((cell) => tokens.every((t) => gapTo(t, cell) > 0))
    .sort((a, b) => gapTo({ ...start, size: 1 }, a) - gapTo({ ...start, size: 1 }, b));
  return cells.find((cell) => foes.every((t) => gapTo(t, cell) > foeGap)) ?? cells[0] ?? { col: start.col, row: start.row };
}

/** Without a `cell` it takes the one from `openCell`. Resolves to true once the token is saved. */
export async function placeSheetOnMap(ui, sheetId, sheetType, cell = null) {
  const isNPC = sheetType === ENTITY_TYPES.NPC;
  const sheet = isNPC ? ui.state.npcs.get(sheetId) : ui.state.characters.get(sheetId);
  if (!sheet) return false;

  // Without a map_id the token fails the schema and is filtered out by the
  // renderer (src/map/layers/tokens.js), so the user sees the success toast
  // but no token. Refuse upfront when there's no active map to stamp.
  if (!ui.state?.activeMapId) {
    ui._toast?.('No active map - can\'t place the token.', 'error');
    return false;
  }

  const tokenId = await allocateEntityId('tok', ui.state.tokens);
  const { col, row } = cell ?? openCell(ui.state, !isNPC);

  const token = {
    id: tokenId, name: sheet.name, type: isNPC ? ENTITY_TYPES.NPC : ENTITY_TYPES.PC,
    map_id: ui.state.activeMapId,
    color: isNPC ? TOKEN_COLORS.NPC_DEFAULT : TOKEN_COLORS.PC_DEFAULT,
    col, row,
    ...(sheet.hp_max != null
      ? { hp_max: sheet.hp_max, hp_current: sheet.hp_current ?? sheet.hp_max }
      : {}),
    ...poolFields(ui.state.settings?.systemConfig, sheet),
    ...(sheet.ac != null ? { ac: sheet.ac } : {}),
    size: 1, conditions: [], sheet_id: sheetId, image_url: sheet.image_url || null,
    ...(isNPC && !sheet.controlled_by ? { disposition: DISPOSITIONS.HOSTILE } : {}),
    owner_user_id: isNPC
      ? (sheet.controlled_by || null)
      : (sheet.player_user_id || sheet.claimed_by_user_id || ui.widgetManager.userId),
  };

  try {
    await ui.state.updateToken(tokenId, token);
    ui._toast(`${sheet.name} placed on map`, 'success');
    return true;
  } catch (e) {
    showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to place token', e));
    return false;
  }
}

export async function createNPCFromTemplate(ui, tmpl) {
  const npcId = await allocateEntityId('npc', ui.state.npcs);
  const npc = {
    id: npcId, type: ENTITY_TYPES.NPC, name: tmpl.name, cr: String(tmpl.cr),
    size_category: tmpl.size_category || 'Medium', hp_max: tmpl.hp_max,
    hp_current: tmpl.hp_max, ac: tmpl.ac, speed: tmpl.speed,
    attributes: { ...tmpl.attributes }, actions: tmpl.actions.map(a => ({ ...a })),
    is_hidden: false, notes: '',
  };

  if (!(await saveEntity(ui, EVENT_TYPES.NPC, npcId, npc))) return;
  ui._log(LOG_KINDS.NOTE, `Created NPC: <b>${esc(npc.name)}</b> (CR ${esc(npc.cr)})`);
  // Surface a toast so the user sees feedback even when the chat log
  // isn't visible. Previously also auto-switched to the NPCs tab -
  // dropped because side-effect-in-helper tab switches are the same
  // pattern we removed from `ui._log`. The toast suffices.
  ui._toast?.(`Created NPC: ${npc.name}`, 'success');
}
