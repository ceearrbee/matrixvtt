
import { nextTurn as nextTurnFn, prevTurn as prevTurnFn, setTurn as setTurnFn, endCombat as endCombatFn, isMyCombatTurn } from './combat/turn-flow.js';
import { rollInitiative as rollInitiativeFn, rollMyInitiative as rollMyInitiativeFn } from './combat/start-combat.js';
import { addTokenToInitiative as addTokenToInitiativeFn, removeFromInitiative as removeFromInitiativeFn, reorderInitiative as reorderInitiativeFn, setInitiativeRoll as setInitiativeRollFn } from './combat/initiative.js';
import { toggleCombatAction as toggleCombatActionFn, markCombatActionUsed as markCombatActionUsedFn } from './combat/action-economy.js';
import {
  handleDiceRoll as handleDiceRollFn,
  rollAttributeCheck as rollAttributeCheckFn,
  rollSkillCheck as rollSkillCheckFn,
  rollNPCAction as rollNPCActionFn,
  expandFormula,
  getRollFormula,
  fireRoll,
  fireAdvantageRoll,
  fireDisadvantageRoll,
  fireFormulaRoll,
  currentDiceModifier,
} from './dice-helpers.js';
import { resolveAttack } from './attack-modal.js';
import { saveDiceMacro, readDiceMacros, deleteDiceMacro } from './dice-macros.js';

export function attachCombatMethods(ui) {
  // Turn / initiative controls
  ui.nextTurn = () => nextTurnFn(ui);
  ui.prevTurn = () => prevTurnFn(ui);
  ui.setTurn = (idx) => setTurnFn(ui, idx);
  ui.rollInitiative = (mode) => rollInitiativeFn(ui, mode);
  ui.rollMyInitiative = (tokenId) => rollMyInitiativeFn(ui, tokenId);
  ui.rollInitiativeDie = (bonus) => fireRoll(ui, 20, bonus, 'Initiative');
  ui.endCombat = () => endCombatFn(ui);
  ui.toggleCombatAction = (type) => toggleCombatActionFn(ui, type);
  ui.markCombatActionUsed = (tokenId, type, uses) => markCombatActionUsedFn(ui, tokenId, type, uses);
  ui.removeFromInitiative = (id) => removeFromInitiativeFn(ui, id);
  ui.setInitiativeRoll = (idx, val) => setInitiativeRollFn(ui, idx, val);
  ui.reorderInitiative = (f, t) => reorderInitiativeFn(ui, f, t);
  ui._resolveAttack = (aid, tid, data, res) => resolveAttack(ui, aid, tid, data, res);
  ui.addTokenToInitiative = (id) => addTokenToInitiativeFn(ui, id);
  ui._isMyCombatTurn = () => isMyCombatTurn(ui);

  // Dice - high-level check / action rolls
  ui.handleDiceRoll = () => handleDiceRollFn(ui);
  ui.rollAttributeCheck = (l, v, character, note, asked) => rollAttributeCheckFn(ui, l, v, character, note, asked);
  ui.rollSkillCheck = (s, b, character, note, asked) => rollSkillCheckFn(ui, s, b, character, note, asked);
  ui.rollNPCAction = (id, idx, field) => rollNPCActionFn(ui, id, idx, field);

  // Dice - quick-roll surface on the dice toolbar
  ui.rollDice = (d) => handleDiceRollFn(ui, d);
  ui.rollWithAdvantage = () => fireAdvantageRoll(ui, currentDiceModifier());
  ui.rollWithDisadvantage = () => fireDisadvantageRoll(ui, currentDiceModifier());
  ui.saveCurrentFormula = () => {
    const formula = ui._lastRolledFormula;
    if (!formula) { ui._toast('Roll something first, then save it as a macro.', 'info'); return; }
    const userId = ui.widgetManager?.userId;
    if (readDiceMacros(userId).includes(formula.trim())) { ui._toast('Already saved', 'info'); return; }
    saveDiceMacro(userId, formula);
    ui._toast(`Saved ${formula} to your macros.`, 'success');
  };
  ui.deleteMacro = (formula) => {
    deleteDiceMacro(ui.widgetManager?.userId, formula);
    ui._toast(`Deleted ${formula} from your macros.`, 'success');
  };
  ui.rollMacro = (f) => (f ? fireFormulaRoll(ui, f, '') : false);

  ui._getRollFormula = (type) => getRollFormula(ui, type);
  ui._expandFormula = (tmpl, ctx) => expandFormula(ui, tmpl, ctx);
  ui._fireRoll = (s, m, l) => fireRoll(ui, s, m, l);
  ui._fireAdvantageRoll = (m, l) => fireAdvantageRoll(ui, m, l);
  ui._fireDisadvantageRoll = (m, l) => fireDisadvantageRoll(ui, m, l);
  ui._fireFormulaRoll = (f, l, check) => fireFormulaRoll(ui, f, l, check);
}
