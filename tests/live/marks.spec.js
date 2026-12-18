/** Walls, pins, drawings, pings and measures between GM and player on a real homeserver. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, userId } from './fixtures/live.js';

/** Names the page's search finds for a query. */
async function search(page, query) {
  await page.keyboard.press('Control+k');
  await page.locator('#cp-input').fill(query);
  await page.waitForTimeout(300);
  const names = await page.locator('.cp-row .cp-row__name').allInnerTexts();
  await page.keyboard.press('Escape');
  return names;
}

/** Records the pings and measures this page's map receives from others. */
const listen = (page) => page.evaluate(() => {
  const mr = window.matrixVTTClient.ui.mapRenderer;
  window.__pings = [];
  const addPing = mr.addPing.bind(mr);
  mr.addPing = (...args) => { window.__pings.push(args); addPing(...args); };
});

test('marks reach the other side, and a GM-only pin stays with the GM', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Marks ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  const { map_id } = await seedCast(gm);
  await gm.evaluate(() => window.matrixVTTClient.state.updateFog({ mode: 'visible', revealed: [] }));
  await joinCampaign(gm, player, 'player1', campaign);
  await player.waitForFunction(() => !!window.matrixVTTClient.ui.mapRenderer?.state?.map);

  // A wall the GM draws reaches the player.
  await gm.evaluate((mapId) => window.matrixVTTClient.state.addWall({
    id: 'live-wall', map_id: mapId, p1: { x: 0, y: 0 }, p2: { x: 200, y: 0 }, blocks_sight: true,
  }), map_id);
  await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.walls.has('live-wall'))).toBe(true);

  // An open pin shows in the player's search; a GM-only pin does not.
  await gm.evaluate(async (mapId) => {
    const { state } = window.matrixVTTClient;
    await state.addPin({ id: 'live-pin-open', map_id: mapId, col: 1, row: 1, label: 'Old well' });
    await state.addPin({ id: 'live-pin-gm', map_id: mapId, col: 4, row: 4, label: 'Secret door', gm_only: true });
  }, map_id);
  await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.pins.has('live-pin-open'))).toBe(true);
  expect(await search(player, 'Old well')).toContain('Old well');
  expect(await search(player, 'Secret door')).not.toContain('Secret door');
  expect(await search(gm, 'Secret door')).toContain('Secret door');

  // A player's drawing reaches the GM under the player's name.
  await player.evaluate((mapId) => window.matrixVTTClient.state.addDrawing({
    id: 'live-stroke', map_id: mapId, type: 'line', points: [{ x: 10, y: 10 }, { x: 120, y: 80 }], color: '#ff0000',
  }), map_id);
  await expect.poll(() => gm.evaluate(
    () => window.matrixVTTClient.state.drawings.find((s) => s.id === 'live-stroke')?.author_id,
  )).toBe(userId('player1'));

  // A GM ping lands on the player's map at the same spot.
  await listen(player);
  await gm.evaluate(() => window.matrixVTTClient.ui.mapRenderer.broadcastPing(100, 60));
  await expect.poll(() => player.evaluate(() => window.__pings.length)).toBe(1);
  const [x, y] = await player.evaluate(() => window.__pings[0]);
  expect([Math.round(x), Math.round(y)]).toEqual([100, 60]);

  // A measure the GM drags shows on the player's map.
  await gm.keyboard.press('m');
  const box = await gm.locator('#map-canvas').boundingBox();
  await gm.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await gm.mouse.down();
  await gm.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40, { steps: 8 });
  await expect.poll(() => player.evaluate(
    (id) => window.matrixVTTClient.ui.mapRenderer._remoteMeasures?.has(id), userId('gm'),
  )).toBe(true);
  await gm.mouse.up();
});
