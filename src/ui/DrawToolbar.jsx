/**
 * The map's tool groups, drawing options and zoom
 * controls, rendered beneath the canvas by MapStrip.
 */

import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { TOOL_GROUPS } from '../utils/constants.js';
import { activeToolGroupSignal, activeMapToolSignal } from '../state/ui-signals.js';
import { ViewAsPlayerToggle } from './ViewAsPlayerToggle.jsx';
import { syncActiveMapTool } from '../map/tool-groups.js';
import {
  WallIcon, LightIcon, PinIcon, PingIcon,
  SelectIcon, PencilIcon, LineToolIcon, RectToolIcon, CircleToolIcon, RulerIcon,
  PanelIcon,
} from './icons/index.jsx';
import { GmSceneActions, DrawingControls } from './DrawToolbarActions.jsx';
import { ToolButton } from './toolbar/ToolButton.jsx';
import { TemplateTool } from './toolbar/TemplateTool.jsx';
import { MoreMenu } from './toolbar/MoreMenu.jsx';
import { useToolbarLabels } from './toolbar-labels.js';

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
};

// Visible name and shortcut key shown beside each tool when labels are on.
// The keys match the tooltips in TOOLS below and map/input/keyboard.js.
const TOOL_LABELS = Object.freeze({
  pointer: ['Select', 'V'], pencil: ['Pencil', 'P'], line: ['Line', 'L'], rect: ['Rectangle', 'R'],
  circle: ['Circle', 'C'], measure: ['Measure', 'M'], wall: ['Wall', 'W'], light: ['Light', 'O'],
  pin: ['Pin', 'I'],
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

// Tool groups - only the active group's tools render. Measure lives
// in Navigation (it's a non-destructive "read the map" tool, useful
// alongside pointer in Combat). Switch group via tabs at the top.
const GROUP_TOOL_IDS = Object.freeze({
  [TOOL_GROUPS.NAVIGATION]: new Set(['pointer', 'measure']),
  [TOOL_GROUPS.DRAWING]:    new Set(['pencil', 'line', 'rect', 'circle', 'template-circle']),
  [TOOL_GROUPS.GM]:         new Set(['wall', 'light', 'pin']),
});

// The GM group is the map-setup home: walls, lights, pins,
// plus the add-token and fog area actions rendered alongside them.
const GROUP_LABELS = Object.freeze({
  [TOOL_GROUPS.NAVIGATION]: 'Nav',
  [TOOL_GROUPS.DRAWING]:    'Draw',
  [TOOL_GROUPS.GM]:         'Map setup',
});

// GM-only tools appended after the base list when the viewer is a GM.
export const GM_TOOLS = [
  ['wall', '', 'Draw sight-blocking wall (W)', 'Wall tool (W)', 'Wall tool'],
  ['light', '', 'Place a light source (O)', 'Light tool (O)', 'Light tool'],
  ['pin', '', 'Drop a map pin, then click the map (I)', 'Pin tool (I)', 'Pin tool'],
  null,
];

export function DrawToolbar({ ui }) {
  const activeTool = activeMapToolSignal.value;
  const labels = useToolbarLabels();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => () => { activeMapToolSignal.value = 'pointer'; }, []);
  const onTool = (e) => {
    const btn = e.target.closest('[data-tool]');
    if (!btn) return;
    const tool = btn.dataset.tool;
    syncActiveMapTool(tool);
    ui.setDrawTool?.(tool);
  };
  const onToggle = () => setCollapsed((v) => !v);

  const isGM = ui.state?.isGM?.() === true;
  const userGroup = activeToolGroupSignal.value;
  const groupTabs = [
    TOOL_GROUPS.NAVIGATION,
    ...(ui.state?.canDraw?.() !== false ? [TOOL_GROUPS.DRAWING] : []),
    ...(isGM ? [TOOL_GROUPS.GM] : []),
  ];
  const groupOffered = groupTabs.some((g) => g === userGroup);
  const activeGroup = !groupOffered ? TOOL_GROUPS.NAVIGATION : userGroup;
  // Build the full tool list once, then filter to the active group.
  const allTools = isGM
    ? [...TOOLS, ...GM_TOOLS.map((t) => (t === null ? null : { tuple: t, kind: 'gm' }))]
    : TOOLS;
  const tools = allTools.filter((t) => {
    if (t === null) return false; // separators only meaningful in flat layout
    const id = Array.isArray(t) ? t[0] : t.tuple[0];
    return GROUP_TOOL_IDS[activeGroup]?.has(id);
  });
  const switchGroup = (g) => {
    activeToolGroupSignal.value = g;
  };

  return h('div', {
    class: `draw-toolbar map-toolbar${collapsed ? ' draw-toolbar--collapsed' : ''}${labels ? ' draw-toolbar--labelled' : ''}`,
    role: 'toolbar', 'aria-label': 'Drawing tools',
  }, [
    // A tablist may hold only tabs, so the toggle sits beside it.
    h('div', { class: 'draw-toolbar__groups' }, [
      h('div', { class: 'draw-toolbar__group-tabs', role: 'tablist', 'aria-label': 'Tool group' },
        groupTabs.map((g) => h('button', {
          key: g,
          type: 'button',
          role: 'tab',
          class: `dtb-group${g === activeGroup ? ' dtb-group--active' : ''}`,
          'data-tool-group': g,
          ...(g === TOOL_GROUPS.GM ? { 'data-tour': 'map-setup' } : {}),
          'aria-selected': String(g === activeGroup),
          'aria-disabled': 'false',
          onClick: () => switchGroup(g),
        }, GROUP_LABELS[g]))),
      h('button', {
        class: 'dtb-btn dtb-btn--toggle',
        id: 'toggle-toolbar',
        'data-tooltip': 'Toggle toolbar',
        'aria-label': 'Toggle toolbar',
        title: 'Toggle toolbar',
        onClick: onToggle,
      }, [
        h(PanelIcon, {}),
        h('span', { class: 'sr-only' }, 'Toggle toolbar'),
      ]),
    ]),
    h('div', { class: 'draw-toolbar__content', 'data-tour': 'map-tools', onClick: onTool }, [
      ...tools.map((t, i) => {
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
      }),
      h(ToolButton, {
        key: 'ping', labels, label: 'Ping', keyHint: 'G', icon: h(PingIcon, {}), srName: 'Ping tool', id: 'ping-btn',
        'data-tooltip': 'Ping location (G)', 'aria-label': 'Ping tool (G)', title: 'Ping location (G)',
        onClick: (e) => { e.stopPropagation(); ui.pingLocation?.(); },
      }),
      isGM && h(ViewAsPlayerToggle, { labels }),
      ...(activeGroup === TOOL_GROUPS.GM ? GmSceneActions({ ui, labels }) : []),
      ...(activeGroup === TOOL_GROUPS.DRAWING ? DrawingControls({ ui, activeTool, labels }) : []),
      h('div', { class: 'dtb-sep', role: 'separator' }),
      h(MoreMenu, { ui, group: activeGroup, labels }),
    ]),
  ]);
}
