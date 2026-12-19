import { activeMapToolSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { TOOL_GROUPS } from '../utils/constants.js';
import { FOG_BRUSH_TOOLS } from '../utils/ui-constants.js';

const TOOL_TO_GROUP = {
  pointer: TOOL_GROUPS.NAVIGATION,
  measure: TOOL_GROUPS.NAVIGATION,
  pencil: TOOL_GROUPS.DRAWING,
  line: TOOL_GROUPS.DRAWING,
  rect: TOOL_GROUPS.DRAWING,
  circle: TOOL_GROUPS.DRAWING,
  erase: TOOL_GROUPS.DRAWING,
  'template-circle': TOOL_GROUPS.DRAWING,
  'template-cone': TOOL_GROUPS.DRAWING,
  'template-line': TOOL_GROUPS.DRAWING,
  'template-square': TOOL_GROUPS.DRAWING,
  wall: TOOL_GROUPS.GM,
  light: TOOL_GROUPS.GM,
  pin: TOOL_GROUPS.GM,
  connect: TOOL_GROUPS.GM,
  [FOG_BRUSH_TOOLS.REVEAL]: TOOL_GROUPS.GM,
  [FOG_BRUSH_TOOLS.HIDE]: TOOL_GROUPS.GM,
};

export function toolGroupFor(tool) {
  return TOOL_TO_GROUP[tool] ?? null;
}

export function syncActiveMapTool(tool) {
  if (!tool) return;
  activeMapToolSignal.value = tool;
  const group = toolGroupFor(tool);
  if (group) activeToolGroupSignal.value = group;
}

/** Puts a map tool in hand: the toolbar's highlight and the renderer's tool together. */
export function pickMapTool(ui, tool) {
  syncActiveMapTool(tool);
  ui.setDrawTool?.(tool);
}
