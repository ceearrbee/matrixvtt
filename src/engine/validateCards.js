/**
 * Validate a ruleset's optional `cards` block: the piles of the Table look
 * and the conditions that sink cards. An unknown `source` is allowed, because
 * the resolver gives an empty pile for it.
 */
export function validateCards(cards, errors) {
  if (!Array.isArray(cards?.piles)) {
    errors.push('cards.piles must be an array');
  } else {
    requireKeys(cards.piles, 'cards.piles', ['label', 'source'], errors);
  }
  if (cards?.conditions === undefined) return;
  if (!Array.isArray(cards.conditions)) {
    errors.push('cards.conditions must be an array');
  } else {
    requireKeys(cards.conditions, 'cards.conditions', ['condition', 'reason'], errors);
    validateSunkPiles(cards, errors);
  }
}

// A condition's `except_piles` names piles the ruleset has that stay ready; every other pile sinks.
function validateSunkPiles(cards, errors) {
  const labels = new Set(Array.isArray(cards.piles) ? cards.piles.map((p) => p?.label) : []);
  cards.conditions.forEach((rule, i) => {
    if (rule?.except_piles === undefined) return;
    const path = `cards.conditions[${i}].except_piles`;
    if (!Array.isArray(rule.except_piles)) {
      errors.push(`${path} must be an array of pile labels`);
      return;
    }
    for (const label of rule.except_piles) {
      if (!labels.has(label)) errors.push(`${path} names no pile "${label}"`);
    }
  });
}

export function requireKeys(list, path, keys, errors) {
  list.forEach((entry, i) => {
    for (const key of keys) {
      if (!entry?.[key]) errors.push(`${path}[${i}].${key} is required`);
    }
  });
}
