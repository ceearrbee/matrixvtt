/**
 * Shared warning surface for CharacterSheet / NPCSheet when the ruleset
 * is loaded but declares no `character_sheet.sections` / `npc_sheet.sections`.
 */
import { h } from 'preact';
import { EmptyState } from './EmptyState.jsx';
import { ENTITY_TYPES } from '../utils/constants.js';

export function SheetMissingSectionsWarning({ entityKind }) {
  const noun = entityKind === ENTITY_TYPES.NPC ? 'NPC' : 'character';
  return h(EmptyState, {
    title: 'No sheet layout',
    body: `This game system doesn't describe a ${noun} sheet, so there is nothing to show here. The GM can pick another game system in Settings.`,
  });
}
