/**
 * The Table look in a real browser: the book or the map by room state, a
 * half-written message that survives the change, paper dialogs, and axe by
 * evening and by day. `.shell` is Classic's marker, so this spec waits for
 * the Table root itself.
 */
import { test, expect } from './fixtures/logged-in.js';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

const A11Y_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const BLOCKING = new Set(['critical', 'serious', 'moderate']);

// The edge folder and the book beside the map are the desktop layout. table-phone.spec.js covers the phone.
test.use({ viewport: { width: 1280, height: 800 } });

async function openTable(page, theme = 'dark') {
  await page.addInitScript((t) => {
    localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table', theme: t }));
  }, theme);
  await page.goto('app.html');
  await expect(page.locator('[data-shell="table"]')).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !!window.matrixVTTClient?.state, null, { timeout: 15_000 });
  await expect(page.locator('#map-canvas canvas').first()).toBeVisible();
}

const select = (page, tokenId, sheetKey, sheetId) => page.evaluate(([token, key, sheet]) => {
  const { state } = window.matrixVTTClient;
  state.selectedToken = token;
  state[key] = sheet;
}, [tokenId, sheetKey, sheetId]);

const startFight = (page) => page.evaluate(() => {
  window.matrixVTTClient.state.initiative = {
    active: true, round: 1, current_index: 0,
    order: [
      { id: 'i-aria', token_id: 'tok-aria', name: 'Aria Blackwood', initiative: 15, hp_current: 30, hp_max: 30 },
      { id: 'i-orc', token_id: 'tok-orc', name: 'Orc War Boss', initiative: 9, hp_current: 12, hp_max: 25 },
    ],
  };
});

const RULESET = JSON.parse(readFileSync('src/content/rulesets/dnd5e.json', 'utf8'));

/** Turns the GM of the fixture into the player of Aria. */
const becomePlayer = (page) => page.evaluate(async () => {
  const { state } = window.matrixVTTClient;
  const me = state.widgetManager.userId;
  await state.updateCharacter('chr-aria', { ...state.characters.get('chr-aria'), player_user_id: me });
  state.powerLevels = { ...state.powerLevels, users: { [me]: 0 } };
  state.settings = { ...state.settings };
});

/** Gives the room a ruleset, and Aria an attack and one spell without a slot left. */
async function dealCards(page) {
  await page.evaluate(async (ruleset) => {
    const { state } = window.matrixVTTClient;
    await state.updateSettings({ ...state.settings, systemConfig: ruleset });
    state.yjs.spellsMap.set('sp-ward', { id: 'sp-ward', name: 'Ward', level: 1, casting_time: '1 reaction' });
    const aria = state.characters.get('chr-aria');
    await state.updateCharacter('chr-aria', {
      ...aria, attributes: { str: 8, dex: 14, con: 12, int: 16, wis: 10, cha: 13 },
      actions: [{ name: 'Quarterstaff', attack_bonus: 4, damage: '1d6+2', damage_type: 'bludgeoning' }],
      spell_ids: ['sp-ward'], spell_slots: { 1: { total: 2, used: 2 } },
    });
  }, RULESET);
  await select(page, 'tok-aria', 'selectedCharacterId', 'chr-aria');
  await becomePlayer(page);
  await expect(page.locator('.hand__piles')).toBeVisible();
}

const putMapAway = (page) => page.evaluate(() => {
  window.matrixVTTClient.state.yjs.mapsMap.delete('playwright-map');
});

async function blockingViolations(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
  return violations.filter((v) => BLOCKING.has(v.impact))
    .map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('; ')}`);
}

test.describe('Table look', () => {
  test('a half-written message keeps its text and focus when the map goes away', async ({ page }) => {
    await openTable(page);
    const input = page.locator('#chat-input');
    await input.fill('Rain since noon');
    await putMapAway(page);
    await expect(page.locator('.notebook')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#map-canvas')).toHaveCount(0);
    await expect(page.locator('.edge-folder')).toHaveCount(0);
    await expect(input).toHaveValue('Rain since noon');
    await expect(input).toBeFocused();
  });

  test('the Add menu opens past the folder tabs, and More lists zoom', async ({ page }) => {
    await openTable(page);
    await page.getByRole('tab', { name: 'Map' }).click();
    await page.getByRole('button', { name: 'Add to this map' }).click();
    const menu = await page.locator('#map-add-menu').boundingBox();
    const tabs = await page.locator('.edge-folder__tabs').boundingBox();
    expect(menu.x).toBeGreaterThanOrEqual(tabs.x + tabs.width);
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'More' }).click();
    await page.locator('#zoom-fit').click();
  });

  test('dialogs take the Table surface and go back in Classic', async ({ page }) => {
    await openTable(page);
    const background = () => page.evaluate(
      () => getComputedStyle(document.documentElement).getPropertyValue('--color-background-primary').trim(),
    );
    expect(await background()).toBe('#bfc1bf');
    await page.locator('.campaign-plate__name').click();
    await page.locator('[data-menu-item="settings"]').click();
    await page.locator('#settings-tab-appearance').click();
    await page.locator('#acc-look').selectOption('classic');
    await expect(page.locator('[data-shell="conversation"]')).toHaveCount(1);
    expect(await background()).toBe('#16191f');
  });

  test('the felt throws dice that stay, and the story records the roll', async ({ page }) => {
    await openTable(page);
    await page.getByRole('button', { name: 'Pick d6' }).click();
    await page.getByRole('button', { name: 'Pick d6' }).click();
    await page.getByRole('spinbutton', { name: 'Dice modifier' }).fill('3');
    await page.locator('.felt').click();
    await expect(page.locator('.felt .die')).toHaveCount(2);
    const faces = await page.locator('.felt .die text').allTextContents();
    await expect(page.locator('.felt__total')).toHaveText(String(Number(faces[0]) + Number(faces[1]) + 3));
    await expect(page.locator('.notebook .log-panel, .notebook .log-container').first()).toContainText('2d6+3');
  });

  test('reduced motion stops the tumble', async ({ page }) => {
    const duration = () => page.locator('.felt .die').first().evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
    await openTable(page);
    await page.locator('.felt').click();
    await expect(page.locator('.felt')).toHaveAttribute('data-thrown', 'true');
    expect(await duration()).toBe(0.5);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await duration()).toBeLessThan(0.001);
  });

  test('the marker passes the turn and keeps focus', async ({ page }) => {
    await openTable(page);
    await startFight(page);
    const marker = page.locator('.turn-marker');
    await marker.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.combat-init-strip__row').nth(1)).toHaveAttribute('data-current', 'true');
    await expect(marker).toBeFocused();
  });

  test('a token opens its full sheet over the notebook, and Escape closes it', async ({ page }) => {
    await openTable(page);
    await select(page, 'tok-orc', 'selectedNPCId', 'npc-orc');
    const fullSheet = page.getByRole('button', { name: 'Full sheet' });
    await fullSheet.click();
    await expect(page.locator('.full-sheet .npc-sheet')).toContainText('Orc War Boss');
    await page.keyboard.press('Escape');
    await expect(page.locator('.full-sheet')).toHaveCount(0);
    await expect(fullSheet).toBeFocused();
  });

  test('a card sinks when its action is spent, and a second press plays it anyway', async ({ page }) => {
    await openTable(page);
    await dealCards(page);
    await startFight(page);
    await page.getByRole('button', { name: /^Moves/ }).click();
    const dodge = page.getByRole('button', { name: /^Dodge/ });
    await dodge.click();
    await expect(dodge).toContainText('Spent this turn');
    await expect(page.getByRole('button', { name: 'Action', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await dodge.click();
    await expect(dodge).toContainText('Press again to play anyway.');
    await dodge.click();
    await expect(page.locator('.notebook')).toContainText('Aria Blackwood uses Dodge, played anyway.');
  });

  for (const theme of ['dark', 'light']) {
    test(`a benny rolls again after the roll, ${theme} theme`, async ({ page }) => {
      await openTable(page, theme);
      const ruleset = JSON.parse(readFileSync('src/content/rulesets/savage-worlds.json', 'utf8'));
      await page.evaluate(async (systemConfig) => {
        const { state } = window.matrixVTTClient;
        await state.updateSettings({ ...state.settings, systemConfig });
        await state.updateCharacter('chr-aria', {
          ...state.characters.get('chr-aria'), attributes: { agility: 8, smarts: 6, spirit: 6, strength: 6, vigor: 8 },
          parry: 6, toughness: 5, wounds_max: 3, bennies: 3, actions: [{ name: 'Cutlass', attack_die: 8, damage: '1d6+1d6' }],
        });
        Math.random = () => 0.55;
      }, ruleset);
      await select(page, 'tok-aria', 'selectedCharacterId', 'chr-aria');
      await becomePlayer(page);
      await page.getByRole('button', { name: /^Traits/ }).click();
      await page.getByRole('button', { name: /^Spirit/ }).click();
      await expect(page.locator('.felt__text')).toContainText('Spirit check, success');
      expect(await blockingViolations(page)).toEqual([]);
      await page.getByRole('button', { name: 'Spend a benny, roll again' }).click();
      await expect(page.getByRole('group', { name: 'Bennies (2)' })).toBeVisible();
      await expect(page.locator('.notebook')).toContainText('spends a benny, success, the total stays 4');
    });
  }

  for (const theme of ['dark', 'light']) {
    test(`cards pass axe in every state, ${theme} theme`, async ({ page }) => {
      await openTable(page, theme);
      await dealCards(page);
      await startFight(page);
      // Fog hides the orc from the player.
      await expect(page.locator('.combat-init-strip__row')).toHaveCount(1);
      await page.getByRole('button', { name: 'Keep Quarterstaff in your hand' }).click();
      await page.getByRole('button', { name: /^Spells/ }).click();
      await expect(page.locator('.hand-slot[data-state="sunk"]')).toHaveCount(1);
      expect(await blockingViolations(page)).toEqual([]);
      await page.getByRole('button', { name: /^Ward/ }).click();
      await expect(page.locator('.hand-slot[data-state="asked"]')).toHaveCount(1);
      expect(await blockingViolations(page)).toEqual([]);
    });
  }

  for (const theme of ['dark', 'light']) {
    test(`passes axe with a map, in a fight and with the book open, ${theme} theme`, async ({ page }) => {
      await openTable(page, theme);
      expect(await blockingViolations(page)).toEqual([]);

      await startFight(page);
      await select(page, 'tok-aria', 'selectedCharacterId', 'chr-aria');
      await page.locator('.felt').click();
      await expect(page.locator('.combat-init-strip__row')).toHaveCount(2);
      // Axe reads a toast that is still fading in as low contrast.
      await expect(page.locator('[data-sonner-toast][data-front="true"]')).toHaveCSS('opacity', '1');
      expect(await blockingViolations(page)).toEqual([]);

      await putMapAway(page);
      await expect(page.locator('.notebook')).toHaveAttribute('data-open', 'true');
      expect(await blockingViolations(page)).toEqual([]);
    });
  }
});
