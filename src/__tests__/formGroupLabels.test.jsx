// Groups of choices are fieldsets named by a legend, and every field's visible label points at it.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, screen } from '@testing-library/preact';
import { openSettingsModal as openSettingsModalReal } from '../ui/Settings.jsx';
import { TurnNotifySettings } from '../ui/notify/TurnNotifySettings.jsx';
import { showImportMarkdownDialog } from '../ui/markdown-io.js';
import { showEntityForm } from '../ui/EntityForm.jsx';

const openSettingsModal = /** @type {any} */ (openSettingsModalReal);

afterEach(() => {
  cleanup();
  document.querySelectorAll('.modal-overlay').forEach((n) => n.remove());
});

function legendOf(control) {
  return control.closest('fieldset')?.querySelector(':scope > legend')?.textContent;
}

function makeUi() {
  return /** @type {any} */ ({
    state: {
      isGM: () => false,
      settings: { name: 'Room', gm_user_ids: [], systemConfig: {} },
      roomMembers: [],
      characters: new Map(), npcs: new Map(),
      canEditEntity: () => true,
    },
    widgetManager: { roomId: '!r:hs', userId: '@me:hs', getApi: () => null },
    chat: {},
  });
}

describe('group labels', () => {
  it('settings groups the layout choices and chat announcements under legends', () => {
    openSettingsModal(makeUi(), { saveSettings: vi.fn() });
    expect(legendOf(document.getElementById('announce-damage'))).toMatch(/chat announcements/i);
    expect(legendOf(document.querySelector('.settings-choice'))).toMatch(/layout/i);
  });

  it('turn notifications are grouped under a legend', () => {
    render(h(TurnNotifySettings, { ui: makeUi() }));
    expect(legendOf(screen.getByLabelText(/chime/i))).toMatch(/your turn/i);
  });

  it('the entity form groups its type choice under a legend', () => {
    showEntityForm(makeUi());
    const radio = document.querySelector('input[name="entity-type"]');
    expect(legendOf(radio)).toMatch(/entity type/i);
  });

  it('the pasted text box is named by its label', () => {
    showImportMarkdownDialog(makeUi());
    expect(screen.getByLabelText(/paste the text/i).id).toBe('md-text-input');
  });
});
