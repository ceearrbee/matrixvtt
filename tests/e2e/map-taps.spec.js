/** Everything a drag does on the map also goes by taps: WCAG 2.5.7, on a desk and on a phone. */
import { test, expect } from './fixtures/logged-in.js';

async function openTable(page) {
  await page.addInitScript(() => { localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table' })); });
  await page.goto('app.html');
  await expect(page.locator('[data-shell="table"]')).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !!window.matrixVTTClient?.state?.tokens.get('tok-aria'), null, { timeout: 15_000 });
  await expect(page.locator('#map-canvas canvas').first()).toBeVisible();
}

/** The middle of a cell on the screen. */
const cellAt = (page, col, row) => page.evaluate(([c, r]) => {
  const { mapRenderer: mr, state } = window.matrixVTTClient.ui;
  const box = mr.stage.container().getBoundingClientRect();
  const px = state.map.cell_px;
  return [box.left + mr.panX + (c + 0.5) * px * mr.zoom, box.top + mr.panY + (r + 0.5) * px * mr.zoom];
}, [col, row]);

const views = {
  desk: { use: { viewport: { width: 1280, height: 800 } }, tap: (page, x, y) => page.mouse.click(x, y) },
  phone: { use: { viewport: { width: 390, height: 844 }, hasTouch: true }, tap: (page, x, y) => page.touchscreen.tap(x, y) },
};

for (const [name, { use, tap }] of Object.entries(views)) {
  test.describe(name, () => {
    test.use(use);

    test('a token goes where the map is tapped', async ({ page }) => {
      await openTable(page);
      // The arrival papers may lie over the token, so it is selected as its name card would.
      await page.evaluate(() => window.matrixVTTClient.ui.mapRenderer.setSelectedToken('tok-aria'));
      await page.locator('[data-bar-action="move"]').click();
      await expect(page.locator('.map-mode-banner')).toContainText('Tap where Aria Blackwood goes');
      await tap(page, ...await cellAt(page, 12, 11));
      await expect.poll(() => page.evaluate(() => {
        const { col, row } = window.matrixVTTClient.state.tokens.get('tok-aria');
        return [col, row];
      })).toEqual([12, 11]);
      await expect(page.locator('.map-mode-banner')).toHaveCount(0);
    });

    test('a rectangle takes two taps', async ({ page }) => {
      await openTable(page);
      await page.evaluate(() => window.matrixVTTClient.ui.setDrawTool('rect'));
      const drawn = () => page.evaluate(() => window.matrixVTTClient.state.drawings.map(({ type, w, h }) => [type, Math.round(w / 50), Math.round(h / 50)]));
      await tap(page, ...await cellAt(page, 9, 11));
      await expect(page.locator('.map-mode-banner')).toContainText('Tap where it ends');
      expect(await drawn()).toEqual([]);
      await tap(page, ...await cellAt(page, 12, 13));
      await expect.poll(drawn).toEqual([['rect', 3, 2]]);
    });
  });
}
