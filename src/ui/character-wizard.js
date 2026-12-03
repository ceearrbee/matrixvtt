/**
 * Open the step-by-step character creation wizard.
 */
import { h } from 'preact';
import { openModal } from './modal-host.js';
import { CharacterWizard } from './character-wizard/CharacterWizard.jsx';

export function showCharacterWizard(ui) {
  return openModal((close) => h(CharacterWizard, { ui, onClose: close }));
}
