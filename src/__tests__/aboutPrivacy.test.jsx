import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openSettingsModal as openSettingsModalReal } from '../ui/Settings.jsx';

const openSettingsModal = /** @type {any} */ (openSettingsModalReal);
const read = (rel) => readFileSync(resolve(import.meta.dirname, '../..', rel), 'utf8');

function makeUi() {
  return /** @type {any} */ ({
    state: {
      isGM: () => false,
      settings: { name: 'Room', gm_user_ids: [] },
      roomMembers: [],
    },
    widgetManager: { roomId: '!r:hs', getApi: () => null },
    chat: {},
  });
}

function aboutPrivacyBlock() {
  openSettingsModal(makeUi(), { saveSettings: vi.fn() }, { initialSection: 'about' });
  return document.querySelector('#settings-panel-about [data-privacy]');
}

afterEach(() => {
  document.querySelectorAll('.modal-overlay').forEach((n) => n.remove());
});

describe('About: what MatrixVTT stores and where', () => {
  it('has a labelled block in the About section', () => {
    const block = aboutPrivacyBlock();
    expect(block).toBeTruthy();
    expect(block?.textContent).toContain('What MatrixVTT stores and where');
  });

  it('names the Matrix server, this browser, no analytics and hidden content', () => {
    const text = aboutPrivacyBlock()?.textContent?.toLowerCase() ?? '';
    expect(text).toContain('matrix server');
    expect(text).toContain('this browser');
    expect(text).toContain('no analytics');
    expect(text).toMatch(/hidden.*not secret/);
  });

  it('links the full privacy page in the docs', () => {
    const link = aboutPrivacyBlock()?.querySelector('a[href$="docs/guide/privacy"]');
    expect(link).toBeTruthy();
  });
});

describe('the privacy claims hold in the code', () => {
  it('the markdown editor keeps its usage statistics beacon switched off', () => {
    expect(read('src/ui/markdown-editor.js')).toMatch(/usageStatistics:\s*false/);
  });

  it('the guide has a privacy page and the docs sidebar lists it', () => {
    expect(read('docs/guide/privacy.md')).toContain('What MatrixVTT stores and where');
    expect(read('docs/.vitepress/config.mjs')).toContain("link: '/guide/privacy'");
  });
});
