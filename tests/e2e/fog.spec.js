/**
 * Fog of war: the GM toggles fog on/off, reveals or hides the whole
 * map, and each change lands in runtime state, on the Konva fog layer
 * (the piece that actually hides map area from players), and on the
 * wire as a com.matrixvtt.yjs.update timeline event through the fake
 * client.
 */
import { test, expect, waitForVttReady } from './fixtures/logged-in.js';

async function openFogPanel(page) {
  // Every fog action is in the Map setup group of the map toolbar.
  await page.locator('[data-tool-group="gm"]').click();
  await expect(page.locator('[data-scene-action="toggle-fog"]')).toBeVisible();
}

function fogLayerVisible(page) {
  return page.evaluate(() =>
    window.matrixVTTClient.ui.mapRenderer.stage.findOne('.fog').getLayer().visible());
}

async function turnFogOff(page) {
  await page.getByRole('button', { name: 'Fog', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Turn fog off' }).click();
}

test.describe('fog of war', () => {
  test('fog is on by default and hides the map', async ({ page }) => {
    await waitForVttReady(page);
    const fog = await page.evaluate(() => window.matrixVTTClient.state.fog);
    expect(fog.mode).toBe('hidden');
    expect(await fogLayerVisible(page)).toBe(true);
  });

  test('GM turning fog off reveals the map and broadcasts the change', async ({ page }) => {
    await waitForVttReady(page);
    await openFogPanel(page);
    await turnFogOff(page);

    await page.waitForFunction(() => window.matrixVTTClient.state.fog.mode === 'visible');
    expect(await fogLayerVisible(page)).toBe(false);

    await page.waitForFunction(() => (window.__VTT_E2E_SENT_EVENTS || [])
      .some((e) => e.type === 'com.matrixvtt.yjs.update'));
  });

  test('GM turning fog back on hides the map again', async ({ page }) => {
    await waitForVttReady(page);
    await openFogPanel(page);
    await turnFogOff(page);
    await page.waitForFunction(() => window.matrixVTTClient.state.fog.mode === 'visible');

    await page.getByRole('button', { name: 'Fog', exact: true }).click();
    await page.waitForFunction(() => window.matrixVTTClient.state.fog.mode === 'hidden');
    expect(await fogLayerVisible(page)).toBe(true);
  });

  test('Reveal All marks every map cell revealed', async ({ page }) => {
    await waitForVttReady(page);
    await openFogPanel(page);
    await page.getByRole('button', { name: 'Reveal all', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Reveal all fog', exact: true }).click();

    await page.waitForFunction(() => window.matrixVTTClient.state.fog.revealed.length === 20 * 20);
    const fog = await page.evaluate(() => window.matrixVTTClient.state.fog);
    expect(fog.mode).toBe('hidden');
  });

  test('Hide All clears revealed cells', async ({ page }) => {
    await waitForVttReady(page);
    await openFogPanel(page);
    await page.getByRole('button', { name: 'Reveal all', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Reveal all fog', exact: true }).click();
    await page.waitForFunction(() => window.matrixVTTClient.state.fog.revealed.length === 20 * 20);

    await page.getByRole('button', { name: 'Hide all', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Hide all fog', exact: true }).click();

    await page.waitForFunction(() => window.matrixVTTClient.state.fog.revealed.length === 0);
  });

  test('every map setup tool stays inside the toolbar, and More opens on the map', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a desktop window size');
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForVttReady(page);
    await openFogPanel(page);
    const inside = (inner, outer) => inner.y >= outer.y && inner.y + inner.height <= outer.y + outer.height;
    const more = page.locator('[data-map-more]');
    await more.scrollIntoViewIfNeeded();
    expect(inside(await more.boundingBox(), await page.locator('.draw-toolbar').boundingBox())).toBe(true);
    await more.click();
    const menu = page.getByRole('menu', { name: 'More map actions' });
    expect(inside(await menu.boundingBox(), await page.locator('.almanac-map').boundingBox())).toBe(true);
    await page.keyboard.press('Escape');

    await page.locator('#toggle-toolbar').click();
    await expect.poll(async () => (await page.locator('.draw-toolbar__content').boundingBox()).height).toBe(0);
  });
});
