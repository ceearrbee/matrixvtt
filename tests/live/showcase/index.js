/**
 * The showcase campaign: one D&D 5e room that uses every feature, in the
 * campaign export format. src/__tests__/showcaseCampaign.test.js fails when
 * the app gains a collection or option this room does not use.
 */
import { buildMaps, walls, lights, pins, paths, templates, buildDrawings, fog } from './maps.js';
import { buildCharacters, npcs, items, spells } from './cast.js';
import { buildTokens, initiative } from './tokens.js';
import { buildHandouts, buildPages, tables, clocks } from './story.js';
import { guides, guideProgress } from './guides.js';

export const SHOWCASE_NAME = 'Showcase: 5e SRD (The Sunken Keep)';

/** Wrap collections in the export format, stamped with a fixed date. */
export function campaignFile(name, system, gm, active_map_id, collections, settings = {}) {
  return {
    vtt_export_type: 'campaign',
    version: 1,
    exported_at: 0,
    settings: { name, system, gm_user_ids: [gm], grid_px: 40, grid_type: 'square', active_map_id, ...settings },
    activeMapId: active_map_id,
    drawings: [],
    ...collections,
  };
}

const buildAssets = (users, media) => [
  { mxc: media.map, name: 'village.webp', kind: 'map' },
  { id: 'ast-keep', mxc: media.keep, name: 'keep.webp', kind: 'map', width: 2200, height: 1700 },
  { id: 'ast-tunnel', mxc: media.tunnel, name: 'keep-tunnel.webp', kind: 'other', width: 1100, height: 850 },
  { mxc: media.layer, name: 'tunnels.webp', kind: 'other' },
  { mxc: media.portrait, name: 'aria.webp', kind: 'portrait' },
  { mxc: media.handout, name: 'notice.webp', kind: 'handout' },
].map((asset) => ({ id: `ast-${asset.kind}`, width: 512, height: 512, uploaded_by: users.gm, ts: 0, ...asset }));

/**
 * @param {{ users: { gm: string, player1: string, player2: string }, media: { map: string, layer: string, keep: string, tunnel: string, portrait: string, handout: string } }} room
 *   `media` holds the mxc URIs of images already uploaded to the homeserver.
 */
export function buildShowcase({ users, media }) {
  return campaignFile(SHOWCASE_NAME, 'dnd5e', users.gm, 'map-keep', {
    maps: buildMaps(media), walls, lights, pins, paths, templates, drawings: buildDrawings(users), fog,
    characters: buildCharacters(users), npcs, items, spells,
    tokens: buildTokens(users, media), initiative,
    handouts: buildHandouts(users, media), pages: buildPages(users), tables, clocks,
    guides, guideProgress, assets: buildAssets(users, media),
  }, { players_can_draw: true, share_sight: true, combat_follows_map: true });
}
