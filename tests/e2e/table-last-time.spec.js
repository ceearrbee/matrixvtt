/** Last time: the GM writes it, the player reads it once and again after an edit. At three sizes. */
import { test, expect, seedPage, buildYjsSnapshotBase64, SEED_INITIAL_STATE } from './fixtures/logged-in.js';
import AxeBuilder from '@axe-core/playwright';
import { A11Y_OPTIONS } from './fixtures/a11y-tags.js';

const PLAYER = '@playwright-two:fake.matrix.test';

const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const clean = async (page, part) => {
  const { violations } = await new AxeBuilder({ page }).include(part).options(A11Y_OPTIONS).analyze();
  expect(violations).toEqual([]);
};
const open = async (page) => {
  await page.goto('app.html');
  await expect(page.locator('#map-canvas canvas').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => window.matrixVTTClient?.clientManager?._client?.status === 'connected');
};
const menu = async (page, name) => {
  await page.locator('.campaign-plate__name').click();
  await page.getByRole('menuitem', { name }).click();
};
const write = async (page, text) => {
  await menu(page, 'Write what happened');
  const form = page.getByRole('dialog', { name: 'Write what happened' });
  await form.getByLabel('What happened').fill(text);
  return form;
};

const LONG = Array.from({ length: 12 }, (_, i) => `Day ${i + 1}: the party crossed the marsh and lost the trail again.`).join('\n');

for (const [width, height] of [[1280, 800], [1024, 768], [390, 844]]) {
  test(`the recap shows once and again after an edit at ${width} px`, async ({ page, context }) => {
    const player = await context.newPage();
    await seedPage(player, { userId: PLAYER, displayName: 'Playwright Two', powerLevel: 0 });
    for (const p of [page, player]) {
      await p.setViewportSize({ width, height });
      await p.addInitScript((id) => {
        localStorage.setItem('vtt:accessibility', '{"look":"table"}');
        localStorage.setItem(`vtt:readable-notice-seen:!playwright-room:fake.matrix.test::${id}`, '1');
      }, PLAYER);
      await open(p);
    }
    const paper = player.getByRole('region', { name: 'Last time' });
    const watch = player.getByRole('button', { name: /watch/i });
    if (await watch.count()) await watch.first().click();

    const form = await write(page, 'The bridge fell. Mara swam to the far bank.\nThe guard is still looking for you.');
    await clean(page, '#recap-form-modal');
    await shot(page, `${width}-form`);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Last time' })).toHaveCount(0);

    await expect(paper).toContainText('Mara swam');
    await clean(player, '.recap');
    await shot(player, `${width}-paper`);
    await paper.getByRole('button', { name: 'Got it' }).click();
    await expect(paper).toHaveCount(0);

    const saved = await page.evaluate(() => window.matrixVTTClient.state.settings.recap);
    const initialState = SEED_INITIAL_STATE.map((e) => (e.type === 'com.vtt.settings' ? { ...e, content: { ...e.content, recap: saved } } : e));
    await player.addInitScript((patch) => Object.assign(window.__VTT_E2E_CONFIG, patch), { initialState, yjsSnapshot: buildYjsSnapshotBase64(initialState) });
    await open(player);
    await menu(player, 'Last time');
    await expect(paper).toHaveCount(0);
    const again = player.getByRole('dialog', { name: 'Last time' });
    await expect(again).toContainText('Mara swam');
    await shot(player, `${width}-again`);
    await player.keyboard.press('Escape');

    await player.evaluate((text) => {
      const { yjs, settings } = window.matrixVTTClient.state;
      const { systemConfig: _, ...rest } = settings;
      yjs.settingsMap.set('', { ...rest, recap: { text, at: 2 } });
    }, LONG);
    if (await watch.count()) await watch.first().click();
    await expect(paper).toContainText('Day 12');
    await clean(player, '.recap');
    await expect(paper.getByRole('button', { name: 'Got it' })).toBeInViewport({ ratio: 1 });
    expect(await player.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    await shot(player, `${width}-long`);
    await player.close();
  });
}
