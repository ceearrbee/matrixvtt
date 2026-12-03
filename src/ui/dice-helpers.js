/**
 * Dice rolling helpers for checks, saves, and NPC actions.
 *
 * All functions receive the UIController instance as `ui`.
 */

import { esc } from '../utils/domHelpers.js';
import { LOG_KINDS, VTT_EVENTS } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { rollVisibilitySignal } from '../state/ui-signals.js';

/**
 * The composer's `mod` field, as a number. The single reader of that
 * input: every quick-roll path goes through here so a value typed into
 * it cannot be silently dropped, which is what rollDice, advantage and
 * disadvantage all used to do by passing a literal 0.
 */
export function currentDiceModifier() {
  const input = /** @type {HTMLInputElement | null} */ (document.getElementById('dice-modifier'));
  const parsed = parseInt(input?.value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Roll one die face with the composer's modifier. `dice` names the face
 * ("d20"); without it, the face the strip shows as active.
 */
export function handleDiceRoll(ui, dice = '') {
  const diceType = dice || document.querySelector('[data-dice].dbt--active')?.getAttribute('data-dice');
  if (!diceType) return;
  fireRoll(ui, parseInt(diceType.slice(1)), currentDiceModifier(), '');
}

export function rollAttributeCheck(ui, label, value) {
  const baseMod = ui._calcModifier(value) ?? 0;
  const { extra, sources } = consumePendingModifiers(ui);
  const mod = baseMod + extra;
  const formula = expandFormula(ui, getRollFormula(ui, 'attribute'), { bonus: mod, mod, score: value });
  fireFormulaRoll(ui, formula, formatRollLabel(`${label} check`, sources));
}

export function rollSkillCheck(ui, skill, bonus) {
  const { extra, sources } = consumePendingModifiers(ui);
  const total = bonus + extra;
  const formula = expandFormula(ui, getRollFormula(ui, 'skill'), { bonus: total, mod: total, score: total });
  fireFormulaRoll(ui, formula, formatRollLabel(skill.replace(/_/g, ' ') + ' check', sources));
}

/**
 * Reads pending_modifiers off the current character, sums their
 * values, clears the array via updateCharacter, and returns {extra,
 * sources}. Returns {0, []} when no character is selected or the
 * stack is empty - so callers don't need to guard.
 */
function consumePendingModifiers(ui) {
  const character = ui?.state?.getCurrentCharacter?.();
  const stack = character && Array.isArray(character.pending_modifiers)
    ? character.pending_modifiers : [];
  if (stack.length === 0) return { extra: 0, sources: [] };
  const extra = stack.reduce((sum, m) => sum + (Number(m?.value) || 0), 0);
  const sources = stack.map((m) => m?.source).filter(Boolean);
  ui?.patchEntity?.(character.id, { pending_modifiers: [] });
  return { extra, sources };
}

function formatRollLabel(base, sources) {
  if (!sources || sources.length === 0) return base;
  return `${base} (${sources.join(', ')})`;
}

export function rollNPCAction(ui, npcId, actionIndex, field = 'actions') {
  const npc = ui.state.npcs.get(npcId);
  if (!npc) return;
  const action = npc[field]?.[actionIndex];
  if (!action) return;

  if (action.attack_bonus !== undefined || action.damage) {
    let attackerTokenId = null;
    for (const [tid, t] of ui.state.tokens.entries()) {
      if (t.sheet_id === npcId || t.character_id === npcId) {
        attackerTokenId = tid;
        break;
      }
    }
    if (attackerTokenId) {
      ui._showAttackModal(attackerTokenId, {
        name: action.name,
        attack_bonus: action.attack_bonus,
        damage: action.damage,
        damage_type: action.damage_type
      });
      return;
    }
  }

  ui._log(LOG_KINDS.COMBAT, `${esc(npc.name)} uses <b>${esc(action.name)}</b>.`);
  if (ui.chat) {
    ui.chat.announceMessage(`${npc.name} uses ${action.name}: ${action.description || ''}`);
  }
}

/**
 * @param {'attribute'|'skill'|'save'|'initiative'|'attack'} type
 */
export function getRollFormula(ui, type) {
  const rolls = ui.state.settings.systemConfig?.rolls;
  const defaults = { attribute: '1d20+{mod}', skill: '1d20+{bonus}', save: '1d20+{bonus}', initiative: '1d20+{bonus}', attack: '1d20+{bonus}' };
  return rolls?.[type] ?? defaults[type] ?? '1d20+{bonus}';
}

/**
 * Fill a roll template. A token after `+` or `-` takes its sign into
 * that operator, so `4dF+{bonus}` with -2 reads `4dF-2` and with 0
 * reads `4dF`. A bare token, such as the pool size in `{bonus}d6`, is
 * written as a plain number.
 */
export function expandFormula(ui, template, ctx) {
  const values = {
    bonus: ctx.bonus ?? 0,
    mod: ctx.mod ?? 0,
    score: ctx.score ?? 10,
    pips: ctx.pips ?? 0,
  };
  return template.replace(/([+-]?)\{(bonus|mod|score|pips)\}/g, (_match, sign, key) => {
    const value = Math.round(values[key]);
    if (!sign) return String(value);
    const signed = sign === '-' ? -value : value;
    if (signed === 0) return '';
    return signed > 0 ? `+${signed}` : `${signed}`;
  });
}

/**
 * Roll a pre-expanded dice formula and dispatch the result event.
 */
export function fireFormulaRoll(ui, formula, label) {
  let result;
  try {
    result = ui.diceRoller.roll(formula);
  } catch (err) {
    logger.error('DiceHelpers', `Failed to roll formula "${formula}":`, err.message);
    ui._toast(`Couldn't roll "${formula}". Try 1d20+5 or 2d6.`, 'error');
    return false;
  }
  ui._lastRolledFormula = formula;
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.DICE_ROLL_RESULT, {
    detail: {
      expression: `${result.formula}`,
      results: result.rolls,
      modifiers: result.modifier,
      total: result.result,
      label,
      visibility: rollVisibilitySignal.value
    }
  }));
  return true;
}

/**
 * Resolve the ruleset-declared roll template for `key` ('advantage' /
 * 'disadvantage' / etc.), replacing the `{bonus}` placeholder with the
 * numeric modifier. Falls back to the classic d20 expression when the
 * ruleset doesn't declare the template.
 *
 * Substituting into the template rather than hard-coding `2d20kh1` means
 * homebrew or non-d20 rulesets that redefine advantage (e.g.
 * `"advantage": "3d6kh1+{bonus}"`) roll according to their own rules.
 */
function _rollTemplate(ui, key, fallback, modifier) {
  const rolls = ui.state.settings?.systemConfig?.rolls ?? {};
  const template = rolls[key] ?? fallback;
  // Templates are written both ways: "2d20kh1+{bonus}" puts the operator
  // in the template, "2d20kh1{bonus}" leaves it to the value. Consume a
  // leading +/- so either spelling yields one operator. Signing the
  // value into "+{bonus}" produced "2d20kh1++2", which threw and left
  // fireFormulaRoll's catch rolling a plain 1d20 in its place.
  return template.replace(/([+-]?)\{bonus\}/g, (_match, sign) => {
    const value = sign === '-' ? -modifier : modifier;
    return value >= 0 ? `+${value}` : `${value}`;
  });
}

/** Roll the ruleset's `advantage` template and dispatch vtt:dice-roll-result */
export function fireAdvantageRoll(ui, modifier, label = '') {
  const expression = _rollTemplate(ui, 'advantage', '2d20kh1+{bonus}', modifier);
  fireFormulaRoll(ui, expression, label || 'Advantage');
}

/** Roll the ruleset's `disadvantage` template and dispatch vtt:dice-roll-result */
export function fireDisadvantageRoll(ui, modifier, label = '') {
  const expression = _rollTemplate(ui, 'disadvantage', '2d20kl1+{bonus}', modifier);
  fireFormulaRoll(ui, expression, label || 'Disadvantage');
}

/** Roll 1dN+modifier and dispatch vtt:dice-roll-result */
export function fireRoll(ui, sides, modifier, label) {
  const roll = Math.floor(Math.random() * sides) + 1;
  const total = roll + modifier;
  const modStr = modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : '';
  const expression = `1d${sides}${modStr}`;
  ui._lastRolledFormula = expression;
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.DICE_ROLL_RESULT, {
    detail: {
      expression,
      results: [roll],
      modifiers: modifier,
      total,
      label,
      visibility: rollVisibilitySignal.value
    }
  }));
}
