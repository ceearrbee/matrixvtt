/**
 * Character sheet content rendering - once a character is selected
 * and the Sheet tab is active, the sheet must render its header,
 * HP bar, attributes, and action buttons.
 */
import { test, expect, openSheetRail, waitForVttReady } from './fixtures/logged-in.js';

async function openCharacterSheet(page) {
  // Clicking a card now selects the entity straight into the sidebar
  // sheet - no intermediate preview popup.
  await page.locator('[data-character-card="chr-aria"]').click();
  await expect(page.locator('.char-sheet[data-entity-id="chr-aria"]')).toBeVisible({ timeout: 5_000 });
}

test.describe('character sheet content', () => {
  test('renders the character name', async ({ page }) => {
    await openSheetRail(page);
    await openCharacterSheet(page);
    await expect(page.locator('.char-sheet .entity-name')).toContainText('Aria Blackwood');
  });

  test('renders the character subtitle (class · species)', async ({ page }) => {
    await openSheetRail(page);
    await openCharacterSheet(page);
    const subtitle = page.locator('.char-sheet .entity-subtitle');
    await expect(subtitle).toBeVisible();
    await expect(subtitle).toContainText('Wizard 3');
    await expect(subtitle).toContainText('Half-elf');
  });

  test('Edit button on the sheet opens the entity form', async ({ page }) => {
    await openSheetRail(page);
    await openCharacterSheet(page);
    await page.locator('.char-sheet').getByRole('button', { name: /edit character/i }).click();
    await expect(page.locator('#entity-form-modal')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#entity-name')).toHaveValue('Aria Blackwood');
  });

  test('sheet exposes the character avatar element', async ({ page }) => {
    await openSheetRail(page);
    await openCharacterSheet(page);
    await expect(page.locator('.char-sheet .entity-avatar')).toBeVisible();
  });

  test('CharacterSwitcher is present at the top of the sheet panel', async ({ page }) => {
    await openSheetRail(page);
    await openCharacterSheet(page);
    // The switcher mounts above the sheet body; presence is enough.
    await expect(page.locator('.char-sheet').locator('button, select').first()).toBeVisible();
  });

  test('FATE ruleset supports editing attributes round-trip and viewing/editing the Skills tab', async ({ page }) => {
    await waitForVttReady(page);
    await page.evaluate(async () => {
      const sm = window.matrixVTTClient.state;
      await sm.updateSettings({ ...sm.settings, system: 'fate' });
    });
    await page.waitForFunction(
      () => window.matrixVTTClient?.state?.settings?.system === 'fate'
        && Array.isArray(window.matrixVTTClient?.state?.settings?.systemConfig?.skills),
      null,
      { timeout: 10_000 },
    );

    await openSheetRail(page);
    await openCharacterSheet(page);

    await page.locator('.char-sheet').getByRole('button', { name: /edit character/i }).click();
    await expect(page.locator('#entity-form-modal')).toBeVisible({ timeout: 5_000 });

    await page.fill('#entity-attr-flashy', '3');
    await page.fill('#entity-attr-clever', '2');
    await page.click('#entity-submit-btn');
    await expect(page.locator('#entity-form-modal')).toHaveCount(0);

    await page.waitForFunction(() => {
      const attrs = window.matrixVTTClient?.state?.characters?.get('chr-aria')?.attributes;
      return attrs?.flashy === 3 && attrs?.clever === 2;
    }, null, { timeout: 10_000 });

    // Re-open the edit form to verify the saved FATE attributes round-trip into the form inputs.
    await page.locator('.char-sheet').getByRole('button', { name: /edit character/i }).click();
    await expect(page.locator('#entity-form-modal')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#entity-attr-flashy')).toHaveValue('3');
    await expect(page.locator('#entity-attr-clever')).toHaveValue('2');
    await page.locator('#entity-form-modal').getByRole('button', { name: /^cancel$/i }).click();
    await expect(page.locator('#entity-form-modal')).toHaveCount(0);

    // Switch to the Skills sub-tab and verify FATE skills render and can be rated.
    const skillsTab = page.locator('#companion-subtab-skills');
    await expect(skillsTab).toBeVisible({ timeout: 5_000 });
    await skillsTab.click();
    const list = page.locator('.skills-tab-list');
    await expect(list).toBeVisible({ timeout: 5_000 });
    await expect(list).toContainText('Athletics');
    await expect(list).toContainText('Will');

    await list.getByRole('button', { name: 'Edit Athletics' }).click();
    await expect(page.locator('#skill-override-modal')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#skill-bonus')).toBeFocused();
    await page.fill('#skill-bonus', '3');
    await page.locator('#skill-override-form button[type="submit"]').click();
    await expect(page.locator('#skill-override-modal')).toHaveCount(0);
    await expect(list.locator('.skill-full-row', { hasText: 'Athletics' })).toContainText('+3');
  });
});
