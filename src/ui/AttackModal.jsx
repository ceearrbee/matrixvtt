/**
 * Attack selection + resolution modal. Pure resolution logic lives in
 * attack-modal.js.
 */

import { h } from 'preact';
import { CombatIcon, DiceIcon } from './icons/index.jsx';
import { useRef, useState } from 'preact/hooks';
import { resolveAttack, tellAttack } from './attack-modal.js';
import { tokensSignal, charactersSignal, npcsSignal } from '../state/signals.js';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { tokensOnActiveMap } from './combat/initiative-entry.js';
import { buildCombatAction } from '../chat/vtt-action.js';
import { ACTION_TYPES } from '../utils/constants.js';
import { sheetOf } from '../map/actions/harm-models.js';
import { applyDamage } from '../map/actions/combat.js';
import { rerollPool, spendPoint } from './narrative/reroll.js';
import { resolveCharacterActions } from './play-actions/sources.js';

const attacksOf = (state, token) => resolveCharacterActions(sheetOf(state, token), { filter: 'attack' });

function SelectMode({ ui, attackerTokenId, targetTokenId, onConfirm, onClose }) {
  // Subscribe so the attacker's sheet, attacks, and target name stay
  // current if any of those entities change while the modal is open.
  tokensSignal.value; charactersSignal.value; npcsSignal.value;
  const selectRef = useRef(null);
  const attackerToken = ui.state.tokens.get(attackerTokenId);
  const attacks = attacksOf(ui.state, attackerToken);
  const targetToken = ui.state.tokens.get(targetTokenId);

  const confirm = () => onConfirm(attacks[parseInt(selectRef.current.value)]);

  return h(Modal, {
    id: 'attack-select-modal',
    title: `Attack ${targetToken ? targetToken.name : 'Target'}`,
    maxWidth: '320px',
    onClose,
  }, [
        h('label', { class: 'form-label', for: 'attack-select' }, 'Choose Attack'),
        h('select', {
          class: 'form-select', id: 'attack-select', ref: selectRef,
          style: 'margin-bottom:var(--space-xl);', title: 'Select which of your attacks to use',
        }, attacks.map((a, i) => {
          const bonus = a.attack_bonus != null ? ` (${a.attack_bonus >= 0 ? '+' : ''}${a.attack_bonus})` : '';
          return h('option', { value: i }, `${a.name || 'Attack'}${bonus}`);
        })),
        h('div', { class: 'form-actions' }, [
          h('button', { class: 'btn-primary', onClick: confirm, 'aria-label': 'Confirm attack selection and roll', title: 'Proceed to target selection' }, [h(CombatIcon, {}), ' Roll Attack']),
      h('button', { class: 'btn-secondary', onClick: onClose, 'aria-label': 'Cancel attack', title: 'Discard attack' }, 'Cancel'),
    ]),
  ]);
}

function ResolveMode({ ui, attackerTokenId, attackData, targetTokenId, onClose }) {
  // Subscribe so the target dropdown picks up tokens added/removed
  // while the modal is open.
  tokensSignal.value; charactersSignal.value; npcsSignal.value;
  const targetRef = useRef(null);
  const resultRef = useRef(null);
  const rollingRef = useRef(false);
  const [rolled, setRolled] = useState(/** @type {{ total: number, final: boolean } | null} */ (null));
  const attackerToken = ui.state.tokens.get(attackerTokenId);
  const isGM = ui.state.isGM();

  const targets = [];
  for (const [tid, t] of tokensOnActiveMap(ui)) {
    if (tid === attackerTokenId) continue;
    if (!isGM && ui.state.isTokenVisibleToPlayer?.(t) === false) continue;
    targets.push([tid, t]);
  }

  const bonusStr = attackData.attack_bonus != null
    ? (attackData.attack_bonus >= 0 ? `+${attackData.attack_bonus}` : `${attackData.attack_bonus}`)
    : '±0';
  const judged = ui.state.settings?.systemConfig?.combat?.defenseKey !== null;
  const dieStr = attackData.attack_die ? `d${attackData.attack_die} ` : '';

  const sheet = sheetOf(ui.state, attackerToken);
  const pool = rolled && !rolled.final && rerollPool(ui.state.settings?.systemConfig, sheet);

  const onReroll = async () => {
    if (rollingRef.current) return;
    // Held across the write, so a second press cannot spend another point.
    rollingRef.current = true;
    const spent = await spendPoint(ui, sheet, pool);
    rollingRef.current = false;
    if (spent) await roll({ ...attackData, best: rolled.total, note: [pool.reroll.note, attackData.note].filter(Boolean).join(', ') });
  };

  const roll = async (attack) => {
    if (rollingRef.current) return;
    rollingRef.current = true;
    try {
      const targetId = targetRef.current?.value;
      const result = await resolveAttack(ui, attackerTokenId, targetId, attack, resultRef.current);
      if (!result) return;
      setRolled(result);
      const applyBtn = /** @type {HTMLButtonElement | null} */ (resultRef.current?.querySelector('#apply-damage-btn'));
      if (applyBtn) {
        applyBtn.addEventListener('click', async () => {
          const damageTotal = parseInt(applyBtn.dataset.damage, 10);
          const action = { action_id: applyBtn.dataset.actionId, actor_token_id: attackerTokenId };
          // The damage writes through the state, so it lands with no map mounted too.
          const landed = ui.mapRenderer
            ? await ui.mapRenderer.applyDamage(targetId, damageTotal, action)
            : await applyDamage({ state: ui.state }, targetId, damageTotal, action);
          if (!landed) return;
          await ui.markCombatActionUsed?.(attackerTokenId, attackData.cost ?? 'action_used');
          applyBtn.disabled = true;
          setRolled({ ...result, final: true });
          applyBtn.textContent = `✓ Applied ${damageTotal} damage`;
        });
      }
      const postBtn = /** @type {HTMLButtonElement | null} */ (resultRef.current?.querySelector('#post-damage-btn'));
      if (postBtn) {
        postBtn.addEventListener('click', async () => {
          const damageTotal = parseInt(postBtn.dataset.damage, 10);
          const target = ui.state.tokens.get(targetId);
          const dmgType = attackData.damage_type ? ` ${attackData.damage_type}` : '';
          // No delta: nothing is applied yet, so the card keeps the attack's
          // damage and no float plays. The shared action_id folds both into one card.
          const action = buildCombatAction(ui.state, ACTION_TYPES.DAMAGE, {
            action_id: postBtn.dataset.actionId,
            actor_token_id: attackerTokenId,
            target_token_id: targetId,
          });
          await tellAttack(
            ui,
            `**${attackerToken.name}** rolled **${damageTotal}**${dmgType} damage against **${target?.name || 'target'}** (GM to apply).`,
            action,
          );
          await ui.markCombatActionUsed?.(attackerTokenId, attackData.cost ?? 'action_used');
          postBtn.disabled = true;
          setRolled({ ...result, final: true });
          postBtn.textContent = `✓ Posted ${damageTotal} damage to chat`;
        });
      }
      // A card names its cost and pays it on a miss too. A reroll is the same attack.
      if (attackData.cost && attack.best === undefined) await ui.markCombatActionUsed(attackerTokenId, attackData.cost, attackData.uses);
    } finally {
      rollingRef.current = false;
    }
  };

  return h(Modal, {
    id: 'attack-modal',
    title: `Attack: ${attackData.name || 'Melee'}`,
    maxWidth: '360px',
    onClose,
  }, [
        h('div', { style: 'margin-bottom:var(--space-xl);' }, [
          h('div', { style: 'font-size:var(--font-size-xs);color:var(--color-text-secondary);margin-bottom:var(--space-sm);' }, [
            h('strong', null, attackerToken.name), judged ? ` · ${dieStr}${bonusStr} to hit` : attackData.description && ` · ${attackData.description}`,
            attackData.damage ? ` · ${attackData.damage}${attackData.damage_type ? ` ${attackData.damage_type}` : ''}` : '',
          ]),
          h('div', { class: 'form-group' }, [
            h('label', { class: 'form-label', for: 'attack-target' }, 'Target'),
            h('select', {
              class: 'form-select', id: 'attack-target', ref: targetRef,
              title: 'Select the creature you are targeting',
              onChange: () => {
                setRolled(null);
                if (resultRef.current) resultRef.current.innerHTML = '';
              },
            }, targets.map(([tid, t]) => h('option', { value: tid, selected: tid === targetTokenId }, t.name))),
          ]),
        ]),
        h('div', { id: 'attack-result-area', ref: resultRef }),
        h('div', { class: 'form-actions' }, [
          h('button', { class: 'btn-primary', onClick: () => roll(attackData), disabled: !!rolled, 'aria-label': 'Roll the attack dice', title: 'Roll the attack with its modifiers' }, [h(DiceIcon, {}), ' Roll Attack']),
          pool && h('button', { class: 'btn-secondary', id: 'attack-reroll-btn', onClick: onReroll }, pool.reroll.label),
      h('button', { class: 'btn-secondary', onClick: onClose, 'aria-label': 'Close attack modal', title: 'Finish and close' }, 'Close'),
    ]),
  ]);
}

function AttackModal({ ui, attackerTokenId, attackData, targetTokenId, initialMode, onClose }) {
  const [mode, setMode] = useState(initialMode);
  const [data, setData] = useState(attackData);

  if (mode === 'select') {
    return h(SelectMode, {
      ui, attackerTokenId, targetTokenId, onClose,
      onConfirm: (picked) => { setData(picked); setMode('resolve'); },
    });
  }
  return h(ResolveMode, {
    key: `${attackerTokenId}:${data?.name ?? ''}`,
    ui, attackerTokenId, attackData: data, targetTokenId, onClose,
  });
}

function mount(ui, props) {
  openModal((close) => h(AttackModal, { ui, onClose: close, ...props }));
}

export async function openAttackSelectModal(ui, targetTokenId) {
  const { order = [], current_index = 0 } = ui.state.initiative ?? {};
  const currentEntry = order[current_index];
  if (!currentEntry) return;

  const attackerTokenId = currentEntry.token_id;
  const attackerToken = ui.state.tokens.get(attackerTokenId);
  if (!attackerToken) return;

  const attacks = attacksOf(ui.state, attackerToken);
  if (attacks.length === 0) {
    ui._toast(`${attackerToken.name} has no attacks on their sheet.`, 'warn');
    return;
  }
  if (attacks.length === 1) {
    await ui._showAttackModal(attackerTokenId, attacks[0], targetTokenId);
    return;
  }
  mount(ui, { attackerTokenId, targetTokenId, initialMode: 'select' });
}

export async function openAttackResolveModal(ui, attackerTokenId, attackData, targetTokenId = null) {
  mount(ui, { attackerTokenId, attackData, targetTokenId, initialMode: 'resolve' });
}
