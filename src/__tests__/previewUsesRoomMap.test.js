/** While the GM previews another map, combat and campaign export use the map the players see. */
import { describe, it, expect } from 'vitest';
import { tokensOnActiveMap } from '../ui/combat/initiative-entry.js';
import { exportCampaign } from '../state/campaign-sync.js';

describe('preview and the players map', () => {
  it('pulls combat tokens from the room map', () => {
    const ui = { state: {
      activeMapId: 'preview', roomMapId: 'room',
      tokens: new Map([['a', { map_id: 'room' }], ['b', { map_id: 'preview' }]]),
    } };
    expect(tokensOnActiveMap(ui).map(([id]) => id)).toEqual(['a']);
  });

  it('exports the room map as the active map', () => {
    const state = { activeMapId: 'preview', roomMapId: 'room', initiative: {}, drawings: [], settings: {}, maps: new Map(), tokens: new Map(), characters: new Map(), npcs: new Map(), items: new Map(), spells: new Map(), handouts: new Map(), tables: new Map(), pins: new Map() };
    expect(exportCampaign(state).activeMapId).toBe('room');
  });
});
