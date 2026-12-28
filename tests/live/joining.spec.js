/** Joining through an invite link and a knock the GM approves, then a player raised to co-GM. */
import { test, expect, signIn, createCampaign, waitForConnected, isGM, userId, HOMESERVER } from './fixtures/live.js';

/** The join query of the campaign's invite link, as the GM's invite window shows it. */
async function inviteQuery(gm) {
  await gm.locator('.left-index__menu-btn').click();
  await gm.locator('[data-menu-item="invite"]').click();
  const link = gm.locator('#invite-player-link');
  await expect(link).toHaveValue(/join=/);
  const query = new URL(await link.inputValue()).search;
  await gm.keyboard.press('Escape');
  return query;
}

test('a player knocks through the invite link, the GM lets them in, then makes them co-GM', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player2');
  const campaign = `Knock ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  const query = await inviteQuery(gm);

  // Signed out, the link survives sign-in and offers the room; joining is refused, so the player asks.
  await player.goto(`app.html${query}`);
  await expect(player.locator('#invite-banner')).toBeVisible();
  await player.getByText('Advanced', { exact: true }).click();
  await player.getByLabel('Server address').fill(HOMESERVER);
  await player.getByLabel('Username').fill('player2');
  await player.getByLabel('Password', { exact: true }).fill('live-player2-pw');
  await player.getByRole('button', { name: 'Sign in', exact: true }).click();
  // A private room may offer no preview, and then the request comes straight away.
  const preview = player.locator('#room-preview-modal [data-confirm]');
  const knock = player.locator('#knock-dialog');
  await expect(preview.or(knock)).toBeVisible();
  if (await preview.isVisible()) await preview.click();
  await expect(knock).toBeVisible();
  await knock.locator('#knock-reason').fill('Thursday group');
  await knock.getByRole('button', { name: 'Send request' }).click();
  await expect(player.locator('.knock-waiting')).toContainText('Request sent');

  // The GM sees the knock with its note in the party tab and approves it.
  await gm.locator('.right-companion .ctabs:not(.ctabs--sub) .ctab[data-tab="party"]').click();
  const row = gm.locator(`[data-knock-user="${userId('player2')}"]`);
  await expect(row).toContainText('Thursday group');
  await row.getByRole('button', { name: 'Approve' }).click();
  await expect(row).toHaveCount(0);

  // The waiting page hears the invite and joins.
  await expect(player.locator('.knock-waiting')).toContainText('The GM let you in');
  await player.locator('.knock-waiting').getByRole('button', { name: /^Join / }).click();
  await expect(player.locator('.shell[data-ui-mode]')).toBeVisible();
  await waitForConnected(player);
  expect(await isGM(player)).toBe(false);

  // Raising the player's power level makes them a co-GM on their own client.
  await gm.evaluate((id) => window.matrixVTTClient.state.widgetManager.setRoomPowerLevels([id]), userId('player2'));
  await expect.poll(() => isGM(player)).toBe(true);
  expect(await isGM(gm)).toBe(true);
});

test('a refused player is told, over a reload too, and gets in after asking again', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  await signIn(gm, 'gm');
  await createCampaign(gm, `Refused ${Date.now()}`);
  const query = await inviteQuery(gm);
  await signIn(player, 'player1');

  // The link outlives a closed request window.
  await player.goto(`app.html${query}`);
  const preview = player.locator('#room-preview-modal [data-confirm]');
  const knock = player.locator('#knock-dialog');
  const ask = async () => {
    await expect(preview.or(knock)).toBeVisible();
    if (await preview.isVisible()) await preview.click();
    await expect(knock).toBeVisible();
  };
  await ask();
  await knock.getByRole('button', { name: 'Cancel' }).click();
  await player.getByRole('button', { name: 'Continue to the campaign' }).click();
  await ask();
  await knock.getByRole('button', { name: 'Send request' }).click();
  const waiting = player.locator('.knock-waiting');
  await expect(waiting).toContainText('Request sent');
  await player.reload();
  await expect(waiting).toContainText('Request sent');

  await gm.locator('.right-companion .ctabs:not(.ctabs--sub) .ctab[data-tab="party"]').click();
  const row = gm.locator(`[data-knock-user="${userId('player1')}"]`);
  await row.getByRole('button', { name: 'Deny' }).click();
  const sure = gm.locator('[data-confirm]');
  await expect(sure.or(row)).not.toHaveCount(0);
  if (await sure.isVisible()) await sure.click();
  await expect(row).toHaveCount(0);

  await expect(waiting).toContainText('The GM did not let you in');
  await waiting.getByRole('button', { name: 'Ask again' }).click();
  await knock.getByRole('button', { name: 'Send request' }).click();
  await expect(waiting).toContainText('Request sent');
  await row.getByRole('button', { name: 'Approve' }).click();
  await waiting.getByRole('button', { name: /^Join / }).click();
  await waitForConnected(player);
});
