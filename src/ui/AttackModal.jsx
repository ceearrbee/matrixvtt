/**
 * Attack selection + resolution modal. Pure resolution logic lives in
 * attack-modal.js.
 */

import { h } from 'preact';
import { CombatIcon, DiceIcon } from './icons/index.jsx';
import { useRef, useState } from 'preact/hooks';
import { resolveAttack } from './attack-modal.js';
import { tokensSignal, charactersSignal, npcsSignal } from '../state/signals.js';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { tokensOnActiveMap } from './combat/initiative-entry.js';
import { buildCombatAction } from '../chat/vtt-action.js';
import { ACTION_TYPES, VTT_ACTION_FIELD } from '../utils/constants.js';

function SelectMode({ ui, attackerTokenId, targetTokenId, onConfirm, onClose }) {
  // Subscribe so the attacker's sheet, attacks, and target name stay
  // current if any of those entities change while the modal is open.
  tokensSignal.value; charactersSignal.value; npcsSignal.value;
  const selectRef = useRef(null);
  const attackerToken = ui.state.tokens.get(attackerTokenId);
  const sheet = ui.state.characters.get(attackerToken.sheet_id) || ui.state.npcs.get(attackerToken.sheet_id);
  const attacks = sheet?.attacks?.length
    ? sheet.attacks
    : [{ name: 'Unarmed Strike', attack_bonus: 0, damage: '1', damage_type: 'bludgeoning' }];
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
  tokensSignal.value;
  const targetRef = useRef(null);
  const resultRef = useRef(null);
  const rollingRef = useRef(false);
  const [rolled, setRolled] = useState(false);
  const attackerToken = ui.state.tokens.get(attackerTokenId);
  const isGM = ui.state.isGM();

  const targets = [];
  for (const [tid, t] of tokensOnActiveMap(ui)) {
    if (tid === attackerTokenId) continue;
    if (!isGM && t.visible === false) continue;
    targets.push([tid, t]);
  }

  const bonusStr = attackData.attack_bonus != null
    ? (attackData.attack_bonus >= 0 ? `+${attackData.attack_bonus}` : `${attackData.attack_bonus}`)
    : '±0';

  const onRoll = async () => {
    if (rolled || rollingRef.current) return;
    rollingRef.current = true;
    try {
      const targetId = targetRef.current?.value;
      const didRoll = await resolveAttack(ui, attackerTokenId, targetId, attackData, resultRef.current);
      if (!didRoll) return;
      setRolled(true);
      const applyBtn = /** @type {HTMLButtonElement | null} */ (resultRef.current?.querySelector('#apply-damage-btn'));
      if (applyBtn) {
        applyBtn.addEventListener('click', async () => {
          const damageTotal = parseInt(applyBtn.dataset.damage, 10);
          await ui.mapRenderer?.applyDamage(targetId, damageTotal, {
            action_id: applyBtn.dataset.actionId,
            actor_token_id: attackerTokenId,
          });
          await ui.markCombatActionUsed?.(attackerTokenId, 'action_used');
          applyBtn.disabled = true;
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
          await ui.chat?._send?.(
            `**${attackerToken.name}** rolled **${damageTotal}**${dmgType} damage against **${target?.name || 'target'}** (GM to apply).`,
            { [VTT_ACTION_FIELD]: action },
          );
          await ui.markCombatActionUsed?.(attackerTokenId, 'action_used');
          postBtn.disabled = true;
          postBtn.textContent = `✓ Posted ${damageTotal} damage to chat`;
        });
      }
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
            h('strong', null, attackerToken.name), ` · ${bonusStr} to hit`,
            attackData.damage ? ` · ${attackData.damage}${attackData.damage_type ? ` ${attackData.damage_type}` : ''}` : '',
          ]),
          h('div', { class: 'form-group' }, [
            h('label', { class: 'form-label', for: 'attack-target' }, 'Target'),
            h('select', {
              class: 'form-select', id: 'attack-target', ref: targetRef,
              title: 'Select the creature you are targeting',
              onChange: () => {
                setRolled(false);
                if (resultRef.current) resultRef.current.innerHTML = '';
              },
            }, targets.map(([tid, t]) => h('option', { value: tid, selected: tid === targetTokenId }, t.name))),
          ]),
        ]),
        h('div', { id: 'attack-result-area', ref: resultRef }),
        h('div', { class: 'form-actions' }, [
          h('button', { class: 'btn-primary', onClick: onRoll, disabled: rolled, 'aria-label': 'Roll the attack dice', title: 'Roll the attack with its modifiers' }, [h(DiceIcon, {}), ' Roll Attack']),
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

  const sheet = ui.state.characters.get(attackerToken.sheet_id) || ui.state.npcs.get(attackerToken.sheet_id);
  const attacks = sheet?.attacks?.length
    ? sheet.attacks
    : [{ name: 'Unarmed Strike', attack_bonus: 0, damage: '1', damage_type: 'bludgeoning' }];

  if (attacks.length === 1) {
    await ui._showAttackModal(attackerTokenId, attacks[0], targetTokenId);
    return;
  }
  mount(ui, { attackerTokenId, targetTokenId, initialMode: 'select' });
}

export async function openAttackResolveModal(ui, attackerTokenId, attackData, targetTokenId = null) {
  mount(ui, { attackerTokenId, attackData, targetTokenId, initialMode: 'resolve' });
}
