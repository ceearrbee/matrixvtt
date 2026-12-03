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
    await page.getByRole('button', { name: 'Fog', exact: true }).click();

    await page.waitForFunction(() => window.matrixVTTClient.state.fog.mode === 'visible');
    expect(await fogLayerVisible(page)).toBe(false);

    await page.waitForFunction(() => (window.__VTT_E2E_SENT_EVENTS || [])
      .some((e) => e.type === 'com.matrixvtt.yjs.update'));
  });

  test('GM turning fog back on hides the map again', async ({ page }) => {
    await waitForVttReady(page);
    await openFogPanel(page);
    await page.getByRole('button', { name: 'Fog', exact: true }).click();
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
});
