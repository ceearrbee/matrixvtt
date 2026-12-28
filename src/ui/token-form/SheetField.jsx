/** The list of characters and NPCs a new token can stand for. The chosen one brings its own name, health and player. */
import { h } from 'preact';
import { ENTITY_TYPES } from '../../utils/constants.js';
import { Field } from '../form-kit/Field.jsx';

const option = (type) => (sheet) => h('option', { value: `${type}:${sheet.id}` }, sheet.name || 'Unnamed');

/** @param {{ state: any, value: string, onChange: (value: string) => void }} props `value` is "type:id", or empty for none. */
export function SheetField({ state, value, onChange }) {
  const characters = [...(state.characters?.values() ?? [])];
  const npcs = [...(state.npcs?.values() ?? [])];
  if (characters.length + npcs.length === 0) return null;
  return h(Field, { id: 'token-sheet', label: 'Character', help: 'A chosen character keeps its own name, health and player.' }, (attrs) =>
    h('select', { ...attrs, class: 'form-select', value, onChange: (e) => onChange(e.currentTarget.value) }, [
      h('option', { value: '' }, 'None, a new token'),
      characters.length > 0 && h('optgroup', { label: 'Characters' }, characters.map(option(ENTITY_TYPES.PC))),
      npcs.length > 0 && h('optgroup', { label: 'NPCs' }, npcs.map(option(ENTITY_TYPES.NPC))),
    ]));
}

export function placeChosenSheet(ui, value, cell = null) {
  const at = value.indexOf(':');
  return ui.placeSheetOnMap(value.slice(at + 1), value.slice(0, at), cell);
}
