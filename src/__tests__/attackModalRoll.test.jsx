/**
 * Attack modal wiring. `resolveAttack` is covered in isolation by
 * attackResolution.test.js; this covers the modal that calls it, which
 * is where the "Roll Attack does nothing" report actually lived.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { openAttackResolveModal, openAttackSelectModal } from '../ui/AttackModal.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { tokensSignal } from '../state/signals.js';
import { VTT_EVENTS } from '../utils/constants.js';

const ATTACKER = 'tok-attacker';
const TARGET = 'tok-target';

function makeUi() {
  const tokens = new Map([
    [ATTACKER, { id: ATTACKER, name: 'Aria', ac: 15 }],
    [TARGET, { id: TARGET, name: 'Kael', ac: 10 }],
  ]);
  tokensSignal.value = tokens;
  return {
    state: {
      tokens,
      settings: { systemConfig: {} },
      isGM: () => true,
    },
    diceRoller: {
      roll: vi.fn()
        .mockReturnValueOnce({ rolls: [18], result: 23, modifier: 5 })
        .mockReturnValueOnce({ rolls: [4], result: 7, modifier: 3 }),
    },
    mapRenderer: { applyDamage: vi.fn().mockResolvedValue({}) },
    markCombatActionUsed: vi.fn().mockResolvedValue({}),
    chat: { _send: vi.fn().mockResolvedValue({}) },
    _toast: vi.fn(),
    _log: vi.fn(),
  };
}

function flush() { return new Promise((r) => setTimeout(r, 20)); }

describe('AttackModal resolve mode', () => {
  beforeEach(() => { tokensSignal.value = new Map(); });
  afterEach(() => { closeAllOpenModals(); tokensSignal.value = new Map(); });

  it('renders a result in the result area when Roll Attack is clicked', async () => {
    const ui = makeUi();
    await openAttackResolveModal(ui, ATTACKER, {
      name: 'Shortsword', attack_bonus: 5, damage: '1d6+3', damage_type: 'piercing',
    }, TARGET);

    const area = document.querySelector('#attack-result-area');
    expect(area).toBeTruthy();
    expect(area.innerHTML).toBe('');

    const roll = [...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('Roll Attack'));
    expect(roll).toBeTruthy();

    fireEvent.click(roll);
    await flush();

    expect(document.querySelector('#attack-result-area').textContent).toMatch(/hit|miss/i);
  });

  it('offers an Apply damage button on a hit', async () => {
    const ui = makeUi();
    await openAttackResolveModal(ui, ATTACKER, {
      name: 'Shortsword', attack_bonus: 5, damage: '1d6+3', damage_type: 'piercing',
    }, TARGET);

    fireEvent.click([...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('Roll Attack')));
    await flush();

    const apply = document.querySelector('#apply-damage-btn');
    expect(apply).toBeTruthy();
    expect(apply.dataset.damage).toBe('7');
    expect(apply.classList.contains('attack-result__action')).toBe(true);
    expect(document.querySelector('#attack-result-area [style]')).toBeNull();

    fireEvent.click(apply);
    await flush();
    expect(apply.textContent).toBe('✓ Applied 7 damage');
    const attackActionId = ui.chat._send.mock.calls[0][1].vtt_action.action_id;
    expect(ui.mapRenderer.applyDamage).toHaveBeenCalledWith(TARGET, 7, {
      action_id: attackActionId,
      actor_token_id: ATTACKER,
    });
    expect(ui.markCombatActionUsed).toHaveBeenCalledWith(ATTACKER, 'action_used');
  });

  it('keeps the damage button off until the attack is sent, so no press is lost', async () => {
    const ui = makeUi();
    let sent;
    ui.chat._send = vi.fn(() => new Promise((resolve) => { sent = resolve; }));
    await openAttackResolveModal(ui, ATTACKER, {
      name: 'Shortsword', attack_bonus: 5, damage: '1d6+3', damage_type: 'piercing',
    }, TARGET);
    fireEvent.click([...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('Roll Attack')));
    await flush();
    const apply = /** @type {HTMLButtonElement} */ (document.querySelector('#apply-damage-btn'));
    expect(apply.disabled).toBe(true);
    sent(true);
    await flush();
    expect(apply.disabled).toBe(false);
  });

  it('does not say Applied when the damage did not land', async () => {
    const ui = makeUi();
    ui.mapRenderer.applyDamage.mockResolvedValue(false);
    await openAttackResolveModal(ui, ATTACKER, {
      name: 'Shortsword', attack_bonus: 5, damage: '1d6+3', damage_type: 'piercing',
    }, TARGET);
    fireEvent.click([...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('Roll Attack')));
    await flush();

    const apply = /** @type {HTMLButtonElement} */ (document.querySelector('#apply-damage-btn'));
    fireEvent.click(apply);
    await flush();
    expect(apply.textContent).toBe('Apply 7 damage to Kael');
    expect(apply.disabled).toBe(false);
    expect(ui.markCombatActionUsed).not.toHaveBeenCalled();
  });

  it('writes the damage through the state when no map is mounted', async () => {
    const ui = makeUi();
    delete ui.mapRenderer;
    ui.state.tokens.set(TARGET, { id: TARGET, name: 'Kael', ac: 10, hp_current: 20, hp_max: 20 });
    ui.state.updateToken = vi.fn().mockResolvedValue(undefined);
    await openAttackResolveModal(ui, ATTACKER, {
      name: 'Shortsword', attack_bonus: 5, damage: '1d6+3', damage_type: 'piercing',
    }, TARGET);
    fireEvent.click([...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('Roll Attack')));
    await flush();

    const apply = /** @type {HTMLButtonElement} */ (document.querySelector('#apply-damage-btn'));
    fireEvent.click(apply);
    await flush();
    expect(ui.state.updateToken).toHaveBeenCalledWith(TARGET, expect.objectContaining({ hp_current: 13 }));
    expect(apply.textContent).toBe('✓ Applied 7 damage');
  });

  /** A Savage Worlds style attacker whose first roll misses, with a benny to spend on a reroll. */
  async function missedWithBennies(patchEntity) {
    const ui = /** @type {any} */ (makeUi());
    const hero = { id: 'c', bennies: 2 };
    ui.state.tokens.get(ATTACKER).sheet_id = 'c';
    ui.state.characters = new Map([['c', hero]]);
    ui.patchEntity = patchEntity ?? vi.fn((_id, patch) => Object.assign(hero, patch));
    ui.state.settings.systemConfig = { character_sheet: { sections: [
      { kind: 'resource_pool', field: 'bennies', reroll: { label: 'Again', note: 'spends a benny' } },
    ] } };
    ui.diceRoller.roll = vi.fn((f) => (f.startsWith('1d20') ? { rolls: [2], result: [4, 15, 3][ui.chat._send.mock.calls.length] } : { rolls: [4], result: 4 }));
    await openAttackResolveModal(ui, ATTACKER, { name: 'Axe', attack_bonus: 2, damage: '1d6', cost: 'action_used', uses: 2 }, TARGET);
    const again = () => /** @type {HTMLElement | null} */ (document.querySelector('#attack-reroll-btn'));
    expect(again()).toBeNull();
    fireEvent.click([...document.querySelectorAll('button')].find((b) => b.textContent.includes('Roll Attack')));
    await flush();
    return { ui, hero, again };
  }

  it('does not roll again, and shows an error, when the point cannot be spent', async () => {
    expectConsoleError('[ErrorNotification] [state_write] Failed to spend the point');
    expectConsoleError('[ErrorNotification] Original error: Error: denied');
    const { ui, hero, again } = await missedWithBennies(vi.fn().mockRejectedValue(new Error('denied')));
    const errors = [];
    const onError = (e) => errors.push(e.detail.message);
    window.addEventListener(VTT_EVENTS.ERROR, onError);
    fireEvent.click(again());
    await flush();
    window.removeEventListener(VTT_EVENTS.ERROR, onError);
    expect(ui.chat._send).toHaveBeenCalledTimes(1);
    expect(errors).toHaveLength(1);
    expect(hero.bennies).toBe(2);
  });

  it('spends one point when Again is pressed twice before the write finishes', async () => {
    let finish;
    const slow = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    const { ui, again } = await missedWithBennies(slow);
    const button = again();
    fireEvent.click(button);
    fireEvent.click(button);
    finish();
    await flush();
    expect(slow).toHaveBeenCalledTimes(1);
    expect(ui.chat._send).toHaveBeenCalledTimes(2);
  });

  it('offers a reroll while the ruleset has a pool for it and nothing is applied yet', async () => {
    const { ui, hero, again } = await missedWithBennies();
    fireEvent.click(again());
    await flush();
    expect(hero.bennies).toBe(1);
    expect(ui.markCombatActionUsed.mock.calls).toEqual([[ATTACKER, 'action_used', 2]]);
    expect(ui.chat._send.mock.calls[0][0]).toContain('misses.');
    expect(ui.chat._send.mock.calls[1][0]).toBe('**Aria** hits **Kael** with Axe for **4** damage, spends a benny.');
    fireEvent.click(document.querySelector('#apply-damage-btn'));
    await flush();
    expect(again()).toBeNull();
  });
});

describe('the context-menu Attack', () => {
  const AXE = { name: 'Axe', attack_bonus: 5, damage: '1d8+3' };
  const BOW = { name: 'Bow', attack_bonus: 4, damage: '1d6' };
  const SHOUT = { name: 'Shout', description: 'Deafening.' };

  function selectUi(actions) {
    const ui = makeUi();
    ui.state.tokens.set(ATTACKER, { id: ATTACKER, name: 'Aria', sheet_id: 'chr-1' });
    ui.state.characters = new Map([['chr-1', { id: 'chr-1', actions }]]);
    ui.state.npcs = new Map();
    ui.state.initiative = { active: true, current_index: 0, order: [{ token_id: ATTACKER }] };
    ui._showAttackModal = vi.fn();
    return ui;
  }
  afterEach(() => { closeAllOpenModals(); tokensSignal.value = new Map(); });

  it('attacks with the only attack on the sheet', async () => {
    const ui = selectUi([SHOUT, AXE]);
    await openAttackSelectModal(ui, TARGET);
    expect(ui._showAttackModal).toHaveBeenCalledWith(ATTACKER, AXE, TARGET);
  });

  it('lists the sheet\'s attacks and leaves out actions that are not attacks', async () => {
    await openAttackSelectModal(selectUi([AXE, SHOUT, BOW]), TARGET);
    const options = [...document.querySelectorAll('#attack-select option')].map((o) => o.textContent);
    expect(options).toEqual(['Axe (+5)', 'Bow (+4)']);
  });

  it('says so when the sheet has no attack, and opens nothing', async () => {
    const ui = selectUi([SHOUT]);
    await openAttackSelectModal(ui, TARGET);
    expect(ui._toast).toHaveBeenCalledWith('Aria has no attacks on their sheet.', 'warn');
    expect(ui._showAttackModal).not.toHaveBeenCalled();
    expect(document.querySelector('#attack-select-modal')).toBeNull();
  });
});
