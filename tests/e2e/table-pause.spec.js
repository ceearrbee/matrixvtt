/** Pause in the Table look: from the campaign menu, at three sizes. */
import { test, expect } from './fixtures/logged-in.js';
import AxeBuilder from '@axe-core/playwright';
import { A11Y_OPTIONS } from './fixtures/a11y-tags.js';

for (const [width, height] of [[1280, 800], [1024, 768], [390, 844]]) {
  test(`pause and resume at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.setItem('vtt:accessibility', '{"look":"table"}'));
    await page.goto('app.html');
    await expect(page.locator('#map-canvas canvas').first()).toBeVisible({ timeout: 15_000 });
    await page.locator('.campaign-plate__name').click();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${width}-menu.png` });
    await page.getByRole('menuitem', { name: 'Pause the game' }).click();

    const resume = page.getByRole('region', { name: 'Pause' }).getByRole('button', { name: 'Resume' });
    await expect(resume).toBeInViewport();
    const { violations } = await new AxeBuilder({ page }).include('.pause-strip').options(A11Y_OPTIONS).analyze();
    expect(violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    if (width === 390) expect((await resume.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${width}-paused.png` });

    await resume.click();
    await expect(resume).toHaveCount(0);
  });
}
