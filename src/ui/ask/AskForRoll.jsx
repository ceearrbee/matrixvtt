/** The GM's form to ask for a roll: who, which check, the target and what is at stake. */
import { h } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { buildVttAction } from '../../chat/vtt-action.js';
import { ACTION_TYPES, VTT_ACTION_FIELD } from '../../utils/constants.js';
import { MODAL_WIDTHS } from '../../utils/ui-constants.js';
import { v } from '../../utils/schemas/helpers.js';
import { pairedSlotField } from '../attribute-pairing.js';
import { isUnowned } from '../entity/ownership.js';
import { Field } from '../form-kit/Field.jsx';
import { FormFooter } from '../form-kit/FormFooter.jsx';
import { useFormSubmit } from '../form-kit/useFormSubmit.js';
import { openModal } from '../modal-host.js';
import { Modal } from '../Modal.jsx';
import { CHECK_GROUPS, checksOf, findCheck, takesTarget } from './requests.js';

const PARTY = 'party';
const FIELDS = {
  check: { id: 'ask-check' },
  target: { id: 'ask-target', type: 'int' },
  stake: { id: 'ask-stake' },
};
const SCHEMA = v.object({
  check: v.pipe(v.string(), v.minLength(1, 'Pick a check')),
  target: v.optional(v.pipe(v.number('Enter a whole number'), v.integer('Enter a whole number'))),
  stake: v.string(),
});

export function AskForm({ ui, characterId, close }) {
  const { state } = ui;
  const ruleset = state.settings?.systemConfig;
  const players = [...state.characters.values()].filter((c) => !isUnowned(c));
  // Where each character names their own checks, no check fits a whole party.
  const canAskParty = players.length > 1 && !pairedSlotField(ruleset);
  const [who, setWho] = useState(characterId ?? (canAskParty ? PARTY : players[0]?.id));
  const formRef = useRef(null);
  const asked = who === PARTY ? players : players.filter((c) => c.id === who);

  const save = async ({ check, target, stake }) => {
    const label = findCheck(state, asked[0], check).label;
    const risk = stake?.trim().replace(/\.$/, '');
    const action = buildVttAction(ACTION_TYPES.REQUEST, { character_ids: asked.map((c) => c.id), check, target, stake: risk || null });
    const body = `${asked.map((c) => c.name).join(', ')}, roll ${label}${target === null ? '' : `, target ${target}`}.${risk ? ` At stake: ${risk}.` : ''}`;
    return ui.chat._send(body, { [VTT_ACTION_FIELD]: action });
  };
  const { onSubmit, busy } = useFormSubmit({ formRef, fields: FIELDS, schema: SCHEMA, save, onClose: close, action: 'ask for the roll' });

  if (asked.length === 0) return h('p', null, 'No character has a player yet. Assign one on its sheet first.');
  return h('form', { ref: formRef, onSubmit, novalidate: true }, [
    h(Field, { key: 'who', id: 'ask-who', label: 'Who rolls' }, (attrs) => h('select', { ...attrs, value: who, onChange: (e) => setWho(e.target.value) }, [
      canAskParty && h('option', { key: PARTY, value: PARTY }, 'The party'),
      ...players.map((c) => h('option', { key: c.id, value: c.id }, c.name)),
    ])),
    h(Field, { key: 'check', id: 'ask-check', label: 'Check' }, (attrs) => h('select', attrs, CHECK_GROUPS.map(({ source, label }) => {
      const checks = checksOf(state, asked[0], source);
      return checks.length > 0 && h('optgroup', { key: source, label }, checks.map((c) => h('option', { key: c.key, value: `${source}:${c.key}` }, c.label)));
    }))),
    takesTarget(ruleset) && h(Field, { key: 'target', id: 'ask-target', label: 'Target number', help: 'Leave it empty to judge the roll yourself.' }, (attrs) => h('input', { ...attrs, type: 'number', step: 1 })),
    h(Field, { key: 'stake', id: 'ask-stake', label: 'What is at stake', help: 'Players read this before they roll.' }, (attrs) => h('input', { ...attrs, type: 'text', maxLength: 200, autocomplete: 'off' })),
    h(FormFooter, { key: 'foot', submitLabel: 'Ask', onCancel: close, busy }),
  ]);
}

export function openAskForRoll(ui, characterId) {
  openModal((close) => h(Modal, { id: 'ask-roll-modal', title: 'Ask for a roll', maxWidth: MODAL_WIDTHS.SMALL, onClose: close }, h(AskForm, { ui, characterId, close })));
}
