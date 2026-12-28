/** Part 1: the campaign is set up, two players come in, pick characters and read what happened last time. */
import { expect, HOMESERVER, signIn, userId, waitForConnected } from '../fixtures/live.js';
import { importIntoNewRoom, renamed, uploadImages, USERS } from '../fixtures/showcase.js';
import { buildPlaythrough } from './campaign.js';
import { escape, inClassic, inState, menu, story, tokenOf } from './hands.js';

async function atTable(page) {
  await expect(page.locator('[data-shell]')).toBeVisible();
  await waitForConnected(page);
}

const gotIt = (page) => page.locator('.room-notice').getByRole('button', { name: 'Got it' }).click();

const pick = async (page, name) => {
  await page.locator('.pick-card', { hasText: name }).click();
  await page.locator('[data-confirm]').click();
  await expect(page.locator('.pick-card')).toHaveCount(0);
};

export const OPENING = [
  {
    name: 'signs in, makes a room and brings in the campaign', who: 'GM', needed: true,
    run: async (t) => {
      const { gm } = t;
      t.campaign = renamed(buildPlaythrough({ users: USERS, media: await uploadImages() }));
      // The shared setup helpers read the ids of the Classic look.
      await gm.goto('app.html');
      await gm.evaluate(() => localStorage.setItem('vtt:accessibility', '{"look":"classic"}'));
      await signIn(gm, 'gm');
      await importIntoNewRoom(gm, t.campaign);
      await gm.evaluate((look) => localStorage.setItem('vtt:accessibility', JSON.stringify({ look })), t.look);
      await gm.reload();
      await atTable(gm);
      await expect(gm.locator('#map-canvas canvas').first()).toBeVisible();
    },
  },
  {
    name: 'invites one player by name and copies the link for the other', who: 'GM', covers: ['invite'], needed: true,
    run: async (t) => {
      const { gm } = t;
      await menu(gm, 'Invite players');
      const modal = gm.locator('#invite-player-modal');
      await expect(modal.locator('#invite-player-link')).toHaveValue(/join=/);
      t.query = new URL(await modal.locator('#invite-player-link').inputValue()).search;
      const id = modal.getByLabel('Matrix ID');
      if (!(await id.isVisible())) await modal.getByText('Invite a specific Matrix user').click();
      await id.fill(userId('player1'));
      await modal.getByRole('button', { name: 'Send invite' }).click();
      await expect(modal).toHaveCount(0);
    },
  },
  {
    name: 'accepts the invite', who: 'Player 1', needed: true,
    run: async ({ aria, campaign }) => {
      await signIn(aria, 'player1');
      await aria.locator('.room-card').filter({ hasText: campaign.settings.name }).getByRole('button', { name: 'Accept' }).click();
      await atTable(aria);
    },
  },
  {
    name: 'follows the link and asks to come in, and the GM approves', who: 'Player 2', covers: ['requests'], needed: true,
    run: async ({ gm, sora, query }) => {
      await sora.goto(`app.html${query}`);
      await expect(sora.locator('#invite-banner')).toBeVisible();
      await sora.getByText('Advanced', { exact: true }).click();
      await sora.getByLabel('Server address').fill(HOMESERVER);
      await sora.getByLabel('Username').fill('player2');
      await sora.getByLabel('Password', { exact: true }).fill('live-player2-pw');
      await sora.getByRole('button', { name: 'Sign in', exact: true }).click();
      const preview = sora.locator('#room-preview-modal [data-confirm]');
      const knock = sora.locator('#knock-dialog');
      await expect(preview.or(knock)).toBeVisible();
      if (await preview.isVisible()) await preview.click();
      await knock.locator('#knock-reason').fill('Thursday group');
      await knock.getByRole('button', { name: 'Send request' }).click();
      await expect(sora.locator('.knock-waiting')).toContainText('Request sent');
      if (await inClassic(gm)) await gm.locator('.companion-tabs [data-tab="party"]').click();
      const request = gm.locator(`[data-knock-user="${userId('player2')}"]`);
      await expect(request).toContainText('Thursday group');
      await request.getByRole('button', { name: 'Approve' }).click();
      await sora.locator('.knock-waiting').getByRole('button', { name: /^Join / }).click();
      await atTable(sora);
    },
  },
  {
    name: 'read who can see the room, and each pick a character', who: 'Both players', covers: ['claim'], needed: true,
    run: async ({ gm, aria, sora }) => {
      for (const [page, name] of [[aria, 'Aria Blackwood'], [sora, 'Sora Moonwhisper']]) {
        await gotIt(page);
        await pick(page, name);
      }
      const owner = async (id) => {
        const c = await inState(gm, 'characters', id);
        return c.claimed_by_user_id || c.player_user_id;
      };
      await expect.poll(() => owner('chr-aria')).toBe(userId('player1'));
      await expect.poll(() => owner('chr-sora')).toBe(userId('player2'));
    },
  },
  {
    name: 'puts both characters on the map', who: 'GM', needed: true,
    run: async (t) => {
      const { gm, aria, sora } = t;
      for (const name of ['Aria Blackwood', 'Sora Moonwhisper']) {
        await gm.locator('.party-cards li', { hasText: name }).getByRole('button', { name: 'Put on the map' }).click();
        await expect(gm.locator('.party-cards li', { hasText: name }).getByRole('button', { name: 'Put on the map' })).toHaveCount(0);
      }
      await expect.poll(async () => (await tokenOf(aria, 'chr-aria'))?.owner_user_id).toBe(userId('player1'));
      await expect.poll(async () => (await tokenOf(sora, 'chr-sora'))?.owner_user_id).toBe(userId('player2'));
      t.ariaToken = (await tokenOf(gm, 'chr-aria')).id;
      t.soraToken = (await tokenOf(gm, 'chr-sora')).id;
    },
  },
  {
    name: 'writes what happened last time, and both players read it once', who: 'GM', covers: ['last-time'],
    run: async ({ gm, aria, sora }) => {
      await menu(gm, 'Write what happened');
      const form = gm.getByRole('dialog', { name: 'Write what happened' });
      await form.getByLabel('What happened').fill('You found the gate open. Someone wants you inside.');
      await form.getByRole('button', { name: 'Save' }).click();
      for (const page of [aria, sora]) {
        const paper = page.getByRole('region', { name: 'Last time' });
        await expect(paper).toContainText('You found the gate open.');
        await paper.getByRole('button', { name: 'Got it' }).click();
        await expect(paper).toHaveCount(0);
      }
      await menu(aria, 'Last time');
      const again = aria.getByRole('dialog', { name: 'Last time' });
      await expect(again).toContainText('You found the gate open.');
      await escape(aria, again);
    },
  },
  {
    name: 'puts away the notes that wait on the table, and sees where things lie', who: 'Everyone', covers: ['layout'],
    run: async ({ gm, aria, sora }) => {
      await gotIt(gm);
      for (const page of [gm, aria, sora]) {
        const note = page.locator('.table-arrival').getByRole('button', { name: 'Not now' });
        await expect(note).toBeVisible();
        await note.click();
        await expect(note).toHaveCount(0);
        const parts = [page.locator('#map-canvas'), page.getByRole('navigation', { name: 'Your things' }), story(page), page.locator('.party-cards'), page.getByRole('region', { name: 'Dice' })];
        for (const part of parts) await expect(part).toBeInViewport();
      }
    },
  },
];
