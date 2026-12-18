import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { StateManager } from '../state/StateManager.js';
import { getGameSystemPresets } from '../state/rulesets.js';
import { buildStarterScene } from '../state/starter-scene.js';
import { STARTER_SCENE } from '../content/starter-scene.js';
import { validateToken, validateCharacter } from '../utils/schemas/actors.js';
import { validateMap, validateFog } from '../utils/schemas/world.js';
import { validatePin, validateHandout } from '../utils/schemas/content.js';
import { ENTITY_TYPES } from '../utils/constants.js';
import { rollNotation } from '../engine/roll.js';
import { createMockWidgetManager } from '../../tests/mocks/widgetManager.mock.js';

vi.mock('../widget/SubscriptionManager.js', () => ({
  SubscriptionManager: class {
    subscribe() {} unsubscribeAll() {} destroy() {}
  },
}));

const manifest = JSON.parse(readFileSync('public/backgrounds/sources.json', 'utf8'));
const DASHES = new RegExp('[\u2013\u2014]');

function makeSM() {
  const subs = {
    subscribe: (_n, source, fn) => ({ unsubscribe: source.subscribe?.(fn) ?? (() => {}) }),
    unsubscribe() {},
    destroy() {},
  };
  return new StateManager(createMockWidgetManager({ isWidgetStub: true }), subs);
}

describe('buildStarterScene', () => {
  const scene = buildStarterScene('map-x', 1700000000000);

  it('paints the map with a tile that ships in the bundled pack', () => {
    expect(manifest.tiles.map((t) => t.id)).toContain(scene.map.background.tile);
    expect(scene.map.image_url).toBeNull();
    expect(validateMap(scene.map)).toBe(true);
  });

  it('keeps no absolute path in the map, so the site base applies at render', () => {
    expect(JSON.stringify(scene.map)).not.toContain('/');
  });

  it('hides part of the map and reveals the rest', () => {
    const cells = scene.map.width_cells * scene.map.height_cells;
    expect(validateFog(scene.fog)).toBe(true);
    expect(scene.fog.revealed.length).toBeGreaterThan(0);
    expect(scene.fog.revealed.length).toBeLessThan(cells);
    for (const cell of scene.fog.revealed) {
      const [col, row] = cell.split(',').map(Number);
      expect(col).toBeLessThan(scene.map.width_cells);
      expect(row).toBeLessThan(scene.map.height_cells);
    }
  });

  it('makes two NPCs that carry only a name, hit points and notes', () => {
    expect(scene.npcs).toHaveLength(2);
    for (const [id, npc] of scene.npcs) {
      expect(validateCharacter(npc)).toBe(true);
      expect(npc.id).toBe(id);
      expect(npc.type).toBe(ENTITY_TYPES.NPC);
      expect(Object.keys(npc).sort()).toEqual(
        ['hp_current', 'hp_max', 'id', 'is_hidden', 'name', 'notes', 'type'],
      );
      expect(npc.hp_current).toBe(npc.hp_max);
    }
  });

  it('places one token per NPC on the map, inside the grid', () => {
    expect(scene.tokens).toHaveLength(2);
    const npcIds = scene.npcs.map(([id]) => id);
    for (const [id, token] of scene.tokens) {
      expect(validateToken(token)).toBe(true);
      expect(token.id).toBe(id);
      expect(token.map_id).toBe('map-x');
      expect(npcIds).toContain(token.sheet_id);
      expect(token.col).toBeLessThan(scene.map.width_cells);
      expect(token.row).toBeLessThan(scene.map.height_cells);
    }
  });

  it('adds one handout with read-aloud text, held back from players', () => {
    const [, handout] = scene.handout;
    expect(validateHandout(handout)).toBe(true);
    expect(handout.content.length).toBeGreaterThan(40);
    expect(handout.visible_to_players).toBe(false);
    expect(handout.created_at).toBe(1700000000000);
  });

  it('adds one pin the players do not see', () => {
    const [id, pin] = scene.pin;
    expect(validatePin(pin)).toBe(true);
    expect(pin.id).toBe(id);
    expect(pin.map_id).toBe('map-x');
    expect(pin.gm_only).toBe(true);
  });

  it('gives every record its own id', () => {
    const ids = [...scene.npcs, ...scene.tokens, scene.handout, scene.pin].map(([id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps the text plain: no dashes, no trademarked setting names', () => {
    const text = JSON.stringify(STARTER_SCENE);
    expect(text).not.toMatch(DASHES);
    expect(text).not.toMatch(/forgotten realms|waterdeep|greyhawk|golarion|eberron|cthulhu|dungeons/i);
  });
});

const TRADEMARKS = /forgotten realms|waterdeep|greyhawk|golarion|eberron|cthulhu|dungeons/i;

function sheetSections(ruleset) {
  return (ruleset.npc_sheet ?? ruleset.character_sheet).sections;
}

describe('buildStarterScene with ruleset sample foes', () => {
  for (const [slug, ruleset] of Object.entries(getGameSystemPresets())) {
    describe(slug, () => {
      const scene = buildStarterScene('map-x', 1700000000000, ruleset);
      const npcs = scene.npcs.map(([, npc]) => npc);

      it('places a lookout and a leader from the ruleset', () => {
        expect(npcs.map((n) => n.name)).toEqual(ruleset.starter_npcs.map((e) => e.name));
        expect(npcs[0].name).toMatch(/lookout/i);
        expect(npcs[1].name).toMatch(/leader/i);
      });

      it('builds NPC records the ruleset accepts', () => {
        for (const [id, npc] of scene.npcs) {
          expect(validateCharacter(npc, ruleset)).toBe(true);
          expect(npc.id).toBe(id);
          expect(npc.type).toBe(ENTITY_TYPES.NPC);
          expect(npc.notes.length).toBeGreaterThan(0);
        }
      });

      it('puts two tokens in separate cells inside the grid', () => {
        expect(scene.tokens).toHaveLength(2);
        const cells = new Set();
        for (const [, token] of scene.tokens) {
          expect(validateToken(token)).toBe(true);
          expect(token.col).toBeLessThan(scene.map.width_cells);
          expect(token.row).toBeLessThan(scene.map.height_cells);
          cells.add(`${token.col},${token.row}`);
        }
        expect(cells.size).toBe(2);
      });

      it('keeps token hit points and armor class in step with the sheet', () => {
        scene.tokens.forEach(([, token], i) => {
          expect(token.hp_max).toBe(npcs[i].hp_max);
          expect(token.hp_current).toBe(npcs[i].hp_current);
          expect(token.ac).toBe(npcs[i].ac);
        });
      });

      it('sets every attribute the ruleset declares', () => {
        const declared = ruleset.attributes.map((a) => a.key).sort();
        for (const npc of npcs) expect(Object.keys(npc.attributes).sort()).toEqual(declared);
      });

      it('fills every track and pool the sheet shows', () => {
        for (const npc of npcs) {
          for (const section of sheetSections(ruleset)) {
            if (section.kind === 'resource_track') {
              expect(npc[section.current_field], `${section.id} current`).toBeTypeOf('number');
              expect(npc[section.current_field]).toBeLessThanOrEqual(npc[section.max_field]);
            }
            if (section.kind === 'resource_pool') expect(npc[section.field]).toBeTypeOf('number');
            if (section.kind === 'wounds') expect(npc[section.field]).toBeTypeOf('number');
            for (const track of section.kind === 'box_track' ? section.tracks : []) {
              expect(npc[section.field][track.name]).toHaveLength(track.capacities.length);
            }
          }
        }
      });

      it('gives each foe an attack the play-actions panel lists', () => {
        for (const npc of npcs) {
          const attacks = (npc.actions ?? []).filter((a) => a.attack_bonus !== undefined || a.damage);
          expect(attacks.length).toBeGreaterThan(0);
          for (const a of attacks.filter((x) => x.damage)) expect(() => rollNotation(a.damage)).not.toThrow();
        }
      });

      it('keeps the text plain: no dashes, no trademarked setting names', () => {
        const text = JSON.stringify(ruleset.starter_npcs);
        expect(text).not.toMatch(DASHES);
        expect(text).not.toMatch(TRADEMARKS);
      });
    });
  }

  it('falls back to the generic NPCs for a ruleset without starter_npcs', () => {
    const scene = buildStarterScene('map-x', 1, { attributes: [] });
    expect(scene.npcs.map(([, n]) => n.name)).toEqual(STARTER_SCENE.npcs.map((n) => n.name));
  });

  it('leaves out hit points when a sample foe declares none', () => {
    const ruleset = { starter_npcs: [{ name: 'Lookout', fields: { ac: 11 } }] };
    const scene = buildStarterScene('map-x', 1, ruleset);
    expect(scene.npcs).toHaveLength(1);
    expect('hp_max' in scene.npcs[0][1]).toBe(false);
    expect('hp_max' in scene.tokens[0][1]).toBe(false);
    expect(scene.tokens[0][1].ac).toBe(11);
  });
});

describe('initBlankCampaign with the sample scene', () => {
  it('seeds nothing extra by default', () => {
    const sm = makeSM();
    sm.initBlankCampaign('Test', 'dnd5e');
    expect([sm.npcs.size, sm.tokens.size, sm.handouts.size, sm.pins.size]).toEqual([0, 0, 0, 0]);
    expect([...sm.maps.values()][0].name).toBe('Empty Map');
  });

  it('seeds the room when asked', () => {
    const sm = makeSM();
    sm.initBlankCampaign('Test', 'dnd5e', { starterScene: true });
    expect(sm.maps.size).toBe(1);
    expect(sm.activeMapId).toBe([...sm.maps.keys()][0]);
    expect([sm.npcs.size, sm.tokens.size, sm.handouts.size, sm.pins.size]).toEqual([2, 2, 1, 1]);
    const fog = sm.fog;
    expect(fog.revealed.length).toBeGreaterThan(0);
    for (const token of sm.tokens.values()) expect(token.map_id).toBe(sm.activeMapId);
    for (const pin of sm.pins.values()) expect(pin.map_id).toBe(sm.activeMapId);
  });

  it('replaces an earlier campaign instead of stacking on it', () => {
    const sm = makeSM();
    sm.initBlankCampaign('First', 'dnd5e', { starterScene: true });
    sm.initBlankCampaign('Second', 'dnd5e', { starterScene: true });
    expect([sm.maps.size, sm.npcs.size, sm.tokens.size]).toEqual([1, 2, 2]);
  });

  for (const slug of Object.keys(getGameSystemPresets())) {
    it(`works the same under ${slug}`, () => {
      const sm = makeSM();
      sm.initBlankCampaign('Test', slug, { starterScene: true });
      expect(sm.settings.system).toBe(slug);
      expect([sm.npcs.size, sm.tokens.size, sm.handouts.size, sm.pins.size]).toEqual([2, 2, 1, 1]);
    });

    it(`seeds the ${slug} sample foes`, () => {
      const sm = makeSM();
      sm.initBlankCampaign('Test', slug, { starterScene: true });
      const names = [...sm.npcs.values()].map((n) => n.name).sort();
      const expected = getGameSystemPresets()[slug].starter_npcs.map((e) => e.name).sort();
      expect(names).toEqual(expected);
    });
  }

  it('seeds the generic NPCs for a system with no bundled ruleset', () => {
    const sm = makeSM();
    sm.initBlankCampaign('Test', 'homebrew', { starterScene: true });
    expect([...sm.npcs.values()].map((n) => n.name).sort())
      .toEqual(STARTER_SCENE.npcs.map((n) => n.name).sort());
  });
});
