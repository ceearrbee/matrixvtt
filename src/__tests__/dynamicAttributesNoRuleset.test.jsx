import { describe, it, expect } from 'vitest';
import { render, h } from 'preact';
import { DynamicAttributes } from '../ui/DynamicAttributes.jsx';

describe('DynamicAttributes without a ruleset', () => {
  it('renders no D&D ability scores before a ruleset is loaded', () => {
    const host = document.createElement('div');
    render(h(DynamicAttributes, { ui: { state: { settings: {} } }, attributes: {} }), host);
    expect(host.textContent).not.toMatch(/STR|DEX|CHA/);
  });
});
