/**
 * Every export and import the GM can run, in one collapsed section.
 * Whole-campaign backup and restore sit beside the text exports of
 * characters and NPCs.
 */
import { h } from 'preact';
import { Section } from '../form-kit/Section.jsx';
import { FilePickButton } from '../FilePickButton.jsx';

/** @param {{ ui: any, onBeforeImport?: () => void }} props */
export function BackupSection({ ui, onBeforeImport }) {
  const button = (label, onClick) => h('button', { type: 'button', class: 'dbt dbt--sm', onClick }, label);
  return h(Section, { title: 'Backup', advanced: true }, [
    h('div', { class: 'form-group' }, [
      h('div', { class: 'form-label' }, 'Whole campaign'),
      h('div', { class: 'settings-btn-row' }, [
        button('Back up campaign', () => ui.exportState()),
        h(FilePickButton, {
          label: 'Restore from backup', accept: '.json',
          onFile: (f) => { onBeforeImport?.(); ui.importCampaign(f); },
        }),
        h(FilePickButton, { label: 'Import pack', accept: '.json', onFile: (f) => ui.importPack(f) }),
      ]),
      h('p', { class: 'form-hint' },
        'A backup saves the whole campaign, or moves it to another room. Restoring replaces everything in this room. A pack only adds guides, clocks, maps and more, and keeps what is here.'),
    ]),
    h('div', { class: 'form-group' }, [
      h('div', { class: 'form-label' }, 'Characters and NPCs'),
      h('div', { class: 'settings-btn-row' }, [
        button('Export characters as text', () => ui.exportCharactersMarkdown()),
        button('Export NPCs as text', () => ui.exportNPCsMarkdown()),
        button('Import characters from text', () => ui.showImportMarkdownDialog()),
      ]),
      h('p', { class: 'form-hint' }, 'Plain text files you can read or edit outside the app.'),
    ]),
  ]);
}
