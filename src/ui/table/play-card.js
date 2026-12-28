/** Plays one card through the same handlers the sheet's own buttons use. */
import { esc } from '../../utils/domHelpers.js';
import { LOG_KINDS } from '../../utils/constants.js';
import { isAttack } from '../play-actions/sources.js';
import { invokeEntry } from '../narrative/invoke.js';
import { typedModifier } from '../dice-helpers.js';
import { checkResult } from '../../engine/outcomes.js';
import { changeTotal, openCheck } from './felt.js';

/** Ends the public message of a card that had sunk. */
const PLAYED_ANYWAY = 'played anyway';

// The sender's own message is not echoed into their log, so it gets a row here.
function tell(ui, message, note) {
  const line = note ? `${message}, ${note}.` : `${message}.`;
  ui._log(LOG_KINDS.COMBAT, esc(line));
  return ui.chat?.announceMessage(line);
}

function rollAttack(ui, character, attack, note) {
  const combat = ui.state.settings?.systemConfig?.combat;
  const template = ui._getRollFormula('attack');
  const typed = typedModifier(template);
  const bonus = (attack.attack_bonus ?? 0) + typed.value;
  const score = attack.attack_die ?? combat?.attack_die?.default;
  const formula = ui._expandFormula(template, { bonus, mod: bonus, score });
  // With no defense number the bands judge the roll alone. Otherwise the target is not known.
  const unjudged = combat?.defenseKey !== null;
  ui._fireFormulaRoll(formula, [`${attack.name} attack`, typed.name].filter(Boolean).join(', '), { characterId: character.id, note, unjudged });
}

// The bonus goes to the character's roll on the felt, or waits for the next one.
function invoke(ui, character, { action, name }, note) {
  const roll = action.modifier ? openCheck(character) : null;
  if (!roll) return invokeEntry(ui, character, action, name, { note });
  const newTotal = roll.check.total + action.modifier;
  const secret = roll.visibility !== 'public';
  const { request } = roll.check;
  const result = request && !secret && checkResult(ui.state.settings?.systemConfig, newTotal, { target: request.target });
  invokeEntry(ui, character, action, name, { note: [result, note].filter(Boolean).join(', '), newTotal, secret });
  changeTotal(newTotal);
}

/**
 * @param {object} play
 * @param {any} play.token the character's token, or null
 * @param {boolean} play.inFight whether the card's cost is spent
 * @param {boolean} play.anyway the card had sunk
 */
export async function playCard(ui, character, card, { token, inFight, anyway }) {
  const { source, item } = card;
  const note = anyway ? PLAYED_ANYWAY : '';
  const cost = inFight ? card.cost : null;

  // The attack dialog needs targets on the open map. It spends the cost itself, once the dice are thrown.
  if (source === 'character_actions' && isAttack(item) && ui.state.map && token?.map_id === ui.state.map.id) {
    ui._showAttackModal(token.id, { ...item, note, cost, uses: card.uses });
    return;
  }

  if (source === 'character_actions' && isAttack(item)) rollAttack(ui, character, item, note);
  else if (source === 'attributes') ui.rollAttributeCheck(item.label, item.value, character, note);
  else if (source === 'skills') ui.rollSkillCheck(item.label, item.bonus, character, note);
  else if (source === 'tagged_list') invoke(ui, character, item, note);
  else if (source === 'spell_ids') {
    await ui.castSpell(item.id, character.id, { anyway, note });
  } else if (source === 'inventory_consumables') await ui.consumeItem(item.id, { note });
  else await tell(ui, `${character.name} uses ${card.name}`, note);

  if (cost) await ui.markCombatActionUsed(token.id, cost, card.uses);
}
