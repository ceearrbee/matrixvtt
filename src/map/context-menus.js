/**
 * Right-click context menus for the map.
 *
 * Two entry points: `showTokenContextMenu` for a
 * right-click that hits a token, `showMapContextMenu` for a right-click
 * on empty space (GM-only). Each builds a `.context-menu` div appended
 * to `document.body`; a single outside-click / Escape handler closes
 * any open menu.
 */

import { esc } from '../utils/domHelpers.js';
import { destinationMapName, destinationOf, runTravel } from './actions/pin-travel.js';
import { setDoorOpen } from './actions/door-actions.js';
import { bringEveryoneTo, canBringEveryone } from './actions/bring-everyone.js';
import { connectableMaps } from './connected-maps.js';
import { VTTError, ErrorType, showErrorNotification } from '../utils/errorHandling.js';
import { tableLookOn } from '../ui/look.js';
import { selectedTokenSignal } from '../state/ui-signals.js';
import { VTT_EVENTS, ENTITY_TYPES } from '../utils/constants.js';
import { isTokenHpPublic } from '../utils/token-visibility.js';
import { actAs } from '../ui/act-as.js';

function closeAnyOpenMenu() {
  document.querySelectorAll('.context-menu').forEach((m) => m.remove());
}

function _wireMenu(menu, items) {
  // `items` is the flat actions array (separators excluded). Each menu
  // item carries a `data-action` index into this array.
  const itemEls = [...menu.querySelectorAll('[role="menuitem"]')];
  itemEls.forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = parseInt(el.getAttribute('data-action'), 10);
      const item = items[idx];
      if (item?.action) item.action();
      closeAnyOpenMenu();
    });
    el.addEventListener('mouseenter', () => el.focus());
  });

  const focusAt = (i) => {
    const target = itemEls[(i + itemEls.length) % itemEls.length];
    target?.focus();
  };
  // Focus first item so the user can immediately drive the menu from
  // the keyboard. Use rAF so the menu paint completes before focus.
  requestAnimationFrame(() => focusAt(0));

  const onMenuKey = (e) => {
    const idx = itemEls.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); focusAt(idx + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusAt(idx - 1); }
    else if (e.key === 'Home') { e.preventDefault(); focusAt(0); }
    else if (e.key === 'End') { e.preventDefault(); focusAt(itemEls.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') {
      if (idx >= 0) { e.preventDefault(); itemEls[idx].click(); }
    }
  };
  menu.addEventListener('keydown', onMenuKey);

  // Outside click + Escape close. Attach on the next tick so the
  // contextmenu event that opened us doesn't immediately close us.
  setTimeout(() => {
    const onOutside = (e) => { if (!menu.contains(e.target)) closeAnyOpenMenu(); };
    const onKey = (e) => { if (e.key === 'Escape') closeAnyOpenMenu(); };
    document.addEventListener('mousedown', onOutside, { once: true });
    document.addEventListener('keydown', onKey, { once: true });
  }, 0);
}

function _renderMenu(items) {
  const actions = items.filter((i) => i !== 'separator');
  return items.map((item) => {
    if (item === 'separator') return '<div class="context-menu-separator" role="separator"></div>';
    const idx = actions.indexOf(item);
    const danger = item.danger ? ' context-menu-item--danger' : '';
    return `<div class="context-menu-item${danger}" role="menuitem" tabindex="-1" data-action="${idx}">${esc(item.label)}</div>`;
  }).join('');
}

const MENU_MARGIN = 8;

// A menu opened near the right or bottom edge, as a long-press on a
// phone often is, would otherwise run off the screen.
export function menuPosition(x, y, menuWidth, menuHeight, viewportWidth, viewportHeight) {
  return {
    left: Math.max(MENU_MARGIN, Math.min(x, viewportWidth - menuWidth - MENU_MARGIN)),
    top: Math.max(MENU_MARGIN, Math.min(y, viewportHeight - menuHeight - MENU_MARGIN)),
  };
}

// `above` is a screen y the menu must end at, for a menu opened from
// something docked low on the screen; it is lifted by its own height.
function _mountMenu({ id, ariaLabel, screenX, screenY, items, above = null }) {
  closeAnyOpenMenu();
  if (items.length === 0) return null;
  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.id = id;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', ariaLabel);
  // eslint-disable-next-line vtt/no-raw-html-interpolation -- _renderMenu escapes every label with esc()
  menu.innerHTML = _renderMenu(items);
  document.body.appendChild(menu);
  const { left, top } = menuPosition(
    screenX, above === null ? screenY : above - menu.offsetHeight,
    menu.offsetWidth, menu.offsetHeight, window.innerWidth, window.innerHeight,
  );
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  _wireMenu(menu, items.filter((i) => i !== 'separator'));
  return menu;
}

export function showMapContextMenu(mr, screenX, screenY, col, row) {
  if (!mr.state.isGM?.()) return null;
  const px = mr.state.map?.cell_px || 40;
  const items = [
    { label: 'Add Token Here', action: () => mr.showAddTokenDialog?.(col, row) },
    { label: 'Place Tokens Here…', action: () => mr._ui?.showBringTokens?.(col, row) },
    { label: 'Add Pin Here', action: () => mr.showPinForm?.(col, row) },
    ...(connectableMaps(mr.state).length > 0 ? [{ label: 'Connect a Map…', action: () => mr.showConnectMapForm?.() }] : []),
    ...(canBringEveryone(mr.state) ? [{ label: 'Bring Everyone Here', action: () => bringEveryoneTo(mr, (col + 0.5) * px, (row + 0.5) * px) }] : []),
    { label: 'Toggle Fog Cell', action: () => mr._toggleSingleFogCell?.(col, row) },
    'separator',
    { label: 'Reveal Area', action: () => mr.startAreaSelection?.('reveal') },
    { label: 'Hide Area', action: () => mr.startAreaSelection?.('hide') },
  ];
  return _mountMenu({
    id: 'map-context-menu', ariaLabel: 'Map actions',
    screenX, screenY, items,
  });
}

/** Gives a map to everyone, and says so when the room refuses. */
export function showMapToAll(state, id) {
  return state.switchMap(id).catch((err) => showErrorNotification(
    new VTTError(ErrorType.STATE_WRITE, 'Could not show this map to players', err),
  ));
}

/** What a GM can do with a connected map that lies beside the active one. */
export function showConnectedMapMenu(mr, copy, screenX, screenY) {
  if (!mr.state.isGM?.()) return null;
  // The Table look names these as the GM screen does: Look, Put down.
  const table = tableLookOn();
  const isPlayersMap = copy.mapId === mr.state.roomMapId;
  const items = [
    { label: table ? 'Look' : 'Preview', action: () => mr.state.previewMap(copy.mapId) },
    ...(isPlayersMap ? [] : [{ label: table ? 'Put down' : 'Show to players', action: () => showMapToAll(mr.state, copy.mapId) }]),
    { label: 'Move the party here', action: () => runTravel(mr, copy.pin) },
  ];
  return _mountMenu({
    id: 'connected-map-menu', ariaLabel: `Actions for ${copy.map.name || 'Untitled map'}`,
    screenX, screenY, items,
  });
}

export function showPinContextMenu(mr, pin, screenX, screenY) {
  if (!mr.state.isGM?.()) return null;
  const items = [
    ...(destinationOf(mr.state.pins, pin) ? [{
      label: `Move the party to ${destinationMapName(mr.state, pin)}`,
      action: () => runTravel(mr, pin),
    }] : []),
    { label: 'Edit Pin', action: () => mr.showEditPinForm?.(pin) },
    { label: 'Remove Pin', danger: true, action: () => mr.removePin?.(pin.id) },
  ];
  return _mountMenu({
    id: 'pin-context-menu', ariaLabel: `Actions for pin "${pin.label || ''}"`,
    screenX, screenY, items,
  });
}

/** What a GM can do with a door. Players see one only when it is shown to them. */
export function showDoorContextMenu(mr, door, screenX, screenY) {
  const { state } = mr;
  if (!state.isGM?.()) return null;
  const items = [
    { label: door.is_open ? 'Close Door' : 'Open Door', action: () => setDoorOpen(state, door, !door.is_open) },
    {
      label: door.players_see ? 'Hide from Players' : 'Show to Players',
      action: () => state.updateWall(door.id, { players_see: !door.players_see }).catch(showErrorNotification),
    },
    { label: 'Remove Door', danger: true, action: () => state.removeWall(door.id).catch(showErrorNotification) },
  ];
  return _mountMenu({ id: 'door-context-menu', ariaLabel: 'Actions for this door', screenX, screenY, items });
}

/**
 * Slim token menu (<=10 items). Damage, heal, and conditions live on
 * the token action bar, which appears because opening this menu also
 * selects the token; the menu keeps the less frequent structure and
 * lifecycle actions.
 */
export function showTokenContextMenu(mr, token, screenX, screenY, { above = null } = {}) {
  const tokenData = mr.state.tokens.get(token.id) || token;
  const isGM = !!mr.state.isGM?.();
  const selfId = mr.state.widgetManager?.userId ?? null;
  const isOwner = tokenData?.owner_user_id != null && tokenData.owner_user_id === selfId;
  const isNPC = tokenData?.type === ENTITY_TYPES.NPC;

  // Right-click is the menu and nothing else. Selecting here as well
  // popped the TokenActionBar alongside it - eleven affordances from
  // one click. Left-click selection is the bar's gesture.

  const items = [];
  // The renderer has carried the controller as `_ui` since MapCanvas
  // created it. This used to read the dev-only global instead, which is
  // assigned only under import.meta.env.DEV, so Attack, the initiative
  // items and Duplicate Token silently did nothing in a real build.
  const ui = mr._ui;

  // Attack: non-owner player on their combat turn.
  if (!isGM && !isOwner && ui?._isMyCombatTurn?.() && mr.state.initiative?.active) {
    items.push({ label: 'Attack', action: () => ui._showAttackFromTargetModal?.(token.id) });
    items.push('separator');
  }

  items.push({
    label: 'View Sheet',
    action: () => {
      window.dispatchEvent(new CustomEvent(VTT_EVENTS.VIEW_SHEET, { detail: { tokenId: token.id } }));
    },
  });

  if (isGM || isOwner) {
    items.push({
      label: 'Adjust HP & Conditions',
      action: () => {
        selectedTokenSignal.value = token.id;
        mr.setSelectedToken?.(token.id);
      },
    });
    items.push({
      label: 'Edit token',
      action: () => ui?.showTokenForm?.(token.id),
    });
  }

  items.push({
    label: 'Ping Here',
    action: () => {
      let px = tokenData.x;
      let py = tokenData.y;
      if ((px == null || py == null) && tokenData.col != null && tokenData.row != null && mr.state?.map) {
        const cellPx = mr.state.map.cell_px || 40;
        const size = tokenData.size || 1;
        px = (tokenData.col + size / 2) * cellPx;
        py = (tokenData.row + size / 2) * cellPx;
      }
      if (px != null && py != null) {
        mr.broadcastPing?.(px, py);
      }
    },
  });

  if (isGM) {
    items.push({ label: 'Act as', action: () => actAs(ui, token.id) });
    const inOrder = mr.state.initiative?.order?.some((e) => e.token_id === token.id);
    items.push(inOrder
      ? { label: 'Remove from Initiative', action: () => ui?.removeFromInitiative?.(token.id) }
      : { label: 'Add to Initiative', action: () => ui?.addTokenToInitiative?.(token.id) });
  }
  if (isGM || isOwner) {
    items.push({ label: 'Duplicate Token', action: () => ui?.duplicateToken?.(token.id) });
    items.push(tokenData?.facing != null
      ? { label: 'Clear Facing', action: () => mr._clearFacing?.(token.id) }
      : { label: 'Set Facing', action: () => mr._startFacingMode?.(token.id) });
    items.push('separator');
  }

  if (isGM) {
    if (isNPC) {
      const hpShown = isTokenHpPublic(tokenData);
      items.push({
        label: hpShown ? 'Hide HP from players' : 'Show HP to players',
        action: () => mr.toggleTokenHPVisibility?.(token.id),
      });
    }
    items.push({ label: 'Remove Token', danger: true, action: () => mr.removeToken?.(token.id) });
  }

  // Drop a trailing separator if the last entry is one (happens when
  // the user is a non-GM non-owner with only View Sheet visible).
  while (items.length && items[items.length - 1] === 'separator') items.pop();

  return _mountMenu({
    id: 'token-context-menu',
    ariaLabel: `Actions for ${tokenData?.name || 'token'}`,
    screenX, screenY, items, above,
  });
}
