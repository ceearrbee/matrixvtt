/** The tour, the first-use hints and the guide of the Table look, for a GM and a player, on a desktop and a phone. */
import { test, expect } from './fixtures/logged-in.js';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

const RULESET = JSON.parse(readFileSync('src/content/rulesets/dnd5e.json', 'utf8'));
const ME = '@playwright:fake.matrix.test';
const BLOCKING = new Set(['critical', 'serious', 'moderate']);
const TITLES = {
  GM: ['The middle', 'Your screen', 'Maps and handouts', 'Dice', 'The story', 'Menu and guide'],
  player: ['The middle', 'Your sheet', 'Your cards', 'Dice', 'The story', 'Menu and guide'],
};

async function openTable(page, { role, theme = 'dark' }) {
  await page.addInitScript(([t, me]) => {
    localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table', theme: t }));
    localStorage.setItem(`vtt:readable-notice-seen:!playwright-room:fake.matrix.test::${me}`, '1');
    if (!sessionStorage.getItem('prepared')) localStorage.removeItem(`vtt:tour-seen::${me}`);
    sessionStorage.setItem('prepared', '1');
  }, [theme, ME]);
  await page.goto('app.html');
  await page.waitForFunction(() => !!window.matrixVTTClient?.state?.characters?.size, null, { timeout: 15_000 });
  await page.evaluate(async ([player, me, ruleset]) => {
    const { state } = window.matrixVTTClient;
    await state.updateSettings({ ...state.settings, system: 'dnd5e', systemConfig: ruleset });
    await state.updateCharacter('chr-aria', {
      ...state.characters.get('chr-aria'), player_user_id: me, attributes: { str: 10, dex: 14, con: 12, int: 17, wis: 13, cha: 8 },
      actions: [{ name: 'Quarterstaff', attack_bonus: 4, damage: '1d6+2' }],
    });
    if (player) {
      await window.matrixVTTClient.ui.toggleFog();
      state.powerLevels = { ...state.powerLevels, users: { [me]: 0 } };
      state.roomMembers = [{ userId: me }, { userId: '@gm:fake.matrix.test' }];
    }
    state.settings = { ...state.settings };
  }, [role === 'player', ME, RULESET]);
  await expect(page.locator(role === 'player' ? '.seat' : '.gm-screen')).toBeVisible();
}

const violations = async (page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze())
  .violations.filter((v) => BLOCKING.has(v.impact)).map((v) => `${v.id}: ${v.nodes[0].target.join(' ')}`);

const popover = (page) => page.locator('.tour-popover');

/** Walks the tour and checks that each popover and what it points at are on screen. */
async function walk(page, titles, each = async (_title) => {}) {
  for (const [i, title] of titles.entries()) {
    await expect(popover(page)).toContainText(`${i + 1} of ${titles.length}`);
    await expect(popover(page).getByRole('heading')).toHaveText(title);
    await expect(page.locator('[data-tour-active]')).toBeInViewport();
    await expect(popover(page)).toBeInViewport({ ratio: 1 });
    await each(title);
    await popover(page).getByRole('button', { name: i === titles.length - 1 ? 'Done' : 'Next' }).click();
  }
  await expect(popover(page)).toHaveCount(0);
}

for (const [size, viewport] of /** @type {const} */ ([['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]])) {
  for (const role of /** @type {const} */ (['GM', 'player'])) {
    test(`a ${role} takes the offered tour on a ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openTable(page, { role });
      await page.getByRole('region', { name: 'Tour offer' }).getByRole('button', { name: 'Start tour' }).click();
      await walk(page, TITLES[role], async (title) => {
        const shots = process.env.TOUR_SHOTS;
        if (!shots) return;
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${shots}/${role}-${size}-${title.replaceAll(' ', '-')}.png` });
      });
      await page.reload();
      await expect(page.locator('[data-shell="table"]')).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole('region', { name: 'Tour offer' })).toHaveCount(0);
    });
  }
}

for (const theme of ['dark', 'light']) {
  test(`the offer and the tour pass axe, ${theme} theme`, async ({ page }) => {
    await openTable(page, { role: 'player', theme });
    await expect(page.getByRole('region', { name: 'Tour offer' })).toBeVisible();
    expect(await violations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Start tour' }).click();
    await expect(popover(page)).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
}

test('the menu starts the tour again', async ({ page }) => {
  await openTable(page, { role: 'GM' });
  await page.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: /, menu$/ }).click();
  await page.getByRole('menuitem', { name: 'Take the tour' }).click();
  await walk(page, TITLES.GM);
});

const gotIt = (page) => popover(page).getByRole('button', { name: 'Got it' });

async function startFight(page) {
  await page.evaluate(() => {
    window.matrixVTTClient.state.initiative = {
      active: true, round: 1, current_index: 0,
      order: [
        { id: 'i-aria', token_id: 'tok-aria', character_id: 'chr-aria', name: 'Aria Blackwood', initiative: 15 },
        { id: 'i-orc', token_id: 'tok-orc', character_id: 'npc-orc', name: 'Orc War Boss', initiative: 9 },
      ],
    };
  });
}

/** Walks one hint and returns its titles. */
async function readHint(page, name) {
  const titles = [];
  for (;;) {
    await expect(popover(page)).toBeInViewport({ ratio: 1 });
    await expect(page.locator('[data-tour-active]')).toBeInViewport();
    titles.push(await popover(page).getByRole('heading').textContent());
    if (process.env.TOUR_SHOTS) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${process.env.TOUR_SHOTS}/hint-${name}-${titles.length}.png` });
    }
    if (await gotIt(page).isVisible()) break;
    await popover(page).getByRole('button', { name: 'Next' }).click();
  }
  await gotIt(page).click();
  return titles;
}

for (const [size, viewport] of /** @type {const} */ ([['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]])) {
  const phone = size === 'phone';

  test(`a player gets the map hint, then the fight hint, on a ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openTable(page, { role: 'player' });
    await page.getByRole('button', { name: 'Not now' }).click();
    expect(await readHint(page, `player-map-${size}`)).toEqual(['Your token', 'Map tools']);
    await expect(popover(page)).toHaveCount(0);
    await startFight(page);
    expect(await readHint(page, `player-fight-${size}`)).toEqual(['Turn order', 'End turn', 'Cards in a fight']);
    await expect(popover(page)).toHaveCount(0);
  });

  test(`a GM gets a hint for the map, a creature, the fog and a fight on a ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openTable(page, { role: 'GM' });
    await page.getByRole('button', { name: 'Not now' }).click();
    expect(await readHint(page, `GM-map-${size}`)).toEqual(phone ? ['Map tools'] : ['Add to this map', 'Room for the map']);
    await page.evaluate(async () => {
      const { state } = window.matrixVTTClient;
      await state.updateNPC('npc-orc', { ...state.npcs.get('npc-orc'), actions: [{ name: 'Greataxe', attack_bonus: 5, damage: '1d12+3' }] });
      state.selectedNPCId = 'npc-orc';
    });
    expect(await readHint(page, `GM-creature-${size}`)).toEqual(['What it can do']);
    if (phone) {
      await page.getByRole('button', { name: 'Map tools' }).click();
    } else {
      await page.getByRole('tab', { name: 'Map' }).click();
    }
    await page.getByRole('button', { name: 'Fog', exact: true }).click();
    expect(await readHint(page, `GM-fog-${size}`)).toEqual(['Fog on or off', 'Reveal or hide a box', 'Brush size']);
    await page.getByRole('button', { name: 'Close fog controls' }).click();
    await startFight(page);
    expect(await readHint(page, `GM-fight-${size}`)).toEqual(['Turn order', 'Turn controls', 'End turn']);
  });
}

const guide = (page) => page.getByRole('dialog', { name: 'Guide' });

async function openGuide(page) {
  await page.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: /, menu/ }).click();
  await page.getByRole('menuitem', { name: 'Guide' }).click();
  await expect(guide(page).getByRole('searchbox')).toBeVisible();
}

const shoot = async (page, name) => {
  if (process.env.TOUR_SHOTS) await page.screenshot({ path: `${process.env.TOUR_SHOTS}/${name}.png` });
};

for (const [size, viewport] of /** @type {const} */ ([
  ['desktop', { width: 1280, height: 800 }], ['middle', { width: 900, height: 800 }], ['phone', { width: 390, height: 844 }],
])) {
  for (const role of /** @type {const} */ (['GM', 'player'])) {
    test(`every Show me in the guide of a ${role} finds its control, ${size}`, async ({ page, browserName }) => {
      // The 92-topic walk outlasts 4 minutes in software-painted WebKit on CI; Chromium and Firefox cover it.
      test.skip(browserName === 'webkit', 'too slow in CI WebKit');
      test.setTimeout(120_000);
      await page.setViewportSize(viewport);
      await openTable(page, { role });
      await startFight(page);
      await openGuide(page);
      await shoot(page, `guide-${role}-${size}-chapters`);

      const chapters = await guide(page).locator('.guide__chapter').allTextContents();
      let shown = 0;
      for (const chapter of chapters) {
        await guide(page).getByRole('button', { name: chapter, exact: true }).click();
        for (const title of await guide(page).locator('.guide-topic__title').allTextContents()) {
          const topic = guide(page).getByRole('button', { name: title, exact: true });
          await topic.click();
          const showMe = guide(page).getByRole('button', { name: 'Show me' });
          if (shown === 0) await shoot(page, `guide-${role}-${size}-topic`);
          if (!(await showMe.isVisible())) continue;
          await showMe.click();
          await expect(page.locator('[data-tour-active]'), title).toBeInViewport();
          await expect(popover(page)).toBeInViewport({ ratio: 1 });
          if (shown === 0) await shoot(page, `guide-${role}-${size}-show`);
          await popover(page).getByRole('button', { name: 'Back to guide' }).click();
          await expect(topic).toBeFocused();
          shown += 1;
        }
        await guide(page).getByRole('button', { name: 'All chapters' }).click();
      }
      expect(shown).toBeGreaterThan(20);
    });
  }
}

for (const theme of ['dark', 'light']) {
  test(`the guide passes axe, ${theme} theme`, async ({ page }) => {
    await openTable(page, { role: 'GM', theme });
    await openGuide(page);
    expect(await violations(page)).toEqual([]);
    await guide(page).getByRole('button', { name: 'Dice', exact: true }).click();
    await guide(page).getByRole('button', { name: 'Throw dice' }).click();
    await shoot(page, `guide-axe-${theme}`);
    expect(await violations(page)).toEqual([]);
  });
}

test('a pinned guide stays open while someone tries a step', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openTable(page, { role: 'GM' });
  await openGuide(page);
  await guide(page).getByRole('button', { name: 'Pin open' }).click();
  await page.getByRole('tab', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'Measure tool (M)' }).click();
  await expect(guide(page)).toBeVisible();
  await guide(page).getByRole('button', { name: 'Close' }).click();
  await expect(guide(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /, menu/ })).toBeFocused();
});

test('a phone offers the speaking modes, the tone, a scene and the long post', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openTable(page, { role: 'GM' });
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(popover(page)).toBeVisible();
  await page.getByRole('button', { name: 'Book', exact: true }).click();
  await expect(popover(page)).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Chat message input' }).click();
  for (const name of ['Say', 'Out of character']) await expect(page.getByRole('radio', { name, exact: true })).toBeInViewport({ ratio: 1 });
  for (const name of ['Start a scene', 'Open full editor for a long post']) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  await page.getByRole('radio', { name: 'Describe' }).click();
  await expect(page.getByRole('textbox', { name: 'Chat message input' })).toHaveAttribute('placeholder', 'Describe');
  await shoot(page, 'phone-composer');
});
