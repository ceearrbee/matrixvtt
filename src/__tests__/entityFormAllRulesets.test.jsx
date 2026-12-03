import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { showEntityForm } from '../ui/EntityForm.jsx';
import { updateCharacter } from '../ui/entity/forms.js';
import { collectAttributeValues } from '../ui/sheet-renderers.js';

import dnd5e from '../content/rulesets/dnd5e.json';
import fate from '../content/rulesets/fate.json';
import gurps from '../content/rulesets/gurps.json';
import opend6 from '../content/rulesets/opend6.json';
import ose from '../content/rulesets/ose.json';
import pbta from '../content/rulesets/pbta.json';
import risus from '../content/rulesets/risus.json';
import savageWorlds from '../content/rulesets/savage-worlds.json';
import wod from '../content/rulesets/wod.json';

const ALL_RULESETS = [
  ['dnd5e', dnd5e],
  ['fate', fate],
  ['gurps', gurps],
  ['opend6', opend6],
  ['ose', ose],
  ['pbta', pbta],
  ['risus', risus],
  ['savage-worlds', savageWorlds],
  ['wod', wod],
];

function makeEditUi(ruleset, character) {
  const saved = [];
  const characters = new Map([[character.id, character]]);
  const ui = /** @type {any} */ ({
    saved,
    state: {
      isGM: () => false,
      settings: { systemConfig: ruleset },
      characters,
      npcs: new Map(),
      updateCharacter: vi.fn(async (id, next) => {
        saved.push(next);
        characters.set(id, next);
      }),
    },
    widgetManager: { userId: '@player:s' },
    _toast: vi.fn(),
    _collectSpellSlots: () => ({}),
    render: vi.fn(),
  });
  ui._collectAttributeValues = (modal) => collectAttributeValues(ui, modal);
  ui.updateCharacter = (modal, id) => updateCharacter(ui, modal, id);
  return ui;
}

describe('EntityForm edits PC attributes across all 9 rulesets', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => { document.body.innerHTML = ''; });

  for (const [slug, ruleset] of ALL_RULESETS) {
    it(`${slug}: renders and saves all ${ruleset.attributes.length} attributes when editing a PC`, async () => {
      const attrs = Object.fromEntries(
        ruleset.attributes.map((a, idx) => [a.key, a.min != null ? a.min + (idx % 2) : 10]),
      );
      const char = {
        id: `chr-${slug}`,
        type: 'pc',
        name: `Hero ${slug}`,
        hp_max: 12,
        hp_current: 12,
        ac: 12,
        speed: 30,
        attributes: attrs,
      };
      const ui = makeEditUi(ruleset, char);

      showEntityForm(ui, 'pc', char.id);

      for (const a of ruleset.attributes) {
        const input = /** @type {HTMLInputElement | null} */ (
          document.getElementById(`entity-attr-${a.key}`)
        );
        expect(input, `${slug} missing input for ${a.key}`).toBeTruthy();
        expect(Number(input.value)).toBe(attrs[a.key]);
      }

      const first = ruleset.attributes[0];
      const firstInput = /** @type {HTMLInputElement} */ (
        document.getElementById(`entity-attr-${first.key}`)
      );
      const nextVal = (first.min ?? 0) + 2;
      firstInput.value = String(nextVal);

      const form = document.getElementById('entity-form');
      fireEvent.submit(form);
      await new Promise((r) => setTimeout(r, 0));

      expect(ui.saved).toHaveLength(1);
      expect(ui.saved[0].attributes[first.key]).toBe(nextVal);
    });
  }

  it('renders AttributeInputs when character_form.fields exists without an attributes block', () => {
    const customRuleset = {
      attributes: [{ key: 'body', label: 'Body', min: 1, max: 10 }],
      character_form: {
        fields: [{ kind: 'text', id: 'concept', label: 'Concept' }],
      },
    };
    const char = { id: 'chr-custom', type: 'pc', name: 'Custom', attributes: { body: 5 } };
    const ui = makeEditUi(customRuleset, char);
    showEntityForm(ui, 'pc', char.id);
    const input = /** @type {HTMLInputElement | null} */ (document.getElementById('entity-attr-body'));
    expect(input).toBeTruthy();
    expect(input.value).toBe('5');
  });
});
