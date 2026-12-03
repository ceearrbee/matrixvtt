/**
 * Yjs doc diagnostics for Settings > About: encoded size, client-id
 * count, and total operation clock. Doc compaction is measurement-
 * gated; this readout is the instrument, not the compaction.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import * as Y from 'yjs';
import { yjsDocDiagnostics, formatBytes } from '../state/yjs-diagnostics.js';
import { openSettingsModal as openSettingsModalReal } from '../ui/Settings.jsx';

const openSettingsModal = /** @type {any} */ (openSettingsModalReal);

describe('yjsDocDiagnostics', () => {
  it('reports encoded size, client count, and total operations', () => {
    const doc = new Y.Doc();
    doc.getMap('tokens').set('a', 1);
    doc.getMap('tokens').set('b', { x: 2 });
    const d = yjsDocDiagnostics(doc);
    expect(d.encodedBytes).toBeGreaterThan(0);
    expect(d.clients).toBe(1);
    expect(d.totalClock).toBeGreaterThanOrEqual(2);
  });

  it('sums clocks across client ids', () => {
    const a = new Y.Doc();
    a.getMap('m').set('k', 1);
    const b = new Y.Doc();
    b.getMap('m').set('other', 2);
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    const d = yjsDocDiagnostics(b);
    expect(d.clients).toBe(2);
  });

  it('returns null without a doc', () => {
    expect(yjsDocDiagnostics(null)).toBeNull();
    expect(yjsDocDiagnostics(undefined)).toBeNull();
  });
});

describe('formatBytes', () => {
  it('scales through B, KB, MB', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('About panel wiring', () => {
  afterEach(() => {
    document.querySelectorAll('.modal-overlay').forEach((n) => n.remove());
  });

  function openAbout(doc) {
    const ui = /** @type {any} */ ({
      state: { isGM: () => false, settings: { name: 'Room', gm_user_ids: [] }, roomMembers: [], yjs: doc ? { doc } : null },
      widgetManager: { roomId: '!r:hs', getApi: () => null },
      chat: {},
    });
    openSettingsModal(ui, { saveSettings: vi.fn() }, { initialSection: 'about' });
    return document.querySelector('[data-yjs-diagnostics]');
  }

  it('renders the live document readout', () => {
    const doc = new Y.Doc();
    doc.getMap('tokens').set('a', 1);
    const d = yjsDocDiagnostics(doc);
    const readout = openAbout(doc);
    expect(readout?.textContent).toBe(
      `${formatBytes(d.encodedBytes)} encoded · ${d.totalClock} operations · ${d.clients} client ids`,
    );
  });

  it('says not connected without a document', () => {
    expect(openAbout(null)?.textContent).toBe('Not connected');
  });
});
