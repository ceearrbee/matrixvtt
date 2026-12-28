/**
 * LibraryPreview renders a read-only detail view per kind: item/spell via
 * the shared card renderers, maps as a thumbnail + facts, rulesets as a
 * fact grid, and everything else as a generic fact grid.
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { LibraryPreview } from '../ui/library/LibraryPreview.jsx';
import { homeserverSignal } from '../state/ui-signals.js';

function makeUi() {
  return { widgetManager: { homeserver: 'https://hs' }, state: { settings: { systemConfig: {} } } };
}

// The homeserver behind an mxc thumbnail comes from the session signal
// now, not a prop threaded down through every component.
beforeEach(() => { homeserverSignal.value = 'https://hs'; });
afterEach(() => { cleanup(); homeserverSignal.value = null; });

describe('LibraryPreview', () => {
  it('shows the name, kind badge, and generic facts for an NPC', () => {
    const entry = { id: 'lib-1', kind: 'npc', name: 'Goblin', data: { hp: 7, notes: 'sneaky' }, updated_at: 0 };
    const { container } = render(h(LibraryPreview, { ui: makeUi(), entry, sourceLabel: 'My library' }));
    const root = container.querySelector('[data-library-preview="lib-1"]');
    expect(root.textContent).toContain('Goblin');
    expect(root.textContent).toContain('NPC');
    expect(root.textContent).toContain('hp');
    expect(root.querySelector('.library-preview__notes').textContent).toBe('sneaky');
  });

  it('renders a map thumbnail resolved from an mxc uri plus dimensions', () => {
    const entry = { id: 'lib-9', kind: 'map', name: 'Cave', data: { image_url: 'mxc://s/abc', width_cells: 30, height_cells: 20 } };
    const { container } = render(h(LibraryPreview, { ui: makeUi(), entry }));
    const img = container.querySelector('.library-preview__thumb');
    expect(img.getAttribute('src')).toBe('https://hs/_matrix/media/v3/download/s/abc');
    expect(container.textContent).toContain('30 × 20 cells');
  });

  it('summarises a ruleset with meta facts', () => {
    const entry = { id: 'lib-r', kind: 'ruleset', name: 'FATE', data: { system: 'fate', version: '1.0', attributes: [{ key: 'a' }] } };
    const { container } = render(h(LibraryPreview, { ui: makeUi(), entry }));
    expect(container.textContent).toContain('fate');
    expect(container.textContent).toContain('Attributes');
  });

  it('labels a guide and counts its beats', () => {
    const data = { id: 'g', name: 'Cellar', pace: 'gm', beats: [{ checks: [] }, { checks: [{}] }] };
    const { container } = render(h(LibraryPreview, { ui: makeUi(), entry: { id: 'lib-g', kind: 'guide', name: 'Cellar', data } }));
    expect(container.querySelector('.library-preview__badge').textContent).toBe('Adventure');
    expect(container.textContent).toMatch(/Beats2/);
    expect(container.textContent).toMatch(/Checks1/);
  });

  it('labels a clock and shows its size', () => {
    const data = { id: 'c', name: 'Doom', segments: 6, filled: 2, gm_only: false };
    const { container } = render(h(LibraryPreview, { ui: makeUi(), entry: { id: 'lib-c', kind: 'clock', name: 'Doom', data } }));
    expect(container.querySelector('.library-preview__badge').textContent).toBe('Clock');
    expect(container.textContent).toMatch(/segments6/);
  });
});
