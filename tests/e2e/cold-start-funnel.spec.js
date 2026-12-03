/**
 * The GM funnel, cold, end to end: land signed out, sign in, name the
 * campaign and pick a system once, create, and arrive at a shell that
 * hands over the invite link and the map.
 *
 * The plan this closes measured 14 discrete steps across 6 surfaces to
 * reach a playable table, with "Invite players" reachable only from the
 * lower-left menu - absent from the wizard, the completion toast and
 * all twelve tour steps. The step budget below is the point of the
 * spec: it fails if the funnel grows back.
 */
import { test, expect, openCreateCampaign } from './fixtures/fresh-visitor.js';

// One step = one thing the GM has to decide or act on. Filling the name
// and picking the system are one step: they sit in one form.
const STEP_BUDGET = 5;

test.describe('cold start to a playable table', () => {
  test('reaches invite-link-and-map in the step budget', async ({ page }) => {
    const steps = [];
    const step = async (label, run) => { steps.push(label); await run(); };

    // 1. Land, signed out.
    await step('land on the login screen', async () => {
      await page.goto('app.html');
      await expect(page.locator('#login-form')).toBeVisible({ timeout: 15_000 });
    });

    // 2. Sign in.
    await step('sign in', async () => {
      await page.fill('#username', 'playwright');
      await page.fill('#password', 'hunter2');
      await page.click('#login-form button[type="submit"]');
      await expect(page.locator('#discovery-userid')).toContainText('@playwright');
    });

    // 3. Name it and pick a system, in one form.
    await step('name the campaign and pick a system', async () => {
      await openCreateCampaign(page);
      await page.fill('#create-room-input', 'Cold Start');
      await page.check('#create-room-system-dnd5e');
      await expect(page.locator('#create-room-system-note')).not.toBeEmpty();
    });

    // 4. Create - single click sets up the campaign and lands on the shell.
    await step('create the campaign', async () => {
      await page.click('#create-room-btn');
      await expect(page.locator('.shell[data-ui-mode]')).toBeVisible({ timeout: 15_000 });
      // Setup's progress modal must clear itself; the one overlay left
      // is the invite modal that opens on arrival.
      await expect(page.locator('.modal-overlay')).toHaveCount(1, { timeout: 15_000 });
      await expect(page.locator('#invite-player-modal')).toContainText('Copy link');
    });

    // 5. The shell hands over the invite link and the map, without a
    //    hunt through the lower-left menu.
    await step('copy the invite link from the next-steps checklist', async () => {
      await page.keyboard.press('Escape');
      await expect(page.locator('.modal-overlay')).toHaveCount(0);
      // One arrival surface at a time: the privacy notice comes first.
      await page.locator('.room-notice').getByRole('button', { name: 'Got it' }).click();
      const checklist = page.locator('.next-steps');
      await expect(checklist).toBeVisible({ timeout: 15_000 });
      await expect(checklist.locator('[data-step="map"]')).toBeVisible();
      // Each step is a chip, and the chip is the CTA.
      await checklist.locator('[data-step="invite"]').click();
      await expect(page.locator('#invite-player-modal')).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('#invite-player-modal')).toContainText('Copy link');
    });

    expect(steps.length, steps.join(' -> ')).toBeLessThanOrEqual(STEP_BUDGET);
  });

  test('a GM sees Map setup and New with no workspace to switch on', async ({ page, isMobile }) => {
    await page.goto('app.html');
    await page.fill('#username', 'playwright');
    await page.fill('#password', 'hunter2');
    await page.click('#login-form button[type="submit"]');
    await openCreateCampaign(page);
    await page.fill('#create-room-input', 'Map Setup');
    await page.click('#create-room-btn');
    await expect(page.locator('.shell[data-ui-mode]')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#invite-player-modal')).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal-overlay')).toHaveCount(0, { timeout: 15_000 });

    if (isMobile) {
      const tab = page.locator('[data-mobile-tab="map"]');
      if (await tab.isVisible()) await tab.click();
    }

    await expect(page.locator('#gm-prep-btn')).toHaveCount(0);
    await expect(page.locator('[data-tool-group="gm"]')).toBeVisible();
    await expect(page.locator('#new-entity-btn')).toBeVisible();
  });
});
