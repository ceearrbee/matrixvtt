/**
 * The verbs the command palette can run.
 *
 * Pure and DOM-free, in the same shape `global-menu-items.js` uses, so
 * the permission matrix is testable without a render context. Each
 * command delegates to a method already on the ui surface; nothing is
 * reimplemented here.
 *
 * This is the palette's answer to "where is X" for features that
 * otherwise need a right-click on the map, or a tab inside a modal to
 * reach.
 */

import { showInvitePlayerModal } from './InvitePlayerModal.jsx';
import { setFocusMode } from './ui-mode.js';
import { focusModeSignal } from '../state/ui-signals.js';
import { docsHref } from '../utils/docs-link.js';
import { isNextStepsDismissed, showNextStepsAgain } from './next-steps-session.js';
import { openGuide } from './guide-state.js';
import { tableLookOn } from './look.js';
import { startTour } from './tour/tour-state.js';
import { prefillComposer } from './chat-composer-helpers.js';
import { copiesOnShow } from '../map/copies-on-show.js';
import { showMapToAll } from '../map/context-menus.js';
import { connectableMaps } from '../map/connected-maps.js';
import { bringEveryoneToView, canBringEveryone } from '../map/actions/bring-everyone.js';
import { askToOpenDoor, askToTravel, travelWish } from '../map/actions/ask-gm.js';
import { setDoorOpen } from '../map/actions/door-actions.js';
import { doorBeside } from '../map/doors.js';
import { travelPinsInSight } from '../map/input/press-map.js';
import { destinationMapName, travelPinsOn, runTravel } from '../map/actions/pin-travel.js';
import { ENTITY_TYPES } from '../utils/constants.js';
import { isAreaLocked } from './guides/guide-view.js';

const COMMAND_GROUPS = Object.freeze({
  PLAY: 'Play',
  SCENE: 'Map',
  CAMPAIGN: 'Campaign',
  HELP: 'Help',
});

const TOKEN_GROUP = 'Selected token';

/**
 * Token verbs used to live only behind a right-click on the map, so
 * nothing on screen said they existed. They join the palette when a
 * token is selected and read as sentences about that token.
 */
function addTokenCommands(ui, add, token) {
  const mr = ui.mapRenderer;
  const name = token.name || 'token';
  add('token-facing', TOKEN_GROUP,
    token.facing != null ? `Clear ${name}'s facing` : `Set which way ${name} is facing`,
    () => (token.facing != null ? mr?._clearFacing?.(token.id) : mr?._startFacingMode?.(token.id)));
  add('token-duplicate', TOKEN_GROUP, `Duplicate ${name}`,
    () => ui.duplicateToken?.(token.id));
  const inOrder = ui.state?.initiative?.order?.some((e) => e.token_id === token.id);
  add('token-initiative', TOKEN_GROUP,
    inOrder ? `Remove ${name} from the initiative order` : `Add ${name} to the initiative order`,
    () => (inOrder ? ui.removeFromInitiative?.(token.id) : ui.addTokenToInitiative?.(token.id)));
  if (token.type === ENTITY_TYPES.NPC) {
    add('token-hp-visibility', TOKEN_GROUP, `Show or hide ${name}'s HP from players`,
      () => mr?.toggleTokenHPVisibility?.(token.id));
  }
}

/** What a press on a door does, for the keyboard. */
function addDoorCommand(ui, add, token, isGM) {
  const door = doorBeside(ui.mapRenderer, token);
  if (!door || (!isGM && door.is_open)) return;
  const where = `the door beside ${token.name || 'token'}`;
  if (isGM) add('door', TOKEN_GROUP, `${door.is_open ? 'Close' : 'Open'} ${where}`, () => setDoorOpen(ui.state, door, !door.is_open));
  else add('door', TOKEN_GROUP, `Ask the GM to open ${where}`, () => askToOpenDoor(ui.mapRenderer, door.id));
}

/** What a click on a connected map offers, for the keyboard. */
function addConnectedMapCommands(ui, add) {
  const table = tableLookOn();
  for (const { mapId, map } of copiesOnShow(ui.mapRenderer)) {
    const name = map.name || 'Untitled map';
    add(`look-${mapId}`, COMMAND_GROUPS.SCENE, `${table ? 'Look at' : 'Preview'} ${name}`, () => ui.state.previewMap(mapId));
    if (mapId === ui.state.roomMapId) continue;
    add(`put-down-${mapId}`, COMMAND_GROUPS.SCENE,
      table ? `Put down ${name} for everyone` : `Show ${name} to players`, () => showMapToAll(ui.state, mapId));
  }
  if (connectableMaps(ui.state).length > 0) {
    add('connect-map', COMMAND_GROUPS.SCENE, 'Connect a map to this one', () => ui.mapRenderer.showConnectMapForm());
  }
}

/**
 * @param {any} ui
 * @param {{ isGM: boolean, combatActive: boolean, selectedToken?: any, selectionSize?: number }} context
 * @returns {{id: string, group: string, label: string, run: () => void}[]}
 */
export function buildPaletteCommands(ui, { isGM, combatActive, selectedToken = null, selectionSize = 0 }) {
  const commands = [];
  const add = (id, group, label, run) => commands.push({ id, group, label, run });
  const mapsLocked = isAreaLocked(ui, 'maps');
  const combatLocked = isAreaLocked(ui, 'combat');
  const diceLocked = isAreaLocked(ui, 'dice');
  const sheetLocked = isAreaLocked(ui, 'sheet');

  if (isGM && !mapsLocked && selectedToken) addTokenCommands(ui, add, selectedToken);
  if (!mapsLocked && selectedToken && ui.mapRenderer) addDoorCommand(ui, add, selectedToken, isGM);
  if (isGM && !mapsLocked && selectionSize > 1) {
    add('group-damage', TOKEN_GROUP, `Damage the ${selectionSize} selected tokens`,
      () => ui.mapRenderer?.showGroupDamageDialog?.('damage'));
    add('group-heal', TOKEN_GROUP, `Heal the ${selectionSize} selected tokens`,
      () => ui.mapRenderer?.showGroupDamageDialog?.('heal'));
    add('group-condition', TOKEN_GROUP, `Set a condition on the ${selectionSize} selected tokens`,
      () => ui.mapRenderer?.showGroupConditionDialog?.());
  }

  if (isGM) {
    if (!combatLocked) {
      if (combatActive) add('end-combat', COMMAND_GROUPS.PLAY, 'End combat', () => ui.endCombat?.());
      else add('roll-initiative', COMMAND_GROUPS.PLAY, 'Start combat and roll initiative', () => ui.rollInitiative?.());
    }

    if (!mapsLocked) {
      add('fog-toggle', COMMAND_GROUPS.SCENE, 'Turn fog of war on or off', () => ui.toggleFog?.());
      add('reveal-all', COMMAND_GROUPS.SCENE, 'Reveal the whole map', () => ui.revealAllFog?.());
      add('hide-all', COMMAND_GROUPS.SCENE, 'Hide the whole map', () => ui.hideAllFog?.());
      add('add-token', COMMAND_GROUPS.SCENE, 'Add a token to the map', () => ui.beginTokenPlacement?.());
      add('maps', COMMAND_GROUPS.SCENE, 'Open the maps manager', () => ui.openMapsPanel?.());
      add('bring-tokens', COMMAND_GROUPS.SCENE, 'Place tokens from another map on this one', () => ui.showBringTokens?.());
      add('heal-all', COMMAND_GROUPS.SCENE, 'Heal every token to full health', () => ui.healAll?.());
      add('clear-conditions', COMMAND_GROUPS.SCENE, 'Clear conditions from every token', () => ui.clearAllConditions?.());
      if (ui.state?.activeMapId && ui.mapRenderer) {
        if (canBringEveryone(ui.state)) {
          add('bring-everyone', COMMAND_GROUPS.SCENE, 'Bring everyone to this part of the map', () => bringEveryoneToView(ui.mapRenderer));
        }
        addConnectedMapCommands(ui, add);
      }
      // One per door on the map you are looking at: the trip is the
      // point of a travel pin, and right-click was its only path.
      for (const door of travelPinsOn(ui.state?.pins, ui.state?.activeMapId)) {
        add(`travel-${door.id}`, COMMAND_GROUPS.SCENE,
          `Move the party to ${destinationMapName(ui.state, door)}${door.label ? ` (${door.label})` : ''}`,
          () => runTravel(ui.mapRenderer, door));
      }
    }
    add('invite', COMMAND_GROUPS.CAMPAIGN, 'Invite players', () => showInvitePlayerModal(ui));
  } else if (ui.state?.activeMapId && ui.mapRenderer && !mapsLocked) {
    const copies = copiesOnShow(ui.mapRenderer);
    const shown = new Set(copies.map(({ pin }) => pin.id));
    for (const pin of [...copies.map((c) => c.pin), ...travelPinsInSight(ui.mapRenderer).filter((p) => !shown.has(p.id))]) {
      add(`ask-${pin.id}`, COMMAND_GROUPS.SCENE, `Ask the GM to ${travelWish(ui.state, pin)}`, () => askToTravel(ui.mapRenderer, pin.id));
    }
  }

  // The chat box only exists in the standalone client (DiceBar renders ChatCluster there).
  if (ui.widgetManager?.isAppClient && !diceLocked) {
    add('roll-dice', COMMAND_GROUPS.PLAY, 'Roll dice', () => prefillComposer('/roll 1d20', '1d20'));
  }
  // Only Classic has side rails to hide.
  if (!tableLookOn()) {
    add('focus-mode', COMMAND_GROUPS.PLAY,
      focusModeSignal.value ? 'Show the side rails again' : 'Focus mode: hide the side rails',
      () => setFocusMode(ui.widgetManager?.userId, ui.widgetManager?.roomId, !focusModeSignal.value));
  }
  if (!sheetLocked) add('new-character', COMMAND_GROUPS.PLAY, 'Make a character', () => ui.showCharacterWizard?.());
  add('settings', COMMAND_GROUPS.CAMPAIGN, 'Open settings', () => ui.openSettings?.());
  add('shortcuts', COMMAND_GROUPS.HELP, 'Keyboard shortcuts', () => { void import('./keyboard-help.js').then((m) => m.showKeyboardHelp({ isGM })); });
  if (isGM) {
    add('gm-quickstart', COMMAND_GROUPS.HELP, 'Read the GM quickstart',
      () => (ui.win ?? window).open(docsHref('guide/gm-quickstart'), '_blank', 'noopener'));
  }
  if (tableLookOn()) add('guide', COMMAND_GROUPS.HELP, 'Open the guide', openGuide);
  add('take-tour', COMMAND_GROUPS.HELP, 'Take the tour', () => startTour());
  const userId = ui.widgetManager?.userId;
  // Table shows no checklist to bring back.
  if (!tableLookOn() && isNextStepsDismissed(userId)) {
    add('next-steps', COMMAND_GROUPS.HELP, 'Show next steps', () => showNextStepsAgain(userId));
  }

  return commands;
}
