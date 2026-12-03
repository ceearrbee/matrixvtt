/**
 * Stepped first-use hints for a GM: the Map setup tab, the fog tools
 * and the first combat. Each is a short tour whose steps point at the
 * toolbar or strip itself. What triggers one and what it says live here.
 */
import { TOOL_GROUPS } from '../utils/constants.js';
import { FOG_BRUSH_TOOLS, MARQUEE_MODES } from '../utils/ui-constants.js';

export const FIRST_USE_HINT = Object.freeze({
  MAP_SETUP: 'map-setup',
  FOG: 'fog',
  COMBAT: 'combat',
});

export const FIRST_USE_STEPS = Object.freeze({
  [FIRST_USE_HINT.MAP_SETUP]: Object.freeze([
    {
      anchor: 'map-setup',
      title: 'Map setup',
      body: 'Everything you use to build a scene is in this tab: walls, lights, pins, tokens and fog.',
    },
    {
      anchor: 'map-tools',
      title: 'Tools',
      body: 'Pick a tool, then click or drag on the map to use it. Hover a button to see what it does.',
    },
    {
      anchor: 'view-as-player',
      title: 'View as player',
      body: 'Turn this on to see the map as your players do, with fog in place and GM-only layers hidden.',
    },
  ]),
  [FIRST_USE_HINT.FOG]: Object.freeze([
    {
      anchor: 'fog-toggle',
      title: 'Fog on or off',
      body: 'Fog hides the map from your players. Turn it off to show them the whole map.',
    },
    {
      anchor: 'fog-reveal',
      title: 'Reveal or hide a box',
      body: 'Drag a box on the map to reveal or hide the squares inside it. Players only see what you reveal.',
    },
    {
      anchor: 'fog-brush',
      title: 'Brush size',
      body: 'Paint over the map with a brush instead. Pick how many squares each stroke covers.',
    },
  ]),
  [FIRST_USE_HINT.COMBAT]: Object.freeze([
    {
      anchor: 'initiative',
      title: 'Turn order',
      body: 'Everyone in the fight is listed along the top of the map. Drag a name to change its place.',
    },
    {
      anchor: 'combat-actions',
      title: 'Turn controls',
      body: 'End turn passes play on. Previous turn steps back. The last button ends combat for everyone.',
    },
  ]),
});

/** Whether the armed tool, or the armed one-shot mode, changes fog. */
export function isFogTool(tool, oneShot) {
  if (tool === FOG_BRUSH_TOOLS.REVEAL || tool === FOG_BRUSH_TOOLS.HIDE) return true;
  const area = oneShot?.kind === 'area' ? oneShot.mode : null;
  return area === MARQUEE_MODES.REVEAL || area === MARQUEE_MODES.HIDE;
}

/**
 * The hints the GM's current screen calls for, most specific first, so a
 * fight that starts while Map setup is open gets the combat hint first.
 * @returns {string[]} FIRST_USE_HINT values
 */
export function hintsTriggered({ isGM, group, tool, oneShot, combatActive }) {
  if (!isGM) return [];
  const wanted = [];
  if (combatActive) wanted.push(FIRST_USE_HINT.COMBAT);
  if (isFogTool(tool, oneShot)) wanted.push(FIRST_USE_HINT.FOG);
  if (group === TOOL_GROUPS.GM) wanted.push(FIRST_USE_HINT.MAP_SETUP);
  return wanted;
}
