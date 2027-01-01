/** Weather: the GM picks it, every player's map moves with it, and reduced motion gets a still picture. */
import { test, expect } from './fixtures/logged-in.js';
import { openMap, openPlayer } from './fixtures/map.js';

test.use({ viewport: { width: 1280, height: 800 } });

/** The weather canvas, read twice 300 ms apart: whether anything is on it, and whether it changed. */
const weatherOnMap = (page) => page.evaluate(async () => {
  const layer = window.matrixVTTClient.ui.mapRenderer.stage.findOne('.weather');
  const read = () => {
    const { _canvas: canvas } = layer.getCanvas();
    // An empty layer has no canvas to read.
    return canvas.width === 0 ? [] : canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  };
  const before = read();
  await new Promise((done) => { setTimeout(done, 300); });
  const after = read();
  return { shown: layer.visible() && after.some((v) => v > 0), moves: after.some((v, i) => v !== before[i]) };
});

/** Opens GM tools, Environment. The GM's own map lies behind it. */
async function environment(page) {
  await page.locator('.left-index__menu-btn').click();
  await page.locator('[data-menu-item="gm-tools"]').click();
  const modal = page.locator('#gm-panel-modal');
  await modal.getByRole('tab', { name: 'Environment' }).click();
  return modal.getByLabel('Weather');
}

test('each weather moves for the GM, stands still for reduced motion, and stops', async ({ page, context }) => {
  await openMap(page);
  const player = await openPlayer(context, undefined, (p) => p.emulateMedia({ reducedMotion: 'reduce' }));
  expect(await weatherOnMap(page)).toEqual({ shown: false, moves: false });
  const weather = await environment(page);
  for (const kind of ['rain', 'snow', 'fog', 'storm']) {
    await weather.selectOption(kind);
    await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.settings.environment?.weather)).toBe(kind);
    await expect.poll(() => weatherOnMap(page), kind).toEqual({ shown: true, moves: true });
    await expect.poll(() => weatherOnMap(player), kind).toEqual({ shown: true, moves: false });
  }
  await weather.selectOption('clear');
  await expect.poll(() => weatherOnMap(page)).toEqual({ shown: false, moves: false });
  await player.close();
});

test('a map with its own Lighting shows no weather', async ({ page }) => {
  await openMap(page);
  await (await environment(page)).selectOption('rain');
  await expect.poll(async () => (await weatherOnMap(page)).shown).toBe(true);
  await page.evaluate(() => {
    const { state } = window.matrixVTTClient;
    return state.updateMap(state.activeMapId, { ...state.map, env_tint: 'cave' });
  });
  await expect.poll(async () => (await weatherOnMap(page)).shown).toBe(false);
});
