import { describe, it, expect, afterEach } from 'vitest';
import { render, h } from 'preact';
import { NPCActions } from '../ui/entity-form/NPCFields.jsx';
import { LayerFieldset } from '../ui/map-form/LayerFieldset.jsx';

function accessibleName(el) {
  if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
  if (el.id) {
    const label = el.ownerDocument.querySelector(`label[for="${el.id}"]`);
    if (label) return label.textContent.trim();
  }
  return el.closest('label')?.textContent.trim() ?? '';
}

function unnamedFields(vnode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  render(vnode, host);
  return [...host.querySelectorAll('input, textarea, select')]
    .filter((el) => !accessibleName(el))
    .map((el) => el.className || el.type);
}

afterEach(() => { document.body.innerHTML = ''; });

describe('form fields carry an accessible name, not just a placeholder', () => {
  it('NPC action rows', () => {
    expect(unnamedFields(h(NPCActions, { entity: { actions: [{ name: 'Bite' }] }, isPC: false, isEdit: true }))).toEqual([]);
  });

  it('map layer rows', () => {
    expect(unnamedFields(h(LayerFieldset, { layer: { name: 'Roof' }, index: 0, onRemove: () => {} }))).toEqual([]);
  });
});
