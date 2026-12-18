/** The GM's side of the Table look: putting a map away, looking alone, dragging past the screen, fog and axe. */
import { test, expect, seedPage, waitForVttReady } from './fixtures/logged-in.js';
import AxeBuilder from '@axe-core/playwright';

const A11Y_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const BLOCKING = new Set(['critical', 'serious', 'moderate']);
const PLAYER = '@playwright-two:fake.matrix.test';

// The standing screen and its edge folder are the desktop layout. table-phone.spec.js covers the phone.
test.use({ viewport: { width: 1280, height: 800 } });

async function openScreen(page, theme = 'dark') {
  await page.addInitScript((t) => {
    localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table', theme: t }));
  }, theme);
  await page.goto('app.html');
  await expect(page.locator('.gm-screen')).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !!window.matrixVTTClient?.state?.npcs?.size, null, { timeout: 15_000 });
  await page.evaluate(async () => {
    const { state } = window.matrixVTTClient;
    await state.updateSettings({ ...state.settings, system: 'dnd5e' });
    await state.updateNPC('npc-orc', { ...state.npcs.get('npc-orc'), notes: 'Keeps the key.', attributes: { str: 16 }, actions: [{ name: 'Greataxe', attack_bonus: 5, damage: '1d12+3' }] });
    state.yjs.mapsMap.set('drains', { id: 'drains', name: 'The drains', width_cells: 20, height_cells: 14, cell_px: 50, image_url: null });
    state.yjs.handoutsMap.set('h1', { id: 'h1', title: 'Letter', content: 'Come at dusk.', visible_to_players: false });
    state.selectedToken = 'tok-orc';
    state.selectedNPCId = 'npc-orc';
  });
  await expect(page.getByText('The drains')).toBeVisible();
}

const roomMap = (page) => page.evaluate(() => window.matrixVTTClient.state.settings.active_map_id);

async function blockingViolations(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
  return violations.filter((v) => BLOCKING.has(v.impact))
    .map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('; ')}`);
}

test.describe('GM screen', () => {
  test('a map put away opens the book, and the keyboard puts it down again', async ({ page }) => {
    await openScreen(page);
    await page.getByRole('button', { name: 'Put away Playwright Map' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.notebook')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('.edge-folder')).toHaveCount(0);
    expect(await roomMap(page)).toBeNull();
    await page.getByRole('button', { name: 'Put down Playwright Map' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#map-canvas canvas').first()).toBeVisible();
    expect(await roomMap(page)).toBe('playwright-map');
  });

  test('looking at a map leaves the room where it is', async ({ page }) => {
    await openScreen(page);
    await page.getByRole('button', { name: 'Put away Playwright Map' }).click();
    await page.getByRole('button', { name: 'Look at The drains' }).click();
    await expect(page.locator('.map-preview-banner')).toContainText('Looking at The drains. Players see no map.');
    expect(await roomMap(page)).toBeNull();
    await page.getByRole('button', { name: 'Stop looking at The drains' }).click();
    await expect(page.locator('.notebook')).toHaveAttribute('data-open', 'true');
  });

  test('a paper dragged past the screen is shown, and one dropped behind it is not', async ({ page }) => {
    await openScreen(page);
    const row = (name) => page.locator('.show-row', { hasText: name });
    const shown = () => page.evaluate(() => window.matrixVTTClient.state.handouts.get('h1').visible_to_players);
    await row('Letter').locator('small').dragTo(page.getByRole('region', { name: 'Notes' }));
    expect(await shown()).toBe(false);
    await row('Letter').locator('small').dragTo(page.locator('#map-canvas'));
    await expect(row('Letter')).toContainText('Everyone can read it');
    expect(await shown()).toBe(true);
    await expect(page.locator('.notebook')).toContainText('You show Letter.');
    await row('The drains').locator('small').dragTo(page.locator('#map-canvas'));
    await expect(row('The drains')).toContainText('Everyone sees it');
    expect(await roomMap(page)).toBe('drains');
  });

  test('a letter dropped on a name card reaches that player alone, and lies folded for them', async ({ page }) => {
    await openScreen(page);
    const mara = '@mara:fake.matrix.test';
    await page.evaluate(async (userId) => {
      const { state } = window.matrixVTTClient;
      state.roomMembers = [...state.roomMembers, { userId, displayname: 'Mara' }];
      await state.updateCharacter('chr-aria', { ...state.characters.get('chr-aria'), player_user_id: userId });
    }, mara);
    const row = page.locator('.show-row', { hasText: 'Letter' });
    await row.locator('small').dragTo(page.locator(`.party-card[data-player-id="${mara}"]`));
    await expect(row).toContainText('Only Mara can read it');
    await expect(page.locator('.notebook')).toContainText('You give Letter to Mara.');
    await expect(page.locator('.gm-screen')).not.toHaveAttribute('data-dragging');
    await row.getByRole('button', { name: 'Take back Letter' }).click();
    await row.getByRole('button', { name: 'Give Letter' }).click();
    expect(await blockingViolations(page)).toEqual([]);
    await page.getByRole('dialog').getByRole('button', { name: /Mara/ }).click();
    await expect(row).toContainText('Only Mara can read it');

    await page.evaluate(async () => {
      const { state } = window.matrixVTTClient;
      const me = state.widgetManager.userId;
      await state.updateHandout('h1', { ...state.handouts.get('h1'), given_to: me });
      state.powerLevels = { ...state.powerLevels, users: { [me]: 0 } };
      state.settings = { ...state.settings };
    });
    const letter = page.locator('.letter');
    await expect(letter).toContainText('From the GM, for you alone');
    expect(await blockingViolations(page)).toEqual([]);
    await letter.click();
    await expect(page.getByRole('dialog', { name: 'Letter' })).toContainText('Only you and the GM see this here.');
    await expect(letter).toHaveCount(0);
    expect(await blockingViolations(page)).toEqual([]);
  });

  test('fog leaves the folder sheet for Add when it is turned off', async ({ page }) => {
    await openScreen(page);
    await page.getByRole('tab', { name: 'Map' }).click();
    const fog = page.locator('.map-setup').getByRole('button', { name: 'Fog', exact: true });
    await fog.click();
    const strip = page.getByRole('group', { name: 'Fog controls' });
    await strip.getByRole('button', { name: 'Fog', exact: true }).click();
    await strip.getByRole('button', { name: 'Close fog controls' }).click();
    await expect(fog).toHaveCount(0);
    await page.getByRole('button', { name: 'Add to this map' }).click();
    await page.getByRole('menuitem', { name: 'Fog' }).click();
    await expect(fog).toBeVisible();
    await expect(strip).toBeVisible();
  });

  for (const theme of ['dark', 'light']) {
    test(`passes axe with the fog controls, a menu and the book open, ${theme} theme`, async ({ page }) => {
      await openScreen(page, theme);
      await page.getByRole('tab', { name: 'Map' }).click();
      await page.locator('.map-setup').getByRole('button', { name: 'Fog', exact: true }).click();
      await page.getByRole('button', { name: 'Add to this map' }).click();
      expect(await blockingViolations(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Put away Playwright Map' }).click();
      await expect(page.locator('.notebook')).toHaveAttribute('data-open', 'true');
      expect(await blockingViolations(page)).toEqual([]);
    });
  }
});

test('a player cannot find or target a monster in fog', async ({ page, context }) => {
  const player = await context.newPage();
  await seedPage(player, { userId: PLAYER, displayName: 'Playwright Two', powerLevel: 0 });
  await player.addInitScript(() => localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table' })));
  await waitForVttReady(page);
  await player.goto('app.html');
  await expect(player.locator('[data-shell="table"]')).toBeVisible({ timeout: 15_000 });

  // Orc War Boss stands at 8,5 in fog. Goblin Scout stands on the one revealed cell.
  await page.evaluate(async (owner) => {
    const { state } = window.matrixVTTClient;
    await state.updateSettings({ ...state.settings, system: 'dnd5e' });
    await state.updateCharacter('chr-aria', {
      ...state.characters.get('chr-aria'), player_user_id: owner,
      actions: [{ name: 'Quarterstaff', attack_bonus: 5, damage: '1d6+2', damage_type: 'bludgeoning' }],
    });
    await state.updateToken('tok-aria', { ...state.tokens.get('tok-aria'), owner_user_id: owner });
    await state.updateToken('tok-gob', {
      id: 'tok-gob', name: 'Goblin Scout', type: 'npc', map_id: 'playwright-map', sheet_id: null,
      col: 6, row: 7, size: 1, visible: true, hp_max: 7, hp_current: 7,
    });
    await state.updateFog({ mode: 'hidden', revealed: ['6,7'] });
  }, PLAYER);
  await player.waitForFunction(() => {
    const { state } = window.matrixVTTClient;
    return state.isGM() === false && state.tokens.has('tok-gob') && state.fog.revealed.includes('6,7')
      && state.settings.systemConfig?.combat && state.canEditEntity(state.characters.get('chr-aria'));
  }, null, { timeout: 15_000 });

  await player.keyboard.press('Control+k');
  const search = player.locator('#cp-input');
  await search.fill('Goblin Scout');
  await expect(player.locator('.cp-row', { hasText: 'Goblin Scout' })).toBeVisible();
  await search.fill('Orc War Boss');
  // Soft, so a leak here still lets the target list below run.
  await expect.soft(player.locator('.cp-row', { hasText: 'Orc' })).toHaveCount(0);
  await player.keyboard.press('Escape');
  await expect(player.locator('#command-palette')).toHaveCount(0);

  await player.getByRole('button', { name: /^Quarterstaff/ }).click();
  await expect(player.locator('#attack-target option')).toHaveText(['Goblin Scout']);
  await player.close();
});
