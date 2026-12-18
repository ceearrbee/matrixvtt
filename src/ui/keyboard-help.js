/**
 * Keyboard shortcut reference panel.
 *
 * Call showKeyboardHelp({ isGM }) to open a modal listing the keyboard shortcuts for that role.
 * Press ? (outside an input field) to trigger it from useKeyboardShortcuts.
 */

import { h } from 'preact';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { tableLookOn } from './look.js';
import { MODAL_WIDTHS } from '../utils/ui-constants.js';
import { TOOLS, GM_TOOLS } from './DrawToolbar.jsx';

// Derive a key+desc row from a TOOLS tuple. Tooltip strings end with
// "(K)" - pull the K and strip the suffix. Single source of truth so
// the shortcut list never drifts from the toolbar.
function tooltipToRow(tuple) {
  const tooltip = tuple[2];
  const m = /\(([^)]+)\)\s*$/.exec(tooltip);
  const key = m ? m[1] : '';
  const desc = m ? tooltip.slice(0, m.index).trim() : tooltip;
  return { key, desc };
}

const MAP_TOOL_ROWS = [
  ...TOOLS.filter(Boolean).map(tooltipToRow),
  ...GM_TOOLS.filter(Boolean).map((t) => ({ ...tooltipToRow(t), gm: true })),
].filter((r) => r.key);

// Cone, line and square are shapes of the template tool rather than
// tools of their own, so they have no toolbar tooltip to derive from.
const TEMPLATE_SHAPE_ROWS = [
  { key: 'K', desc: 'Cone template - same control as the circle template' },
  { key: 'B', desc: 'Line template - same control as the circle template' },
  { key: 'S', desc: 'Square template - same control as the circle template' },
];

const TOKEN_MOVEMENT_ROWS = [
  { key: 'N / Shift+N', desc: 'Select the next / previous token on the map' },
  { key: 'Arrow keys', desc: 'Move the selected token by one cell (Shift = 5 cells)' },
  { key: 'Enter',      desc: 'Commit the move' },
  { key: 'Esc',        desc: 'Put the token back where it started' },
];

const COMBAT_ROWS = [
  { key: ']', desc: 'End / next combat turn (GM or active player)' },
  { key: '[', desc: 'Previous combat turn (GM)', gm: true },
];

const GLOBAL_ROWS = [
  { key: 'E',          desc: 'Erase drawing' },
  { key: 'G',          desc: 'Ping location on map' },
  { key: 'Ctrl+Z',     desc: 'Undo last map action' },
  { key: 'Ctrl+Y',     desc: 'Redo map action' },
  { key: 'Ctrl+Shift+D', desc: 'Toggle debug mode', gm: true },
  { key: 'Ctrl+K',     desc: 'Search the campaign or run a command, from anywhere including the chat box' },
  { key: '/',          desc: 'The same palette, when you are not typing in a field' },
  { key: '?',          desc: 'Show this keyboard shortcut help' },
  { key: 'F',          desc: 'Focus mode: hide both side rails, and show them again', classic: true },
  { key: 'Esc',        desc: 'Close the open drawer' },
  { key: '← →',        desc: 'Move between the companion tabs, once one has focus' },
];

const SHORTCUTS = [...MAP_TOOL_ROWS, ...TEMPLATE_SHAPE_ROWS, ...TOKEN_MOVEMENT_ROWS, ...COMBAT_ROWS, ...GLOBAL_ROWS];

// Chat commands, typed into the composer. This panel is the only place
// they are taught, so it carries them alongside the key bindings.
const COMMAND_ROWS = [
  { key: '/roll 1d20+5', desc: 'Roll dice in chat (alias: /r)' },
  { key: '/w @user',     desc: 'Aside to one player (others can read it in Element)' },
  { key: '/as Name',     desc: 'Speak as a named character or NPC' },
  { key: '/asd Name',    desc: 'Describe an action as a named character' },
];

/** Rows a player does not get (GM map tools, previous turn, debug) are marked `gm`. Table has no `classic` rows. */
export function shortcutRowsFor(isGM) {
  return SHORTCUTS.filter((row) => (isGM || !row.gm) && !(row.classic && tableLookOn()));
}

const KBD_STYLE = 'font-family:var(--font-mono);background:var(--color-background-secondary);border:0.5px solid var(--color-border-primary);border-radius:var(--border-radius-lg);padding:var(--space-2xs) var(--space-sm);';

function rowTable(rows) {
  return h('table', { style: 'border-collapse:collapse;width:100%;font-size:0.875rem;' },
    h('tbody', null, rows.map(({ key, desc }) => h('tr', null, [
      h('td', { style: 'padding:var(--space-xs) var(--space-xl) var(--space-xs) 0;white-space:nowrap;' },
        h('kbd', { style: KBD_STYLE }, key)),
      h('td', { style: 'padding:var(--space-xs) 0;' }, desc),
    ]))));
}

const heading = (text, first) => h('h3', {
  style: `margin:${first ? '0' : 'var(--space-2xl)'} 0 var(--space-md);font-size:var(--font-size-sm);`,
}, text);

/** A player's first question is how to talk and roll, so their chat commands lead. */
function helpSections(isGM) {
  const keys = rowTable(shortcutRowsFor(isGM));
  const commands = rowTable(COMMAND_ROWS);
  return isGM
    ? [keys, heading('Chat commands', false), commands]
    : [heading('Chat commands', true), commands, heading('Keys', false), keys];
}

export function showKeyboardHelp({ isGM = false } = {}) {
  openModal((close) => h(Modal, {
      id: 'kbd-help-modal',
      title: 'Keyboard shortcuts',
      maxWidth: MODAL_WIDTHS.MEDIUM,
      closeOnOverlay: true,
      closeOnEscape: true,
      onClose: close,
    }, [
      ...helpSections(isGM),
      h('div', { class: 'form-actions', style: 'display:flex;justify-content:flex-end;' },
        h('button', { class: 'dbt btn-primary', 'data-modal-close': true }, 'Close')),
    ]));
}
