/**
 * Cards for your hand. The piles, what a card costs and what sinks it come
 * from the active ruleset. Without a `cards` block they come from its sheet.
 */
import { ENTITY_TYPES } from '../../utils/constants.js';
import { usesLeft } from '../../state/action-uses.js';
import { resolveGroup } from '../play-actions/sources.js';

const signed = (n) => (Number(n) >= 0 ? `+${n}` : `${n}`);

function attackValue({ attack_die: die, attack_bonus: bonus }) {
  if (!die) return bonus === undefined ? '' : signed(bonus ?? 0);
  return bonus ? `d${die} ${signed(bonus)}` : `d${die}`;
}

/** The number each source rolls with, for a pile that writes it as dice, such as "{n}D". */
const ROLLED = { character_actions: 'attack_bonus', attributes: 'value', skills: 'bonus' };
const diceValue = (template, n) => (n === undefined || n === null ? '' : template.replace('{n}', n));

/** Damage, then the note where the card has no number to roll with. */
function attackText(a) {
  const damage = [a.damage, a.damage_type].filter(Boolean).join(' ');
  if (!damage) return a.description;
  return attackValue(a) || !a.description ? damage : `${damage}. ${a.description}`;
}

/** What each source prints on its cards: name, large value and small text. */
const FACES = {
  character_actions: (a) => ({
    name: a.name,
    value: attackValue(a),
    text: attackText(a),
  }),
  spell_ids: (s) => ({ name: s.name, value: s.damage, text: s.level > 0 ? `Level ${s.level}` : 'Cantrip' }),
  inventory_consumables: (i) => ({ name: i.name, value: `× ${i.quantity ?? 1}`, text: i.description }),
  ruleset_common_actions: (a) => ({ name: a.label, text: a.description }),
  attributes: (a) => ({ name: a.label, value: a.mod || String(a.value ?? ''), text: 'Check' }),
  skills: (s) => ({ name: s.label, value: signed(s.bonus), text: s.description }),
  tagged_list: (t) => ({ name: t.name, value: t.action.modifier ? signed(t.action.modifier) : '', text: t.action.label }),
};

function pilesFromSheet(sections = []) {
  const actions = sections.flatMap((s) => {
    if (s.kind === 'play_actions') return s.groups ?? [];
    if (s.kind === 'action_list' || s.kind === 'actions') return [{ label: s.title ?? 'Actions', source: 'character_actions', field: s.field }];
    return [];
  });
  const has = (kind) => sections.some((s) => s.kind === kind);
  return [
    ...actions,
    has('attributes') && { label: 'Checks', source: 'attributes' },
    has('skill_list') && { label: 'Checks', source: 'skills' },
  ].filter(Boolean);
}

function pileConfigs(ruleset, entity) {
  const creatureSheet = entity.type === ENTITY_TYPES.NPC && ruleset?.npc_sheet?.sections;
  if (creatureSheet) return pilesFromSheet(creatureSheet);
  return ruleset?.cards?.piles ?? pilesFromSheet(ruleset?.character_sheet?.sections);
}

/** An ability number on the sheet, written the way its card writes it. */
export function attributeText(ruleset, { value, mod }) {
  const format = ruleset?.cards?.piles?.find((p) => p.source === 'attributes')?.value;
  return (format && diceValue(format, value)) || mod || String(value ?? '-');
}

function toCard(config, item, entity) {
  const listed = config.cost_field && item[config.cost_field];
  return {
    ...FACES[config.source](item),
    ...(config.value && { value: diceValue(config.value, item[ROLLED[config.source]]) }),
    id: `${config.source}:${item.id ?? item.key ?? item.name ?? item.label}`,
    source: config.source,
    pile: config.label,
    item,
    cost: item.cost ?? (listed ? config.costs?.[listed] : config.cost) ?? null,
    uses: Number(entity[config.uses_field]) || undefined,
    turn: config.turn === true,
    empty: item.available === false ? config.empty_reason ?? 'None left' : '',
  };
}

/** Piles with at least one card. Entries that share a label share a pile. */
export function cardPiles(state, entity) {
  const ruleset = state.settings?.systemConfig;
  if (!entity) return [];
  const piles = new Map();
  const seen = new Map();
  for (const config of pileConfigs(ruleset, entity)) {
    for (const item of resolveGroup(config, { character: entity, state, ruleset })) {
      const card = toCard(config, item, entity);
      const copies = seen.get(card.id) ?? 0;
      seen.set(card.id, copies + 1);
      if (copies > 0) card.id += `:${copies}`;
      piles.set(config.label, [...(piles.get(config.label) ?? []), card]);
    }
  }
  return [...piles].map(([label, cards]) => ({ label, cards }));
}

/**
 * The lines of one card. Where it holds abilities and the skills that use them, each skill lies under its ability.
 * @returns {{ card: any, level?: 'head' | 'under' }[]}
 */
export function grouped(cards) {
  const heads = new Set(cards.filter((c) => c.source === 'attributes').map((c) => c.item.key));
  const isUnder = (c) => c.source === 'skills' && heads.has(c.item.attribute);
  if (!cards.some(isUnder)) return cards.map((card) => ({ card }));
  return cards.filter((c) => !isUnder(c)).flatMap((card) => {
    if (card.source !== 'attributes') return [{ card }];
    const under = cards.filter((c) => isUnder(c) && c.item.attribute === card.item.key);
    return [{ card, level: 'head' }, ...under.map((c) => ({ card: c, level: 'under' }))];
  });
}

/** @returns {{ mine: boolean, entry: any } | null} null outside a fight, or when the token is not in it */
export function cardTurn(initiative, token) {
  const entry = initiative?.active && token ? initiative.order?.find((e) => e.token_id === token.id) : null;
  if (!entry) return null;
  return { mine: initiative.order[initiative.current_index] === entry, entry };
}

/** How often a card can still be played on an action already begun, such as a second attack. */
export function cardUsesLeft(card, turn) {
  return turn && card.uses > 1 ? usesLeft(turn.entry, card.cost) : 0;
}

/** Why a card cannot be played by the rules right now, or '' when it can. */
export function sunkReason(ruleset, card, turn, conditions = []) {
  const rule = ruleset?.cards?.conditions?.find((r) => (
    conditions.includes(r.condition) && !r.except?.includes(card.item.key) && !r.except_piles?.includes(card.pile)
  ));
  if (rule) return rule.reason;
  if (card.empty) return card.empty;
  if (!turn) return '';
  if (card.cost && turn.entry[card.cost] && !cardUsesLeft(card, turn)) return 'Spent this turn';
  const slot = costSlot(ruleset, card);
  const needsTurn = card.turn || (slot && !slot.off_turn);
  return needsTurn && !turn.mine ? 'On your turn' : '';
}

/** The action a card costs, as the ruleset names it. */
export function costSlot(ruleset, card) {
  return ruleset?.action_economy?.find((s) => s.key === card.cost);
}
