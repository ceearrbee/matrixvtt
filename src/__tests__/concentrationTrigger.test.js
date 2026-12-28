/**
 * When damage lands on a token whose linked character is concentrating
 * on a spell, combat.js announces the ruleset's concentration prompt
 * with the ruleset-derived DC. Both the wording and the DC come from the
 * ruleset; a ruleset missing either announces nothing.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyDamage, applyDamageToTokens } from '../map/actions/combat.js';
import { VTT_EVENTS } from '../utils/constants.js';
import dnd5e from '../content/rulesets/dnd5e.json';

const FIVE_E_CONCENTRATION = {
  formulas: { concentration_dc: dnd5e.formulas.concentration_dc },
  spellcasting: { concentration_prompt: dnd5e.spellcasting.concentration_prompt, concentration_save: dnd5e.spellcasting.concentration_save },
  saves: dnd5e.saves,
};

function makeMr({ systemConfig = FIVE_E_CONCENTRATION, tokens = new Map(), characters = new Map(), spells = new Map() } = {}) {
  const sendRoomEvent = vi.fn().mockResolvedValue(undefined);
  return {
    state: {
      tokens,
      characters,
      spells,
      settings: { systemConfig },
      widgetManager: { userId: '@gm:s' },
      sendRoomEvent,
      updateToken: vi.fn().mockResolvedValue(undefined),
    },
  };
}

function setupConcentrating({ hpMax = 30 } = {}) {
  const tokens = new Map();
  const characters = new Map();
  const spells = new Map();
  spells.set('spl1', { name: 'Bless', level: 1, concentration: true, prepared: true });
  characters.set('chr1', { id: 'chr1', name: 'Aria', spell_ids: ['spl1'] });
  tokens.set('tok1', { id: 'tok1', name: "Aria's Token", sheet_id: 'chr1', hp_current: hpMax, hp_max: hpMax, conditions: ['concentration'] });
  return makeMr({ tokens, characters, spells });
}

let announced;
let actions;
const onAnnounce = (e) => { announced.push(e.detail.message); actions.push(e.detail.action); };

beforeEach(() => {
  announced = [];
  actions = [];
  window.addEventListener(VTT_EVENTS.ANNOUNCE, onAnnounce);
});
afterEach(() => window.removeEventListener(VTT_EVENTS.ANNOUNCE, onAnnounce));

const chatMessages = (mr) => mr.state.sendRoomEvent.mock.calls.filter(([type]) => type === 'm.room.message');

describe('concentration prompt on damage', () => {
  it('announces the ruleset prompt with DC 10 for 5 damage', async () => {
    const mr = setupConcentrating();
    await applyDamage(mr, 'tok1', 5);
    expect(announced).toEqual([
      'Aria must roll a Constitution save (DC 10) to maintain concentration on Bless.',
    ]);
  });

  it('is not an out-of-character notice', async () => {
    const mr = setupConcentrating();
    await applyDamage(mr, 'tok1', 5);
    expect(chatMessages(mr)).toEqual([]);
  });

  it('takes the DC from the ruleset formula: 24 damage is DC 12', async () => {
    const mr = setupConcentrating({ hpMax: 100 });
    await applyDamage(mr, 'tok1', 24);
    expect(announced[0]).toContain('DC 12');
  });

  it('takes the wording from the ruleset', async () => {
    const mr = setupConcentrating();
    mr.state.settings.systemConfig = {
      ...FIVE_E_CONCENTRATION,
      spellcasting: { concentration_prompt: '{name} holds {spell} against DC {dc}' },
    };
    await applyDamage(mr, 'tok1', 5);
    expect(announced).toEqual(['Aria holds Bless against DC 10']);
  });

  it('announces nothing when the ruleset has no prompt', async () => {
    const mr = setupConcentrating();
    mr.state.settings.systemConfig = { formulas: FIVE_E_CONCENTRATION.formulas };
    await applyDamage(mr, 'tok1', 5);
    expect(announced).toEqual([]);
    expect(chatMessages(mr)).toEqual([]);
  });

  it('announces nothing when the ruleset has no concentration_dc formula', async () => {
    const mr = setupConcentrating();
    mr.state.settings.systemConfig = { ...FIVE_E_CONCENTRATION, formulas: {} };
    await applyDamage(mr, 'tok1', 5);
    expect(announced).toEqual([]);
  });

  it('announces nothing for a character who is not concentrating', async () => {
    const mr = setupConcentrating();
    mr.state.tokens.get('tok1').conditions = [];
    await applyDamage(mr, 'tok1', 5);
    expect(announced).toEqual([]);
  });

  it('counts the condition on the sheet too', async () => {
    const mr = setupConcentrating();
    mr.state.tokens.get('tok1').conditions = [];
    mr.state.characters.get('chr1').conditions = ['concentration'];
    await applyDamage(mr, 'tok1', 5);
    expect(announced).toHaveLength(1);
  });

  it('asks the player for the save the ruleset names, with the DC as target', async () => {
    const mr = setupConcentrating();
    mr.state.isGM = () => true;
    mr.state.characters.get('chr1').claimed_by_user_id = '@pat:s';
    await applyDamage(mr, 'tok1', 24);
    expect(actions[0]).toMatchObject({ type: 'request', character_ids: ['chr1'], check: 'saves:con', target: 12 });
  });

  it('is a plain line for a character without a player, or when a player dealt the damage', async () => {
    const mr = setupConcentrating();
    mr.state.isGM = () => true;
    await applyDamage(mr, 'tok1', 5);
    mr.state.isGM = () => false;
    mr.state.characters.get('chr1').claimed_by_user_id = '@pat:s';
    await applyDamage(mr, 'tok1', 5);
    expect(actions).toEqual([undefined, undefined]);
  });

  it('announces nothing when the token has no linked character', async () => {
    const tokens = new Map();
    tokens.set('tok-npc', { id: 'tok-npc', name: 'Goblin', hp_current: 10, hp_max: 10 });
    const mr = makeMr({ tokens });
    await applyDamage(mr, 'tok-npc', 3);
    expect(announced).toEqual([]);
  });

  it('is announced from the bulk damage path too', async () => {
    const mr = setupConcentrating();
    await applyDamageToTokens(mr, ['tok1'], 7);
    expect(announced).toHaveLength(1);
    expect(announced[0]).toContain('Bless');
  });

  it('is not announced when the damage write fails', async () => {
    const mr = setupConcentrating();
    mr.state.updateToken = vi.fn().mockRejectedValue(new Error('rate limit'));
    await applyDamage(mr, 'tok1', 5).catch(() => {});
    expect(announced).toEqual([]);
  });
});
