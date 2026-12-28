# Ruleset Specification

A ruleset is a JSON data structure integrating a game system with MatrixVTT. It contains no executable code, permitting untrusted source import.

The VTT rules engine (`src/engine/`) processes ruleset fields to drive system calculations. The engine ignores undeclared fields, degrading functionality cleanly.

---

## File Structure

```jsonc
{
  "meta": { "name": "System Name", "version": "1.0.0", "author": "...", "license": "..." },
  "attributes": [ /* see §Attributes */ ],
  "dice": { /* see §Dice */ },
  "tables": { /* see §Tables */ },
  "formulas": { /* see §Formulas */ },
  "harm_model": { /* see §Harm model */ },
  "rest_label": "Long rest",
  "progression": { /* see §Progression */ },
  "action_economy": [ /* see §Action economy */ ],
  "cards": { /* see §Cards */ },
  "state_machines": { /* see §State machines */ },
  "skills": [],
  "saves": [],
  "conditions": [],
  "spell_schools": [],
  "damage_types": []
}
```

`meta.summary` is optional: one plain sentence under 100 characters, shown on the system's card when a GM picks a game system.

---

## Attributes

Defines primary system statistics.

```jsonc
"attributes": [
  { "key": "str", "label": "Strength", "min": 1, "max": 30 },
  { "key": "dex", "label": "Dexterity", "min": 1, "max": 30 }
]
```

| Field   | Required | Description |
|---------|----------|-------------|
| `key`   | Yes      | Identifier for formula resolution (e.g., `@attrs.str.score`). |
| `label` | Yes      | Display name. |
| `min`/`max` | No   | Value boundaries. |

---

## Dice

Defines system roll parameters.

```jsonc
"dice": {
  "check": "1d20",
  "notation_variants": ["NdF"],
  "crit": { "low": 1, "high": 20 }
}
```

Supported notation (`src/engine/roll.js`):

| Notation  | Operation |
|-----------|-----------|
| `M`       | A plain number, no dice, e.g. `1` |
| `NdS`     | Sum N dice of S sides |
| `NdS+M`   | Sum with modifier |
| `NdF`     | Fudge dice (-1, 0, +1) |
| `NdS!`    | Explode on maximum |
| `NdSw`    | Wild die (explode max, complication on 1) |
| `NdSrM`   | Reroll values ≤ M once |
| `NdSkhK`  | Keep highest K |
| `NdSklK`  | Keep lowest K |
| `NdSdhK`  | Drop highest K |
| `NdSdlK`  | Drop lowest K |
| `NdS>T`   | Count successes > T |
| `NdS>=T`  | Count successes ≥ T |
| `{A\|B}+M` | Roll each group, keep the highest group total, then add M |
| `A+B+M`   | Roll pools of different dice and add them, e.g. `1d6!+1d4!+2` |

Grouped notation `{A|B}` accepts two or more `|`-separated groups; each group is any single-pool notation from the table (groups cannot nest). Every group is rolled, the highest group total wins, and a trailing modifier applies once to the winner. Example: `{1d8!|1d6!}+2` rolls an exploding d8 and an exploding d6 and keeps the higher, the Savage Worlds trait die plus wild die mechanic.

### Results

Four optional keys name what a check total means. Without them a roll shows only its total.

```jsonc
"dice": {
  "check": "1d4",
  "outcomes": [
    { "key": "success", "label": "Success", "min": 4 },
    { "key": "failure", "label": "Failure" }
  ],
  "raise": 4,
  "all_ones": "Critical failure"
}
```

| Field | Description |
|-------|-------------|
| `outcomes` | Result bands, highest `min` first. The first band whose `min` is at or below the total applies. A band without `min` matches every total, so it goes last. `key` and `label` are required. |
| `target` | `"at_or_over"` (default) or `"at_or_under"`. Says whether a check total must reach a target number or stay at or under it. Guide checks use it to compute the margin. |
| `raise` | Points above the target that make one raise. Must be above 0. A check counts raises from the `min` of its band ("Success, 1 raise"). An attack counts them from the target's defense, and damage from the resist number (see §Harm Model). |
| `all_ones` | Name of the result when every die shows 1. It overrides the bands, makes an attack a fumble, and cannot be rerolled. |

A skill can give each band its own text. The log prints the text of the band that was rolled.

```jsonc
"skills": [
  {
    "key": "act_under_pressure", "label": "Act Under Pressure", "attribute": "cool",
    "results": { "full": "You pull it off cleanly.", "miss": "It goes wrong and the danger lands." }
  }
]
```

Each key of `results` must be a `key` of `dice.outcomes`, and each value must be a string.

---

## Rolls

Defines resolution templates. Evaluated via context expansion prior to parsing.

```jsonc
"rolls": {
  "attribute": "1d20+{mod}",
  "skill": "1d20+{bonus}",
  "save": "1d20+{bonus}",
  "initiative": "1d20+{bonus}",
  "attack": "1d20+{bonus}"
}
```

| Variable    | Resolution |
|-------------|------------|
| `{bonus}`   | Interface element modifier |
| `{mod}`     | Computed attribute modifier |
| `{score}`   | Base attribute score. In `attack`, the action's `attack_die` (see §Combat) |

---

## Tables

Key-value structures for discrete data lookups.

```jsonc
"tables": {
  "proficiency_by_level": { "1": 2, "5": 3, "9": 4, "13": 5, "17": 6 }
}
```

Formulas read a table with `{ "$": "lookup", "args": ["<table>", <key>] }`. The key is matched exactly and a miss yields `null`, so a table needs an entry for every key a formula can ask for (list every level, not only the levels where the value changes).

---

## Formulas

JSON-AST expressions processed via `src/engine/evaluate.js`.

```jsonc
"formulas": {
  "ability_mod": { "$": "floor", "args": [ { "$": "/", "args": [ { "$": "-", "args": ["@score", 10] }, 2 ] } ] }
}
```

### Syntax

| Form | Evaluation |
|------|------------|
| `5`, `true`, `null`, `"text"` | Literal |
| `"@path"` | Context path resolution |
| `{ "$": "op", "args": [...] }` | Operator execution |

### Operators

| Operator | Arity | Description |
|----------|-------|-------------|
| `+ - * /` | Variadic | Arithmetic |
| `floor ceil` | 1 | Rounding |
| `max min` | Variadic | Bounding |
| `eq lt gt` | 2 | Logical comparison |
| `if` | 3 | Conditional |
| `lookup` | 2 | Table access `[tableName, key]` |
| `sum_items`| 1-3 | Inventory aggregation `[field, filterField?, multiplyField?]` |

---

## Harm Model

Defines damage processing semantics.

```jsonc
// Pool
"harm_model": { "type": "pool", "track_key": "hp" }

// Tracks
"harm_model": { "type": "tracks", "tracks": ["hp", "fp"] }

// Stress
"harm_model": { "type": "stress", "boxes": [1, 2, 3, 4] }

// Wounds
"harm_model": { "type": "wounds", "thresholds": [ { "tier": "light", "max": 4 } ] }
```

The validator accepts all four types. At the table, combat damage and healing honor `stress` (filling and clearing boxes on the token or its sheet) and `wounds` with a `resist_field` (below). A sheet whose `box_track` section lists `tracks` keeps its boxes as `{ "<track name>": [..] }`, and damage ticks the first track and uses that track's `capacities`. A `pool` whose `track_key` names a `resource_track` section with a `current_field` other than `hp_current` (Body Points, Harm) changes that field on the sheet, capped at the section's `max_field`. A token with no sheet, or a sheet without that field, takes no damage and the GM is told. Every other case uses `hp_current` and `hp_max`.

### Rest

```jsonc
"rest_label": "Long rest",
"rest_clears": ["concentration"]
```

`rest_label` is optional, a non-empty string. A ruleset that declares it gets a button of that name on the character sheet header, for the character's player and the GM. A ruleset that omits it has no such button and no default label. Heal all is the same for every ruleset and does not read it.

`rest_clears` is optional, a list of condition keys. The rest ends them on the sheet and its tokens. Heal all leaves them.

The button restores what the `harm_model` calls full recovery: `hp_current` to `hp_max`, each `tracks` entry and a `pool` field to its maximum, `stress` boxes cleared (named tracks or one flat array), the `count_field` of `wounds` to 0 with the `out_condition` lifted from the token, and every used spell slot. Declare it only where the system's rules have a rest or recovery step that refills harm.

### Wounds against a resist number

```jsonc
"harm_model": {
  "type": "wounds",
  "thresholds": [ { "tier": "shaken", "max": 1 } ],
  "resist_field": "toughness",
  "count_field": "wounds_count",
  "max_field": "wounds_max",
  "max_default": 3,
  "hit_condition": "shaken",
  "out_condition": "incapacitated"
}
```

| Field | Required with `resist_field` | Description |
|-------|------------------------------|-------------|
| `resist_field` | | Field on the character or creature that damage is compared with. |
| `count_field` | Yes | Field that holds the wounds taken. Healing lowers it. |
| `max_field` | Yes | Field that holds the wounds it can take and stay up. |
| `max_default` | No | Used when `max_field` is empty. Default 0. |
| `hit_condition` | Yes | Condition key set by damage that meets the resist number. |
| `out_condition` | Yes | Condition key added when the count goes above the maximum. |

Damage below the resist number has no effect. Damage that meets it sets `hit_condition` and adds one wound per raise (`dice.raise`). A target that already has `hit_condition` takes at least one wound. A target without a number in `resist_field` uses the HP pool. Healing takes wounds off one by one. When the count is back at or below the maximum, `out_condition` is removed. `hit_condition` stays, because the rules end it separately.

---

## Progression

Specifies character advancement metrics.

```jsonc
// Level/XP
"progression": { "type": "levels_xp", "level_field": "level", "xp_table": "xp_by_level" }

// Point Buy
"progression": { "type": "points", "pool_field": "character_points" }

// Milestone
"progression": { "type": "milestones" }
```

---

## Character Sheet Composition

Defines interface layout components.

```jsonc
"character_sheet": {
  "sections": [
    { "kind": "resource_track", "id": "hp", "label": "HP", "current_field": "hp_current", "max_field": "hp_max" }
  ]
}
```

Supported Section Kinds (`src/ui/characterSheetSections.js`):
- `resource_track`, `stat_grid`, `attributes`, `saves`, `conditions`, `notes`, `stress_boxes`, `aspects`, `wounds`, `tagged_list`, `slot_list`, `box_track`, `resource_pool`, `button_action`, `pending_modifiers_list`
- NPC Specific: `action_list`, `actions`

### Light sheets

A section with `"light": true` (a boolean) is among the few shown first when the campaign setting Light sheets is on. The rest sit behind Show full sheet. The flag overrides `collapsed`. Table's sheet card shows the same sections. A ruleset that flags none always shows its full sheet.

### Resource pools

```jsonc
{
  "kind": "resource_pool", "field": "bennies", "label": "Bennies",
  "min": 0, "refresh": 3,
  "reroll": { "label": "Spend a benny, roll again", "note": "spends a benny" }
}
```

| Field | Description |
|-------|-------------|
| `min` | Lowest value. Default 0. |
| `max_field` | Character field with the highest value. Without it there is no limit. |
| `refresh` | Fixed number the Refresh button resets to. Wins over `refresh_field`. |
| `refresh_field` | Character field with the number the Refresh button resets to. |
| `reroll` | Lets a point buy a second roll of a check or an attack. The higher total counts. `label` (required) is the button text and `note` goes into the public message. The first pool with `reroll` is used. |

---

## Character Creation Form

Defines entity generation parameters.

```jsonc
"character_form": {
  "fields": [
    { "kind": "row", "fields": [ { "kind": "text", "id": "species", "label": "Species" } ] }
  ]
}
```

Field Kinds (`src/ui/characterFormFields.js`): `text`, `number`, `textarea`, `row`, `section`, `attributes`

`text`, `number` and `textarea` accept `help`, a line shown with the input.

A `section` groups fields under a heading. `title` and `fields` are required, and `"advanced": true` starts it collapsed:

```jsonc
{ "kind": "section", "title": "Combat", "advanced": true, "fields": [
  { "kind": "number", "id": "speed", "label": "Speed", "default": 30, "help": "Feet the character can move on a turn." }
] }
```

A top-level field with `"npc": true` also appears in the creature form. Use it for numbers creatures need too, such as the resist number. The flag has no effect on a field nested in a `row` or a `section`.

---

## Character Wizard

Optional. Defines the steps of the guided character builder. Without it, the wizard asks for a name and then the attributes.

```jsonc
"character_wizard": {
  "steps": [
    { "id": "name", "label": "Name and basics", "fields": [
      { "kind": "text", "id": "name", "label": "Name" },
      { "kind": "text", "id": "class_level", "label": "Class", "append_field": "level" }
    ] },
    { "id": "stats", "label": "Ability scores", "kind": "attributes", "default": 10, "standard_array": [15, 14, 13, 12, 10, 8] },
    { "id": "hp", "label": "Hit points", "fields": [
      { "kind": "number", "id": "level", "label": "Level", "min": 1, "default": 1 },
      { "kind": "number", "id": "hp_max", "label": "HP Max", "min": 1, "copy_to": "hp_current" }
    ] }
  ]
}
```

Each step needs an `id`, a `label` and either a non-empty `fields` list or `"kind": "attributes"`. An `attributes` step asks for every entry of the ruleset's `attributes`. `default` is the number they start with, and `standard_array` adds a button that fills them in order with the listed numbers.

| Field key | Description |
|-----------|-------------|
| `kind` | `text` or `number`. Required. |
| `id`, `label` | Required. The answer is stored on the character under `id`. |
| `min`, `max`, `default` | Limits and starting value. |
| `append_field` | `id` of another wizard field whose value is added to this text: Class "Ranger" and Level 3 give "Ranger 3". Text that already has a digit stays as typed. |
| `copy_to` | Second character field that gets the same value. |

---

## Spellcasting

Defines spell categorization and tracking.

```jsonc
"spellcasting": {
  "group_by": "level",
  "level_labels": { "0": "Cantrips", "1": "1st Level" },
  "slot_levels": [1, 2, 3, 4, 5, 6, 7, 8, 9],
  "concentration_prompt": "{name} must roll a Constitution save (DC {dc}) to maintain concentration on {spell}.",
  "concentration_save": "con"
}
```

`concentration_prompt` is announced when damage lands on a character who has the `concentration` condition and a prepared concentration spell. `{dc}` comes from the `concentration_dc` formula. A ruleset without the prompt or the formula announces nothing. `concentration_save` is optional, a key of `saves`. With it, the character's player gets a button that rolls that save.

---

## Combat

Defines available discrete combat actions and how an attack is judged.

```jsonc
"combat": {
  "common_actions": [
    { "label": "Dodge", "description": "..." }
  ],
  "defenseKey": "parry",
  "defenseLabel": "Parry",
  "fumbleThreshold": 0,
  "attack_die": { "label": "Attack die (sides)", "default": 4 },
  "damage_explodes": true,
  "raise_damage": "1d6"
}
```

| Field | Default | Description |
|-------|---------|-------------|
| `common_actions` | none | Actions every character has. `label` is required. |
| `defenseKey` | `"ac"` | Field on the token or its sheet that an attack total has to reach. A missing value counts as 10. `null` means the system has no defense number: the attack dialog then shows both rolls and no hit or miss, and names the result band (`dice.outcomes`) of the attack roll when the ruleset has bands. |
| `defenseLabel` | `defenseKey` in capitals | Name of that number in the GM's result. |
| `critThreshold` | 20 | First die at or above this always hits and doubles the damage dice. |
| `fumbleThreshold` | 1 | First die at or below this always misses. 0 turns it off. |
| `attack_die` | none | Adds a die size input to each action in the forms. `rolls.attack` reads it as `{score}`, and an action without its own `attack_die` uses `default`. |
| `damage_explodes` | false | Every damage die explodes on its maximum. |
| `raise_damage` | none | Dice added to the damage when the attack hits with a raise. Needs `dice.raise`. |

---

## Action Economy

Lists what a combatant can spend each turn. Classic shows the entries as small toggles and Table shows them as dots. They reset when the combatant's turn starts.

```jsonc
"action_economy": [
  { "key": "action_used", "label": "A", "title": "Action" },
  { "key": "reaction_used", "label": "R", "title": "Reaction", "off_turn": true }
]
```

| Field | Required | Description |
|-------|----------|-------------|
| `key` | Yes | Flag on the initiative entry, true once spent. |
| `title` | Yes | Full name. |
| `label` | No | Short form for the Classic toggle. |
| `off_turn` | No | `true` when it can be spent on another combatant's turn. |

An empty array means the system counts no actions. A ruleset without the key gets an action, a bonus action and a reaction, so a system without these should declare `[]`.

---

## Cards

Defines the hand of cards in the Table look (`src/ui/table/cards.js`). Classic ignores this block. Without it, and for creatures with an `npc_sheet`, piles come from the sheet's `play_actions`, `action_list`, `actions`, `attributes` and `skill_list` sections.

```jsonc
"cards": {
  "piles": [
    { "label": "Attacks", "source": "character_actions", "filter": "attack", "cost": "action_used", "uses_field": "attacks_per_action" },
    { "label": "Spells", "source": "spell_ids", "empty_reason": "No slots left", "cost_field": "casting_time", "costs": { "1 action": "action_used" } },
    { "label": "Checks", "source": "attributes" },
    { "label": "Checks", "source": "skills" }
  ],
  "conditions": [
    { "condition": "stunned", "reason": "You are Stunned", "except": ["iq", "ht"], "except_piles": ["Checks"] }
  ]
}
```

### Piles

`label` and `source` are required. Entries that share a label share one pile. A pile without cards is not shown.

| Field | Description |
|-------|-------------|
| `source` | `character_actions`, `spell_ids`, `inventory_consumables`, `ruleset_common_actions`, `attributes`, `skills` or `tagged_list`. An unknown source gives no cards. |
| `filter` | For `character_actions`: `attack` keeps entries with `attack_bonus` or `damage`, `other` keeps the rest. |
| `field` | For `tagged_list`: the character field of a sheet section that has a `row_action`. For `character_actions`: the list to read. Default `actions`. |
| `value` | How the card writes its number: `{n}` is replaced, as in `"{n}D"`, `"d{n}"` or `"{n} dice"`. For `character_actions`, `attributes` and `skills`. On an `attributes` pile it also sets how the sheet writes ability numbers. |
| `cost` | The `action_economy` key a card spends. |
| `cost_field`, `costs` | Reads the cost from the item: `costs` maps the value of its `cost_field` to an `action_economy` key. A value that is not listed costs nothing. |
| `uses_field` | Character field with how often one action can be used this way, such as two attacks. |
| `turn` | `true` when the card belongs to the character's own turn but costs nothing. |
| `empty_reason` | Text when the item has run out (no spell slot, no point). Default "None left". |

A `cost` on the item itself wins over the pile's.

### What sinks a card

A sunk card gives its reason on the first press. A second press plays it, and the public message ends with "played anyway". The first match applies:

1. A `conditions` entry whose `condition` is on the character's token: its `reason`. `except` lists the `key` of attributes or skills that stay ready. `except_piles` lists the labels of piles that stay ready, each a `label` in `cards.piles`; every other pile sinks, including a creature's own piles such as Actions. `condition` and `reason` are required.
2. The item has run out: `empty_reason`.
3. In a fight, the cost is spent: "Spent this turn".
4. In a fight, it is another combatant's turn, and the card has `turn` or a cost without `off_turn`: "On your turn".

---

## Conditions

Each entry of the top-level `conditions` array has a `key`, a `label`, a one or two letter `abbr` for the token badge, and an optional `description`.

A condition with levels also sets `level_field`, the token field that holds the level, and `max_level`. The condition dialog then asks for a level, and the badge shows it after the first letter of `abbr`, as in `E3`.

```jsonc
"conditions": [
  { "key": "exhaustion", "label": "Exhaustion", "abbr": "Ex", "level_field": "exhaustion_level", "max_level": 6 }
]
```

---

## Token Overlays

Controls map token interface elements (`src/map/render/tokenOverlays.js`).

```jsonc
"token": {
  "overlays": [
    { "kind": "resource_bar", "current_field": "hp_current", "max_field": "hp_max" }
  ]
}
```

Overlay Kinds: `resource_bar`, `pip_track`, `badge`

---

## Character Card

Configures status line rendering on entity lists (`src/ui/entity-card-overlays.jsx`).

```jsonc
"character_card": {
  "overlays": [
    { "kind": "pip_track", "field": "stress", "count": 6, "label": "Dice lost" }
  ]
}
```

---

## Item Card

Configures item card display (`src/ui/item-card-sections.js`).

```jsonc
"item_card": {
  "sections": [
    { "kind": "badge", "field": "rarity" }
  ]
}
```

Section Kinds: `badge`, `attack_line`, `description`, `stat_row`

---

## Preview Popups

Configures interactive preview modals.

```jsonc
"character_preview": { "sections": [] },
"npc_preview": { "sections": [] },
"item_preview": { "sections": [] },
"spell_preview": { "sections": [] }
```

Fallback Logic:
- `character`: `character_preview` → `character_sheet`
- `npc`: `npc_preview` → `npc_sheet` → `character_sheet`
- `item`: `item_preview` → `item_card`
- `spell`: `spell_preview` → empty

Preview Specific Kinds: `defenses`, `attack_roll`, `damage_roll`, `use_consumable`, `cast_spell`, `spell_damage_roll`, `spell_save_roll`, `spell_meta`, `higher_level`

---

## NPC Metadata

Configures NPC generation parameters.

```jsonc
"npc": {
  "has_cr": true,
  "has_alignment": true,
  "cr_values": ["0", "1/8"],
  "size_categories": ["Tiny", "Small"],
  "creature_types": ["Beast"],
  "templates": [
    { "name": "Goblin", "hp_max": 7, "ac": 15, "attributes": { "dex": 14 } }
  ]
}
```

`templates` is optional. Each entry is a partial NPC the GM can create in one click from the GM tab's NPC templates panel; a ruleset without it shows an empty panel.

---

## Starter NPCs

Optional. The sample foes the starter scene places. Without it the scene uses generic ones.

```jsonc
"starter_npcs": [
  {
    "name": "Pip Harker, lookout", "hp": 9, "notes": "Runs if hurt.",
    "fields": { "ac": 12, "actions": [ { "name": "Dagger", "attack_bonus": 4, "damage": "1d4+2" } ] }
  }
]
```

The list cannot be empty. `name` is required. `hp` is a whole number of at least 1 and sets both current and maximum hit points. `fields` holds the system's own NPC fields, and cannot set `id`, `type`, `name`, `notes`, `is_hidden`, `hp_current` or `hp_max`. The scene has two places, so only the first two entries are used.

---

## Initiative

Configures combat order resolution.

```jsonc
"initiative": {
  "mode": "individual",
  "tie_break_stat": "dex"
}
```

---

## State Machines

Describes iterative state updates. The validator checks the shape, but nothing at the table runs a state machine yet: a ruleset can declare one as data only.

```jsonc
"state_machines": {
  "death_save": {
    "transitions": [ { "when": true, "set": {} } ],
    "resolve": { "status": "@state.status" }
  }
}
```

---

## Domain Vocabularies

Presentation data definitions for: `skills`, `saves`, `conditions`, `spell_schools`, `damage_types`.

---

## Conformance Requirements

Minimum required fields:
- `meta.name`
- `attributes`
- `dice.check`

---

## Versioning

- `meta.version`: Ruleset content version.
- `meta.spec_version`: Engine compatibility target (Current: `"1.0"`). Validated via `src/engine/validateRuleset.js`.
