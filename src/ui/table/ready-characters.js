/** Ready-made characters for the bundled rulesets. Their file loads only for someone without a character. */
import { useEffect, useState } from 'preact/hooks';
import { ENTITY_TYPES } from '../../utils/constants.js';
import { describeError, emitVttError } from '../../utils/errorHandling.js';

/** @typedef {{ name: string, about: string, fields: Record<string, any> }} ReadyCharacter */

/** The character a player gets from a card. Hit points start full. */
export function readyCharacter({ name, fields }, userId, id) {
  return {
    ...structuredClone(fields), id, name, type: ENTITY_TYPES.PC, inventory_ids: [], player_user_id: userId,
    ...(fields.hp_max === undefined ? {} : { hp_current: fields.hp_max }),
  };
}

/** @returns {ReadyCharacter[]} empty while loading, and for a ruleset without any */
export function useReadyCharacters(system) {
  const [all, setAll] = useState(/** @type {Record<string, any>} */ ({}));
  useEffect(() => {
    import('../../content/ready-characters.json').then((m) => setAll(m.default), (err) => {
      emitVttError(describeError('Could not load the ready-made characters', err));
    });
  }, []);
  return all[system] ?? [];
}
