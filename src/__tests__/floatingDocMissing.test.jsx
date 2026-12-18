/**
 * A floating doc whose backing handout/page disappears must close
 * itself once it has resolved at least once (deletion mid-session);
 * a doc that has never resolved keeps the "Document missing"
 * placeholder, and that placeholder must be dismissable (close
 * button and Escape) like the normal panel.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { FloatingDocs, openDoc, closeAllDocs } from '../ui/FloatingDoc.jsx';
import { openDocsSignal } from '../state/ui-signals.js';
import { handoutsSignal, pagesSignal } from '../state/signals.js';

function makeUi(handouts = new Map()) {
  return /** @type {any} */ ({
    state: { handouts, pages: new Map() },
    closeDoc: vi.fn((key) => {
      openDocsSignal.value = openDocsSignal.value.filter((d) => d.key !== key);
    }),
    bringDocToFront: vi.fn(),
  });
}

// act runs the effects a render queued. A fixed wait lost the race on a
// slow CI runner, where the effect that marks a doc resolved had not run
// before the doc was deleted.
function renderDocs(ui, host) {
  act(() => { render(h(FloatingDocs, { ui }), host); });
}

describe('FloatingDocs missing-document behavior', () => {
  beforeEach(() => {
    closeAllDocs();
    handoutsSignal.value = new Map();
    pagesSignal.value = new Map();
    document.body.innerHTML = '';
  });

  it('auto-closes a doc that resolved once and was then deleted', () => {
    const handouts = new Map([['h1', { id: 'h1', title: 'An invitation', visible_to_players: true, body: 'x' }]]);
    const ui = makeUi(handouts);
    const host = document.createElement('div');
    document.body.appendChild(host);

    openDoc('handout', 'h1');
    renderDocs(ui, host);
    expect(host.textContent).toContain('An invitation');

    handouts.delete('h1');
    handoutsSignal.value = new Map();
    renderDocs(ui, host);

    expect(openDocsSignal.value).toHaveLength(0);
    expect(host.textContent).not.toContain('Document missing');
  });

  it('does not auto-close while a sync refresh has the collections emptied', () => {
    const handouts = new Map([['h1', { id: 'h1', title: 'An invitation', visible_to_players: true, body: 'x' }]]);
    const ui = makeUi(handouts);
    const host = document.createElement('div');
    document.body.appendChild(host);

    openDoc('handout', 'h1');
    renderDocs(ui, host);

    ui.state.refreshing = true;
    handouts.delete('h1');
    handoutsSignal.value = new Map();
    renderDocs(ui, host);
    expect(openDocsSignal.value).toHaveLength(1);

    handouts.set('h1', { id: 'h1', title: 'An invitation', visible_to_players: true, body: 'x' });
    ui.state.refreshing = false;
    handoutsSignal.value = new Map(handouts);
    renderDocs(ui, host);
    expect(openDocsSignal.value).toHaveLength(1);
    expect(host.textContent).toContain('An invitation');
  });

  it('keeps the placeholder for a never-resolved doc, dismissable via its close button', () => {
    const ui = makeUi();
    const host = document.createElement('div');
    document.body.appendChild(host);

    openDoc('handout', 'h-unknown');
    renderDocs(ui, host);

    expect(host.textContent).toContain('Document missing');
    host.querySelector('.floating-doc__close').click();
    expect(ui.closeDoc).toHaveBeenCalledWith('handout:h-unknown');
  });

  it('the placeholder closes on Escape like the normal panel', () => {
    const ui = makeUi();
    const host = document.createElement('div');
    document.body.appendChild(host);

    openDoc('handout', 'h-unknown');
    renderDocs(ui, host);

    const panel = host.querySelector('.floating-doc');
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(ui.closeDoc).toHaveBeenCalledWith('handout:h-unknown');
  });
});
