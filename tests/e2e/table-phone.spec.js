/** The Table look on a phone: panes, lowering, day one, touch sizes, and axe by evening and by day. */
import { test, expect } from './fixtures/logged-in.js';
import AxeBuilder from '@axe-core/playwright';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const BLOCKING = new Set(['critical', 'serious', 'moderate']);

async function openTable(page, theme = 'dark') {
  await page.addInitScript((t) => {
    localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table', theme: t }));
  }, theme);
  await page.goto('app.html');
  await expect(page.locator('[data-shell="table"]')).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !!window.matrixVTTClient?.state, null, { timeout: 15_000 });
  await expect(page.locator('#map-canvas canvas').first()).toBeVisible();
}

/** A campaign without a map or characters, seen by its GM alone or by a new player. */
const dayOne = (page, isGM) => page.evaluate(async (gm) => {
  const { state } = window.matrixVTTClient;
  const me = state.widgetManager.userId;
  await state.updateSettings({ ...state.settings, system: 'dnd5e' });
  for (const id of [...state.characters.keys()]) state.yjs.charactersMap.delete(id);
  for (const id of [...state.tokens.keys()]) state.yjs.tokensMap.delete(id);
  await state.switchMap(null);
  state.roomMembers = [{ userId: me }, ...(gm ? [] : [{ userId: '@sam:hs' }])];
  if (!gm) state.powerLevels = { ...state.powerLevels, users: { [me]: 0 } };
  state.settings = { ...state.settings };
}, isGM);

const violations = async (page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze())
  .violations.filter((v) => BLOCKING.has(v.impact)).map((v) => `${v.id}: ${v.nodes[0].target.join(' ')}`);

const smallButtons = (page) => page.evaluate(() => [...document.querySelectorAll('[data-shell="table"] button')]
  .map((el) => ({ name: el.ariaLabel || el.textContent, box: el.getBoundingClientRect() }))
  .filter(({ box }) => box.width > 2 && box.right > 0 && box.left < innerWidth && (box.width < 40 || box.height < 40))
  .map(({ name, box }) => `${name} ${Math.round(box.width)}x${Math.round(box.height)}`));

const pane = (page, name) => page.getByRole('navigation', { name: 'Main views' }).getByRole('button', { name });

for (const theme of ['dark', 'light']) {
  test(`every pane passes axe and fits the screen, ${theme} theme`, async ({ page }) => {
    await openTable(page, theme);
    for (const name of ['Table', 'Book', 'Screen']) {
      await pane(page, name).click();
      await expect(pane(page, name)).toHaveAttribute('aria-current', 'page');
      expect(await violations(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    }
  });

  test(`a new player picks a character, ${theme} theme`, async ({ page }) => {
    await openTable(page, theme);
    await dayOne(page, false);
    const first = page.getByRole('button', { name: /^Brenna Oakhand/ });
    await expect(first).toBeInViewport({ ratio: 1 });
    expect(await violations(page)).toEqual([]);
    expect(await smallButtons(page)).toEqual([]);
    await first.click();
    await expect(page.getByRole('button', { name: /^Axe/ })).toBeVisible();
    await pane(page, 'Sheet').click();
    await expect(page.getByRole('region', { name: 'Sheet of Brenna Oakhand' })).toBeVisible();
  });
}

test('a GM begins in the book, then is asked to invite', async ({ page }) => {
  await openTable(page);
  await dayOne(page, true);
  expect(await violations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Use a sample opening' }).click();
  await expect(page.locator('.notebook')).toContainText('The steps end at a low stone room');
  await expect(page.getByRole('heading', { name: 'Invite your players' })).toBeVisible();
});

test('the dice in Options are big enough to touch', async ({ page }) => {
  await openTable(page);
  await page.getByRole('button', { name: 'Options' }).click();
  const box = await page.getByRole('button', { name: 'Pick d8' }).boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
});

test('a swipe along the turn order scrolls the cards and leaves the order alone', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The swipe is sent as real touch input through the Chromium DevTools protocol');
  await openTable(page);
  const names = ['Aria Blackwood', 'Orc War Boss', 'Goblin Scout', 'Cave Spider'];
  await page.evaluate(async (fighters) => {
    const { state } = window.matrixVTTClient;
    for (const [i, name] of fighters.entries()) {
      const id = ['tok-aria', 'tok-orc', 'tok-gob', 'tok-spider'][i];
      if (!state.tokens.has(id)) {
        await state.updateToken(id, { id, name, type: 'npc', map_id: 'playwright-map', sheet_id: null, col: 2 + i, row: 8, size: 1, visible: true, hp_max: 7, hp_current: 7 });
      }
    }
    await state.updateInitiative({
      active: true, round: 1, current_index: 0,
      order: fighters.map((name, i) => ({
        id: `i-${i}`, token_id: ['tok-aria', 'tok-orc', 'tok-gob', 'tok-spider'][i], name, initiative: 20 - i, hp_current: 7, hp_max: 7,
      })),
    });
  }, names);
  const orderIds = () => page.evaluate(() => window.matrixVTTClient.state.initiative.order.map((e) => e.id));
  const before = await orderIds();
  expect(before).toHaveLength(4);

  const cards = page.locator('.turn-cards');
  await expect(cards.locator('.combat-init-strip__row')).toHaveCount(4);
  const scrollOf = () => cards.evaluate((el) => ({ left: el.scrollLeft, room: el.scrollWidth - el.clientWidth }));
  expect((await scrollOf()).room).toBeGreaterThan(0);

  const box = await cards.locator('.combat-init-strip__row').nth(1).boundingBox();
  const y = box.y + box.height / 2;
  const from = box.x + box.width / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  await touch('touchStart', from);
  for (let step = 1; step <= 8; step++) await touch('touchMove', from - step * 15);
  await touch('touchEnd');

  await expect.poll(async () => (await scrollOf()).left).toBeGreaterThan(0);
  expect(await orderIds()).toEqual(before);
});
