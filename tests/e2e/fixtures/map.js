/** What the map specs share: a GM and a player at one map, and places on it. */
import { expect, seedPage } from './logged-in.js';

export const PLAYER = '@playwright-two:fake.matrix.test';

/** `look` left out keeps the look of the config. */
export async function openMap(page, look) {
  if (look) await page.addInitScript((l) => { localStorage.setItem('vtt:accessibility', JSON.stringify({ look: l })); }, look);
  await page.goto('app.html');
  await page.waitForFunction(() => !!window.matrixVTTClient?.state?.tokens.get('tok-aria'), null, { timeout: 15_000 });
  await expect(page.locator('#map-canvas canvas').first()).toBeVisible();
}

/** A second window with a player in it, next to the page of the GM. `prepare` runs before the app starts. */
export async function openPlayer(context, look, prepare = async (_player) => {}) {
  const player = await context.newPage();
  await prepare(player);
  await seedPage(player, { userId: PLAYER, displayName: 'Playwright Two', powerLevel: 0 });
  await openMap(player, look);
  await player.waitForFunction(() => window.matrixVTTClient.clientManager._client.status === 'connected');
  return player;
}

/** The screen point of a place given in squares of the active map. */
export const pointAt = (page, col, row) => page.evaluate(([c, r]) => {
  const { mapRenderer: mr, state } = window.matrixVTTClient.ui;
  const box = mr.stage.container().getBoundingClientRect();
  const px = state.map.cell_px * mr.zoom;
  return [box.left + mr.panX + c * px, box.top + mr.panY + r * px];
}, [col, row]);

export const mapSize = (page) => page.evaluate(() => {
  const { width_cells: w, height_cells: h } = window.matrixVTTClient.state.map;
  return { w, h };
});

/** Folding panels, tools and slides move the map. It is still once its place stays the same for 150 ms. */
export const viewIsStill = (page) => page.evaluate(async () => {
  const { mapRenderer: mr } = window.matrixVTTClient.ui;
  const place = () => [mr.panX, mr.panY, mr.zoom].join();
  for (let last = null; last !== place();) {
    last = place();
    await new Promise((done) => { setTimeout(done, 150); });
  }
});

/** Opens the map to players, without fog. */
export const liftFog = (page) => page.evaluate(() => window.matrixVTTClient.state.updateFog({ mode: 'visible', revealed: [] }));

/** Puts a closed door on the open map that players see, from one corner of a square to another. */
export const putDoor = (page, from, to) => page.evaluate(([a, b]) => {
  const { state } = window.matrixVTTClient;
  const at = ([col, row]) => ({ x: col * state.map.cell_px, y: row * state.map.cell_px });
  return state.addDoor({
    id: 'door-1', map_id: state.activeMapId, p1: at(a), p2: at(b), is_portal: true, players_see: true,
    is_open: false, blocks_sight: true, blocks_movement: true,
  });
}, [from, to]);

/** Puts the map "The drains" beside the open one, on its right. */
export const connectDrains = (page, shown) => page.evaluate(async (fields) => {
  const { state } = window.matrixVTTClient;
  state.yjs.mapsMap.set('drains', { id: 'drains', name: 'The drains', width_cells: 12, height_cells: 10, cell_px: 50, image_url: null });
  await state.connectMaps(state.activeMapId, 'drains', 'right', fields);
}, shown);
