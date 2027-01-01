/** Everything a drag does on the map also goes by taps: WCAG 2.5.7, on a desk and on a phone. */
import { test, expect } from './fixtures/logged-in.js';
import { PLAYER, connectDrains, liftFog, mapSize, openMap, openPlayer, pointAt, putDoor, viewIsStill } from './fixtures/map.js';

async function openTable(page) {
  await openMap(page, 'table');
  await expect(page.locator('[data-shell="table"]')).toBeVisible();
}

/** The middle of a cell on the screen. */
const cellAt = (page, col, row) => pointAt(page, col + 0.5, row + 0.5);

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

    test('a measured line goes on from its end', async ({ page }) => {
      await openTable(page);
      await page.evaluate(() => window.matrixVTTClient.ui.setDrawTool('measure'));
      await viewIsStill(page);
      await tap(page, ...await cellAt(page, 8, 11));
      await tap(page, ...await cellAt(page, 11, 11));
      await page.getByRole('button', { name: 'Add point' }).click();
      await tap(page, ...await cellAt(page, 11, 13));
      await expect(page.getByRole('button', { name: 'Add point' })).toBeVisible();
      expect(await page.evaluate(() => window.matrixVTTClient.ui.mapRenderer._measureCorners.length)).toBe(1);
    });

    test('a player asks for a door and for another map', async ({ page, context }) => {
      await openTable(page);
      await liftFog(page);
      await putDoor(page, [10, 11], [11, 11]);
      await connectDrains(page, { shows_map: true, shows_trail: false });
      await page.evaluate((owner) => {
        const { state } = window.matrixVTTClient;
        return state.updateToken('tok-aria', { ...state.tokens.get('tok-aria'), owner_user_id: owner });
      }, PLAYER);
      const player = await openPlayer(context, 'table');
      await player.waitForFunction((id) => {
        const { state } = window.matrixVTTClient;
        return state.walls.size === 1 && state.pins.size === 2 && state.fog.mode === 'visible' && state.tokens.get('tok-aria').owner_user_id === id;
      }, PLAYER);
      await viewIsStill(player);
      await tap(player, ...await pointAt(player, 10.5, 11));
      await expect(page.getByRole('region', { name: 'Door' })).toContainText('asks to open the marked door');
      await page.getByRole('region', { name: 'Door' }).getByRole('button', { name: 'Yes' }).click();
      await player.waitForFunction(() => window.matrixVTTClient.state.walls.get('door-1').is_open);

      await player.evaluate(() => {
        const { mapRenderer: mr } = window.matrixVTTClient.ui;
        mr.setSelectedToken('tok-aria');
      });
      await player.locator('[data-bar-action="move"]').click();
      await expect(player.locator('.map-mode-banner')).toContainText('Tap where');
      await viewIsStill(player);
      const { w, h } = await mapSize(player);
      // On a phone the other map starts past the edge of the screen.
      await player.evaluate(([x, y]) => {
        const { mapRenderer: mr, state } = window.matrixVTTClient.ui;
        mr.panTo(x * state.map.cell_px, y * state.map.cell_px);
      }, [w, h / 2]);
      await tap(player, ...await pointAt(player, w + 3, h / 2));
      await expect(page.getByRole('region', { name: 'Travel' })).toContainText('asks to go to The drains');
      await player.close();
    });
  });
}
