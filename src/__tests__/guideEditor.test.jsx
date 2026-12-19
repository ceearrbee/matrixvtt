/** GuideEditor: the form for name, pace and beats, and the whole-guide JSON view with its checks. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { GuideEditor } from '../ui/guides/GuideEditor.jsx';
import { blankGuide } from '../ui/guides/guide-draft.js';

afterEach(cleanup);

const beat = (id, over = {}) => ({ id, title: id, text: '', unlocks: [], checks: [], choices: [], ...over });
const existing = (over = {}) => ({
  id: 'guide-7', name: 'Cellar', pace: 'self', disclosure: true,
  beats: [beat('a', { text: 'Dark.', unlocks: ['dice'] }), beat('b')], ...over,
});

function mount(guide) {
  const ui = { state: { addGuide: vi.fn().mockResolvedValue(undefined) } };
  const onClose = vi.fn();
  const view = render(h(GuideEditor, { ui, guide, onClose }));
  const $ = (sel) => view.container.querySelector(sel);
  const type = (sel, value) => fireEvent.input($(sel), { target: { value } });
  return { ui, onClose, $, type, view, save: () => $('#guide-submit') };
}
const beats = (view) => [...view.container.querySelectorAll('[data-beat]')];
const press = (view, label) => fireEvent.click(view.container.querySelector(`[aria-label="${label}"]`));

describe('<GuideEditor> form', () => {
  it('keeps Save off until the guide has a name and every beat a title', () => {
    const { $, type, save } = mount(blankGuide('guide-1'));
    expect(save().disabled).toBe(true);
    type('#guide-name-input', 'Intro');
    expect(save().disabled).toBe(true);
    type('#guide-beat-0-title', 'Wake up');
    expect(save().disabled).toBe(false);
    expect($('#guide-problem').textContent).toBe('');
  });

  it('saves name, pace, disclosure and an unlock', async () => {
    const { ui, onClose, $, type, view } = mount(blankGuide('guide-1'));
    type('#guide-name-input', 'Intro');
    fireEvent.change($('#guide-pace-input'), { target: { value: 'self' } });
    fireEvent.click($('#guide-disclosure-input'));
    type('#guide-beat-0-title', 'Wake up');
    type('#guide-beat-0-text', 'You wake.');
    type('#guide-beat-0-gm-text', 'Roll for noise.');
    fireEvent.click(beats(view)[0].querySelector('input[data-area="dice"]'));
    await act(() => fireEvent.submit($('form')));
    expect(ui.state.addGuide).toHaveBeenCalledWith({
      id: 'guide-1', name: 'Intro', pace: 'self', disclosure: true,
      beats: [{
        id: 'beat-1', title: 'Wake up', text: 'You wake.', gm_text: 'Roll for noise.',
        unlocks: ['dice'], checks: [], choices: [],
      }],
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('adds, moves and removes beats', () => {
    const { type, view } = mount(blankGuide('guide-1'));
    type('#guide-beat-0-title', 'One');
    fireEvent.click(view.getByText('Add beat'));
    type('#guide-beat-1-title', 'Two');
    expect(beats(view).map((b) => b.getAttribute('data-beat'))).toEqual(['beat-1', 'beat-2']);
    press(view, 'Move beat 2 up');
    expect(beats(view).map((b) => b.getAttribute('data-beat'))).toEqual(['beat-2', 'beat-1']);
    press(view, 'Remove beat 1');
    expect(beats(view).map((b) => b.getAttribute('data-beat'))).toEqual(['beat-1']);
    expect(view.container.querySelector('[aria-label="Remove beat 1"]').disabled).toBe(true);
  });

  it('opens an existing guide filled in, and saves it under the same id with its checks kept', async () => {
    const checks = [{ label: 'Spot', target: 10, modifiers: [], bands: [] }];
    const guide = existing({ beats: [beat('a', { checks }), beat('b')] });
    const { ui, $, type } = mount(guide);
    expect($('#guide-name-input').value).toBe('Cellar');
    expect($('#guide-pace-input').value).toBe('self');
    expect($('#guide-disclosure-input').checked).toBe(true);
    type('#guide-name-input', 'Cellar 2');
    await act(() => fireEvent.submit($('form')));
    const saved = ui.state.addGuide.mock.calls[0][0];
    expect(saved).toMatchObject({ id: 'guide-7', name: 'Cellar 2' });
    expect(saved.beats[0].checks).toEqual(checks);
  });

  it('explains a choice that points at a beat which was removed, and refuses to save', () => {
    const choices = [{ label: 'Go', feedback: '', goto_beat_id: 'b' }];
    const { view, save } = mount(existing({ beats: [beat('a', { choices }), beat('b')] }));
    press(view, 'Remove beat 2');
    expect(save().disabled).toBe(true);
    expect(view.container.querySelector('#guide-problem').textContent).toMatch(/goto_beat_id/);
  });
});

describe('<GuideEditor> JSON view', () => {
  const openJson = (guide) => {
    const m = mount(guide);
    fireEvent.click(m.view.getByText('Edit as JSON'));
    return m;
  };

  it('shows the whole guide as JSON', () => {
    const guide = existing();
    const { $ } = openJson(guide);
    expect(JSON.parse($('#guide-json-input').value)).toEqual(guide);
  });

  it('shows a JSON error next to the textarea, ties it with aria-describedby and disables Save', () => {
    const { $, type, save, view } = openJson(existing());
    type('#guide-json-input', '{ nope');
    const area = $('#guide-json-input');
    expect(area.getAttribute('aria-invalid')).toBe('true');
    expect(area.getAttribute('aria-describedby')).toBe('guide-problem');
    expect($('#guide-problem').textContent).toMatch(/not valid JSON/);
    expect(save().disabled).toBe(true);
    expect(view.getByText('Back to form').disabled).toBe(true);
  });

  it('shows what the schema refuses, such as a check with a field and a target', () => {
    const checks = [{ label: 'x', field: 'str', target: 3, modifiers: [], bands: [] }];
    const { $, type, save } = openJson(existing());
    type('#guide-json-input', JSON.stringify(existing({ beats: [beat('a', { checks })] })));
    expect($('#guide-problem').textContent).toMatch(/field or a target/);
    expect(save().disabled).toBe(true);
  });

  it('saves a check added in JSON, under the guide id being edited', async () => {
    const checks = [{ label: 'Spot', target: 10, modifiers: [], bands: [{ min_margin: 0, text: 'Seen', effects: [] }] }];
    const { ui, $, type, save } = openJson(existing());
    type('#guide-json-input', JSON.stringify(existing({ id: 'other', beats: [beat('a', { checks })] })));
    expect(save().disabled).toBe(false);
    await act(() => fireEvent.submit($('form')));
    expect(ui.state.addGuide.mock.calls[0][0]).toMatchObject({ id: 'guide-7', beats: [{ id: 'a', checks }] });
  });

  it('carries JSON edits back into the form', () => {
    const { $, type, view } = openJson(existing());
    type('#guide-json-input', JSON.stringify(existing({ name: 'Renamed' })));
    fireEvent.click(view.getByText('Back to form'));
    expect($('#guide-name-input').value).toBe('Renamed');
  });
});
