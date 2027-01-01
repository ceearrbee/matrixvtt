/** Ask for a roll: the GM asks, the player answers, and both read the result. At three sizes. */
import { test, expect, seedPage } from './fixtures/logged-in.js';
import AxeBuilder from '@axe-core/playwright';
import { A11Y_OPTIONS } from './fixtures/a11y-tags.js';

const PLAYER = '@playwright-two:fake.matrix.test';

const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const clean = async (page, part) => {
  const { violations } = await new AxeBuilder({ page }).include(part).options(A11Y_OPTIONS).analyze();
  expect(violations).toEqual([]);
};

for (const [width, height] of [[1280, 800], [1024, 768], [390, 844]]) {
  test(`the GM asks and the player rolls at ${width} px`, async ({ page, context }) => {
    const phone = width === 390;
    const player = await context.newPage();
    await seedPage(player, { userId: PLAYER, displayName: 'Playwright Two' });
    for (const p of [page, player]) {
      await p.setViewportSize({ width, height });
      await p.addInitScript(() => localStorage.setItem('vtt:accessibility', '{"look":"table"}'));
      await p.goto('app.html');
      await expect(p.locator('#map-canvas canvas').first()).toBeVisible({ timeout: 15_000 });
    }
    for (const p of [page, player]) await p.waitForFunction(() => window.matrixVTTClient?.clientManager?._client?.status === 'connected');
    await page.evaluate(async (id) => {
      const { ui, state } = window.matrixVTTClient;
      await state.updateSettings({ ...state.settings, system: 'dnd5e' });
      await ui.assignCharacterOwner('chr-aria', id);
    }, PLAYER);
    await player.waitForFunction((id) => window.matrixVTTClient.state.characters.get('chr-aria')?.player_user_id === id
      && window.matrixVTTClient.state.settings.systemConfig?.skills, PLAYER);

    const dieAt = async () => (phone ? null : (await player.locator('.dice-tray .die').first().boundingBox())?.x);
    const before = await dieAt();
    if (phone) await page.getByRole('button', { name: 'Dice' }).click();
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await shot(page, `${width}-options`);
    await page.getByRole('button', { name: 'Ask for a roll' }).click();
    const form = page.getByRole('dialog', { name: 'Ask for a roll' });
    await expect(form.getByLabel('Who rolls')).toHaveValue('chr-aria');
    await form.getByLabel('Target number').fill('30');
    await form.getByLabel('What is at stake').fill('The guard wakes');
    await clean(page, '#ask-roll-modal');
    await shot(page, `${width}-form`);
    await form.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(form).toHaveCount(0);

    const card = player.locator('.dice-row .roll-request');
    await expect(card).toContainText('target 30');
    await expect(card).toContainText('At stake: The guard wakes.');
    const roll = card.getByRole('button');
    await expect(roll).toBeInViewport();
    if (phone) expect((await roll.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
    expect(await player.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    // The dice stay where they were.
    if (!phone) expect(await dieAt()).toEqual(before);
    await clean(player, '.dice-row .roll-request');
    await shot(player, `${width}-asked`);

    await roll.click();
    await expect(card).toHaveCount(0);
    if (phone) await page.getByRole('button', { name: 'Story' }).click();
    const story = page.locator('.notebook');
    await expect(story).toContainText(/Aria Blackwood, .+ check \d+, failure/);
    await expect(story).toContainText('At stake: The guard wakes.');
    await expect(story.locator('.roll-request')).not.toContainText('Waiting for');
    await shot(page, `${width}-answered`);
    await player.close();
  });
}
