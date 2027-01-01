/** axe on the Classic shell with a fight running and the combat panel open. */
import { test, expect, waitForVttReady, openMapPane, showMobilePane } from './fixtures/logged-in.js';
import AxeBuilder from '@axe-core/playwright';
import { A11Y_OPTIONS, fadesDone } from './fixtures/a11y-tags.js';

const BLOCKING = new Set(['critical', 'serious', 'moderate']);

for (const theme of ['dark', 'light', 'high-contrast', 'nondescript']) {
  test(`combat passes axe in the ${theme} theme`, async ({ page, isMobile }) => {
    await page.addInitScript((t) => {
      localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'classic', theme: t }));
    }, theme);
    await waitForVttReady(page);
    await openMapPane(page);
    await page.getByRole('button', { name: /^Start combat/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Randomize all' }).click();
    await page.waitForFunction(() => window.matrixVTTClient.state.initiative.active === true);
    // The GM owns Aria, so on Aria's turn the panel also says "Your turn".
    const onAria = () => page.evaluate(() => {
      const { order, current_index } = window.matrixVTTClient.state.initiative;
      return order[current_index].token_id === 'tok-aria';
    });
    if (!(await onAria())) await page.evaluate(() => window.matrixVTTClient.ui.nextTurn());
    await expect.poll(onAria).toBe(true);
    if (isMobile) await showMobilePane(page, 'panel');
    await expect(page.locator('.initiative-entries .ie').first()).toBeVisible();

    await fadesDone(page);
    const results = await new AxeBuilder({ page }).exclude('[data-sonner-toaster]').options(A11Y_OPTIONS).analyze();
    const blocking = results.violations.filter((v) => BLOCKING.has(v.impact));
    expect(
      blocking,
      `${theme} axe violations:\n${blocking.map((v) => `  ${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map((n) => `${n.target.join(' ')} ${n.failureSummary}`).join('; ')}`).join('\n')}`,
    ).toEqual([]);
  });
}
