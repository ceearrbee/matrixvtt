/**
 * GM path: login -> discovery -> name + system -> Create campaign -> live shell.
 * Gates single-click campaign creation end to end without a redundant
 * second "Create campaign" click in the setup wizard.
 */
import { test, expect, gotoLogin, openCreateCampaign } from './fixtures/fresh-visitor.js';

test.describe('create room and seed a campaign', () => {
  test('Create campaign sets up the campaign in one step and reaches the shell', async ({ page }) => {
    await gotoLogin(page);
    await page.fill('#username', 'playwright');
    await page.fill('#password', 'hunter2');
    await page.click('#login-form button[type="submit"]');
    await expect(page.locator('#discovery-userid')).toContainText('@playwright');

    await openCreateCampaign(page);
    await page.fill('#create-room-input', 'Funnel Test Campaign');
    await page.check('#create-room-system-fate');

    await page.click('#create-room-btn');

    await expect(page.locator('.shell[data-ui-mode]')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#setup-wizard')).toHaveCount(0);

    const settings = await page.evaluate(() =>
      (window.__VTT_E2E_SENT_EVENTS || []).find(
        (e) => e.type === 'com.vtt.settings' && e.content?.name === 'Funnel Test Campaign',
      ));
    expect(settings).toBeTruthy();
    expect(settings.content.system).toBe('fate');
  });
});
