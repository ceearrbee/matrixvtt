/**
 * Table as the look everyone gets: a browser with nothing stored opens it, a
 * middle-width window starts lowered, and two people in different looks play
 * one fight.
 */
import { test, expect, seedPage, waitForVttReady } from './fixtures/logged-in.js';
import { readFileSync } from 'node:fs';

const RULESET = JSON.parse(readFileSync('src/content/rulesets/dnd5e.json', 'utf8'));
const PLAYER = '@playwright-two:fake.matrix.test';
const table = (page) => page.locator('[data-shell="table"]');

async function openDefault(page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('prepared')) return;
    sessionStorage.setItem('prepared', '1');
    localStorage.removeItem('vtt:accessibility');
  });
  await page.goto('app.html');
  await expect(table(page)).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !!window.matrixVTTClient?.state?.tokens?.size, null, { timeout: 15_000 });
}

test('a browser with nothing stored opens Table, with the page loader gone', async ({ page }) => {
  await openDefault(page);
  await expect(page.locator('.vtt-loading')).toHaveCount(0);
  await expect(page.locator('#map-canvas .konvajs-content')).toHaveCount(1);
});

test('at 900 px the place starts lowered and the token bar stays on the map', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await openDefault(page);
  await expect(page.locator('.table-surface')).toHaveAttribute('data-low', 'true');
  await page.evaluate(() => window.matrixVTTClient.ui.mapRenderer.setSelectedToken('tok-orc'));
  const bar = await page.locator('#token-action-bar').boundingBox();
  const map = await page.locator('.almanac-map').boundingBox();
  expect(bar.x).toBeGreaterThanOrEqual(map.x);
  expect(bar.x + bar.width).toBeLessThanOrEqual(map.x + map.width);
  await page.getByRole('button', { name: 'Raise screen' }).click();
  await expect(page.locator('.table-surface')).toHaveAttribute('data-low', 'false');
});

test('a GM in Classic and a player in Table play one fight', async ({ page, context }) => {
  const player = await context.newPage();
  await seedPage(player, { userId: PLAYER, displayName: 'Playwright Two', powerLevel: 0 });
  await player.addInitScript(() => localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table' })));
  // Keeps the d20 between 11 and 18: a natural 1 misses and offers no damage roll.
  await player.addInitScript(() => {
    const random = Math.random;
    Math.random = () => 0.5 + random() * 0.4;
  });
  await waitForVttReady(page);
  await player.goto('app.html');
  await expect(table(player)).toBeVisible({ timeout: 15_000 });
  await player.waitForFunction(() => !!window.matrixVTTClient?.state?.tokens?.size, null, { timeout: 15_000 });
  await expect(page.locator('[data-shell="conversation"]')).toBeVisible();

  await page.evaluate(async ([ruleset, owner]) => {
    const { state } = window.matrixVTTClient;
    await state.updateSettings({ ...state.settings, systemConfig: ruleset });
    // Players can target only what they see.
    await state.updateFog({ mode: 'none', revealed: [] });
    await state.updateCharacter('chr-aria', {
      ...state.characters.get('chr-aria'), player_user_id: owner, attacks_per_action: 2,
      actions: [{ name: 'Quarterstaff', attack_bonus: 30, damage: '1d6+2', damage_type: 'bludgeoning' }],
    });
    await state.updateToken('tok-aria', { ...state.tokens.get('tok-aria'), owner_user_id: owner });
    await state.updateInitiative({
      active: true, round: 1, current_index: 0,
      order: [
        { id: 'i-aria', token_id: 'tok-aria', character_id: 'chr-aria', name: 'Aria Blackwood', initiative: 15 },
        { id: 'i-orc', token_id: 'tok-orc', character_id: 'npc-orc', name: 'Orc War Boss', initiative: 9 },
      ],
    });
  }, [RULESET, PLAYER]);

  const card = player.getByRole('button', { name: /^Quarterstaff/ });
  const marker = player.locator('.turn-marker');
  await expect(marker).toHaveText('End turn', { timeout: 15_000 });
  const attack = async () => {
    await card.click();
    await player.getByRole('button', { name: 'Roll the attack dice' }).click();
    await expect(player.locator('#post-damage-btn')).toBeVisible();
    await player.getByRole('button', { name: 'Close attack modal' }).click();
  };
  await attack();
  await expect(card).toContainText('1 more');
  await attack();
  await expect(card).toContainText('Spent this turn');
  await expect(page.locator('.log-panel__feed')).toContainText('Aria Blackwood attacks Orc War Boss', { timeout: 15_000 });

  await marker.click();
  await page.waitForFunction(() => window.matrixVTTClient.state.initiative.current_index === 1, null, { timeout: 15_000 });
  await page.evaluate(() => window.matrixVTTClient.ui.nextTurn());
  await expect(marker).toHaveText('End turn', { timeout: 15_000 });
  await expect(card).not.toContainText('Spent this turn');
  await player.close();
});

test('at 900 px a player picking a character sees whole cards and no Lower button', async ({ context }) => {
  const player = await context.newPage();
  await seedPage(player, { userId: PLAYER, displayName: 'Playwright Two', powerLevel: 0 });
  await player.addInitScript(() => localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table' })));
  await player.setViewportSize({ width: 900, height: 700 });
  await player.goto('app.html');
  await expect(table(player)).toBeVisible({ timeout: 15_000 });
  await player.waitForFunction(
    () => window.matrixVTTClient?.state?.isGM?.() === false && !!window.matrixVTTClient.state.tokens.size,
    null,
    { timeout: 15_000 },
  );

  // The map is down, so Lower would otherwise be offered.
  await expect(player.locator('.almanac-map')).toBeVisible();
  const hand = player.locator('.hand--pick');
  await expect(hand).toBeVisible();
  await expect(player.locator('.table-surface')).toHaveAttribute('data-low', 'false');
  await expect(player.getByRole('button', { name: /^(Lower|Raise)\b/ })).toHaveCount(0);

  // Cards keep their full height; the row scrolls sideways, as the hand does at any width.
  const cut = await player.evaluate(() => {
    const frame = document.querySelector('.hand--pick').getBoundingClientRect();
    return [...document.querySelectorAll('.pick-card')].filter((card) => {
      const box = card.getBoundingClientRect();
      return box.top < Math.max(frame.top, 0) || box.bottom > Math.min(frame.bottom, innerHeight);
    }).map((card) => card.querySelector('b').textContent);
  });
  expect(cut).toEqual([]);
  const watch = player.getByRole('button', { name: /^Just watch/ });
  await watch.scrollIntoViewIfNeeded();
  await expect(watch).toBeInViewport();
  await player.close();
});
