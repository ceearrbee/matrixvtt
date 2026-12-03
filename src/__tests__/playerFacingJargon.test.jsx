// Player-facing surfaces describe problems in game terms: no power levels,
// room ids, JSON paths or raw user ids.
import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { showWaitingForGM } from '../ui/WelcomeModals.jsx';
import { SheetMissingSectionsWarning } from '../ui/sheet-missing-sections.jsx';
import { gmDisplayNames } from '../ui/Settings.jsx';
import { showSyncDeadBanner } from '../ui/sync/sync-banner.js';

afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('player-facing copy avoids Matrix jargon', () => {
  it('waiting-for-GM keeps diagnostics behind a closed disclosure and avoids power-level/room-id jargon', () => {
    showWaitingForGM({ widgetManager: {} }, true, { userId: '@ana:hs', roomId: '!abc:hs', level: 0 });
    const details = document.querySelector('details');
    expect(details.open).toBe(false);
    expect(details.textContent).toMatch(/player permission/i);
    expect(document.body.textContent).not.toMatch(/power level|!abc:hs/i);
  });

  it('missing sheet sections read as a game-system problem, not a JSON path', () => {
    const { container } = render(h(SheetMissingSectionsWarning, { entityKind: 'npc' }));
    expect(container.textContent).not.toMatch(/sections|`/);
  });

  it('GM list shows display names', () => {
    const members = [{ userId: '@gm:hs', displayname: 'Dana' }];
    expect(gmDisplayNames(['@gm:hs', '@other:hs'], members)).toEqual(['Dana', '@other:hs']);
  });

  it('sync banner talks about the connection, not the sync loop', () => {
    const div = document.createElement('div');
    showSyncDeadBanner(div, () => {});
    expect(div.textContent).not.toMatch(/Matrix|sync loop/i);
  });
});
