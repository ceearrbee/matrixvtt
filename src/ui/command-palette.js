/**
 * Command palette: one fuzzy search across everything the campaign
 * holds, and the commands you can run on it. Opens on Cmd/Ctrl+K
 * anywhere (including the chat composer, which holds the shell's
 * resting focus) or `/` outside a text field. Arrows + Enter picks;
 * a noun jumps to its contextual action (pan-to-token, open-sheet),
 * a verb runs it.
 *
 * The verbs live in `palette-commands.js`, which is where the
 * permission matrix is. This is the answer to "where is X" for the
 * features that otherwise need a right-click, or a tab inside a modal.
 *
 * Backed by `fuse.js` for fuzzy matching; the index is rebuilt each
 * time the palette opens so it always reflects the current state.
 * For our typical campaign sizes (tens to a few hundred entities)
 * the rebuild is cheap and avoids signal-subscription complexity.
 */

import Fuse from 'fuse.js';
import { h } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { canReadHandout } from './handout-readers.js';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { isInPlayerFog } from '../state/reader.js';
import { findableItems, findableNpcs, findablePages } from './findable.js';
import { emitVttError, stripErrorPrefix } from '../utils/errorHandling.js';
import { logger } from '../utils/logger.js';
import { selectedTokenSignal } from '../state/ui-signals.js';
import { buildPaletteCommands } from './palette-commands.js';
import { openGMPanelModal } from './GMTab.jsx';
import { isAreaLocked } from './guides/guide-view.js';

const PALETTE_ID = 'command-palette';
const MAX_RESULTS = 12;

const TYPE_LABELS = {
  command: 'Command',
  token: 'Token',
  character: 'Character',
  npc: 'NPC',
  item: 'Item',
  spell: 'Spell',
  handout: 'Handout',
  page: 'Page',
  map: 'Map',
  table: 'Roll table',
  pin: 'Pin',
};

// A player finds the tokens they can see on the open map, and their own
// tokens on any map.
function _findableTokens(state) {
  const tokens = [...(state.tokens ?? [])];
  if (state.isGM?.()) return tokens;
  const me = state.widgetManager?.userId;
  return tokens.filter(([, t]) => t && ((me && t.owner_user_id === me)
    || (t.map_id === state.activeMapId && state.isTokenVisibleToPlayer?.(t) !== false)));
}

// A player finds the pins they can see: on the open map, not GM-only, not in fog.
function _findablePins(state) {
  const pins = [...(state.pins ?? [])];
  if (state.isGM?.()) return pins;
  return pins.filter(([, p]) => p && !p.gm_only && p.map_id === state.activeMapId
    && !isInPlayerFog(p.map_id, p.col, p.row));
}

function _buildIndex(ui) {
  const state = ui.state;
  const isGM = state.isGM?.() === true;
  const mapsLocked = isAreaLocked(ui, 'maps');
  const handoutsLocked = isAreaLocked(ui, 'handouts');
  const sheetLocked = isAreaLocked(ui, 'sheet');
  const entries = [];
  const push = (kind, map) => {
    if (!map) return;
    for (const [id, content] of map) {
      if (!content) continue;
      const name = content.name || content.title || content.label;
      if (typeof name !== 'string' || !name) continue;
      entries.push({ id, kind, name, content });
    }
  };
  if (!mapsLocked) push('token', _findableTokens(state));
  if (!sheetLocked) push('character', state.characters);
  push('npc',       findableNpcs(state));
  push('item',      findableItems(state));
  push('spell',     state.spells);
  if (!handoutsLocked) {
    push('handout', [...(state.handouts ?? [])].filter(([, ho]) => ho && canReadHandout(state, ho)));
    // Half the Journal was unsearchable, and a map could not be found
    // from here at all.
    push('page',    findablePages(state));
  }
  if (!mapsLocked) push('map', isGM ? state.maps : null);
  push('table',     isGM ? state.tables : null);
  if (!mapsLocked) push('pin', _findablePins(state));
  return entries;
}

/** Verbs first: a command is what someone types the palette to reach. */
function _commandEntries(ui) {
  const isGM = ui.state?.isGM?.() === true;
  const combatActive = !!ui.state?.initiative?.active;
  const selectedId = selectedTokenSignal.value;
  const selectedToken = selectedId ? ui.state?.tokens?.get(selectedId) ?? null : null;
  const selectionSize = ui.mapRenderer?.selectedTokenIds?.size ?? 0;
  return buildPaletteCommands(ui, { isGM, combatActive, selectedToken, selectionSize }).map((c) => ({
    id: c.id, kind: 'command', name: c.label, content: c,
  }));
}

function _selectResult(ui, entry) {
  switch (entry.kind) {
    case 'command':
      return entry.content.run();
    case 'map':
      // Look, not Put down: a pick must not show the map to every player.
      return ui.state?.previewMap?.(entry.id);
    case 'page':
      ui.openDoc?.('page', entry.id);
      break;
    case 'table':
      openGMPanelModal(ui);
      break;
    case 'token': {
      const elsewhere = !!entry.content.map_id && entry.content.map_id !== ui.state?.activeMapId;
      const isGM = ui.state?.isGM?.() === true;
      // The GM looks at the token's map first. A player cannot open it, so there is nowhere to pan.
      if (elsewhere && isGM) ui.state.previewMap?.(entry.content.map_id);
      if (!elsewhere || isGM) ui.mapRenderer?.panToToken?.(entry.id);
      ui.previewToken?.(entry.id);
      break;
    }
    case 'character':
      ui.selectCharacterById?.(entry.id);
      break;
    case 'npc':
      ui.selectNPCById?.(entry.id);
      break;
    case 'item':
      ui.showItemPreview?.(entry.id);
      break;
    case 'spell':
      ui.showSpellPreview?.(entry.id);
      break;
    case 'handout':
      ui.showHandoutModal?.(entry.id);
      break;
    case 'pin': {
      const pin = entry.content;
      // Only a pin on the open map has a place to pan to.
      if (pin && pin.map_id === ui.state?.activeMapId && typeof pin.col === 'number' && typeof pin.row === 'number' && ui.mapRenderer) {
        const cellPx = ui.state?.map?.cell_px ?? 40;
        ui.mapRenderer.panTo?.((pin.col + 0.5) * cellPx, (pin.row + 0.5) * cellPx);
      }
      break;
    }
  }
}

function PaletteRow({ result, index, active, onPick }) {
  return h('div', {
    id: `cp-opt-${index}`,
    class: `cp-row${active ? ' cp-row--active' : ''}`,
    role: 'option',
    'data-index': String(index),
    'aria-selected': active ? 'true' : 'false',
    onClick: () => onPick(index),
  }, [
    h('span', { class: 'cp-row__kind' }, TYPE_LABELS[result.item.kind] || result.item.kind),
    h('span', { class: 'cp-row__name' }, result.item.name),
  ]);
}

function PaletteBody({ ui, entries, onClose }) {
  const fuse = useMemo(
    () => new Fuse(entries, { keys: ['name'], threshold: 0.4, ignoreLocation: true }),
    [entries],
  );
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const results = useMemo(() => (
    query
      ? fuse.search(query, { limit: MAX_RESULTS })
      : entries.slice(0, MAX_RESULTS).map((item) => ({ item }))
  ), [fuse, entries, query]);

  const pick = async (index) => {
    const r = results[index];
    if (!r) return;
    onClose();
    try { await _selectResult(ui, r.item); }
    catch (err) {
      logger.error('CommandPalette', err);
      emitVttError(`${r.item.name} failed: ${stripErrorPrefix(err?.message) || 'no reason given'}.`, err);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(activeIndex);
    }
  };

  return h('div', null, [
    h('input', {
      id: 'cp-input', type: 'text', class: 'form-input', placeholder: 'Search, or run a command…',
      'aria-label': 'Search the campaign, or run a command', autocomplete: 'off',
      role: 'combobox', 'aria-expanded': 'true',
      'aria-controls': 'cp-results', 'aria-autocomplete': 'list',
      'aria-activedescendant': results.length > 0 ? `cp-opt-${activeIndex}` : undefined,
      onInput: (e) => { setQuery(e.target.value.trim()); setActiveIndex(0); },
      onKeyDown,
    }),
    h('div', { id: 'cp-live', class: 'sr-only', 'aria-live': 'polite' },
      results.length === 0 ? 'No matches' : `${results.length} results`),
    // The list scrolls now that commands sit above the nouns, so it
    // needs its own tab stop: arrow keys are driven from the input,
    // but a keyboard user must still be able to reach and scroll it.
    h('div', {
      id: 'cp-results', role: 'listbox', 'aria-label': 'Search results',
      class: 'cp-results', tabindex: '0',
    }, results.length === 0
      ? h('div', { class: 'cp-empty' }, 'No matches')
      : results.map((result, i) => h(PaletteRow, {
        key: result.item.id, result, index: i, active: i === activeIndex, onPick: pick,
      }))),
  ]);
}

export function showCommandPalette(ui) {
  const entries = [..._commandEntries(ui), ..._buildIndex(ui)];
  openModal((close) =>
    h(Modal, { id: PALETTE_ID, title: 'Search or run a command', maxWidth: '480px', autoFocusSelector: '#cp-input', onClose: close },
      // Never empty: the commands are always there, so a fresh
      // campaign opens on what it can do rather than on an apology.
      h(PaletteBody, { ui, entries, onClose: close }),
    ),
  );
}
