/** Doors: a GM draws one into a wall, a player asks for it, and a yes opens it for everyone. */
import { test, expect } from './fixtures/logged-in.js';
import { liftFog, mapSize, openMap, openPlayer, pointAt, putDoor, viewIsStill } from './fixtures/map.js';

test.use({ viewport: { width: 1280, height: 800 } });

const walls = (page) => page.evaluate(() => [...window.matrixVTTClient.state.walls.values()]
  .map(({ is_portal: door = false, is_open: open = false }) => ({ door, open })));
const theDoor = async (page) => (await walls(page)).find((w) => w.door);

async function drag(page, from, to) {
  await viewIsStill(page);
  await page.mouse.move(...await pointAt(page, ...from));
  await page.mouse.down();
  await page.mouse.move(...await pointAt(page, ...to), { steps: 4 });
  await page.mouse.up();
}

for (const look of ['table', 'classic']) {
  test(`${look}: a door goes into a wall, and a player asks for it`, async ({ page, context }) => {
    await openMap(page, look);
    if (look === 'table') await page.getByRole('navigation', { name: 'Your things' }).getByRole('button', { name: 'Map tools' }).click();
    else await page.getByRole('tab', { name: 'Map setup' }).click();
    const { w, h } = await mapSize(page);
    const [col, row] = [w - 6, Math.floor(h / 2) + 1];
    await page.locator('[data-tool="wall"]').click();
    await drag(page, [col - 2, row], [col + 3, row]);
    await expect.poll(() => walls(page)).toHaveLength(1);
    await page.getByRole('group', { name: 'What to draw' }).getByRole('button', { name: 'Door' }).click();
    await drag(page, [col, row], [col + 1, row]);
    await expect.poll(() => walls(page)).toHaveLength(3);
    expect(await theDoor(page)).toEqual({ door: true, open: false });
    await page.keyboard.press('v');
    await liftFog(page);

    const player = await openPlayer(context, look);
    await player.waitForFunction(() => window.matrixVTTClient.state.walls.size === 3 && window.matrixVTTClient.state.fog.mode === 'visible');
    await viewIsStill(player);
    await player.mouse.click(...await pointAt(player, col + 0.5, row));
    await expect(player.getByText('Sent to the GM: you ask to open a door.').first()).toBeVisible();
    const question = page.getByRole('region', { name: 'Door' });
    await expect(question).toContainText('asks to open the marked door. Open it?');
    await question.getByRole('button', { name: 'Yes' }).click();
    await expect.poll(() => theDoor(player)).toEqual({ door: true, open: true });
    await expect(question).toHaveCount(0);

    await viewIsStill(page);
    await page.mouse.click(...await pointAt(page, col + 0.5, row), { button: 'right' });
    await page.getByRole('menuitem', { name: 'Close Door' }).click();
    await expect.poll(() => theDoor(player)).toEqual({ door: true, open: false });
    await player.close();
  });
}

test('a player asks by keyboard and gets a no, then the door is hidden and removed', async ({ page, context }) => {
  await openMap(page, 'table');
  await liftFog(page);
  // Clear of the papers that lie over the top left of the map.
  await page.evaluate(() => window.matrixVTTClient.state.updateTokenPosition('tok-aria', 10, 12));
  await putDoor(page, [12, 12], [12, 13]);
  const player = await openPlayer(context, 'table');
  await player.waitForFunction(() => window.matrixVTTClient.state.walls.size === 1 && window.matrixVTTClient.state.fog.mode === 'visible');
  await player.evaluate(() => window.matrixVTTClient.ui.mapRenderer.setSelectedToken('tok-aria'));
  await player.keyboard.press('Control+k');
  await player.locator('#cp-input').fill('open the door');
  await player.locator('.cp-row', { hasText: 'Ask the GM to open the door beside Aria Blackwood' }).click();
  const question = page.getByRole('region', { name: 'Door' });
  await question.getByRole('button', { name: 'No' }).click();
  await expect(question).toHaveCount(0);
  expect(await theDoor(player)).toEqual({ door: true, open: false });

  const sent = player.getByText('Sent to the GM: you ask to open a door.');
  await expect(sent).toHaveCount(0, { timeout: 10_000 });
  await viewIsStill(page);
  const menu = async (item) => {
    await page.mouse.click(...await pointAt(page, 12, 12.5), { button: 'right' });
    await page.getByRole('menuitem', { name: item }).click();
  };
  await menu('Hide from Players');
  await player.waitForFunction(() => window.matrixVTTClient.state.walls.get('door-1').players_see === false);
  await player.evaluate(() => window.matrixVTTClient.ui.mapRenderer.setSelectedToken(null));
  await viewIsStill(player);
  await player.mouse.click(...await pointAt(player, 12, 12.5));
  await player.waitForTimeout(500);
  await expect(sent).toHaveCount(0);
  await expect(question).toHaveCount(0);

  await menu('Remove Door');
  await expect.poll(() => walls(player)).toEqual([]);
  await player.close();
});
