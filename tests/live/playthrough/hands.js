/** What a person does at the table, by the controls they would use. */
import { expect } from '../fixtures/live.js';

/** Presses Escape until what is on top has gone. A dialog hears it a moment after it is drawn. */
export async function escape(page, open) {
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(open).toHaveCount(0, { timeout: 500 });
  }).toPass();
}

/** A form takes the focus a moment after it is drawn, and typing before that can land in the wrong field. */
export const ready = (form) => expect(form.locator(':focus')).toHaveCount(1);

/** Opens an object from the shelf. Its name goes on with the tool in hand. */
export async function take(page, name) {
  const thing = page.getByRole('navigation', { name: 'Your things' }).getByRole('button', { name: new RegExp(`^${name}`) });
  if ((await thing.getAttribute('aria-expanded')) !== 'true') await thing.click();
}

/** Puts back whatever lies open from the shelf. */
export async function putBack(page, name) {
  await page.getByRole('button', { name: `Close ${name}`, exact: true }).click();
}

export const inClassic = async (page) => (await page.locator('[data-shell="conversation"]').count()) > 0;

/** The menu opens from the campaign's card in the Table look, and from the foot of the left index in Classic. */
export const openMenu = (page) => page.locator('.campaign-plate__name, .left-index__menu-btn').click();

/** Create new, who is here, the shortcuts and the way out: Classic has them in its header, in view. */
export async function openHeader(page) {
  if (!(await inClassic(page))) await openMenu(page);
}

export async function menu(page, item) {
  await openMenu(page);
  await page.getByRole('menuitem', { name: item }).click();
}

export async function mapsManager(gm) {
  await menu(gm, 'Maps manager');
  return gm.locator('#maps-panel-modal');
}

/** Opens a tab of GM tools, runs `use` with it, and closes it. */
export async function gmTools(gm, tab, use) {
  await menu(gm, 'GM tools');
  const modal = gm.locator('#gm-panel-modal');
  await modal.getByRole('tab', { name: `Show ${tab}` }).click();
  await use(modal);
  await escape(gm, modal);
}

/** Classic's tools lie over the map, where they catch a press meant for it. */
export async function showTools(page, open) {
  const toggle = page.locator('#toggle-toolbar');
  if ((await toggle.getAttribute('aria-expanded')) !== String(open)) await toggle.click();
}

/** Classic keeps its tools under three tabs, and undo and zoom under More. */
const CLASSIC_NAMES = { Walls: /^Wall/, Lights: /^Light/, Paths: /^Connect/, [/^Line$/]: /^Line/, [/^Rectangle$/]: /^Rectangle/ };

async function classicTool(page, called) {
  const name = CLASSIC_NAMES[called] ?? called;
  const bar = page.getByRole('toolbar', { name: 'Drawing tools' });
  await showTools(page, true);
  for (const tab of await bar.getByRole('tab').all()) {
    await tab.click();
    const found = bar.locator('.draw-toolbar__content').getByRole('button', { name }).first();
    if (await found.isVisible()) return found.click();
  }
  await bar.getByRole('button', { name: 'More map actions' }).click();
  await page.locator('#map-more-menu').getByRole('menuitem', { name }).click();
  return page.keyboard.press('Escape');
}

export async function tool(page, name) {
  if (await inClassic(page)) return classicTool(page, name);
  await take(page, 'Map tools');
  return page.locator('.map-tray').getByRole('button', { name }).first().click();
}

/** Takes a tool to the map. The tray goes away by itself. */
export async function toMap(page, name) {
  await tool(page, name);
  if (await inClassic(page)) return showTools(page, false);
  return expect(page.locator('.map-tray')).toHaveCount(0);
}

export async function say(page, text) {
  await page.locator('#chat-input').fill(text);
  await page.locator('#chat-send').click();
  await expect(page.locator('#chat-input')).toHaveValue('');
}

export const story = (page) => page.locator('.notebook__page--story, .notebook [data-page="story"], .chronicle .log-panel__feed').first();

export const inState = (page, field, id) => page.evaluate(([f, i]) => window.matrixVTTClient.state[f].get(i) ?? null, [field, id]);

/** The middle of a cell on the screen. */
export const cellAt = (page, col, row) => page.evaluate(([c, r]) => {
  const { mapRenderer: mr, state } = window.matrixVTTClient.ui;
  const box = mr.stage.container().getBoundingClientRect();
  const px = state.map.cell_px;
  return [box.left + mr.panX + (c + 0.5) * px * mr.zoom, box.top + mr.panY + (r + 0.5) * px * mr.zoom];
}, [col, row]);

export async function tapCell(page, col, row) {
  await page.mouse.click(...await cellAt(page, col, row));
}

/** Panels that fold and maps that slide move the view. It is still once its place stays the same for 150 ms. */
export const viewIsStill = (page) => page.evaluate(async () => {
  const { mapRenderer: mr } = window.matrixVTTClient.ui;
  const place = () => [mr.panX, mr.panY, mr.zoom].join();
  for (let last = null; last !== place();) {
    last = place();
    await new Promise((done) => { setTimeout(done, 150); });
  }
});

/** The GM's answer to what a player asks for: `region` is Door or Travel. */
export async function answer(gm, region, reply) {
  const question = gm.getByRole('region', { name: region, exact: true });
  await question.getByRole('button', { name: reply, exact: true }).click();
  await expect(question).toHaveCount(0);
}

export async function dragCells(page, from, to) {
  await page.mouse.move(...await cellAt(page, ...from));
  await page.mouse.down();
  await page.mouse.move(...await cellAt(page, ...to), { steps: 8 });
  await page.mouse.up();
}

/** Selects a token as pressing its name card does, since papers may lie over it on the map. */
export const select = (page, tokenId) => page.evaluate((id) => window.matrixVTTClient.ui.mapRenderer.setSelectedToken(id), tokenId);

/** The token of a character, whose id the app made up. */
export const tokenOf = (page, sheetId) => page.evaluate(
  (id) => [...window.matrixVTTClient.state.tokens.values()].find((t) => t.sheet_id === id) ?? null, sheetId,
);

export const isMyTurn = (page, sheetId) => page.evaluate((id) => {
  const { initiative, tokens } = window.matrixVTTClient.state;
  return tokens.get(initiative.order[initiative.current_index]?.token_id)?.sheet_id === id;
}, sheetId);

/** Remembers the hit points of a character's token. The answer waits until they are higher. */
export async function watchHealing(page, sheetId) {
  const { hp_current: before } = await tokenOf(page, sheetId);
  return () => expect.poll(async () => (await tokenOf(page, sheetId)).hp_current).toBeGreaterThan(before);
}
