/**
 * GuidesPanel (GM tools): list the guides in the room, Start, Stop and Reset,
 * write, edit and delete them, and keep one in the library.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, h } from 'preact';
import { act } from 'preact/test-utils';
import { guidesSignal, guideProgressSignal } from '../state/signals.js';

vi.mock('../ui/guides/guide-actions.js', () => ({ startGuide: vi.fn(), stopGuide: vi.fn() }));
vi.mock('../ui/guides/GuideEditor.jsx', () => ({ showGuideEditor: vi.fn() }));
vi.mock('../ui/confirm-dialogs.jsx', () => ({ confirm: vi.fn((message, onConfirm) => onConfirm()) }));
vi.mock('../ui/library/save-to-library.js', () => ({ libraryAvailable: () => true, saveToLibrary: vi.fn() }));

const { startGuide, stopGuide } = await import('../ui/guides/guide-actions.js');
const { showGuideEditor } = await import('../ui/guides/GuideEditor.jsx');
const { confirm } = await import('../ui/confirm-dialogs.jsx');
const { saveToLibrary } = await import('../ui/library/save-to-library.js');
const { GuidesPanel } = await import('../ui/gm/panels/GuidesPanel.jsx');

const guide = (id, over = {}) => ({
  id, name: `Guide ${id}`, pace: 'gm', disclosure: false,
  beats: [{ id: 'b1', title: 'One', text: '', unlocks: [], checks: [], choices: [] }], ...over,
});

describe('<GuidesPanel>', () => {
  let host;
  let ui;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    ui = { state: { resetGuideProgress: vi.fn().mockResolvedValue(undefined), removeGuide: vi.fn().mockResolvedValue(undefined) } };
    vi.clearAllMocks();
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    guidesSignal.value = new Map();
    guideProgressSignal.value = new Map();
  });

  const mount = async () => { await act(() => render(h(GuidesPanel, { ui }), host)); };
  const click = async (label) => { await act(() => host.querySelector(`[aria-label="${label}"]`).click()); };

  it('shows an empty state', async () => {
    await mount();
    expect(host.textContent).toMatch(/no adventures yet/i);
  });

  it('lists each guide with its pace and whether it is running', async () => {
    guidesSignal.value = new Map([['a', guide('a')], ['b', guide('b', { pace: 'self' })], ['c', guide('c')]]);
    guideProgressSignal.value = new Map([['a', { beat_id: 'b1', done: [], active: true }], ['c', { beat_id: 'b1', done: [], active: false }]]);
    await mount();
    const rows = [...host.querySelectorAll('li')].map((li) => li.textContent);
    expect(rows[0]).toContain('Guide a');
    expect(rows[0]).toContain('GM-paced');
    expect(rows[0]).toContain('Running');
    expect(rows[1]).toContain('Self-paced');
    expect(rows[1]).toContain('Not started');
    expect(rows[2]).toContain('Stopped');
  });

  it('leaves out a guide that fails validation', async () => {
    guidesSignal.value = new Map([['a', guide('a', { beats: [] })]]);
    await mount();
    expect(host.querySelector('li')).toBeNull();
  });

  it('offers Stop for a running guide and Start for the others', async () => {
    guidesSignal.value = new Map([['a', guide('a')], ['b', guide('b')]]);
    guideProgressSignal.value = new Map([['a', { beat_id: 'b1', done: [], active: true }]]);
    await mount();
    expect(host.querySelector('[aria-label="Start Guide a"]')).toBeNull();
    await click('Stop Guide a');
    expect(stopGuide).toHaveBeenCalledWith(ui, expect.objectContaining({ id: 'a' }));
    await click('Start Guide b');
    expect(startGuide).toHaveBeenCalledWith(ui, expect.objectContaining({ id: 'b' }));
  });

  it('resets the progress of a guide that has any', async () => {
    guidesSignal.value = new Map([['a', guide('a')], ['b', guide('b')]]);
    guideProgressSignal.value = new Map([['a', { beat_id: 'b1', done: [], active: false }]]);
    await mount();
    expect(host.querySelector('[aria-label="Reset Guide b"]')).toBeNull();
    await click('Reset Guide a');
    expect(ui.state.resetGuideProgress).toHaveBeenCalledWith('a');
  });

  it('opens the editor empty for New adventure', async () => {
    await mount();
    await act(() => [...host.querySelectorAll('button')].find((b) => b.textContent === 'New adventure').click());
    expect(showGuideEditor).toHaveBeenCalledWith(ui);
  });

  it('opens the editor on the guide for Edit', async () => {
    guidesSignal.value = new Map([['a', guide('a')]]);
    await mount();
    await click('Edit Guide a');
    expect(showGuideEditor).toHaveBeenCalledWith(ui, expect.objectContaining({ id: 'a' }));
  });

  it('asks before Delete removes the guide', async () => {
    guidesSignal.value = new Map([['a', guide('a')]]);
    await mount();
    await click('Delete Guide a');
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Guide a'), expect.any(Function), expect.any(Object));
    expect(ui.state.removeGuide).toHaveBeenCalledWith('a');
  });

  it('saves a guide to the library', async () => {
    guidesSignal.value = new Map([['a', guide('a')]]);
    await mount();
    await click('Save Guide a to your library');
    expect(saveToLibrary).toHaveBeenCalledWith(ui, 'guide', expect.objectContaining({ id: 'a' }), null);
  });
});
