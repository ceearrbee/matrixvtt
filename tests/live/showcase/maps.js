/** Showcase maps and everything pinned to one: walls, lights, pins, paths, templates, drawings and fog. */
import keep from './keep-layout.json' with { type: 'json' };

const CELL = 40;
const px = (col, row) => ({ x: col * CELL, y: row * CELL });

const map = (id, name, width_cells, height_cells, rest) => ({
  id, name, width_cells, height_cells, cell_px: CELL, image_url: null, ...rest,
});

export const buildMaps = (media) => [
  map('map-woods', 'Whispering Woods', 18, 12, { background: { kind: 'tile', tile: 'grass', scale: 1 }, env_tint: 'daylight' }),
  map('map-keep', 'Keep Entrance', keep.width, keep.height, {
    layers: [
      { id: 'layer-keep', name: 'The keep', image_url: media.keep, opacity: 1, visible: true, gm_only: false },
      { id: 'layer-tunnel', name: 'Way under the stone', image_url: media.tunnel, opacity: 1, visible: true, gm_only: true },
    ],
    env_tint: 'daylight',
  }),
  map('map-crypt', 'Sunken Crypt', 32, 24, {
    background: { kind: 'generated', generator: 'dungeon', seed: 'sunken-crypt', palette: 'crypt', style: 'textured', params: null },
  }),
  map('map-cave', 'Dragon Cave', 30, 22, {
    background: { kind: 'generated', generator: 'cave', seed: 'red-lair', palette: 'cavern', style: 'lines', params: { fill: 45, smoothing: 4, water: 12 } },
    env_tint: 'cave',
  }),
  map('map-village', 'Riverside Village', 16, 12, {
    image_url: media.map, grid_offset_x: 12, grid_offset_y: 8,
    layers: [
      { id: 'layer-ground', name: 'Ground', image_url: media.map, opacity: 1, visible: true, gm_only: false },
      { id: 'layer-tunnels', name: 'Smuggler tunnels', image_url: media.layer, opacity: 0.6, visible: true, gm_only: true },
    ],
  }),
];

const wall = (id, map_id, from, to, rest = {}) => ({
  id, map_id, p1: px(...from), p2: px(...to), blocks_sight: true, blocks_movement: true, ...rest,
});
const door = (id, map_id, from, to, is_open) => wall(id, map_id, from, to, {
  is_portal: true, players_see: id !== 'door-crypt', is_open, blocks_sight: !is_open, blocks_movement: !is_open,
});

// Sight stops inside a pillar, so players still see the pillar itself.
const pillar = ([col, row], i) => {
  const [left, right, top, bottom] = [col + 0.3, col + 0.7, row + 0.3, row + 0.7];
  const corners = [[left, top], [right, top], [right, bottom], [left, bottom]];
  return corners.map((from, k) => wall(`wall-pillar-${i + 1}-${k + 1}`, 'map-keep', from, corners[(k + 1) % 4]));
};

export const walls = [
  ...keep.walls.map((w) => wall(w.id, 'map-keep', w.from, w.to)),
  ...keep.doors.map((d) => door(d.id, 'map-keep', d.from, d.to, d.open)),
  ...keep.pillars.flatMap(pillar),
  wall('wall-fence', 'map-woods', [12, 0], [12, 4], { blocks_sight: false }),
  wall('wall-mist', 'map-woods', [12, 8], [12, 12], { blocks_movement: false }),
];

const light = (id, map_id, at, cells, color, intensity) => ({ id, map_id, ...px(...at), radius_px: cells * CELL, color, intensity });

export const lights = [
  ...keep.lights.map((l) => light(l.id, 'map-keep', l.at, l.cells, l.color, l.intensity)),
  light('light-lava', 'map-cave', [15, 11], 5, '#ff5533', 0.8),
];

const pin = (id, map_id, col, row, label, rest = {}) => ({ id, map_id, col, row, label, color: '#e6c84a', gm_only: false, ...rest });

export const pins = [
  pin('pin-camp', 'map-woods', 2, 9, 'Camp'),
  pin('pin-ford', 'map-woods', 7, 7, 'River ford'),
  pin('pin-shrine', 'map-woods', 9, 2, 'Old shrine'),
  pin('pin-ambush', 'map-woods', 14, 5, 'Ambush spot', { gm_only: true, color: '#cc4444' }),
  pin('pin-woods-keep', 'map-woods', 16, 8, 'To the keep', { target_pin_id: 'pin-keep-woods', shows_map: true, shows_trail: true }),
  pin('pin-keep-woods', 'map-keep', 12, 15, 'To the woods', { target_pin_id: 'pin-woods-keep', shows_map: true, shows_trail: true }),
  pin('pin-keep-crypt', 'map-keep', 19, 3, 'Down to the crypt', { target_pin_id: 'pin-crypt-keep', color: '#88aaff' }),
  pin('pin-crypt-keep', 'map-crypt', 15, 11, 'Up to the keep', { target_pin_id: 'pin-keep-crypt', color: '#88aaff' }),
  pin('pin-treasure', 'map-keep', 18, 10, 'Loose stone, treasure behind it', { gm_only: true }),
];

const path = (id, from_pin_id, to_pin_id, label, cost, gm_only = false) => ({
  id, map_id: 'map-woods', from_pin_id, to_pin_id, label, cost, gm_only,
});

export const paths = [
  path('path-camp-ford', 'pin-camp', 'pin-ford', 'Muddy track', '2 hours'),
  path('path-ford-shrine', 'pin-ford', 'pin-shrine', 'Deer trail', '1 hour'),
  path('path-ford-keep', 'pin-ford', 'pin-woods-keep', 'Old road', '3 hours'),
  path('path-secret', 'pin-shrine', 'pin-ambush', 'Orc patrol route', '30 minutes', true),
];

const template = (id, map_id, shape, col, row, rest) => ({ id, map_id, shape, origin: { col, row }, ...rest });

export const templates = [
  template('tpl-ward', 'map-keep', 'circle', 2, 3, { radius: 1.6, color: '#5bb8e8', label: 'Warding circle' }),
  template('tpl-breath', 'map-keep', 'cone', 11, 5, { length: 4, rotation: 0, color: '#ff8800', label: 'Cone of cold' }),
  template('tpl-bolt', 'map-cave', 'line', 12, 13, { length: 6, width: 1, rotation: 0, color: '#5bb8e8', label: 'Lightning bolt' }),
  template('tpl-web', 'map-crypt', 'square', 14, 10, { radius: 2, color: '#aaaaaa', label: 'Web' }),
];

const stroke = (id, type, color, rest) => ({ id, map_id: 'map-woods', type, color, width: 3, ...rest });

export const buildDrawings = (users) => [
  stroke('draw-route', 'pencil', '#88ddff', { points: [px(2, 9), px(3, 8.4), px(4.5, 8.6), px(6, 7.6), px(7, 7)], author_id: users.player1 }),
  stroke('draw-line', 'line', '#ff4444', { points: [px(12, 4), px(12, 8)], author_id: users.gm }),
  stroke('draw-box', 'rect', '#ffcc00', { ...px(8, 1), w: 3 * CELL, h: 2.5 * CELL, author_id: users.gm }),
  stroke('draw-ring', 'circle', '#66cc66', { ...px(2.5, 9.5), r: 1.5 * CELL, author_id: users.player2 }),
];

const block = (fromCol, toCol, fromRow, toRow) => {
  const cells = [];
  for (let col = fromCol; col <= toCol; col++) for (let row = fromRow; row <= toRow; row++) cells.push(`${col},${row}`);
  return cells;
};

export const fog = {
  'map-woods': { mode: 'visible', revealed: [] },
  'map-keep': { mode: 'hidden', revealed: [...block(5, 15, 1, 12), ...block(0, 4, 1, 5), ...block(0, 21, 13, 16)] },
  'map-crypt': { mode: 'hidden', revealed: [] },
  'map-cave': { mode: 'hidden', revealed: block(12, 18, 8, 14) },
  'map-village': { mode: 'visible', revealed: [] },
};
