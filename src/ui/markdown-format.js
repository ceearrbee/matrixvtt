const signed = (n) => `${n >= 0 ? '+' : ''}${n}`;

function subtitleLine(first, second) {
  if (first == null && second == null) return '';
  return `**${first ?? ''}** · **${second ?? ''}**\n\n`;
}

function statsSection(lines) {
  const present = lines.filter(([, value]) => value != null);
  if (present.length === 0) return '';
  return `### Stats\n\n${present.map(([label, value]) => `- **${label}:** ${value}\n`).join('')}\n`;
}

function hpValue(entity) {
  return entity.hp_max == null ? null : `${entity.hp_current ?? entity.hp_max}/${entity.hp_max}`;
}

function attributesTable(attrs, values = {}) {
  if (attrs.length === 0) return '';
  let md = `### Attributes\n\n`;
  md += `| ${attrs.map((a) => a.label).join(' | ')} |\n`;
  md += `| ${attrs.map(() => '---').join(' | ')} |\n`;
  md += `| ${attrs.map((a) => values[a.key] ?? a.default ?? 10).join(' | ')} |\n\n`;
  return md;
}

export function characterToMarkdown(ui, char, id) {
  let md = `## ${char.name}\n\n`;
  md += `*ID: \`${id}\`*\n\n`;
  md += subtitleLine(char.class_level, char.species);
  md += statsSection([
    ['HP', hpValue(char)],
    ['AC', char.ac],
    ['Speed', char.speed],
    ['Initiative', char.initiative_bonus == null ? null : signed(char.initiative_bonus)],
  ]);
  md += attributesTable(ui._getSystemAttrs(), char.attributes);

  const skills = Object.entries(char.skills ?? {});
  if (skills.length > 0) {
    md += `### Skills\n\n`;
    for (const [skill, bonus] of skills) {
      md += `- **${skill.replace('_', ' ')}:** ${signed(bonus)}\n`;
    }
    md += `\n`;
  }

  if (char.saving_throws && Object.keys(char.saving_throws).length > 0) {
    md += `### Saving Throws\n\n`;
    for (const [key, bonus] of Object.entries(char.saving_throws)) {
      md += `- **${key}:** ${bonus >= 0 ? '+' : ''}${bonus}\n`;
    }
    md += `\n`;
  }

  if (char.spell_slots && Object.keys(char.spell_slots).length > 0) {
    md += `### Spell Slots\n\n`;
    for (const [level, slot] of Object.entries(char.spell_slots)
      .sort(([a], [b]) => Number(a) - Number(b))) {
      md += `- **Level ${level}:** ${slot.used ?? 0}/${slot.total ?? 0}\n`;
    }
    md += `\n`;
  }

  if (Array.isArray(char.inventory_ids) && char.inventory_ids.length > 0) {
    md += `### Inventory\n\n`;
    for (const itemId of char.inventory_ids) {
      const item = ui.state?.items?.get?.(itemId);
      if (!item) continue;
      md += `#### ${item.name}\n\n`;
      const meta = [];
      if (item.quantity !== undefined && item.quantity !== null) meta.push(`qty: ${item.quantity}`);
      if (item.weight !== undefined && item.weight !== null) meta.push(`weight: ${item.weight}`);
      if (item.equipped === true) meta.push('equipped');
      if (meta.length) md += `*${meta.join(' · ')}*\n\n`;
      if (item.damage) md += `- **Damage:** ${item.damage}${item.damage_type ? ` ${item.damage_type}` : ''}\n`;
      if (item.properties) md += `- **Properties:** ${item.properties}\n`;
      if (item.description) md += `\n${item.description}\n`;
      md += `\n`;
    }
  }

  if (char.notes) md += `### Notes\n\n${char.notes}\n\n`;
  return md;
}

export function npcToMarkdown(ui, npc, id) {
  let md = `## ${npc.name}\n\n`;
  md += `*ID: \`${id}\`*\n\n`;
  md += subtitleLine(npc.cr == null ? null : `CR ${npc.cr}`, npc.size_category);
  md += statsSection([
    ['HP', hpValue(npc)],
    ['AC', npc.ac],
    ['Speed', npc.speed],
  ]);
  md += attributesTable(ui._getSystemAttrs(), npc.attributes);

  const sections = [
    ['Actions', npc.actions],
    ['Legendary Actions', npc.legendary_actions],
    ['Lair Actions', npc.lair_actions],
    ['Reactions', npc.reactions],
    ['Traits', npc.traits],
  ];
  for (const [heading, list] of sections) {
    if (!Array.isArray(list) || list.length === 0) continue;
    md += `### ${heading}\n\n`;
    for (const action of list) {
      md += `#### ${action.name}\n\n`;
      if (action.attack_bonus) {
        md += `*+${action.attack_bonus} to hit*`;
        if (action.damage) md += ` · *${action.damage} ${action.damage_type || ''}*`;
        md += `\n\n`;
      }
      if (action.description) md += `${action.description}\n\n`;
    }
  }
  return md;
}
