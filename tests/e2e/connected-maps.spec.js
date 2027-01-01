/** Connected maps: a GM links two maps, and a player who may see the neighbour asks to go there. */
import { test, expect } from './fixtures/logged-in.js';
import { PLAYER, connectDrains, liftFog, mapSize, openMap, openPlayer, pointAt, viewIsStill } from './fixtures/map.js';

test.use({ viewport: { width: 1280, height: 800 } });

async function open(page, look) {
  await openMap(page, look);
  await page.evaluate(() => {
    const { state } = window.matrixVTTClient;
    state.yjs.mapsMap.set('drains', { id: 'drains', name: 'The drains', width_cells: 12, height_cells: 10, cell_px: 50, image_url: null });
  });
}

async function connectOnTheRight(page) {
  const { w, h } = await mapSize(page);
  await page.mouse.click(...await pointAt(page, w - 1, h - 1.5), { button: 'right' });
  await page.getByRole('menuitem', { name: 'Connect a Map…' }).click();
  const form = page.locator('#connect-map-modal');
  await form.getByLabel('Map', { exact: true }).selectOption({ label: 'The drains' });
  await form.getByLabel('Side').selectOption('right');
  await form.getByRole('button', { name: 'Connect' }).click();
  await expect(form).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.matrixVTTClient.state.pins.size)).toBe(2);
}

async function pressNeighbour(page) {
  await viewIsStill(page);
  const { w, h } = await mapSize(page);
  await page.mouse.click(...await pointAt(page, w + 3, h / 2 + 1));
}
const activeMap = (page) => page.evaluate(() => window.matrixVTTClient.state.activeMapId);
const roomMap = (page) => page.evaluate(() => window.matrixVTTClient.state.settings.active_map_id);

test('Table: connect, look, go back, and move the party', async ({ page }) => {
  await open(page, 'table');
  await connectOnTheRight(page);
  await pressNeighbour(page);
  await page.getByRole('menuitem', { name: 'Look' }).click();
  await expect(page.locator('.map-preview-banner')).toContainText('Looking at The drains');
  expect(await roomMap(page)).toBe('playwright-map');
  await page.getByRole('button', { name: 'Stop looking' }).click();
  await expect.poll(() => activeMap(page)).toBe('playwright-map');

  await pressNeighbour(page);
  await page.getByRole('menuitem', { name: 'Move the party here' }).click();
  await expect.poll(() => roomMap(page)).toBe('drains');
  await expect.poll(() => page.evaluate(() => window.matrixVTTClient.state.tokens.get('tok-aria').map_id)).toBe('drains');
});

test('Table: the map lies under the notebook and the shelf, which stay in reach', async ({ page }) => {
  await open(page, 'table');
  await connectOnTheRight(page);
  const boxes = await page.evaluate(() => ['.table-surface', '#map-canvas .konvajs-content'].map((s) => {
    const { left, top, width, height } = document.querySelector(s).getBoundingClientRect();
    return [left, top, width, height].map(Math.round);
  }));
  expect(boxes[1]).toEqual(boxes[0]);
  await page.getByRole('navigation', { name: 'Your things' }).getByRole('button', { name: 'Map tools' }).click();
  await page.getByPlaceholder('Message the table').click();
  await expect(page.getByPlaceholder('Message the table')).toBeFocused();
});

test('Classic: connect and preview', async ({ page }) => {
  await open(page, 'classic');
  await connectOnTheRight(page);
  await pressNeighbour(page);
  await page.getByRole('menuitem', { name: 'Preview' }).click();
  await expect(page.locator('.map-preview-banner')).toContainText('Previewing The drains');
});

test('Look slides the view across, a move glides, and reduced motion does neither', async ({ page }) => {
  await open(page, 'table');
  await connectOnTheRight(page);
  // Notes the view and the place of the token on every frame, from the moment of the change.
  const framesOf = (change) => page.evaluate(async (what) => {
    const { mapRenderer: mr, state } = window.matrixVTTClient.ui;
    const disc = () => mr._tokensLayer.getChildren().find((n) => n.getAttr('board'))?.offsetX() ?? 0;
    const seen = [];
    if (what === 'look') state.previewMap('drains');
    else state.updateTokenPosition('tok-aria', state.tokens.get('tok-aria').col + 2, state.tokens.get('tok-aria').row);
    for (const end = performance.now() + 900; performance.now() < end;) {
      seen.push(what === 'look' ? mr.panX : disc());
      await new Promise(requestAnimationFrame);
    }
    return { places: new Set(seen.map(Math.round)).size, last: seen.at(-1) };
  }, change);
  const move = await framesOf('move');
  expect(move.places).toBeGreaterThan(4);
  expect(move.last).toBe(0);
  // Software WebKit draws the slide in few frames. A jump has 1 place, a slide has one between its ends.
  expect((await framesOf('look')).places).toBeGreaterThan(2);
  await page.evaluate(() => { window.matrixVTTClient.state.previewMap(null); document.documentElement.classList.add('reduced-motion'); });
  expect((await framesOf('look')).places).toBe(1);
});

/** The colour that the layer of connected maps has at a place given in squares of the active map. */
const copyColour = (page, col, row) => page.evaluate(([c, r]) => {
  const { mapRenderer: mr, state } = window.matrixVTTClient.ui;
  const px = state.map.cell_px * mr.zoom;
  const { _canvas: canvas, pixelRatio } = mr.stage.getLayers()[0].getCanvas();
  const at = [mr.stage.x() + c * px, mr.stage.y() + r * px].map((n) => Math.round(n * pixelRatio));
  return [...canvas.getContext('2d').getImageData(...at, 1, 1).data].join();
}, [col, row]);

test('a player sees the map once the GM shows it, under its fog, and asks to go there', async ({ page, context }) => {
  await open(page, 'table');
  const player = await openPlayer(context, 'table');
  await page.evaluate((owner) => {
    const { state } = window.matrixVTTClient;
    return state.updateToken('tok-aria', { ...state.tokens.get('tok-aria'), owner_user_id: owner });
  }, PLAYER);
  await connectOnTheRight(page);
  await liftFog(page);
  await player.waitForFunction(() => window.matrixVTTClient.state.pins.size === 2 && window.matrixVTTClient.state.fog.mode === 'visible');
  const { w, h } = await mapSize(player);
  const beside = [w + 3.5, h / 2 + 0.5];
  // Reads without its alpha, which the shadow of the active map can reach.
  await expect.poll(() => copyColour(player, ...beside)).toMatch(/^0,0,0,/);

  await page.evaluate(() => {
    const { state } = window.matrixVTTClient;
    return Promise.all([...state.pins.keys()].map((id) => state.updatePin(id, { shows_map: true, shows_trail: true })));
  });
  await expect.poll(() => copyColour(player, ...beside)).toMatch(/,255$/);
  const fogged = await copyColour(player, ...beside);
  await page.evaluate(([c, r]) => {
    window.matrixVTTClient.state.yjs.fogMap.set('drains', { mode: 'hidden' });
    window.matrixVTTClient.state.yjs.fogCellsMap.set(`drains|${c},${r}`, true);
  }, [2, 5]);
  await expect.poll(() => copyColour(player, ...beside)).not.toBe(fogged);

  const viewOf = (p) => p.evaluate(() => Math.round(window.matrixVTTClient.ui.mapRenderer.panX));
  const before = await viewOf(player);
  await page.mouse.click(...await pointAt(page, 1.5, h - 1.5), { button: 'right' });
  await page.getByRole('menuitem', { name: 'Bring Everyone Here' }).click();
  await expect.poll(() => viewOf(player)).toBeGreaterThan(before + 50);
  await viewIsStill(player);
  await player.evaluate(() => window.matrixVTTClient.ui.mapRenderer.fitToViewport());

  const token = await player.evaluate(() => { const { col, row } = window.matrixVTTClient.state.tokens.get('tok-aria'); return [col + 0.5, row + 0.5]; });
  await player.evaluate(() => { window.matrixVTTClient.ui.mapRenderer.setSelectedToken(null); });
  await player.mouse.move(...await pointAt(player, ...token));
  await player.mouse.down();
  await player.mouse.move(...await pointAt(player, w, h / 2), { steps: 5 });
  await player.mouse.move(...await pointAt(player, ...beside), { steps: 5 });
  await player.mouse.up();
  await expect(player.getByText('Sent to the GM: you ask to go to The drains.').first()).toBeVisible();

  const question = page.getByRole('region', { name: 'Travel' });
  await expect(question).toContainText('asks to go to The drains. Move the party there?');
  expect(await page.evaluate(() => window.matrixVTTClient.state.tokens.get('tok-aria').map_id)).toBe('playwright-map');
  await question.getByRole('button', { name: 'Yes' }).click();
  await expect.poll(() => activeMap(player)).toBe('drains');
  await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.tokens.get('tok-aria').map_id)).toBe('drains');
  await expect(question).toHaveCount(0);
  await player.close();
});

test('a player presses a travel pin, which keeps the name of a hidden map, and a no keeps the party', async ({ page, context }) => {
  await openMap(page, 'table');
  await connectDrains(page, { shows_map: false, shows_trail: false });
  await liftFog(page);
  await page.evaluate(() => {
    const { state } = window.matrixVTTClient;
    const id = [...state.pins.keys()].find((key) => state.pins.get(key).map_id === 'playwright-map');
    return state.updatePin(id, { label: 'Iron hatch', gm_only: false });
  });
  const player = await openPlayer(context, 'table');
  await player.waitForFunction(() => window.matrixVTTClient.state.fog.mode === 'visible'
    && [...window.matrixVTTClient.state.pins.values()].some((p) => p.label === 'Iron hatch'));
  const pin = await player.evaluate(() => {
    const { col, row } = [...window.matrixVTTClient.state.pins.values()].find((p) => p.label === 'Iron hatch');
    return [col + 0.5, row + 0.5];
  });
  await viewIsStill(player);
  await player.mouse.click(...await pointAt(player, ...pin));
  await expect(player.getByText('Sent to the GM: you ask to go through Iron hatch.').first()).toBeVisible();
  await expect(player.getByText('The drains')).toHaveCount(0);

  const question = page.getByRole('region', { name: 'Travel' });
  await expect(question).toContainText('asks to go to The drains. Move the party there?');
  await question.getByRole('button', { name: 'No' }).click();
  await expect(question).toHaveCount(0);
  expect(await roomMap(page)).toBe('playwright-map');
  expect(await activeMap(player)).toBe('playwright-map');
  await player.close();
});
