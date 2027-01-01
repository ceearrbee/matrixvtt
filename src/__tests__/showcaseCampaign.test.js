/**
 * The showcase campaign (tests/live/showcase) must hold every feature the
 * schemas know. A new collection or enum value fails here until it has one.
 */
import { describe, it, expect } from 'vitest';
import { buildShowcase } from '../../tests/live/showcase/index.js';
import keepLayout from '../../tests/live/showcase/keep-layout.json' with { type: 'json' };
import { buildSmallRooms } from '../../tests/live/showcase/small-rooms.js';
import { KEYED_COLLECTIONS } from '../state/stateManager-yjs-bridges.js';
import { getConditions, getGameSystemPresets } from '../state/rulesets.js';
import { isValidEntry } from '../utils/schemas.js';
import { STROKE_TYPES, TEMPLATE_SHAPES } from '../utils/schemas/content.js';
import {
  ASSET_KINDS, DISPOSITIONS, EVENT_TYPES, GUIDE_AREAS, GUIDE_PACE, PAGE_KINDS, PAGE_VISIBILITY,
} from '../utils/constants.js';
import { FOG_MODES } from '../utils/ui-constants.js';
import { GENERATORS } from '../map/generators/index.js';

const USERS = { gm: '@gm:localhost', player1: '@player1:localhost', player2: '@player2:localhost' };
const MEDIA = { map: 'mxc://localhost/map', layer: 'mxc://localhost/layer', portrait: 'mxc://localhost/portrait', handout: 'mxc://localhost/handout', keep: 'mxc://localhost/keep', tunnel: 'mxc://localhost/tunnel' };
const PRESETS = getGameSystemPresets();

const showcase = buildShowcase({ users: USERS, media: MEDIA });
const smallRooms = buildSmallRooms({ users: USERS });
const campaigns = [showcase, ...smallRooms];

// Collections with a validator, by the event type that names it.
const TYPES = {
  tokens: EVENT_TYPES.TOKEN, characters: EVENT_TYPES.CHARACTER, npcs: EVENT_TYPES.NPC,
  items: EVENT_TYPES.ITEM, spells: EVENT_TYPES.SPELL, handouts: EVENT_TYPES.HANDOUT,
  tables: EVENT_TYPES.TABLE, walls: EVENT_TYPES.WALL, lights: EVENT_TYPES.LIGHT,
  pins: EVENT_TYPES.PIN, clocks: EVENT_TYPES.CLOCK, paths: EVENT_TYPES.PATH,
  templates: EVENT_TYPES.TEMPLATE, maps: EVENT_TYPES.MAP, guides: EVENT_TYPES.GUIDE,
  guideProgress: EVENT_TYPES.GUIDE_PROGRESS, drawings: EVENT_TYPES.DRAWING,
};

const ids = (list) => new Set((list ?? []).map((e) => e.id));
const uses = (list, key) => new Set((list ?? []).map((e) => e[key]));
const holds = (values, wanted) => Object.values(wanted).filter((v) => !values.has(v));

describe.each(campaigns.map((c) => [c.settings.name, c]))('%s', (_name, campaign) => {
  const systemConfig = PRESETS[campaign.settings.system];
  const sheets = new Set([...ids(campaign.characters), ...ids(campaign.npcs)]);
  const maps = ids(campaign.maps);

  it('holds only entries that pass their validator', () => {
    const bad = [];
    for (const [field, type] of Object.entries(TYPES)) {
      for (const entry of campaign[field] ?? []) if (!isValidEntry(type, entry, systemConfig)) bad.push(`${field}: ${entry.id}`);
    }
    for (const [id, fog] of Object.entries(campaign.fog)) if (!isValidEntry(EVENT_TYPES.FOG, fog)) bad.push(`fog: ${id}`);
    if (!isValidEntry(EVENT_TYPES.INITIATIVE, campaign.initiative)) bad.push('initiative');
    if (!isValidEntry(EVENT_TYPES.SETTINGS, campaign.settings)) bad.push('settings');
    expect(bad).toEqual([]);
  });

  it('has no link to a missing entry', () => {
    const missing = [];
    const need = (set, id, what) => { if (id != null && !set.has(id)) missing.push(`${what} ${id}`); };
    const pins = ids(campaign.pins);
    const tokens = ids(campaign.tokens);
    for (const field of ['tokens', 'walls', 'lights', 'pins', 'paths', 'templates', 'drawings']) {
      for (const e of campaign[field] ?? []) need(maps, e.map_id, `${field} ${e.id} map`);
    }
    for (const id of Object.keys(campaign.fog)) need(maps, id, 'fog map');
    need(maps, campaign.settings.active_map_id, 'active map');
    for (const t of campaign.tokens) need(sheets, t.sheet_id, `token ${t.id} sheet`);
    for (const t of campaign.tokens) need(ids(campaign.items), t.item_id, `token ${t.id} item`);
    for (const p of campaign.pins ?? []) need(pins, p.target_pin_id, `pin ${p.id} target`);
    for (const p of campaign.paths ?? []) { need(pins, p.from_pin_id, `path ${p.id}`); need(pins, p.to_pin_id, `path ${p.id}`); }
    for (const e of campaign.initiative.order) { need(tokens, e.token_id, 'initiative token'); need(sheets, e.character_id, 'initiative sheet'); }
    for (const c of campaign.characters) {
      for (const id of c.inventory_ids ?? []) need(ids(campaign.items), id, `${c.id} item`);
      for (const id of c.spell_ids ?? []) need(ids(campaign.spells), id, `${c.id} spell`);
    }
    expect(missing).toEqual([]);
  });

  it('uses only conditions its ruleset has', () => {
    const known = new Set(getConditions(systemConfig).map((c) => c.key));
    const used = [...campaign.tokens, ...campaign.characters].flatMap((e) => e.conditions ?? []);
    expect(used.filter((key) => !known.has(key))).toEqual([]);
  });

  it('keeps ids unique and tokens on their map', () => {
    for (const field of KEYED_COLLECTIONS) expect(ids(campaign[field]).size, field).toBe((campaign[field] ?? []).length);
    const size = new Map(campaign.maps.map((m) => [m.id, m]));
    const off = campaign.tokens.filter((t) => t.col >= size.get(t.map_id).width_cells || t.row >= size.get(t.map_id).height_cells);
    expect(off).toEqual([]);
  });
});

describe('the full showcase room', () => {
  const { tokens, guides, pages, maps, npcs, handouts } = showcase;
  const beats = guides.flatMap((g) => g.beats);
  const effects = beats.flatMap((b) => b.checks).flatMap((c) => c.bands).flatMap((b) => b.effects);

  it('fills every collection', () => {
    expect(KEYED_COLLECTIONS.filter((field) => !(showcase[field]?.length > 0))).toEqual([]);
  });

  it('draws the keep from its own picture, with the tunnel for the GM only', () => {
    const keep = maps.find((m) => m.id === 'map-keep');
    expect(keep.layers).toEqual([
      expect.objectContaining({ image_url: MEDIA.keep, gm_only: false }),
      expect.objectContaining({ image_url: MEDIA.tunnel, gm_only: true }),
    ]);
    expect([keep.width_cells, keep.height_cells]).toEqual([keepLayout.width, keepLayout.height]);
  });

  it('keeps tokens off the pillars, and walls and lights inside the keep map', () => {
    const covers = (t, [col, row]) => col >= t.col && col < t.col + t.size && row >= t.row && row < t.row + t.size;
    const onKeep = (list) => list.filter((e) => e.map_id === 'map-keep');
    expect(onKeep(tokens).filter((t) => keepLayout.pillars.some((p) => covers(t, p)))).toEqual([]);
    const keep = maps.find((m) => m.id === 'map-keep');
    const inside = ({ x, y }) => x >= 0 && y >= 0 && x <= keep.width_cells * keep.cell_px && y <= keep.height_cells * keep.cell_px;
    expect(onKeep(showcase.walls).filter((w) => !inside(w.p1) || !inside(w.p2))).toEqual([]);
    expect(onKeep(showcase.lights).filter((l) => !inside(l))).toEqual([]);
    expect(onKeep(showcase.walls)).toHaveLength(keepLayout.walls.length + keepLayout.doors.length + keepLayout.pillars.length * 4);
  });

  it('uses every value of every list', () => {
    expect(holds(uses(tokens, 'disposition'), DISPOSITIONS)).toEqual([]);
    expect(holds(uses(pages, 'kind'), PAGE_KINDS)).toEqual([]);
    expect(holds(uses(pages, 'visibility'), PAGE_VISIBILITY)).toEqual([]);
    expect(holds(uses(showcase.assets, 'kind'), ASSET_KINDS)).toEqual([]);
    expect(holds(uses(guides, 'pace'), GUIDE_PACE)).toEqual([]);
    expect(holds(new Set(beats.flatMap((b) => b.unlocks)), GUIDE_AREAS)).toEqual([]);
    expect(holds(new Set(Object.values(showcase.fog).map((f) => f.mode)), FOG_MODES)).toEqual([]);
    expect(holds(uses(showcase.templates, 'shape'), TEMPLATE_SHAPES)).toEqual([]);
    // The app has no tool that draws a cone stroke, so nothing would paint it.
    expect(holds(uses(showcase.drawings, 'type'), STROKE_TYPES.filter((t) => t !== 'cone'))).toEqual([]);
    expect(Object.keys(GENERATORS).filter((g) => !maps.some((m) => m.background?.generator === g))).toEqual([]);
  });

  it('covers the token, map and actor options', () => {
    expect([...uses(tokens, 'size')].sort()).toEqual([1, 2, 3, 4]);
    const token = (what, test) => expect(tokens.some(test), what).toBe(true);
    token('hidden', (t) => t.visible === false);
    token('GM layer', (t) => t.layer === 'gm');
    token('player owned', (t) => t.owner_user_id === USERS.player1);
    token('timed condition', (t) => Object.keys(t.condition_durations ?? {}).length > 0);
    token('auras', (t) => t.auras?.length > 0);
    token('trackers', (t) => t.trackers?.length > 0);
    token('variants', (t) => t.variants?.length > 0);
    token('facing', (t) => t.facing > 0);
    token('darkvision', (t) => t.darkvision_radius > 0);
    token('uploaded portrait', (t) => t.image_url === MEDIA.portrait);
    token('down', (t) => t.hp_current === 0);
    token('bloodied', (t) => t.hp_current > 0 && t.hp_current < t.hp_max / 2);
    token('item', (t) => !!t.item_id);
    expect(maps.some((m) => m.background?.kind === 'tile')).toBe(true);
    expect(maps.some((m) => m.image_url === MEDIA.map && m.grid_offset_x > 0)).toBe(true);
    expect(maps.some((m) => m.layers?.some((l) => l.gm_only))).toBe(true);
    expect(npcs.some((n) => n.is_hidden)).toBe(true);
    const fields = ['actions', 'reactions', 'traits', 'legendary_actions', 'lair_actions'];
    expect(npcs.some((n) => fields.every((f) => n[f]?.length > 0))).toBe(true);
    expect([...uses(showcase.spells, 'level')].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('has a public and a GM-only pin, clock and path, and each kind of handout reader', () => {
    for (const field of ['pins', 'clocks', 'paths']) expect([...uses(showcase[field], 'gm_only')].sort(), field).toEqual([false, true]);
    expect(handouts.some((h) => h.visible_to_players)).toBe(true);
    expect(handouts.some((h) => h.given_to === USERS.player1)).toBe(true);
    expect(handouts.some((h) => h.given_to === USERS.player2)).toBe(true);
    expect(handouts.some((h) => !h.visible_to_players && !h.given_to)).toBe(true);
    expect(handouts.some((h) => h.image_url === MEDIA.handout)).toBe(true);
  });

  it('guides move a clock and a sheet number, and offer a choice that jumps', () => {
    const clocks = ids(showcase.clocks);
    expect(effects.some((e) => clocks.has(e.clock_id))).toBe(true);
    expect(effects.every((e) => e.clock_id === undefined || clocks.has(e.clock_id))).toBe(true);
    expect(effects.some((e) => e.field)).toBe(true);
    expect(beats.some((b) => b.choices.some((c) => c.goto_beat_id))).toBe(true);
  });
});

it('the small rooms cover every other ruleset and both hex grids', () => {
  expect([...smallRooms.map((c) => c.settings.system), 'dnd5e'].sort()).toEqual(Object.keys(PRESETS).sort());
  expect(holds(new Set(campaigns.map((c) => c.settings.grid_type)), ['square', 'hex_pointy', 'hex_flat'])).toEqual([]);
});
