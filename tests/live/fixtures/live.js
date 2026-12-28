/**
 * Helpers for the live specs: the real standalone app against the local
 * Synapse that scripts/live-synapse.sh starts. Users gm, player1 and
 * player2 exist there with the password live-<name>-pw.
 */
import { test as base, expect } from '@playwright/test';

export { expect };

export const HOMESERVER = `http://localhost:${process.env.LIVE_SYNAPSE_PORT ?? 18008}`;

export const userId = (name) => `@${name}:localhost`;

// Everyone skips the first-run tour so it cannot cover the controls.
async function newUserPage(browser, name) {
  const context = await browser.newContext();
  await context.addInitScript((id) => {
    localStorage.setItem('vtt-tutorial-completed', 'true');
    localStorage.setItem('mxvtt:tour-completed::' + id, '1');
  }, userId(name));
  const page = await context.newPage();
  return { context, page };
}

export const test = base.extend({
  // browser.newContext() keeps the config's use options (classic look, bypassCSP).
  openUser: async ({ browser }, use) => {
    const contexts = [];
    const pageErrors = [];
    await use(async (name) => {
      const made = await newUserPage(browser, name);
      made.page.on('pageerror', (err) => pageErrors.push(`${name}: ${err.message}`));
      contexts.push(made.context);
      return made.page;
    });
    for (const context of contexts) await context.close();
    test.info().annotations.push(...pageErrors.map((description) => ({ type: 'page error', description })));
  },
});

/** Fill the login form that is on screen and wait for the room list. */
export async function submitLogin(page, name) {
  await page.getByText('Advanced', { exact: true }).click();
  await page.getByLabel('Server address').fill(HOMESERVER);
  await page.getByLabel('Username').fill(name);
  await page.getByLabel('Password', { exact: true }).fill(`live-${name}-pw`);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('#discovery-userid')).toContainText(userId(name));
}

export async function signIn(page, name) {
  await page.goto('app.html');
  await submitLogin(page, name);
}

// The create-campaign fold is shut for an account that already has rooms.
async function openCreateFold(page) {
  const fold = page.locator('details.discovery-create');
  await expect(fold).toBeVisible();
  await expect(page.locator('#active-loading')).toBeHidden();
  if (!(await fold.evaluate((el) => el.open))) await fold.locator('summary').click();
}

/** GM creates a campaign from the room list and lands in the shell. */
export async function createCampaign(page, name) {
  await openCreateFold(page);
  await page.getByLabel('Campaign name').fill(name);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.locator('.shell[data-ui-mode]')).toBeVisible();
  await expect(page.locator('#setup-wizard')).toHaveCount(0);
  await waitForConnected(page);
  // The invite modal opens by itself once setup finishes; close it.
  // Escape works once the modal has the focus.
  await expect(page.locator('#invite-player-modal :focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('#invite-player-modal')).toHaveCount(0);
}

export function waitForConnected(page) {
  return page.waitForFunction(
    () => window.matrixVTTClient?.clientManager?._client?.status === 'connected'
      && !!window.matrixVTTClient?.state?.settings?.name,
  );
}

export const isGM = (page) => page.evaluate(() => window.matrixVTTClient.state.isGM());

/** GM invites a player by Matrix ID from the menu. */
export async function invitePlayer(gm, name) {
  await gm.locator('.left-index__menu-btn').click();
  await gm.locator('[data-menu-item="invite"]').click();
  const modal = gm.locator('#invite-player-modal');
  // The modal re-renders as its link and room state load; typing earlier can be lost.
  await expect(modal.locator('#invite-player-link')).toHaveValue(/join=/);
  const idField = modal.getByLabel('Matrix ID');
  if (!(await idField.isVisible())) await modal.getByText('Invite a specific Matrix user').click();
  await idField.fill(userId(name));
  await expect(idField).toHaveValue(userId(name));
  await modal.getByRole('button', { name: 'Send invite' }).click();
  await expect(modal).toHaveCount(0);
}

/** A signed-in player accepts the invite to a campaign and lands in the shell. */
export async function acceptInvite(page, campaign) {
  await page.locator('.room-card').filter({ hasText: campaign }).getByRole('button', { name: 'Accept' }).click();
  await expect(page.locator('.shell[data-ui-mode]')).toBeVisible();
  await waitForConnected(page);
}

/** Invite a player and bring their page into the campaign. */
export async function joinCampaign(gm, page, name, campaign) {
  await invitePlayer(gm, name);
  await signIn(page, name);
  await acceptInvite(page, campaign);
}

/**
 * The GM writes a character, an NPC and a token for each through the app's
 * own state API. Returns the ids.
 */
export function seedCast(gm) {
  return gm.evaluate(async () => {
    const sm = window.matrixVTTClient.state;
    const map_id = sm.settings.active_map_id;
    const actor = (id, name, type) => ({ id, name, type, hp_max: 20, hp_current: 20, ac: 12, speed: 30 });
    const token = (id, sheet_id, name, type, col) => ({
      id, sheet_id, name, type, map_id, col, row: 3, size: 1, visible: true, hp_max: 20, hp_current: 20,
    });
    await sm.updateCharacter('live-aria', actor('live-aria', 'Aria Live', 'pc'));
    await sm.updateNPC('live-orc', actor('live-orc', 'Orc Live', 'npc'));
    await sm.updateToken('live-tok-aria', token('live-tok-aria', 'live-aria', 'Aria Live', 'pc', 2));
    await sm.updateToken('live-tok-orc', token('live-tok-orc', 'live-orc', 'Orc Live', 'npc', 5));
    return { map_id, character: 'live-aria', npc: 'live-orc', pcToken: 'live-tok-aria', npcToken: 'live-tok-orc' };
  });
}

/** The player claims a character from the Sheet tab and confirms. */
export async function claimCharacter(player, characterId) {
  await player.locator(`[data-character-card="${characterId}"]`).click();
  await player.getByRole('button', { name: /claim this character/i }).click();
  await player.locator('[data-confirm]').click();
}
