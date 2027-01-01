/** Part 7: two maps side by side. The party asks its way to the old mill, meets the weather there and comes back. */
import { expect } from '../fixtures/live.js';
import { answer, cellAt, dragCells, gmTools, inClassic, inState, ready, select, tapCell, viewIsStill } from './hands.js';

const activeMap = (page) => page.evaluate(() => window.matrixVTTClient.state.activeMapId);
const idOfMill = (page) => page.evaluate(() => [...window.matrixVTTClient.state.maps.values()].find((m) => m.name === 'The old mill').id);

/** Brings the map and what lies beside it into view. */
async function wholeView(page) {
  await viewIsStill(page);
  await page.evaluate(() => window.matrixVTTClient.ui.mapRenderer.fitToViewport());
  await viewIsStill(page);
}

async function mapMenu(gm, [col, row], item) {
  await gm.mouse.click(...await cellAt(gm, col, row), { button: 'right' });
  await gm.getByRole('menuitem', { name: item }).click();
}

/** A place in the mill, in squares of the woods, and one in the woods, in squares of the mill. */
const IN_MILL = [-4, 5];
const IN_WOODS = [20, 5];

const weatherShows = (page) => page.evaluate(() => window.matrixVTTClient.ui.mapRenderer.stage.findOne('.weather').visible());

export const NEIGHBOURS = [
  {
    name: 'connects the woods with the old mill, and the players see it', who: 'GM', covers: ['connected-maps'],
    run: async ({ gm, aria, sora, picture }) => {
      await wholeView(gm);
      await mapMenu(gm, [5, 10], 'Connect a Map…');
      const form = gm.locator('#connect-map-modal');
      await form.getByLabel('Map', { exact: true }).selectOption({ label: 'The old mill' });
      await form.getByLabel('Side').selectOption('left');
      await form.getByLabel('Players see each map from the other').check();
      await form.getByLabel('Draw a trail between the two pins').check();
      await form.getByRole('button', { name: 'Connect' }).click();
      await expect(form).toHaveCount(0);
      const mill = await idOfMill(gm);
      for (const page of [aria, sora]) {
        await expect.poll(() => page.evaluate((id) => [...window.matrixVTTClient.state.pins.values()]
          .filter((p) => p.map_id === id && p.shows_map && p.shows_trail).length, mill)).toBe(1);
      }
      for (const page of [gm, aria]) await wholeView(page);
      await picture(gm, 'GM, the old mill beside the woods');
      await picture(aria, 'Player, the old mill beside the woods');
    },
  },
  {
    name: 'looks at the mill from the woods, while the players stay', who: 'GM',
    run: async ({ gm, aria }) => {
      const mill = await idOfMill(gm);
      await tapCell(gm, ...IN_MILL);
      await gm.getByRole('menuitem', { name: /^(Look|Preview)$/ }).click();
      await expect.poll(() => activeMap(gm)).toBe(mill);
      expect(await activeMap(aria)).toBe('map-woods');
      await gm.getByRole('button', { name: /^Stop (looking|preview)$/ }).click();
      await expect.poll(() => activeMap(gm)).toBe('map-woods');
    },
  },
  {
    name: 'presses the way to the keep, and the GM says no', who: 'Player 2', covers: ['ask-door'],
    run: async ({ gm, aria, sora, ariaToken, picture }) => {
      // Player 1 arrived on the pin and steps aside.
      const { col, row } = await inState(sora, 'tokens', ariaToken);
      await select(aria, ariaToken);
      await aria.locator('#map-canvas').focus();
      for (const key of ['ArrowLeft', 'ArrowLeft', 'Enter']) await aria.keyboard.press(key);
      await expect.poll(async () => (await inState(sora, 'tokens', ariaToken)).col).toBe(col - 2);
      await select(aria, null);
      await select(sora, null);
      await wholeView(sora);
      expect([col, row]).toEqual([16, 8]);
      await tapCell(sora, 16, 8);
      await expect(sora.getByText('Sent to the GM: you ask to go to Keep Entrance.').first()).toBeVisible();
      await picture(gm, 'GM, a player asks to travel');
      await answer(gm, 'Travel', 'No');
      expect(await activeMap(sora)).toBe('map-woods');
    },
  },
  {
    name: 'drops the character on the mill, and the GM takes the party there', who: 'Player 1', covers: ['ask-travel'],
    run: async ({ gm, aria, sora, ariaToken, soraToken }) => {
      await wholeView(aria);
      const { col, row } = await inState(aria, 'tokens', ariaToken);
      await dragCells(aria, [col, row], IN_MILL);
      await expect(aria.getByText('Sent to the GM: you ask to go to The old mill.').first()).toBeVisible();
      expect((await inState(gm, 'tokens', ariaToken)).map_id).toBe('map-woods');
      await answer(gm, 'Travel', 'Yes');
      const mill = await idOfMill(gm);
      for (const page of [gm, aria, sora]) await expect.poll(() => activeMap(page)).toBe(mill);
      for (const id of [ariaToken, soraToken]) await expect.poll(async () => (await inState(sora, 'tokens', id)).map_id).toBe(mill);
    },
  },
  {
    name: 'lets it rain, snow, storm and turn to fog, then clears the sky', who: 'GM', covers: ['weather'],
    run: async ({ gm, aria, picture }) => {
      // A new map lies in fog, which would cover the weather.
      await gm.keyboard.press('Control+k');
      await gm.locator('#cp-input').fill('Reveal the whole map');
      await gm.locator('.cp-row', { hasText: 'Reveal the whole map' }).click();
      await gm.locator('[data-confirm]').click();
      await wholeView(aria);
      await gmTools(gm, 'Environment', async (modal) => {
        await modal.getByLabel('Time of day').selectOption('day');
        for (const weather of ['rain', 'snow', 'storm', 'fog']) {
          await modal.getByLabel('Weather').selectOption(weather);
          await expect.poll(() => aria.evaluate(() => window.matrixVTTClient.state.settings.environment.weather)).toBe(weather);
          await expect.poll(() => weatherShows(aria)).toBe(true);
          await picture(aria, `Player, ${weather}`);
        }
        await modal.getByLabel('Weather').selectOption('clear');
        await expect.poll(() => weatherShows(aria)).toBe(false);
      });
    },
  },
  {
    name: 'brings everyone to a corner of the mill', who: 'GM', covers: ['bring-everyone'],
    run: async ({ gm, aria, sora }) => {
      const places = [];
      for (const page of [aria, sora]) {
        await wholeView(page);
        places.push(await page.evaluate(() => window.matrixVTTClient.ui.mapRenderer.panX));
      }
      await wholeView(gm);
      await mapMenu(gm, [2, 9], 'Bring Everyone Here');
      for (const [i, page] of [aria, sora].entries()) {
        await expect.poll(() => page.evaluate(() => window.matrixVTTClient.ui.mapRenderer.panX)).toBeGreaterThan(places[i] + 50);
      }
    },
  },
  {
    name: 'flies 20 feet up and turns the picture of the character', who: 'Player 2', covers: ['token-form'],
    run: async ({ gm, sora, soraToken, picture }) => {
      // In Classic the bar gives way while the sheet of its own token is open.
      if (await inClassic(sora)) await sora.locator('.companion-tabs [data-tab="party"]').click();
      await select(sora, soraToken);
      await sora.locator('#token-action-bar [data-bar-action="edit"]').click();
      const form = sora.locator('#token-form');
      await ready(form);
      await form.getByLabel('Height above ground (ft)').fill('20');
      await form.getByText('Advanced', { exact: true }).click();
      await form.getByLabel('Facing (degrees)').fill('180');
      await form.getByLabel('Turn the picture the way it faces').check();
      await form.getByRole('button', { name: /^Save/ }).click();
      await expect.poll(() => inState(gm, 'tokens', soraToken)).toMatchObject({ elevation: 20, turn_picture: true, facing: Math.PI });
      await wholeView(gm);
      await picture(gm, 'GM, a token 20 feet up that faces left');
    },
  },
  {
    name: 'takes the party back to the woods', who: 'GM',
    run: async ({ gm, aria, sora, ariaToken }) => {
      await wholeView(gm);
      await tapCell(gm, ...IN_WOODS);
      await gm.getByRole('menuitem', { name: 'Move the party here' }).click();
      for (const page of [gm, aria, sora]) await expect.poll(() => activeMap(page)).toBe('map-woods');
      await expect.poll(async () => (await inState(sora, 'tokens', ariaToken)).map_id).toBe('map-woods');
    },
  },
];
