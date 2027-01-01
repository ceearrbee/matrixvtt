/** A map image set in the Maps window is drawn on the board and in the map list. */
import { test, expect, waitForVttReady } from './fixtures/logged-in.js';

const RED_PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';

const redOnBoard = (page) => page.evaluate(() => [...document.querySelectorAll('#map-canvas canvas')].filter((c) => c.width > 0).some((canvas) => {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let red = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 240 && data[i + 1] < 20 && data[i + 2] < 20) red++;
  return red > 1000;
}));

test('an image saved in the Maps window is drawn on the board', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await waitForVttReady(page);
  await page.evaluate(() => window.matrixVTTClient.ui.openMapsPanel());
  await page.locator('#map-source-type').selectOption('url');
  await page.locator('#map-url').fill(RED_PIXEL);
  await page.getByRole('button', { name: 'Save map' }).click();
  await expect(page.locator('#maps-panel-modal')).toHaveCount(0);
  await expect.poll(() => redOnBoard(page)).toBe(true);
});

test('the GM sees a picture of each map in the list', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await waitForVttReady(page);
  await page.evaluate((png) => {
    const { mapsMap } = window.matrixVTTClient.state.yjs;
    const size = { width_cells: 20, height_cells: 15, cell_px: 40 };
    mapsMap.set('map-image', { ...size, name: 'Image', image_url: png, layers: [] });
    mapsMap.set('map-tile', { ...size, name: 'Tile', background: { kind: 'tile', tile: 'stone-floor' } });
    mapsMap.set('map-made', { ...size, name: 'Generated', background: { kind: 'generated', generator: 'dungeon', seed: 'a1' } });
  }, RED_PIXEL);
  await page.evaluate(() => window.matrixVTTClient.ui.openMapsPanel());
  const list = page.locator('#maps-list');
  await expect(list.locator('.map-thumb')).toHaveCount(4);
  await expect.poll(() => list.locator('img.map-thumb').evaluateAll((imgs) => imgs.every((i) => i.naturalWidth > 0))).toBe(true);
  await expect.poll(() => list.locator('canvas.map-thumb').evaluate((c) => c.getContext('2d').getImageData(56, 42, 1, 1).data[3])).toBe(255);
});

test('on a phone the map form is below the list at full width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await waitForVttReady(page);
  await page.evaluate(() => {
    const { mapsMap } = window.matrixVTTClient.state.yjs;
    for (const n of [1, 2, 3, 4, 5, 6]) mapsMap.set(`map-${n}`, { name: `Map ${n}`, width_cells: 20, height_cells: 15, cell_px: 40 });
  });
  await page.evaluate(() => window.matrixVTTClient.ui.openMapsPanel());
  const list = await page.locator('#maps-list-panel').boundingBox();
  const form = await page.locator('#map-form-panel').boundingBox();
  expect(form.y).toBeGreaterThanOrEqual(list.y + list.height);
  expect(form.width).toBeGreaterThan(300);

  await page.getByRole('button', { name: 'Select map Map 1' }).click({ position: { x: 80, y: 20 } });
  await expect(page.locator('#map-name')).toHaveValue('Map 1');
  await expect(page.getByRole('heading', { name: 'Edit map' })).toBeInViewport();
});
