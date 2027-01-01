/** The Table look on a phone: views, drawers, day one, touch sizes, and axe in dark and by day. */
import { test, expect } from './fixtures/logged-in.js';
import AxeBuilder from '@axe-core/playwright';
import { A11Y_OPTIONS } from './fixtures/a11y-tags.js';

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

const violations = async (page) => (await new AxeBuilder({ page }).options(A11Y_OPTIONS).analyze())
  .violations.filter((v) => BLOCKING.has(v.impact)).map((v) => `${v.id}: ${v.nodes[0].target.join(' ')}`);

/** The name of a person takes presses for its whole row. */
const smallButtons = (page) => page.evaluate(() => [...document.querySelectorAll('[data-shell="table"] button')]
  .map((el) => ({ name: el.ariaLabel || el.textContent, box: (el.matches('.person__name') ? el.closest('.person') : el).getBoundingClientRect() }))
  .filter(({ box }) => box.width > 2 && box.right > 0 && box.left < innerWidth && (box.width < 43.5 || box.height < 43.5))
  .map(({ name, box }) => `${name} ${Math.round(box.width)}x${Math.round(box.height)}`));

const pane = (page, name) => page.getByRole('navigation', { name: 'Main views' }).getByRole('button', { name });

for (const theme of ['dark', 'light']) {
  test(`every pane passes axe and fits the screen, ${theme} theme`, async ({ page }) => {
    await openTable(page, theme);
    for (const name of ['Table', 'Story', 'Sheet', 'Dice', 'Things']) {
      const button = pane(page, name);
      await button.click();
      await expect(button).toHaveAttribute(name === 'Dice' || name === 'Things' ? 'aria-expanded' : 'aria-current', name === 'Dice' || name === 'Things' ? 'true' : 'page');
      expect(await violations(page)).toEqual([]);
      expect(await smallButtons(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    }
  });

  test(`a new player picks a character, ${theme} theme`, async ({ page }) => {
    await openTable(page, theme);
    await dayOne(page, false);
    await page.locator('.room-notice').getByRole('button', { name: 'Got it' }).click();
    const first = page.getByRole('button', { name: /^Brenna Oakhand/ });
    await expect(first).toBeInViewport({ ratio: 1 });
    expect(await violations(page)).toEqual([]);
    expect(await smallButtons(page)).toEqual([]);
    await first.click();
    await expect(page.locator('.phone-turn').getByRole('button', { name: /^Axe/ })).toBeVisible();
    await pane(page, 'Sheet').click();
    await expect(page.locator('.full-sheet')).toContainText('Brenna Oakhand');
  });
}

/** The painted style of the first match, and of its ::before. */
const paint = (locator, pseudo) => locator.evaluate((el, name) => {
  const { color, backgroundColor, borderImageSource, borderTopWidth } = getComputedStyle(el, name);
  return { color, backgroundColor, borderImageSource, borderTopWidth };
}, pseudo);

test('the chosen view is a pressed main button, and the menu comes up from the foot', async ({ page }) => {
  await openTable(page, 'light');
  await pane(page, 'Story').click();
  expect((await paint(pane(page, 'Story'))).borderImageSource).toContain('main-down.webp');
  expect((await paint(pane(page, 'Table'))).borderImageSource).toBe('none');
  await page.locator('.campaign-plate__name').click();
  // It slides in.
  await expect.poll(async () => {
    const box = await page.locator('.floating-popup').boundingBox();
    return [Math.round(box.width), Math.round(box.y + box.height)];
  }).toEqual([390, 844]);
});

test('the guide is a sheet of paper with the table around it', async ({ page }) => {
  await openTable(page, 'light');
  await pane(page, 'Things').click();
  await page.locator('.phone-drawer').getByRole('button', { name: 'Guide' }).click();
  const guide = page.locator('.floating-popup');
  expect((await paint(guide)).borderImageSource).toContain('open-sheet.webp');
  expect((await guide.boundingBox()).x).toBeGreaterThan(0);
  expect(await violations(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('the name of an open part of the sheet can be read on its bar', async ({ page }) => {
  await openTable(page, 'light');
  await page.evaluate(() => window.matrixVTTClient.state.updateSettings({ ...window.matrixVTTClient.state.settings, system: 'dnd5e' }));
  await pane(page, 'Sheet').click();
  await page.locator('.full-sheet').getByRole('button', { name: 'Aria Blackwood', exact: true }).click();
  const bar = page.locator('.full-sheet summary.section-header').first();
  if (!await bar.evaluate((el) => el.parentElement.open)) await bar.click();
  const token = (name) => page.locator('.full-sheet').evaluate((el, n) => {
    const probe = el.appendChild(document.createElement('i'));
    probe.style.color = `var(${n})`;
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, name);
  const inks = [await token('--table-on-bar'), await token('--table-bar')];
  // Its colour changes over a moment.
  await expect.poll(async () => {
    const { color, backgroundColor } = await paint(bar);
    return [color, backgroundColor];
  }).toEqual(inks);
});

test('High Contrast draws the sheet with a thin edge', async ({ page }) => {
  await openTable(page, 'high-contrast');
  await pane(page, 'Sheet').click();
  expect(parseFloat((await paint(page.locator('.full-sheet'), '::before')).borderTopWidth)).toBeLessThan(2);
  expect(await violations(page)).toEqual([]);
});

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
  await pane(page, 'Dice').click();
  await page.getByRole('button', { name: 'Options' }).click();
  const box = await page.getByRole('button', { name: 'Add d8' }).boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
});

test('a swipe along the turn order scrolls the cards and leaves the order alone', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The swipe is sent as real touch input through the Chromium DevTools protocol');
  await openTable(page);
  const ids = Array.from({ length: 10 }, (_, i) => ['tok-aria', 'tok-orc'][i] ?? `tok-${i}`);
  const names = ids.map((_, i) => ['Aria Blackwood', 'Orc War Boss'][i] ?? `Goblin ${i}`);
  await page.evaluate(async ([fighters, tokens]) => {
    const { state } = window.matrixVTTClient;
    for (const [i, name] of fighters.entries()) {
      const id = tokens[i];
      if (!state.tokens.has(id)) {
        await state.updateToken(id, { id, name, type: 'npc', map_id: 'playwright-map', sheet_id: null, col: 2 + i, row: 8, size: 1, visible: true, hp_max: 7, hp_current: 7 });
      }
    }
    await state.updateInitiative({
      active: true, round: 1, current_index: 0,
      order: fighters.map((name, i) => ({
        id: `i-${i}`, token_id: tokens[i], name, initiative: 20 - i, hp_current: 7, hp_max: 7,
      })),
    });
  }, [names, ids]);
  const orderIds = () => page.evaluate(() => window.matrixVTTClient.state.initiative.order.map((e) => e.id));
  const before = await orderIds();
  expect(before).toHaveLength(10);

  const cards = page.locator('.turn-cards');
  await expect(cards.locator('.combat-init-strip__row')).toHaveCount(10);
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

/** Names of the parts that something else covers, or that end outside their box. */
const covered = (locator) => locator.evaluateAll((els) => els.filter((el) => {
  el.scrollIntoView({ block: 'center' });
  const { left, right, top, bottom } = el.getBoundingClientRect();
  const middle = (top + bottom) / 2;
  return [left + 3, (left + right) / 2, right - 3].some((x) => !el.contains(document.elementFromPoint(x, middle)));
}).map((el) => el.ariaLabel || el.textContent));

for (const [size, viewport] of [['a small phone', { width: 320, height: 640 }], ['200% zoom', { width: 640, height: 400 }]]) {
  test.describe(size, () => {
    test.use({ viewport });

    test('every map tool can be pressed, and the name of an open thing is in view', async ({ page }) => {
      await openTable(page);
      const open = async (name) => {
        await pane(page, 'Things').click();
        await page.locator('.phone-drawer').getByRole('button', { name, exact: true }).click();
      };
      await open('Map tools');
      await expect(page.locator('.map-tool').first()).toBeVisible();
      expect(await covered(page.locator('.map-tool'))).toEqual([]);
      await open('People');
      await expect(page.locator('.open-thing__label')).toBeInViewport({ ratio: 1 });
      const name = page.getByRole('region', { name: 'People' }).getByRole('button', { name: 'Aria Blackwood', exact: true });
      expect(await name.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    });

    test('nothing lies over the bar of the selected token', async ({ page }) => {
      await openTable(page);
      await page.evaluate(() => {
        const { state } = window.matrixVTTClient;
        state.initiative = { active: true, round: 1, current_index: 0, order: [{ id: 'i-aria', token_id: 'tok-aria', name: 'Aria', initiative: 15, hp_current: 30, hp_max: 30 }] };
        state.selectedToken = 'tok-aria';
      });
      await expect(page.locator('.token-action-bar')).toBeVisible();
      expect(await covered(page.locator('.token-action-bar .dbt'))).toEqual([]);
    });

    test('the message line has room for words, and Settings hides nothing under its buttons', async ({ page }) => {
      await openTable(page);
      await pane(page, 'Story').click();
      expect((await page.locator('#chat-input').boundingBox()).width).toBeGreaterThan(200);
      await page.locator('.campaign-plate__name').click();
      await page.getByRole('menuitem', { name: /^Settings/ }).click();
      const actions = page.locator('.settings-actions');
      await expect(actions).toBeVisible();
      expect((await paint(actions)).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    });
  });
}
