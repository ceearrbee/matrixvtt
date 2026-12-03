/** `chosen` is the two-way sibling of `confirmed`: both outcomes are named buttons. */
import { describe, it, expect, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { chosen } from '../ui/confirm-dialogs.jsx';

const flush = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const CHOICES = [
  { value: 'keep', label: 'Keep it' },
  { value: 'drop', label: 'Drop it', className: 'dbt--danger' },
];

function ask() {
  return chosen('What now?', { id: 'choice-test', title: 'Pick one', choices: CHOICES });
}

describe('chosen', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('renders one button per choice, in order, with the given labels', async () => {
    ask();
    await flush();
    const buttons = [...document.querySelectorAll('#choice-test [data-choice]')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Keep it', 'Drop it']);
    expect(buttons[1].className).toContain('dbt--danger');
  });

  it('resolves with the value of the clicked button and closes', async () => {
    const answer = ask();
    await flush();
    fireEvent.click(document.querySelector('#choice-test [data-choice="drop"]'));
    expect(await answer).toBe('drop');
    expect(document.querySelector('#choice-test')).toBeNull();
  });

  it('resolves null when the dialog is dismissed with the close button', async () => {
    const answer = ask();
    await flush();
    fireEvent.click(document.querySelector('#choice-test .modal-close'));
    expect(await answer).toBeNull();
  });
});
