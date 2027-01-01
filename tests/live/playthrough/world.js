/** Part 3: the map. Fog, moving, marks, doors, tokens and pins. */
import { expect, userId } from '../fixtures/live.js';
import { answer, cellAt, dragCells, inState, putBack, select, take, tapCell, tokenOf, tool, toMap, viewIsStill } from './hands.js';

const sees = (page, id) => page.evaluate((tokenId) => {
  const { state } = window.matrixVTTClient;
  return state.tokens.has(tokenId) && state.isTokenVisibleToPlayer(state.tokens.get(tokenId));
}, id);
const place = async (page, sheet) => { const { col, row } = await tokenOf(page, sheet); return [col, row]; };
const bar = (page, action) => page.locator(`#token-action-bar [data-bar-action="${action}"]`);
const pointer = (page) => page.evaluate(() => window.matrixVTTClient.ui.setDrawTool('pointer'));
const count = (page, field) => page.evaluate((f) => { const c = window.matrixVTTClient.state[f]; return c.size ?? c.length; }, field);

export const WORLD = [
  {
    name: 'opens the fog over the hall, and the players see the orcs', who: 'GM', covers: ['fog'],
    run: async ({ gm, aria }) => {
      expect(await sees(aria, 'tok-orc-1')).toBe(false);
      await tool(gm, 'Fog');
      const strip = gm.getByRole('group', { name: 'Fog controls' });
      await strip.getByRole('button', { name: 'Reveal box' }).click();
      await expect(gm.locator('.tour-popover')).toHaveCount(0);
      await dragCells(gm, [15, 12], [5, 3]);
      await expect.poll(() => sees(aria, 'tok-orc-1')).toBe(true);
      expect(await sees(aria, 'tok-lieutenant')).toBe(false);
      await strip.getByRole('button', { name: 'Close fog controls' }).click();
    },
  },
  {
    name: 'looks at the map as the players do', who: 'GM', covers: ['view-as-player'],
    run: async ({ gm }) => {
      await tool(gm, 'Player view');
      await expect.poll(() => gm.evaluate(() => window.matrixVTTClient.ui.mapRenderer.viewAsPlayer ?? null)).not.toBe(false);
      await tool(gm, 'Player view');
      await putBack(gm, 'Map tools');
    },
  },
  {
    name: 'moves with the arrow keys, then takes it back and puts it again', who: 'Player 1', covers: ['move', 'undo'],
    run: async ({ gm, aria, ariaToken }) => {
      const [col, row] = await place(gm, 'chr-aria');
      await select(aria, ariaToken);
      await aria.locator('#map-canvas').focus();
      await aria.keyboard.press('ArrowLeft');
      await aria.keyboard.press('Enter');
      await expect.poll(() => place(gm, 'chr-aria')).toEqual([col - 1, row]);
      await aria.keyboard.press('Control+z');
      await expect.poll(() => place(gm, 'chr-aria')).toEqual([col, row]);
      await aria.keyboard.press('Control+y');
      await expect.poll(() => place(gm, 'chr-aria')).toEqual([col - 1, row]);
    },
  },
  {
    name: 'presses Move and taps where the character goes', who: 'Player 2', covers: ['token-bar'],
    run: async ({ gm, sora, soraToken }) => {
      await select(sora, soraToken);
      await bar(sora, 'move').click();
      await expect(sora.locator('.map-mode-banner')).toContainText('Tap where Sora');
      await tapCell(sora, 7, 9);
      await expect.poll(() => place(gm, 'chr-sora')).toEqual([7, 9]);
    },
  },
  {
    name: 'zooms in, and fits the map again', who: 'Player 1', covers: ['zoom'],
    run: async ({ aria }) => {
      const zoom = () => aria.evaluate(() => window.matrixVTTClient.ui.mapRenderer.zoom);
      const before = await zoom();
      await tool(aria, /^Zoom in/);
      await expect.poll(zoom).toBeGreaterThan(before);
      await tool(aria, /^Fit to screen/);
      await expect.poll(zoom).toBeCloseTo(before, 1);
    },
  },
  {
    name: 'measures round a corner to the orc, and the GM sees the line', who: 'Player 1', covers: ['measure'],
    run: async ({ gm, aria }) => {
      await toMap(aria, /^Measure/);
      await tapCell(aria, 7, 11);
      await aria.keyboard.down('Shift');
      await tapCell(aria, 10, 11);
      await aria.keyboard.up('Shift');
      await tapCell(aria, 10, 9);
      await expect.poll(() => gm.evaluate((id) => window.matrixVTTClient.ui.mapRenderer._remoteMeasures?.get(id)?.corners?.length, userId('player1'))).toBe(1);
      await pointer(aria);
    },
  },
  {
    name: 'points at a spot', who: 'GM', covers: ['ping'],
    run: async ({ gm, aria }) => {
      await aria.evaluate(() => {
        const mr = window.matrixVTTClient.ui.mapRenderer;
        const real = mr.addPing.bind(mr);
        window.__pings = 0;
        mr.addPing = (...args) => { window.__pings += 1; real(...args); };
      });
      await toMap(gm, /^Ping/);
      await tapCell(gm, 8, 11);
      await expect.poll(() => aria.evaluate(() => window.__pings)).toBeGreaterThan(0);
    },
  },
  {
    name: 'draws a line and a box on the map', who: 'Player 2', covers: ['draw'],
    run: async ({ gm, sora }) => {
      const before = await count(gm, 'drawings');
      for (const [name, from, to] of [[/^Line$/, [6, 11], [9, 11]], [/^Rectangle$/, [6, 6], [8, 8]]]) {
        await toMap(sora, name);
        await tapCell(sora, ...from);
        await tapCell(sora, ...to);
      }
      await expect.poll(() => count(gm, 'drawings')).toBe(before + 2);
      await pointer(sora);
    },
  },
  {
    name: 'marks the area of a spell', who: 'GM', covers: ['templates'],
    run: async ({ gm, aria }) => {
      const before = await count(aria, 'templates');
      await tool(gm, /^Template/);
      await gm.getByRole('group', { name: 'Template shape' }).getByRole('button', { name: /^Circle/ }).click();
      await expect(gm.locator('.map-tray')).toHaveCount(0);
      await tapCell(gm, 4, 10);
      await tapCell(gm, 6, 10);
      await expect.poll(() => count(aria, 'templates')).toBe(before + 1);
      await pointer(gm);
    },
  },
  {
    name: 'builds a wall', who: 'GM', covers: ['walls'],
    run: async ({ gm, aria }) => {
      const before = await count(aria, 'walls');
      await toMap(gm, 'Walls');
      await tapCell(gm, 12.5, 10.5);
      await tapCell(gm, 15.5, 10.5);
      await expect.poll(() => count(aria, 'walls')).toBe(before + 1);
      await pointer(gm);
    },
  },
  {
    name: 'sets a door in the wall, hides it from the players and shows it', who: 'GM', covers: ['doors'],
    run: async ({ gm, aria, picture }) => {
      const before = await count(aria, 'walls');
      const known = await gm.evaluate(() => [...window.matrixVTTClient.state.walls.keys()]);
      await toMap(gm, 'Walls');
      await gm.getByRole('group', { name: 'What to draw' }).getByRole('button', { name: 'Door' }).click();
      await viewIsStill(gm);
      await tapCell(gm, 13.5, 10.5);
      await tapCell(gm, 14.5, 10.5);
      // The door, and the wall in two pieces.
      await expect.poll(() => count(aria, 'walls')).toBe(before + 2);
      await pointer(gm);
      const id = await gm.evaluate((old) => [...window.matrixVTTClient.state.walls.values()].find((w) => w.is_portal && !old.includes(w.id)).id, known);
      const shown = async () => (await inState(aria, 'walls', id)).players_see;
      expect(await shown()).toBe(true);
      await viewIsStill(gm);
      await picture(gm, 'GM, a door in a wall');
      for (const [item, seen] of [['Hide from Players', false], ['Show to Players', true]]) {
        await gm.mouse.click(...await cellAt(gm, 14, 10.5), { button: 'right' });
        await gm.getByRole('menuitem', { name: item }).click();
        await expect.poll(shown).toBe(seen);
      }
    },
  },
  {
    name: 'asks for the cellar door, and the GM says no, then yes', who: 'Player 1', covers: ['ask-door'],
    run: async ({ gm, aria, sora, picture }) => {
      const open = async (page) => (await inState(page, 'walls', 'door-cellar')).is_open;
      await select(aria, null);
      await viewIsStill(aria);
      for (const reply of ['No', 'Yes']) {
        await tapCell(aria, 15.5, 6);
        await expect(aria.getByText('Sent to the GM: you ask to open a door.').first()).toBeVisible();
        if (reply === 'No') await picture(gm, 'GM, a player asks for a door');
        await answer(gm, 'Door', reply);
        for (const page of [aria, sora]) await expect.poll(() => open(page)).toBe(reply === 'Yes');
      }
    },
  },
  {
    name: 'puts down a light', who: 'GM', covers: ['lights'],
    run: async ({ gm, aria }) => {
      const before = await count(aria, 'lights');
      await toMap(gm, 'Lights');
      await tapCell(gm, 3, 6);
      const save = gm.getByRole('dialog').getByRole('button', { name: /^(Save|Add|Place)/ });
      if (await save.isVisible()) await save.click();
      await expect.poll(() => count(aria, 'lights')).toBe(before + 1);
      await pointer(gm);
    },
  },
  {
    name: 'adds a wolf to the map', who: 'GM', covers: ['add-token'],
    run: async (t) => {
      const { gm, aria } = t;
      await toMap(gm, 'Token');
      await tapCell(gm, 8, 9);
      const form = gm.getByRole('dialog');
      await form.getByLabel(/^Name/).fill('Wolf');
      await form.getByRole('button', { name: /^(Add|Save|Place|Create)/ }).last().click();
      await expect.poll(() => aria.evaluate(() => [...window.matrixVTTClient.state.tokens.values()].some((x) => x.name === 'Wolf'))).toBe(true);
      t.wolf = await gm.evaluate(() => [...window.matrixVTTClient.state.tokens.values()].find((x) => x.name === 'Wolf').id);
    },
  },
  {
    name: 'hides the wolf, shows it, and removes it', who: 'GM', covers: ['token-tools'],
    run: async ({ gm, aria, wolf }) => {
      await select(gm, wolf);
      await bar(gm, 'hide').click();
      await expect.poll(() => sees(aria, wolf)).toBe(false);
      await bar(gm, 'hide').click();
      await expect.poll(() => sees(aria, wolf)).toBe(true);
      await gm.locator('[data-bar-more]').click();
      await gm.getByRole('menuitem', { name: 'Remove Token' }).click();
      await gm.locator('[data-confirm]').click();
      await expect.poll(() => inState(aria, 'tokens', wolf)).toBeNull();
    },
  },
];
