/**
 * TokenFormModal - Preact token-edit modal on the shared form kit.
 * Created and destroyed imperatively via `showTokenFormModal(ui, tokenId)`.
 */

import { h } from 'preact';
import { useRef, useState } from 'preact/hooks';
import * as v from 'valibot';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { Field } from './form-kit/Field.jsx';
import { Section } from './form-kit/Section.jsx';
import { FormFooter } from './form-kit/FormFooter.jsx';
import { useFormSubmit } from './form-kit/useFormSubmit.js';
import { DISPOSITIONS, ENTITY_TYPES, ASSET_KINDS } from '../utils/constants.js';
import { TOKEN_COLORS, TOKEN_SWATCHES } from '../utils/ui-constants.js';
import { SheetField, placeChosenSheet } from './token-form/SheetField.jsx';
import { PortraitUploader } from './token-form/PortraitUploader.jsx';
import { VariantListEditor, initialVariants } from './token-form/VariantListEditor.jsx';
import { TrackerListEditor, initialTrackers } from './token-form/TrackerListEditor.jsx';
import { AuraListEditor, initialAuras } from './token-form/AuraListEditor.jsx';
import {
  TOKEN_FIELDS, tokenFormSchema, positionBounds, buildTokenData, initialFacingDeg,
} from './token-form/token-form-data.js';
import { heightOf } from '../utils/token-height.js';
import { rowKey } from '../utils/row-key.js';
import { rulesetTracksHP, rulesetHasFormField } from './entity-form/system-fields.js';
import { getCombatSettings } from '../utils/combat-settings.js';
import { getActiveMap } from '../state/reader.js';
import { sightRules } from '../state/rulesets.js';
import { uploadImage } from './maps/upload-map-image.js';

const input = (type, extra) => (attrs) => h('input', { type, ...attrs, ...extra });
const select = (props, options) => (attrs) =>
  h('select', { ...attrs, class: 'form-select', ...props },
    options.map(([value, label]) => h('option', { value }, label)));

function useListRows(initial, blank) {
  const [rows, setRows] = useState(initial);
  return {
    rows,
    add: () => setRows([...rows, { _key: rowKey(), ...blank }]),
    remove: (i) => setRows(rows.filter((_, j) => j !== i)),
    update: (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r))),
  };
}

function TokenForm({ ui, token, onClose }) {
  const isEdit = !!token;
  const systemConfig = ui.state.settings?.systemConfig;
  const show = { hp: rulesetTracksHP(systemConfig), ac: rulesetHasFormField(systemConfig, 'ac') };
  const { darkLabel } = sightRules(systemConfig);
  const bounds = positionBounds(getActiveMap(ui.state));
  const defaultSight = getCombatSettings().default_vision_radius;
  const [color, setColor] = useState(token?.color ?? TOKEN_SWATCHES[0]);
  const [portraitUrl, setPortraitUrl] = useState(token?.image_url ?? '');
  const [uploading, setUploading] = useState(false);
  const auras = useListRows(initialAuras(token), { radius: 2, color: TOKEN_COLORS.AURA_DEFAULT });
  const trackers = useListRows(initialTrackers(token), { label: '', value: 0, max: '' });
  const variants = useListRows(initialVariants(token), { label: '', image_url: '' });
  const [sheet, setSheet] = useState('');
  // The side goes with the type until the GM picks one.
  const [type, setType] = useState(token?.type ?? ENTITY_TYPES.NPC);
  const [side, setSide] = useState(isEdit ? token.disposition || DISPOSITIONS.NEUTRAL : null);
  const formRef = useRef(null);

  // "Use" stages the variant's image as the portrait until Save.
  const applyVariant = (i) => {
    const chosen = variants.rows[i];
    if (chosen?.image_url) setPortraitUrl(chosen.image_url);
  };

  const onPortraitFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(ui, file, ASSET_KINDS.PORTRAIT);
      setPortraitUrl(url || '');
    } catch (err) {
      ui._toast?.('Portrait upload failed: ' + (err?.message || 'unknown'), 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const save = async (values) => {
    if (uploading) return false;
    if (sheet) return placeChosenSheet(ui, sheet);
    const typedUrl = formRef.current.querySelector('#token-image-url')?.value ?? '';
    const data = buildTokenData(values, {
      color, imageUrl: portraitUrl || typedUrl,
      auras: auras.rows, trackers: trackers.rows, variants: variants.rows,
    }, show);
    if (isEdit) await ui.updateToken(token.id, data);
    else await ui.createToken(data);
  };

  const { onSubmit, busy } = useFormSubmit({
    formRef, fields: sheet ? {} : TOKEN_FIELDS, schema: sheet ? v.object({}) : tokenFormSchema(bounds, darkLabel), save, onClose,
    action: isEdit ? 'save the token' : 'add the token',
  });

  const swatch = (c, i) => h('button', {
    key: c + i,
    type: 'button',
    class: `color-swatch${c === color ? ' selected' : ''}`,
    style: `background: ${c};`,
    'aria-label': `Select ${c} color`,
    'aria-pressed': String(c === color),
    onClick: () => setColor(c),
  });

  return h(Modal, {
    id: 'token-form-modal',
    title: isEdit ? 'Edit token' : 'Add token',
    maxWidth: '500px',
    autoFocusSelector: '#token-name',
    guardUnsaved: true,
    onClose,
  },
    h('form', { id: 'token-form', ref: formRef, onSubmit, noValidate: true }, [
      !isEdit && h(SheetField, { state: ui.state, value: sheet, onChange: setSheet }),
      !sheet && h(Section, { title: 'Basics' }, [
        h(Field, { id: 'token-name', label: 'Name', required: true },
          input('text', { placeholder: 'e.g., Goblin', defaultValue: token?.name ?? '' })),
        h('div', { class: 'form-row' }, [
          h(Field, { id: 'token-type', label: 'Type' }, select({ value: type, onChange: (e) => setType(e.currentTarget.value) }, [
            [ENTITY_TYPES.NPC, 'NPC'], [ENTITY_TYPES.PC, 'Player character'], ['object', 'Object'],
          ])),
          h(Field, { id: 'token-size', label: 'Size' }, select({ defaultValue: String(token?.size ?? 1) }, [
            ['1', 'Medium (1x1)'], ['2', 'Large (2x2)'], ['3', 'Huge (3x3)'],
          ])),
        ]),
        h(Field, {
          id: 'token-disposition', label: 'Disposition',
          help: 'Used for side-based initiative and to tell allies from enemies.',
        }, select({
          value: side ?? (type === ENTITY_TYPES.NPC ? DISPOSITIONS.HOSTILE : DISPOSITIONS.NEUTRAL), onChange: (e) => setSide(e.currentTarget.value),
        }, [
          [DISPOSITIONS.NEUTRAL, 'Neutral'], [DISPOSITIONS.FRIENDLY, 'Friendly (ally)'], [DISPOSITIONS.HOSTILE, 'Hostile (enemy)'],
        ])),
        h(Field, { id: 'token-height', label: 'Height above ground (ft)', help: 'A minus is below ground.' },
          input('number', { step: 1, defaultValue: String(heightOf(token)) })),
        h(PortraitUploader, { ui, portraitUrl, setPortraitUrl, uploading, onPortraitFile }),
      ]),
      !sheet && (show.hp || show.ac) && h(Section, { title: 'Stats' }, h('div', { class: 'form-row' }, [
        show.hp && h(Field, { id: 'token-hp-current', label: 'Current HP' },
          input('number', { min: 0, defaultValue: isEdit ? token.hp_current : 10 })),
        show.hp && h(Field, { id: 'token-hp-max', label: 'Max HP' },
          input('number', { min: 1, defaultValue: isEdit ? token.hp_max : 10 })),
        show.ac && h(Field, { id: 'token-ac', label: 'AC' },
          input('number', { min: 0, defaultValue: isEdit ? token.ac : 10 })),
      ])),
      !sheet && h(Section, { title: 'Advanced', advanced: true }, [
        h('div', { class: 'form-group' }, [
          h('span', { class: 'form-label', id: 'token-color-label' }, 'Color'),
          h('div', { class: 'color-picker-grid', id: 'color-picker', role: 'group', 'aria-labelledby': 'token-color-label' },
            TOKEN_SWATCHES.map((c, i) => swatch(c, i))),
        ]),
        h('div', { class: 'form-row' }, [
          h(Field, { id: 'token-col', label: 'Column' },
            input('number', { min: 0, max: bounds.maxCol, defaultValue: isEdit ? token.col : 3 })),
          h(Field, { id: 'token-row', label: 'Row' },
            input('number', { min: 0, max: bounds.maxRow, defaultValue: isEdit ? token.row : 3 })),
          h(Field, { id: 'token-facing', label: 'Facing (degrees)', help: 'Blank means no facing.' },
            input('number', { min: 0, max: 359, step: 1, defaultValue: initialFacingDeg(token) })),
        ]),
        h('div', { class: 'form-group' }, [
          h('label', { class: 'form-check-row' }, [
            h('input', { type: 'checkbox', id: 'token-turn-picture', defaultChecked: token?.turn_picture === true, 'aria-describedby': 'token-turn-picture-help' }),
            'Turn the picture the way it faces',
          ]),
          h('p', { id: 'token-turn-picture-help', class: 'form-hint' }, 'For a picture drawn from above. Its bottom edge goes first.'),
        ]),
        h('div', { class: 'form-row' }, [
          h(Field, { id: 'token-vision', label: 'Sight radius', help: 'How far it sees in light. Opens fog as it moves.' },
            input('number', { min: 0, defaultValue: String(isEdit ? (token.vision_radius ?? 0) : defaultSight) })),
          h(Field, { id: 'token-darkvision', label: `${darkLabel} radius`, help: 'How far it sees without light.' },
            input('number', { min: 0, defaultValue: String(token?.darkvision_radius ?? 0) })),
        ]),
        h(AuraListEditor, { auras: auras.rows, addAura: auras.add, removeAura: auras.remove, updateAura: auras.update }),
        h(TrackerListEditor, {
          trackers: trackers.rows, addTracker: trackers.add, removeTracker: trackers.remove, updateTracker: trackers.update,
        }),
        h(VariantListEditor, {
          variants: variants.rows, addVariant: variants.add, removeVariant: variants.remove,
          updateVariant: variants.update, applyVariant,
        }),
      ]),
      h(FormFooter, { submitLabel: isEdit ? 'Save token' : 'Add token', onCancel: onClose, busy: busy || uploading }),
    ]));
}

export function showTokenFormModal(ui, tokenId = null) {
  const token = tokenId ? ui.state.tokens.get(tokenId) : null;
  openModal((close) => h(TokenForm, { ui, token, onClose: close }));
}
