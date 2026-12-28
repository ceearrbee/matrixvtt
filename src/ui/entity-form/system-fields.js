/**
 * Which classic stat inputs a ruleset actually has.
 * Token and NPC forms hardcode HP/AC/Speed inputs from the d20 days;
 * these predicates gate them on the active ruleset. No config loaded
 * means legacy behavior (show everything).
 */

export function rulesetTracksHP(systemConfig) {
  const hm = systemConfig?.harm_model;
  if (!hm) return true;
  if (hm.type === 'pool') return (hm.track_key ?? 'hp') === 'hp';
  if (hm.type === 'tracks') return Array.isArray(hm.tracks) && hm.tracks.includes('hp');
  return false;
}

/** Leaf entries of a character_form, with row and section containers opened. */
export function flattenFormFields(fields) {
  if (!Array.isArray(fields)) return [];
  return fields.flatMap((f) => (Array.isArray(f?.fields) ? flattenFormFields(f.fields) : f ? [f] : []));
}

export function rulesetHasFormField(systemConfig, id) {
  if (!systemConfig) return true;
  return flattenFormFields(systemConfig.character_form?.fields).some((f) => f.id === id);
}

export function rulesetHasAttackStats(systemConfig) {
  if (!systemConfig) return true;
  if (systemConfig.narrative === true) return false;
  return Boolean(
    systemConfig.npc
    || systemConfig.combat?.defenseKey
    || systemConfig.combat?.critThreshold != null
    || systemConfig.damage_types?.length
    || systemConfig.rolls?.attack,
  );
}

export function getItemFormConfig(systemConfig) {
  if (!systemConfig) {
    return {
      showRarity: true,
      showWeight: true,
      showCost: true,
      costLabel: 'Cost (gp)',
      showWeaponStats: true,
      showHealing: true,
    };
  }
  const currency = systemConfig.currency;
  let costLabel = 'Cost';
  if (currency) {
    if (typeof currency.unit === 'string' && currency.unit.trim()) {
      costLabel = `Cost (${currency.unit.trim()})`;
    } else if (Array.isArray(currency.denominations) && currency.denominations.length > 0) {
      const gp = currency.denominations.find((d) => d.key === 'gp');
      const unit = gp?.key || currency.denominations[currency.denominations.length - 1]?.key || currency.denominations[0]?.key;
      if (unit) costLabel = `Cost (${unit})`;
    }
  }
  const sections = systemConfig.item_card?.sections ?? [];
  const hasAttackSection = sections.some((s) => s.kind === 'attack_line' || s.kind === 'attack_roll');
  const hasWeightStat = sections.some((s) => s.kind === 'stat_row' && s.stats?.some((st) => st.field === 'weight'));
  const hasRarityBadge = sections.some((s) => s.kind === 'badge' && s.field === 'rarity');
  const hasUseButton = systemConfig.item_kinds?.consumable?.sections?.some((s) => s.kind === 'use_consumable');
  return {
    showHealing: Boolean(hasUseButton && rulesetTracksHP(systemConfig)),
    showRarity: Boolean(systemConfig.item_rarities?.length || hasRarityBadge),
    showWeight: Boolean(hasWeightStat || currency),
    showCost: Boolean(currency),
    costLabel,
    showWeaponStats: Boolean(
      systemConfig.damage_types?.length
      || hasAttackSection
      || rulesetHasAttackStats(systemConfig),
    ),
  };
}
