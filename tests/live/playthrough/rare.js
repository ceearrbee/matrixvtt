/** Part 7: jobs that come up once in a campaign. A second GM, a phone, files, repairs and another game system. */
import { expect, userId } from '../fixtures/live.js';
import { escape, gmTools, inClassic, inState, mapsManager, menu, openHeader, putBack, ready, say, story, take, tokenOf } from './hands.js';

const settings = async (page, tab) => {
  await menu(page, 'Settings');
  await page.locator(`#settings-tab-${tab}`).click();
};

/** A Universal VTT file of 12 by 10 cells with two walls and a light, and no picture. */
const MILL = {
  resolution: { map_size: { x: 12, y: 10 }, pixels_per_grid: 50 },
  line_of_sight: [[{ x: 2, y: 2 }, { x: 8, y: 2 }, { x: 8, y: 7 }]],
  lights: [{ position: { x: 5, y: 4 }, range: 3 }],
};

export const useSystem = async (gm, aria, system) => {
  await settings(gm, 'ruleset');
  await gm.locator(`[data-ruleset-option="${system}"]`).click();
  await gm.getByRole('button', { name: 'Save settings' }).click();
  await gm.getByRole('button', { name: 'Switch ruleset' }).click();
  await expect.poll(() => aria.evaluate(() => window.matrixVTTClient.state.settings.system)).toBe(system);
  await expect(gm.locator('.modal-overlay')).toHaveCount(0);
};

export const RARE = [
  {
    name: 'imports a map file with its walls and light', who: 'GM', covers: ['import-map'],
    run: async ({ gm }) => {
      const lie = () => gm.evaluate(() => {
        const { state } = window.matrixVTTClient;
        const map = [...state.maps].find(([, m]) => m.name === 'watermill');
        const on = (list) => [...list.values()].filter((e) => e.map_id === map?.[0]).length;
        return { width: map?.[1].width_cells, walls: on(state.walls), lights: on(state.lights) };
      });
      const before = await gm.evaluate(() => window.matrixVTTClient.state.activeMapId);
      await mapsManager(gm);
      const chooser = gm.waitForEvent('filechooser');
      await gm.locator('.modal-overlay').getByText('Import UVTT').first().click();
      await (await chooser).setFiles({ name: 'watermill.dd2vtt', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(MILL)) });
      await expect.poll(lie).toEqual({ width: 12, walls: 2, lights: 1 });
      if (await gm.locator('.modal-overlay').count()) await escape(gm, gm.locator('.modal-overlay'));
      const stop = gm.getByRole('button', { name: /^Stop (looking|preview)$/ });
      if (await stop.isVisible()) await stop.click();
      expect(await gm.evaluate(() => window.matrixVTTClient.state.settings.active_map_id)).toBe(before);
    },
  },
  {
    name: 'writes an adventure of their own and starts it', who: 'GM', covers: ['guide-write'],
    run: async ({ gm, aria }) => {
      await gmTools(gm, 'Adventures', async (modal) => {
        await modal.getByRole('button', { name: 'New adventure' }).click();
        const form = gm.locator('#guide-editor-modal');
        await ready(form);
        await form.locator('#guide-name-input').fill('The long way home');
        await form.getByLabel('Title').first().fill('Rain');
        await form.getByLabel('Read-aloud text').first().fill('It rains on the road, and the bridge is out.');
        await form.getByRole('button', { name: /^(Save|Add) / }).last().click();
        await expect(form).toHaveCount(0);
        await modal.getByRole('button', { name: 'Start The long way home' }).click();
      });
      const card = aria.getByRole('region', { name: 'Adventure: The long way home' });
      await expect(card).toContainText('the bridge is out');
      await gmTools(gm, 'Adventures', (modal) => modal.getByRole('button', { name: 'Stop The long way home' }).click());
      await expect(card).toHaveCount(0);
    },
  },
  {
    name: 'plays on a phone: the views at the foot, a roll and a message', who: 'Player 2', covers: ['phone'],
    run: async ({ gm, sora }) => {
      const screen = await sora.context().newCDPSession(sora);
      await screen.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 0, mobile: false });
      const view = (name) => sora.getByRole('navigation', { name: 'Main views' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
      try {
        await view('Sheet');
        await expect(sora.locator('.full-sheet')).toContainText('Sora Moonwhisper');
        await view('Dice');
        await sora.getByRole('button', { name: 'Roll d12' }).click();
        await expect(story(gm)).toContainText(/Sora.* rolled 1d12/);
        await view('Story');
        await say(sora, 'Typed on the bus.');
        await expect(story(gm)).toContainText('Typed on the bus.');
        await view('Table');
        await expect(sora.locator('#map-canvas')).toBeVisible();
      } finally {
        await screen.send('Emulation.clearDeviceMetricsOverride');
      }
      await expect(sora.getByRole('navigation', { name: 'Your things' })).toBeVisible();
    },
  },
  {
    name: 'makes Player 2 a second GM in the room, who then has the GM tools', who: 'GM', covers: ['second-gm'],
    run: async ({ gm, sora }) => {
      // Only another Matrix app can take the role away, so that part goes to the server directly.
      const takeLevel = () => gm.evaluate(async (id) => {
        const { sdk, roomId } = { sdk: window.matrixVTTClient.clientManager._client.sdk, roomId: window.matrixVTTClient.clientManager.roomId };
        const levels = await sdk.getStateEvent(roomId, 'm.room.power_levels', '');
        const users = { ...levels.users };
        delete users[id];
        await sdk.sendStateEvent(roomId, 'm.room.power_levels', { ...levels, users });
      }, userId('player2'));
      const tools = await inClassic(sora) ? sora.getByRole('button', { name: 'Create new' })
        : sora.getByRole('navigation', { name: 'Your things' }).getByRole('button', { name: /^Maps & handouts/ });
      await expect(tools).toHaveCount(0);
      await openHeader(gm);
      await gm.getByRole('button', { name: /\d+ online/ }).click();
      await gm.getByRole('button', { name: /^Make .*player2.* a GM$/ }).click();
      await gm.getByRole('button', { name: 'Make GM', exact: true }).click();
      await expect(tools).toBeVisible();
      await takeLevel();
      await expect(tools).toHaveCount(0);
    },
  },
  {
    name: 'fetches everything from the server again', who: 'Player 1', covers: ['repair'],
    run: async ({ aria }) => {
      const count = () => aria.evaluate(() => window.matrixVTTClient.state.tokens.size);
      const before = await count();
      await settings(aria, 'about');
      await aria.getByText('Advanced: recovery and deletion').click();
      await aria.getByRole('button', { name: 'Reload from server' }).click();
      await aria.locator('[data-confirm]').click();
      await expect(aria.locator('.modal-overlay')).toHaveCount(0);
      await expect.poll(count).toBe(before);
    },
  },
  {
    name: 'changes the game system to Fate, and the players get its cards', who: 'GM', covers: ['system'],
    run: async ({ gm, aria }) => {
      await useSystem(gm, aria, 'fate');
      await take(aria, 'Cards');
      await expect(aria.locator('.hand')).toContainText('Approaches');
      await putBack(aria, 'Cards');
    },
  },
  {
    name: 'takes two fate points and writes an aspect', who: 'Player 1', covers: ['pools'],
    run: async ({ gm, aria }) => {
      const pool = aria.locator('.turn-pool').first();
      const points = async (page) => (await inState(page, 'characters', 'chr-aria')).fate_points ?? 0;
      const before = await points(aria);
      for (const n of [1, 2]) {
        await pool.getByRole('button', { name: 'Increase Fate Points' }).click();
        await expect.poll(() => points(gm)).toBe(before + n);
      }
      await take(aria, 'Sheet');
      const sheet = aria.getByRole('dialog', { name: 'Full sheet' });
      await sheet.getByLabel('Add an aspect…').fill('Quiet as a cat');
      await sheet.getByLabel('Add an aspect…').press('Enter');
      await expect.poll(async () => (await inState(gm, 'characters', 'chr-aria')).aspects).toContain('Quiet as a cat');
      await sheet.getByRole('button', { name: 'Close sheet' }).click();
    },
  },
  {
    name: 'rolls, then plays the aspect for 2 more', who: 'Player 1', covers: ['roll-bonus'],
    run: async ({ gm, aria }) => {
      const points = async () => (await inState(gm, 'characters', 'chr-aria')).fate_points;
      const before = await points();
      await take(aria, 'Cards');
      const hand = aria.locator('.hand');
      await hand.getByRole('region', { name: 'Approaches' }).locator('.hand-line__play').first().click();
      await expect(hand.getByRole('region', { name: 'Aspects' })).toContainText('Adds to your roll');
      await hand.getByRole('region', { name: 'Aspects' }).locator('.hand-line__play', { hasText: 'Quiet as a cat' }).click();
      await expect(story(gm)).toContainText(/invokes \[Quiet as a cat\] for \+2.*the new total is/);
      await expect.poll(points).toBe(before - 1);
      await putBack(aria, 'Cards');
    },
  },
  {
    name: 'changes back to 5e, and the characters are whole', who: 'GM',
    run: async ({ gm, aria, sora }) => {
      await useSystem(gm, aria, 'dnd5e');
      await take(aria, 'Cards');
      await expect(aria.locator('.hand')).toContainText('Shortsword');
      await putBack(aria, 'Cards');
      expect((await tokenOf(sora, 'chr-sora')).hp_max).toBe(36);
    },
  },
];
