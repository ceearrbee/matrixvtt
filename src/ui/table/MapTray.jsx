/** The map tools: one tray with every tool, pen and command in its own place. */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { activeMapIdSignal, fogSignal } from '../../state/signals.js';
import { activeMapToolSignal, viewAsPlayerSignal } from '../../state/ui-signals.js';
import { pickMapTool } from '../../map/tool-groups.js';
import { TOOL_GROUPS } from '../../utils/constants.js';
import { DRAW_COLORS, FOG_MODES } from '../../utils/ui-constants.js';
import {
  CircleToolIcon, EraseIcon, EyeIcon, FogIcon, LightIcon, LineToolIcon, MapsIcon, PathIcon, PencilIcon, PingIcon, PinIcon, PlusIcon,
  RectToolIcon, RulerIcon, SelectIcon, WallIcon,
} from '../icons/index.jsx';
import { buildMoreItems } from '../toolbar/more-menu-items.js';
import { TemplateTool } from '../toolbar/TemplateTool.jsx';
import { TRAY_GROUPS, placeStyle } from './map-tray.js';
import './map-tray.css';

/** What a press takes in hand. */
const TOOLS = {
  select: { tool: 'pointer', label: 'Select', keyHint: 'V', tip: 'Select or move', Icon: SelectIcon },
  measure: { tool: 'measure', label: 'Measure', keyHint: 'M', tip: 'Measure a distance', Icon: RulerIcon },
  walls: { tool: 'wall', label: 'Walls', keyHint: 'W', tip: 'Draw sight-blocking walls', Icon: WallIcon },
  lights: { tool: 'light', label: 'Lights', keyHint: 'O', tip: 'Place a light', Icon: LightIcon },
  pins: { tool: 'pin', label: 'Pins', keyHint: 'I', tip: 'Drop a pin on the map', Icon: PinIcon },
  paths: { tool: 'connect', label: 'Paths', keyHint: 'J', tip: 'Draw a path between two pins', Icon: PathIcon },
  pencil: { tool: 'pencil', label: 'Pencil', keyHint: 'P', tip: 'Draw freehand', Icon: PencilIcon },
  line: { tool: 'line', label: 'Line', keyHint: 'L', tip: 'Draw a line', Icon: LineToolIcon },
  rect: { tool: 'rect', label: 'Rectangle', keyHint: 'R', tip: 'Draw a rectangle', Icon: RectToolIcon },
  circle: { tool: 'circle', label: 'Circle', keyHint: 'C', tip: 'Draw a circle', Icon: CircleToolIcon },
  erase: { tool: 'erase', label: 'Erase', keyHint: 'E', tip: 'Erase drawings', Icon: EraseIcon },
};
const PENS = { red: DRAW_COLORS.RED, blue: DRAW_COLORS.BLUE, green: DRAW_COLORS.GREEN, yellow: DRAW_COLORS.YELLOW, black: DRAW_COLORS.BLACK, white: DRAW_COLORS.WHITE };
const WIDTHS = { thin: 2, normal: 3, thick: 6 };
const ICON_PATHS = {
  undo: 'M4 7h8a4 4 0 0 1 0 8H8M7 3 3 7l4 4', redo: 'M14 7H6a4 4 0 0 0 0 8h4M11 3l4 4-4 4',
  'zoom-out': 'M3 9h12', 'zoom-in': 'M9 3v12M3 9h12', 'zoom-fit': 'M3 7V3h4M11 3h4v4M15 11v4h-4M7 15H3v-4', check: 'm4 9 4 4 6-8',
};

const nameOf = (id) => `${id[0].toUpperCase()}${id.slice(1)} line`;
const LineIcon = ({ id }) => h('svg', { viewBox: '0 0 18 18', class: 'map-tool__line' }, h('path', { d: ICON_PATHS[id] }));

/** @param {{ id: string, label?: string, keyHint?: string, tip?: string, active?: boolean, icon?: any, style?: string, [attr: string]: any }} props */
function Counter({ id, label, keyHint, tip, active, icon, style = '', ...attrs }) {
  return h('button', {
    type: 'button', 'data-place': id, 'aria-keyshortcuts': keyHint, 'aria-pressed': active === undefined ? undefined : String(active),
    title: tip && (keyHint ? `${tip} (${keyHint})` : tip), ...attrs, class: 'map-tool', style: `${placeStyle(id)}; ${style}`,
  }, [
    icon && h('span', { key: 'icon', class: 'map-tool__icon', 'aria-hidden': 'true' }, icon),
    label && h('span', { key: 'label', class: 'map-tool__label' }, label),
  ]);
}

/** Drawn by the shared shape picker, which names the shape in hand. There is no room for that on the counter. */
function TemplateCounter({ active, icon, title, onClick, 'data-tool': tool, 'aria-label': name, 'aria-expanded': expanded, 'aria-controls': controls }) {
  return h(Counter, {
    id: 'template', label: 'Template', active, icon, title, onClick,
    'data-tool': tool, 'aria-label': name, 'aria-haspopup': 'true', 'aria-expanded': expanded, 'aria-controls': controls,
  });
}

function FogCounter({ ui, fogOpen, onFogOpen }) {
  const covered = (fogSignal.value.get(activeMapIdSignal.value)?.mode ?? FOG_MODES.HIDDEN) === FOG_MODES.HIDDEN;
  const onClick = () => {
    onFogOpen(!fogOpen);
    if (!fogOpen && !covered) ui.toggleFog();
  };
  return h(Counter, {
    id: 'fog', label: 'Fog', icon: h(FogIcon, {}), active: fogOpen, 'aria-expanded': String(fogOpen), tip: covered ? 'Fog controls' : 'Cover the map with fog', onClick,
  });
}

function PlayerViewCounter() {
  const on = viewAsPlayerSignal.value;
  return h(Counter, {
    id: 'view-as', label: 'Player view', icon: h(EyeIcon, {}), active: on, tip: 'The map as your players see it', onClick: () => { viewAsPlayerSignal.value = !on; },
  });
}

/** The renderer holds the pen, so the tray shows it as it was left. */
function usePen(ui) {
  const [pen, setPen] = useState({ color: ui.mapRenderer?.drawColor, width: ui.mapRenderer?.drawWidth });
  return {
    pen,
    setColor: (color) => { ui.setDrawColor(color); setPen({ ...pen, color }); },
    setWidth: (width) => { ui.setDrawWidth(width); setPen({ ...pen, width }); },
  };
}

export function MapTray({ ui, isGM, fogOpen, onFogOpen }) {
  const inHand = activeMapToolSignal.value;
  const { pen, setColor, setWidth } = usePen(ui);
  const commands = Object.fromEntries(buildMoreItems(ui, TOOL_GROUPS.DRAWING).map((item) => [item.key, item]));
  const shown = { play: true, setup: isGM, draw: ui.state.canDraw(), view: true };

  const counter = (id) => {
    if (TOOLS[id]) {
      const { tool, Icon, ...words } = TOOLS[id];
      const active = tool === inHand;
      return h(Counter, { key: id, id, ...words, active, icon: h(Icon, {}), 'data-tool': tool, onClick: () => pickMapTool(ui, active ? 'pointer' : tool) });
    }
    if (PENS[id]) {
      const active = pen.color === PENS[id];
      return h(Counter, { key: id, id, active, 'data-pen': id, 'aria-label': nameOf(id), title: nameOf(id), style: `--pen: ${PENS[id]}`, icon: active && h(LineIcon, { id: 'check' }), onClick: () => setColor(PENS[id]) });
    }
    if (WIDTHS[id]) {
      return h(Counter, { key: id, id, active: pen.width === WIDTHS[id], 'aria-label': nameOf(id), title: nameOf(id), icon: h('i', { class: 'map-tool__width', style: `--thick: ${WIDTHS[id]}px` }), onClick: () => setWidth(WIDTHS[id]) });
    }
    switch (id) {
      case 'ping': return h(Counter, { key: id, id, label: 'Ping', keyHint: 'G', tip: 'Show everyone a spot', icon: h(PingIcon, {}), onClick: () => ui.pingLocation() });
      case 'view-as': return h(PlayerViewCounter, { key: id });
      case 'fog': return h(FogCounter, { key: id, ui, fogOpen, onFogOpen });
      case 'token': return h(Counter, { key: id, id, label: 'Token', tip: 'Add a token, then click the map to place it', icon: h(PlusIcon, {}), onClick: () => ui.beginTokenPlacement() });
      case 'grid': return h(Counter, { key: id, id, label: 'Grid', tip: 'Map and grid settings', icon: h(MapsIcon, {}), onClick: () => ui.openMapsPanel() });
      case 'template': return h(TemplateTool, { key: id, ui, activeTool: inHand, Button: TemplateCounter });
      case 'clear-drawings': return h(Counter, { key: id, id, label: 'Clear all', tip: commands[id].title, onClick: commands[id].run });
      default: return h(Counter, { key: id, id, tip: commands[id].title, 'aria-label': commands[id].label, icon: h(LineIcon, { id }), onClick: commands[id].run });
    }
  };

  return h('div', { class: 'map-tray' }, TRAY_GROUPS.filter((g) => shown[g.id]).map((g) => h('div', {
    key: g.id, class: 'map-tray__group', role: 'group', 'aria-label': g.name, 'data-group': g.id, style: `--top: ${g.top}; --tall: ${g.height}`,
  }, g.ids.map(counter))));
}
