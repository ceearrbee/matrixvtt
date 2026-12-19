/**
 * The map's tool buttons and the tool lists behind them, shared by the
 * floating toolbar and the Table look's edge folder.
 */

import { h } from 'preact';
import { TOOL_GROUPS } from '../../utils/constants.js';
import { pickMapTool } from '../../map/tool-groups.js';
import {
  WallIcon, LightIcon, PinIcon, PathIcon, PingIcon,
  SelectIcon, PencilIcon, LineToolIcon, RectToolIcon, CircleToolIcon, RulerIcon,
} from '../icons/index.jsx';
import { ToolButton } from './ToolButton.jsx';
import { TemplateTool } from './TemplateTool.jsx';

// Map tool ids -> editorial SVG icons. Every tool renders a stroked
// SVG; the Unicode glyph in the TOOLS tuple survives only as a
// fallback for ids missing here.
const TOOL_ICONS = {
  pointer: SelectIcon,
  pencil: PencilIcon,
  line: LineToolIcon,
  rect: RectToolIcon,
  circle: CircleToolIcon,
  measure: RulerIcon,
  wall: WallIcon,
  light: LightIcon,
  pin: PinIcon,
  connect: PathIcon,
};

// Visible name and shortcut key shown beside each tool when labels are on.
// The keys match the tooltips in TOOLS below and map/input/keyboard.js.
const TOOL_LABELS = Object.freeze({
  pointer: ['Select', 'V'], pencil: ['Pencil', 'P'], line: ['Line', 'L'], rect: ['Rectangle', 'R'],
  circle: ['Circle', 'C'], measure: ['Measure', 'M'], wall: ['Wall', 'W'], light: ['Light', 'O'],
  pin: ['Pin', 'I'], connect: ['Connect', 'J'],
});

// Tool tuple shape: [id, glyph, tooltip-with-shortcut, aria-label, sr-only-name].
// Exported so keyboard-help can render a Map section without duplicating the
// shortcut strings.
export const TOOLS = [
  ['pointer', '', 'Select / Move (V)', 'Select/Move tool (V)', 'Select tool'],
  null,
  ['pencil', '', 'Freehand pencil (P)', 'Pencil tool (P)', 'Pencil tool'],
  ['line', '╱', 'Line (L)', 'Line tool (L)', 'Line tool'],
  ['rect', '▭', 'Rectangle (R)', 'Rectangle tool (R)', 'Rectangle tool'],
  ['circle', '◯', 'Circle / Aura (C)', 'Circle/Aura tool (C)', 'Circle tool'],
  ['template-circle', '', 'Persistent circle template (T)', 'Template circle (T)', 'Template circle tool'],
  null,
  ['measure', '', 'Measure distance (M)', 'Measure tool (M)', 'Measure tool'],
  null,
];

// GM-only tools appended after the base list when the viewer is a GM.
export const GM_TOOLS = [
  ['wall', '', 'Draw sight-blocking wall (W)', 'Wall tool (W)', 'Wall tool'],
  ['light', '', 'Place a light source (O)', 'Light tool (O)', 'Light tool'],
  ['pin', '', 'Drop a map pin, then click the map (I)', 'Pin tool (I)', 'Pin tool'],
  ['connect', '', 'Draw a path between two pins (J)', 'Connect pins tool (J)', 'Connect pins tool'],
  null,
];

// Tool groups - only the active group's tools render. Measure lives
// in Navigation (it's a non-destructive "read the map" tool, useful
// alongside pointer in Combat).
const GROUP_TOOL_IDS = Object.freeze({
  [TOOL_GROUPS.NAVIGATION]: new Set(['pointer', 'measure']),
  [TOOL_GROUPS.DRAWING]:    new Set(['pencil', 'line', 'rect', 'circle', 'template-circle']),
  [TOOL_GROUPS.GM]:         new Set(['wall', 'light', 'pin', 'connect']),
});

/** The tools of one group, in toolbar order. A GM's tools are marked `kind: 'gm'`. */
export function toolsIn(group, isGM) {
  const all = isGM
    ? [...TOOLS, ...GM_TOOLS.map((t) => (t === null ? null : { tuple: t, kind: 'gm' }))]
    : TOOLS;
  return all.filter((t) => {
    if (t === null) return false; // separators only meaningful in flat layout
    const id = Array.isArray(t) ? t[0] : t.tuple[0];
    return GROUP_TOOL_IDS[group]?.has(id);
  });
}

export function mapToolButton(t, i, { ui, activeTool, labels }) {
  const tuple = Array.isArray(t) ? t : t.tuple;
  const kind = Array.isArray(t) ? null : t.kind;
  const id = tuple[0];
  if (id === 'template-circle') return h(TemplateTool, { key: id, ui, activeTool, labels });
  const [label, keyHint] = TOOL_LABELS[id] ?? [tuple[4], undefined];
  const Icon = TOOL_ICONS[id];
  return h(ToolButton, {
    key: id || `tool-${i}`, labels, label, keyHint, active: id === activeTool,
    icon: Icon ? h(Icon, {}) : tuple[1], srName: tuple[4],
    'data-tool': id, 'data-tooltip': tuple[2], 'aria-label': tuple[3], title: tuple[2],
    ...(kind ? { 'data-tool-kind': kind } : {}),
  });
}

export function PingButton({ ui, labels }) {
  return h(ToolButton, {
    labels, label: 'Ping', keyHint: 'G', icon: h(PingIcon, {}), srName: 'Ping tool', id: 'ping-btn',
    'data-tooltip': 'Ping location (G)', 'aria-label': 'Ping tool (G)', title: 'Ping location (G)',
    onClick: (e) => { e.stopPropagation(); ui.pingLocation?.(); },
  });
}

/** One click handler for a list of tool buttons: whichever `data-tool` button was pressed goes in hand. */
export const pickClickedTool = (ui) => (e) => {
  const btn = e.target.closest('[data-tool]');
  if (btn) pickMapTool(ui, btn.dataset.tool);
};
