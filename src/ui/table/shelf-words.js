/** What stands on the objects of the shelf, from the room itself. Decoration for the eye: each fact can be read in the opened object. */
import { ENTITY_TYPES } from '../../utils/constants.js';
import { resolveStatValue } from '../character-sheet-sections/display.js';
import { gmNotes } from './NotesPaper.jsx';
import { harmOf, seatEntity, seatSections } from './seat.js';
import { THING } from './things.js';

function folderWords(ui) {
  const scene = (ui.activityLog ?? []).find((entry) => entry.isSceneRoot);
  return { campaign: ui.state.settings?.name, scene: scene?.sceneTitle };
}

function noteWords(ui) {
  const edited = (page) => page.updated_at ?? page.created_at ?? 0;
  const [newest] = gmNotes(ui.state).sort((a, b) => edited(b) - edited(a));
  return { note: newest?.title };
}

/** The first three numbers of the sheet, the harm before the others. The ruleset names them. */
function sheetWords(ui) {
  const entity = seatEntity(ui.state);
  if (!entity) return {};
  const ruleset = ui.state.settings?.systemConfig;
  const stats = seatSections(ruleset, entity).stats.flatMap((grid) => grid.stats).map((stat) => resolveStatValue(ui, entity, stat));
  const [value1, value2, value3] = [harmOf(ruleset, entity)?.value, ...stats].filter((value) => value != null && value !== '-');
  const line = entity.type === ENTITY_TYPES.NPC ? entity.creature_type : entity.class_level;
  return { name: entity.name, class: line, value1, value2, value3 };
}

/** The name without what a bundled ruleset adds in brackets, such as "(generic)". */
function guideWords(ui) {
  const meta = ui.state.settings?.systemConfig?.meta;
  return { icon: meta?.guide_icon, ruleset: meta?.name?.replace(/\s*\([^)]*\)$/, '') };
}

const WORDS = { [THING.MAPS]: folderWords, [THING.NOTES]: noteWords, [THING.SHEET]: sheetWords, [THING.GUIDE]: guideWords };

/** @returns {Record<string, string | number>} the words by the name of their place, without the empty ones */
export function shelfWords(ui, thing) {
  const words = WORDS[thing]?.(ui) ?? {};
  return Object.fromEntries(Object.entries(words).filter(([, word]) => word != null && word !== ''));
}
