import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { LibraryBrowser } from '../ui/library/LibraryBrowser.jsx';
import { createRulesetTemplatesSource } from '../library/sources.js';
import dnd5e from '../content/rulesets/dnd5e.json' with { type: 'json' };
import fate from '../content/rulesets/fate.json' with { type: 'json' };

function mount(system, systemConfig) {
  const settings = { system, systemConfig };
  const source = createRulesetTemplatesSource(settings);
  const ui = { state: { settings }, widgetManager: { homeserver: 'https://hs' } };
  return render(h(LibraryBrowser, { ui, sources: [source], initialKind: 'npc' }));
}

afterEach(() => { cleanup(); });

describe('NPC templates in unified Library come from the active ruleset', () => {
  it('lists the presets the active ruleset declares', async () => {
    const { container } = mount('dnd5e', dnd5e);
    await waitFor(() => expect(container.querySelectorAll('[data-library-row]').length).toBe(dnd5e.npc.templates.length));
    const names = [...container.querySelectorAll('[data-library-row] .library-browser__row-name')].map((n) => n.textContent);
    expect(names).toContain('Goblin');
  });

  it('hides 5e monsters by default under another ruleset and marks them when viewing all rulesets', async () => {
    const { container } = mount('fate', fate);
    await waitFor(() => expect(container.querySelector('[data-library-empty]')).not.toBeNull());
    expect(container.querySelectorAll('[data-library-row]')).toHaveLength(0);

    const sysSelect = container.querySelector('#library-system');
    sysSelect.value = '';
    fireEvent.change(sysSelect);

    await waitFor(() => expect(container.querySelectorAll('[data-library-row]').length).toBe(dnd5e.npc.templates.length));
    expect(container.querySelector('[data-library-system-badge="dnd5e"]').className).toContain('other');
  });
});
