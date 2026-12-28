/** The pressed control leaves the page: the focus goes to something near, not to the page. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { keepFocusOnPage } from '../ui/focus-rescue.js';

const later = () => new Promise((r) => setTimeout(r, 80));
const get = (id) => document.getElementById(id);
let stop;

beforeEach(() => {
  document.body.innerHTML = `
    <div data-shell="table">
      <button id="name">Campaign</button>
      <ul id="list"><li id="row1"><button id="one">Remove one</button></li><li><button id="two">Remove two</button></li></ul>
      <button id="far">Far away</button>
    </div>`;
  stop = keepFocusOnPage();
});
afterEach(() => { stop(); document.body.innerHTML = ''; });

describe('keepFocusOnPage', () => {
  it('goes to the nearest control in the same list', async () => {
    get('one').focus();
    get('row1').remove();
    await later();
    expect(document.activeElement).toBe(get('two'));
  });

  it('goes back to what had the focus before a dialog that is gone', async () => {
    get('far').focus();
    const dialog = document.createElement('div');
    dialog.innerHTML = '<button id="ok">OK</button>';
    document.body.appendChild(dialog);
    get('ok').focus();
    dialog.remove();
    await later();
    expect(document.activeElement).toBe(get('far'));
  });

  it('goes to the first control of the table when nothing else is left', async () => {
    get('far').focus();
    get('far').remove();
    await later();
    expect(document.activeElement).toBe(get('name'));
  });

  it('leaves a focus that somebody else has moved', async () => {
    get('one').focus();
    get('row1').remove();
    get('far').focus();
    await later();
    expect(document.activeElement).toBe(get('far'));
  });

  it('does nothing after a press on the empty page', async () => {
    get('one').focus();
    get('one').blur();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    get('row1').remove();
    await later();
    expect(document.activeElement).toBe(document.body);
  });
});
