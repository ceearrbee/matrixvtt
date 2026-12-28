// Opening a floating doc moves focus into it; closing it returns focus to where it came from.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { FloatingDocs, openDoc, closeDoc, closeAllDocs } from '../ui/FloatingDoc.jsx';
import { handoutsSignal, pagesSignal } from '../state/signals.js';

function makeUi() {
  return /** @type {any} */ ({
    state: { handouts: new Map([['h1', { id: 'h1', title: 'Letter', body: 'x' }]]), pages: new Map() },
    closeDoc: vi.fn(closeDoc),
    bringDocToFront: vi.fn(),
  });
}

let host;
let opener;
beforeEach(() => {
  closeAllDocs();
  handoutsSignal.value = new Map();
  pagesSignal.value = new Map();
  document.body.innerHTML = '<button id="opener">Open</button><div id="host"></div>';
  host = document.getElementById('host');
  opener = document.getElementById('opener');
  opener.focus();
});

function renderDocs(ui) {
  act(() => { render(h(FloatingDocs, { ui }), host); });
}

describe('floating doc focus', () => {
  it('moves focus into the doc when it opens and back when it closes', () => {
    const ui = makeUi();
    openDoc('handout', 'h1');
    renderDocs(ui);
    const panel = host.querySelector('.floating-doc');
    expect(document.activeElement).toBe(panel);

    act(() => { closeDoc('handout:h1'); });
    expect(document.activeElement).toBe(opener);
  });

  it('leaves focus alone on close when the user had already moved elsewhere', () => {
    const ui = makeUi();
    openDoc('handout', 'h1');
    renderDocs(ui);
    const other = document.createElement('button');
    document.body.appendChild(other);
    other.focus();

    act(() => { closeDoc('handout:h1'); });
    expect(document.activeElement).toBe(other);
  });

  it('comes back into view when the window shrinks', () => {
    openDoc('handout', 'h1');
    renderDocs(makeUi());
    const panel = host.querySelector('.floating-doc');
    Object.defineProperties(panel, { offsetWidth: { value: 320 }, offsetHeight: { value: 200 } });
    const was = window.innerWidth;
    window.innerWidth = 340;
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(panel.style.left).toBe('20px');
    window.innerWidth = was;
  });

  it('does not make the doc host a live region', () => {
    openDoc('handout', 'h1');
    renderDocs(makeUi());
    expect(host.querySelector('[aria-live]')).toBeNull();
  });
});
