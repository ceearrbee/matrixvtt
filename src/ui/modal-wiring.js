
import { openSettingsModal as openSettingsFn } from './Settings.jsx';
import { showEntityForm as showEntityFormFn } from './EntityForm.jsx';
import {
  showTokenForm as showTokenFormFn,
  duplicateToken as duplicateTokenFn,
} from './tokens-panel.js';
import { showSpellForm as showSpellFormFn } from './spells-tab.js';
import {
  showItemForm as showItemFormFn,
  showEditItemForm as showEditItemFormFn,
} from './items-tab.js';
import {
  showHandoutForm as showHandoutFormFn,
} from './handouts-panel.js';
import { openDoc as openDocFn } from './FloatingDoc.jsx';
import {
  showFirstTimeSetup as showFirstTimeSetupFn,
} from './first-time-setup.js';
import {
  // Aliased for clarity at the call site: the underlying AttackModal.jsx
  // exports are named `openAttackResolveModal` (the outer attack dialog)
  // and `openAttackSelectModal` (target-picker when attacking).
  openAttackResolveModal as showAttackModal,
  openAttackSelectModal as showAttackFromTargetModal,
} from './AttackModal.jsx';
import {
  showCharacterPreview as showCharacterPreviewFn,
  showNPCPreview as showNPCPreviewFn,
  showItemPreview as showItemPreviewFn,
  showSpellPreview as showSpellPreviewFn,
  castSpell as castSpellFn,
  consumeItem as consumeItemFn,
} from './preview/preview-modals.js';
import { previewToken as previewTokenFn } from './preview/preview-token.js';
import { ENTITY_TYPES } from '../utils/constants.js';
import { VTTError, ErrorType, showErrorNotification } from '../utils/errorHandling.js';

const loadFailed = (err) => showErrorNotification(new VTTError(ErrorType.NETWORK, 'Could not open the dialog', err));

export function attachModalMethods(ui) {
  // Top-level modals
  ui.openSettings = () => openSettingsFn(ui);
  // MapsPanel is lazy-loaded to keep the canvas-only bundles lean.
  ui.openMapsPanel = (selectedMapId = null) =>
    import('./MapsPanel.jsx').then((m) => m.openMapsPanel(ui, selectedMapId));
  ui.askForRoll = (characterId) => import('./ask/AskForRoll.jsx').then((m) => m.openAskForRoll(ui, characterId), loadFailed);
  ui.showFeedback = () => import('./feedback.js').then((m) => m.showFeedbackModal(ui), loadFailed);
  ui.openRecap = () => import('./recap/RecapModals.jsx').then((m) => m.openRecap(ui), loadFailed);
  ui.writeRecap = () => import('./recap/RecapModals.jsx').then((m) => m.openRecapForm(ui), loadFailed);
  ui.showBringTokens = (col, row) => import('./BringTokensModal.jsx').then((m) => m.showBringTokensModal({ ui, col, row }), loadFailed);

  // Character / NPC forms - two wrappers that force the entity type
  // keep callers from confusing PC/NPC paths.
  ui.showEntityForm = (type = ENTITY_TYPES.PC, id = null) => showEntityFormFn(ui, type, id);
  ui.showEditCharacterForm = (id) => showEntityFormFn(ui, ENTITY_TYPES.PC, id);
  ui.showAddNPCForm = () => showEntityFormFn(ui, ENTITY_TYPES.NPC);

  // Token / item / spell editors
  ui.showTokenForm = (id = null) => showTokenFormFn(ui, id);
  ui.showCharacterWizard = () => import('./character-wizard.js').then((m) => m.showCharacterWizard(ui), loadFailed);
  ui.showSpellForm = (id = null) => showSpellFormFn(ui, id);
  ui.showItemForm = (id = null) => showItemFormFn(ui, id);
  ui.showEditItemForm = (id) => showEditItemFormFn(ui, id);
  ui.duplicateToken = (id) => duplicateTokenFn(ui, id);

  // Handout / table
  ui.showHandoutForm = (id = null) => showHandoutFormFn(ui, id);
  ui.showHandoutModal = (id) => openDocFn('handout', id);
  ui.showTableForm = (id = null) => import('./tables/TableFormModal.jsx').then((m) => m.showTableForm(ui, id), loadFailed);

  // First-time / welcome
  ui.showFirstTimeSetup = (opts) => showFirstTimeSetupFn(ui, opts);

  // Attack flow - underscore-prefixed because they're internal to the
  // combat pipeline, not user-facing UI surface.
  ui._showAttackModal = (tid, data, targetId = null) => showAttackModal(ui, tid, data, targetId);
  ui._showAttackFromTargetModal = (tid) => showAttackFromTargetModal(ui, tid);

  // Read-only-but-interactive previews for entity / item cards.
  // Driven by `<x>_preview.sections` in the active ruleset, with
  // fallback to the existing sheet / item_card sections.
  ui.showCharacterPreview = (id) => showCharacterPreviewFn(ui, id);
  ui.showNPCPreview = (id) => showNPCPreviewFn(ui, id);
  ui.showItemPreview = (id) => showItemPreviewFn(ui, id);
  ui.showSpellPreview = (id, casterId = null) => showSpellPreviewFn(ui, id, casterId);
  ui.previewToken = (tokenId) => previewTokenFn(ui, tokenId);

  ui.castSpell = (id, casterId = null, options = {}) => castSpellFn(ui, id, casterId, options);
  ui.consumeItem = (id) => consumeItemFn(ui, id);
}
