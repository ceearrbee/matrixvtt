/** Measuring round a corner, and a token above the ground. */
import { test, expect } from './fixtures/logged-in.js';
import { mapSize, openMap, openPlayer, pointAt, viewIsStill } from './fixtures/map.js';

test.use({ viewport: { width: 1280, height: 800 } });

/** A form takes the focus a moment after it is drawn, and text typed before that lands in the wrong field. */
const formIsReady = (page) => expect(page.locator('#token-form :focus')).toHaveCount(1);

for (const look of ['table', 'classic']) {
  test(`${look}: a line goes round corners, and a token gets a height`, async ({ page }) => {
    await openMap(page, look);

    await page.keyboard.press('m');
    await viewIsStill(page);
    const { w, h } = await mapSize(page);
    const middle = [Math.floor(w / 2), Math.floor(h / 2)];
    const at = (dx, dy) => pointAt(page, middle[0] + dx, middle[1] + dy);
    const corners = () => page.evaluate(() => window.matrixVTTClient.ui.mapRenderer._measureCorners.length);
    await page.mouse.click(...await at(-2, 0));
    await page.keyboard.down('Shift');
    await page.mouse.click(...await at(0, 0));
    await page.keyboard.up('Shift');
    await page.mouse.click(...await at(0, 2));
    expect(await corners()).toBe(1);
    await page.getByRole('button', { name: 'Add point' }).click();
    await expect(page.getByRole('button', { name: 'Add point' })).toHaveCount(0);
    await page.mouse.click(...await at(2, 2));
    expect(await corners()).toBe(2);
    await expect(page.getByRole('button', { name: 'Add point' })).toBeVisible();

    await page.keyboard.press('v');
    await viewIsStill(page);
    const boss = () => page.evaluate(() => [...window.matrixVTTClient.state.tokens.values()].find((t) => t.name === 'Orc War Boss'));
    const { col, row } = await boss();
    await page.mouse.click(...await pointAt(page, col + 0.5, row + 0.5), { button: 'right' });
    await page.getByRole('menuitem', { name: 'Edit token' }).click();
    await formIsReady(page);
    await page.getByLabel('Height above ground (ft)').fill('30');
    await page.getByRole('button', { name: 'Save token' }).click();
    await expect.poll(async () => (await boss()).elevation).toBe(30);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}

test('a player gets the corners of the line, and a token below ground whose picture turns', async ({ page, context }) => {
  await openMap(page, 'table');
  const player = await openPlayer(context, 'table');
  await page.keyboard.press('m');
  await viewIsStill(page);
  await page.mouse.click(...await pointAt(page, 8, 10));
  await page.keyboard.down('Shift');
  await page.mouse.click(...await pointAt(page, 10, 10));
  await page.keyboard.up('Shift');
  await page.mouse.click(...await pointAt(page, 10, 12));
  await expect.poll(() => player.evaluate(() => [...window.matrixVTTClient.ui.mapRenderer._remoteMeasures.values()]
    .map(({ corners }) => corners?.map(({ x, y }) => [Math.round(x / 50), Math.round(y / 50)])))).toEqual([[[10, 10]]]);

  await page.keyboard.press('v');
  await page.evaluate(() => window.matrixVTTClient.ui.showTokenForm('tok-orc'));
  const form = page.locator('#token-form');
  await formIsReady(page);
  await form.getByLabel('Height above ground (ft)').fill('-10');
  await form.getByText('Advanced', { exact: true }).click();
  await form.getByLabel('Facing (degrees)').fill('90');
  await form.getByLabel('Turn the picture the way it faces').check();
  await form.getByRole('button', { name: 'Save token' }).click();
  await expect.poll(() => player.evaluate(() => {
    const { elevation, turn_picture, facing } = window.matrixVTTClient.state.tokens.get('tok-orc');
    return [elevation, turn_picture, Math.round((facing * 180) / Math.PI)];
  })).toEqual([-10, true, 90]);
  await player.close();
});
