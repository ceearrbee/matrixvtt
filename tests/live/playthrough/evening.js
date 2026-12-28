/** Part 5: the rest of an evening. Clocks, adventures, pages, scenes, another map, and the way out. */
import { expect } from '../fixtures/live.js';
import { escape, gmTools, inState, menu, openHeader, putBack, ready, say, story, take } from './hands.js';

const activeMap = (page) => page.evaluate(() => window.matrixVTTClient.state.activeMapId);
const page_ = (page, name) => page.getByRole('group', { name: 'Notebook page' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();

export async function writeForm(page, title, body, readers) {
  const form = page.locator('#page-form-modal');
  await ready(form);
  await form.locator('#page-title').fill(title);
  await form.locator('#page-visibility').selectOption(readers);
  await form.locator('#page-body').fill(body);
  await form.locator('#page-submit').click();
  await expect(form).toHaveCount(0);
}

export const EVENING = [
  {
    name: 'fills a clock, and the players see it', who: 'GM', covers: ['clocks'],
    run: async ({ gm, aria }) => {
      await gmTools(gm, 'Clocks', async (modal) => {
        await modal.getByRole('button', { name: 'Fill one segment of The dragon returns' }).click();
        await expect(aria.getByRole('img', { name: 'The dragon returns: 4 of 8' })).toBeVisible();
      });
    },
  },
  {
    name: 'rolls on a table', who: 'GM', covers: ['roll-tables'],
    run: async ({ gm }) => {
      await gmTools(gm, 'Tables', async (modal) => {
        await modal.getByRole('button', { name: 'Roll on table Local Rumors' }).click();
        await expect(story(gm)).toContainText('Local Rumors');
      });
    },
  },
  {
    name: 'makes it night', who: 'GM', covers: ['weather'],
    run: async ({ gm, aria }) => {
      await gmTools(gm, 'Environment', (modal) => modal.getByLabel('Time of day').selectOption('night'));
      await expect.poll(() => aria.evaluate(() => window.matrixVTTClient.state.settings.environment?.time_of_day)).toBe('night');
    },
  },
  {
    name: 'runs an adventure: a beat, its check, and the next beat', who: 'GM', covers: ['guides'],
    run: async ({ gm, aria }) => {
      const card = (page) => page.getByRole('region', { name: 'Adventure: Into the keep' });
      await gmTools(gm, 'Adventures', (modal) => modal.getByRole('button', { name: 'Start Into the keep' }).click());
      await expect(card(aria)).toContainText('The gate stands open.');
      await card(gm).getByRole('button', { name: 'Roll Spot the watchers' }).click();
      await expect(card(gm).locator('.guide-check__result')).toContainText('Rolled');
      await card(gm).getByRole('button', { name: 'Continue' }).click();
      await expect(card(aria)).toContainText('The War Boss rises');
      await gmTools(gm, 'Adventures', (modal) => modal.getByRole('button', { name: 'Stop Into the keep' }).click());
      await expect(card(aria)).toHaveCount(0);
    },
  },
  {
    name: 'writes a page for the players, and Player 1 reads it', who: 'GM', covers: ['pages', 'page-readers'],
    run: async ({ gm, aria }) => {
      await page_(gm, 'Journal');
      await gm.locator('.notebook').getByRole('button', { name: 'Write a page' }).click();
      await writeForm(gm, 'The first evening', 'The gate, the hall, and one orc less.', 'players');
      await page_(aria, 'Journal');
      await aria.locator('.notebook').getByText('The first evening').click();
      const doc = aria.locator('.floating-doc');
      await expect(doc).toContainText('one orc less');
      await doc.getByRole('button', { name: 'Close' }).click();
      for (const page of [gm, aria]) await page_(page, 'Story');
    },
  },
  {
    name: 'writes a note that players do not see', who: 'GM', covers: ['gm-notes'],
    run: async ({ gm, aria }) => {
      await take(gm, 'Notes');
      await gm.getByRole('button', { name: 'Write a note' }).click();
      await writeForm(gm, 'The boss bargains', 'He wants the wardstone.', 'gm');
      await expect(gm.locator('.gm-paper')).toContainText('The boss bargains');
      await putBack(gm, 'Notes');
      await page_(aria, 'Journal');
      await expect(aria.locator('.notebook')).not.toContainText('The boss bargains');
      await page_(aria, 'Story');
    },
  },
  {
    name: 'opens a scene, and it is played', who: 'GM', covers: ['scenes'],
    run: async ({ gm, sora }) => {
      await page_(gm, 'Journal');
      await gm.getByRole('button', { name: 'Start a scene' }).first().click();
      const form = gm.locator('#scene-start-modal');
      await ready(form);
      await form.locator('#scene-title').fill('At the cellar door');
      await form.locator('#scene-opening').fill('Cold air rises from the stairs.');
      await form.locator('#scene-submit').click();
      await expect(form).toHaveCount(0);
      await page_(gm, 'Story');
      await say(gm, 'Something scratches on the other side.');
      await gm.getByRole('button', { name: 'Leave scene' }).click();
      await page_(sora, 'Journal');
      await expect(sora.locator('.notebook')).toContainText('At the cellar door');
      await page_(sora, 'Story');
    },
  },
  {
    name: 'finds a creature by search', who: 'Player 2', covers: ['search'],
    run: async ({ sora }) => {
      await sora.keyboard.press('Control+k');
      await sora.locator('#cp-input').fill('War Boss');
      await expect(sora.locator('.cp-row', { hasText: 'War Boss' }).first()).toBeVisible();
      await sora.locator('#cp-input').fill('Lieutenant');
      await expect(sora.locator('.cp-row', { hasText: 'Lieutenant' })).toHaveCount(0);
      await sora.keyboard.press('Escape');
    },
  },
  {
    name: 'looks at the crypt alone, while the players keep the keep', who: 'GM', covers: ['put-down'],
    run: async ({ gm, aria }) => {
      await take(gm, 'Maps & handouts');
      await gm.getByRole('button', { name: 'Look at Sunken Crypt' }).click();
      await expect(gm.locator('.map-preview-banner')).toContainText('Looking at Sunken Crypt');
      expect(await activeMap(aria)).toBe('map-keep');
      await gm.getByRole('button', { name: 'Stop looking at Sunken Crypt' }).click();
      await putBack(gm, 'Maps & handouts');
    },
  },
  {
    name: 'takes the party to the woods by a travel pin', who: 'GM', covers: ['pins'],
    run: async ({ gm, aria, sora, ariaToken }) => {
      await gm.keyboard.press('Control+k');
      await gm.locator('#cp-input').fill('Move the party');
      await gm.locator('.cp-row').filter({ hasText: '(To the woods)' }).click();
      for (const page of [aria, sora]) await expect.poll(() => activeMap(page)).toBe('map-woods');
      await expect.poll(async () => (await inState(aria, 'tokens', ariaToken)).map_id).toBe('map-woods');
    },
  },
  {
    name: 'opens the guide and finds a topic', who: 'Player 1',
    run: async ({ aria }) => {
      await take(aria, 'Guide');
      await aria.getByRole('searchbox').first().fill('measure');
      await expect(aria.getByRole('button', { name: /measure/i }).first()).toBeVisible();
      await aria.keyboard.press('Escape');
    },
  },
  {
    name: 'changes to the light theme and back', who: 'Player 2', covers: ['look'],
    run: async ({ sora }) => {
      await menu(sora, 'Settings');
      await sora.locator('#settings-tab-appearance').click();
      const theme = sora.locator('#acc-theme');
      const before = await theme.inputValue();
      await theme.selectOption('light');
      await expect.poll(() => sora.evaluate(() => JSON.parse(localStorage.getItem('vtt:accessibility')).theme)).toBe('light');
      await theme.selectOption(before);
      await sora.keyboard.press('Escape');
    },
  },
];

export const LEAVING = [
  {
    name: 'saves the campaign to a file', who: 'GM', covers: ['backup'],
    run: async ({ gm }) => {
      await menu(gm, 'Settings');
      await gm.getByRole('tab', { name: /Campaign/ }).click();
      const file = gm.waitForEvent('download');
      const backup = gm.getByRole('button', { name: 'Back up campaign' });
      if (!(await backup.isVisible())) await gm.getByText('Backup', { exact: true }).first().click();
      await backup.click();
      expect((await file).suggestedFilename()).toMatch(/\.json$/);
      await gm.keyboard.press('Escape');
    },
  },
  {
    name: 'reload the page and find everything as it was', who: 'Everyone',
    run: async ({ gm, aria, sora }) => {
      const kept = (page) => page.evaluate(() => {
        const { state } = window.matrixVTTClient;
        return { map: state.activeMapId, tokens: [...state.tokens.keys()].sort(), pages: [...state.pages.keys()].sort(), walls: [...state.walls.keys()].sort() };
      });
      for (const page of [gm, aria, sora]) {
        const before = await kept(page);
        await page.reload();
        await expect(page.locator('[data-shell]')).toBeVisible();
        await expect.poll(() => kept(page).catch(() => null)).toEqual(before);
      }
    },
  },
  {
    name: 'goes back to the list of campaigns', who: 'Player 1', covers: ['leave'],
    run: async ({ aria }) => {
      await openHeader(aria);
      await aria.getByRole('button', { name: /^(Switch campaign|Return to campaigns)$/ }).click();
      await expect(aria.locator('.room-card').first()).toBeVisible();
    },
  },
];
