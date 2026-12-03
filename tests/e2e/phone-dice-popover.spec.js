/**
 * Phone composer: the Dice button opens a popover that leads with the
 * modifier, the dice, Adv/Dis and Roll, and folds the rest under
 * "More options". Runs at a phone width on every project, because the
 * popover keys off the 768px breakpoint rather than the device.
 */
import { test, expect, waitForVttShell } from './fixtures/logged-in.js';

test.use({ viewport: { width: 390, height: 844 } });

test.describe('phone dice popover', () => {
  test('shows the dice first and folds the rest under More options', async ({ page }) => {
    await waitForVttShell(page);
    await page.getByRole('button', { name: 'Open dice' }).click();

    const popover = page.getByRole('dialog', { name: 'Dice and speaking mode' });
    await expect(popover).toBeVisible();
    await expect(popover.locator('#dice-modifier')).toBeVisible();
    await expect(popover.locator('[data-dice="d20"]')).toBeVisible();
    await expect(popover.locator('#roll-dice')).toBeVisible();
    await expect(popover.locator('#roll-visibility-select')).toBeHidden();

    await popover.getByText('More options').click();
    await expect(popover.locator('#roll-visibility-select')).toBeVisible();
    await expect(popover.locator('#dice-macros-select')).toBeVisible();
    await expect(popover.getByRole('radio', { name: 'Out of character' })).toBeVisible();
    await expect(popover.getByRole('button', { name: 'Start a scene' })).toBeVisible();
  });

  test('a modifier typed before the die applies to that roll', async ({ page }) => {
    await waitForVttShell(page);
    await page.getByRole('button', { name: 'Open dice' }).click();
    const popover = page.getByRole('dialog', { name: 'Dice and speaking mode' });

    await popover.locator('#dice-modifier').fill('3');
    await popover.locator('[data-dice="d20"]').click();

    await page.waitForFunction(() => (window.__VTT_E2E_SENT_EVENTS || []).some(
      (e) => e.type === 'm.room.message' && /rolled 1d20\+3/.test(e.content?.body || ''),
    ));
  });
});
