/** After a blank or clamped entry, the sheet's HP box shows the number that is stored. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { ResourceTrack } from '../ui/character-sheet-sections/display.js';

afterEach(cleanup);

function mount(character, config = { id: 'hp', label: 'HP' }) {
  const ui = /** @type {any} */ ({
    state: { canEditEntity: () => true }, setHP: vi.fn(), adjustHP: vi.fn(), patchEntity: vi.fn(),
  });
  const { getByLabelText } = render(h(ResourceTrack, { ui, character, config }));
  const box = /** @type {HTMLInputElement} */ (getByLabelText(`Current ${config.label}`));
  const enter = (text) => { fireEvent.input(box, { target: { value: text } }); fireEvent.blur(box); };
  return { ui, box, enter };
}

const MARA = { id: 'c-1', type: 'pc', hp_current: 12, hp_max: 12 };

describe('hit point box', () => {
  it('shows the stored value again after a blank entry, and writes nothing', () => {
    const { ui, box, enter } = mount(MARA);
    enter('');
    expect(box.value).toBe('12');
    expect(ui.setHP).not.toHaveBeenCalled();
  });

  it('shows the maximum, and writes nothing, when an entry above it changes nothing stored', () => {
    const { ui, box, enter } = mount(MARA);
    enter('99');
    expect(box.value).toBe('12');
    expect(ui.setHP).not.toHaveBeenCalled();
  });

  it('writes the maximum for an entry above it when the character is hurt', () => {
    const { ui, box, enter } = mount({ ...MARA, hp_current: 5 });
    enter('99');
    expect(box.value).toBe('12');
    expect(ui.setHP).toHaveBeenCalledWith('c-1', '12', 'character');
  });

  it('shows zero for a negative entry on a character already at zero', () => {
    const { box, enter } = mount({ ...MARA, hp_current: 0 });
    enter('-4');
    expect(box.value).toBe('0');
  });

  it('keeps an ordinary entry as typed', () => {
    const { ui, box, enter } = mount(MARA);
    enter('7');
    expect(box.value).toBe('7');
    expect(ui.setHP).toHaveBeenCalledWith('c-1', '7', 'character');
  });

  it('does the same for another track, such as Body Points', () => {
    const config = { id: 'body_points', label: 'Body Points', current_field: 'body_points_current', max_field: 'body_points_max' };
    const { ui, box, enter } = mount({ id: 'c-1', type: 'pc', body_points_current: 20, body_points_max: 20 }, config);
    enter('');
    expect(box.value).toBe('20');
    enter('50');
    expect(box.value).toBe('20');
    expect(ui.patchEntity).not.toHaveBeenCalled();
    enter('7');
    expect(ui.patchEntity).toHaveBeenCalledWith('c-1', { body_points_current: 7 });
  });
});
