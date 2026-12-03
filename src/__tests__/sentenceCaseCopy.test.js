// Buttons, headings and labels use sentence case.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const TITLE_CASE = {
  'src/ui/toolbar/FogTools.jsx': ["'Reveal All'", "'Hide All'"],
  'src/ui/settings/SettingsActions.jsx': ["'Save Settings'"],
  'src/standalone/DiscoveryScreen.jsx': ["'Pending Invites'", "'Clear All'", "'My Epic Campaign'"],
  'src/standalone/AuthScreen.jsx': ["'Access Token'", "'Sign In'"],
  'src/ui/MapsList.jsx': ["'+ New Map'"],
  'src/ui/MapsPanel.jsx': ["'Map Management'"],
  'src/ui/InitiativeEntry.jsx': ["' End'"],
};

describe('sentence case copy', () => {
  it.each(Object.entries(TITLE_CASE))('%s', (file, banned) => {
    const src = readFileSync(file, 'utf8');
    for (const s of banned) expect(src).not.toContain(s);
  });
});
