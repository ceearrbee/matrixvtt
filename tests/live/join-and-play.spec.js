/** Invite a player, see the map, claim a character, chat and roll dice. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, claimCharacter, waitForConnected, userId } from './fixtures/live.js';

test('an invited player joins, claims a character, chats and rolls', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Join ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  const cast = await seedCast(gm);
  await joinCampaign(gm, player, 'player1', campaign);

  // The player sees the GM's map and its tokens.
  await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.settings.active_map_id))
    .toBe(cast.map_id);
  await expect(player.locator('#map-canvas')).toBeVisible();
  await player.waitForFunction(
    (id) => !!window.matrixVTTClient.ui.mapRenderer?.state?.tokens?.get(id),
    cast.pcToken,
  );

  // The player claims the character and the GM sees the claim, token included.
  await claimCharacter(player, cast.character);
  await expect.poll(() => gm.evaluate(
    (id) => window.matrixVTTClient.state.characters.get(id)?.claimed_by_user_id, cast.character,
  )).toBe(userId('player1'));
  await expect.poll(() => gm.evaluate(
    (id) => window.matrixVTTClient.state.tokens.get(id)?.owner_user_id, cast.pcToken,
  )).toBe(userId('player1'));

  // Chat runs both ways.
  await player.locator('#chat-input').fill('Greetings from the player');
  await player.locator('#chat-send').click();
  await expect(gm.locator('.log-panel__feed')).toContainText('Greetings from the player');
  await gm.locator('#chat-input').fill('The GM answers');
  await gm.locator('#chat-send').click();
  await expect(player.locator('.log-panel__feed')).toContainText('The GM answers');

  // A roll shows in the roller's result and in the other page's log.
  await player.locator('[data-dice-strip-toggle]').click();
  await player.locator('[data-dice="d20"]').click();
  await expect(player.locator('#dice-result .dice-result__total')).toHaveText(/^\d+$/);
  const total = await player.locator('#dice-result .dice-result__total').innerText();
  await expect(gm.locator('.log-panel__feed')).toContainText(`rolled 1d20: ${total}`);
  await expect(player.locator('.log-panel__feed')).toContainText(`1d20 → ${total}`);
});

test('the invite modal states who can join', async ({ openUser }) => {
  const gm = await openUser('gm');
  await signIn(gm, 'gm');
  await createCampaign(gm, `Rules ${Date.now()}`);

  await gm.locator('.left-index__menu-btn').click();
  await gm.locator('[data-menu-item="invite"]').click();
  await expect(gm.locator('#invite-access-state')).toContainText(/ask to join/i);
});

test('a player picks a character, the GM puts it on the map, and the player moves it', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Seat ${Date.now()}`;
  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  await joinCampaign(gm, player, 'player1', campaign);
  for (const page of [gm, player]) {
    await page.evaluate(() => localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table' })));
    await page.reload();
    await expect(page.locator('[data-shell="table"]')).toBeVisible();
    await waitForConnected(page);
  }

  // The privacy notice comes first, and the characters after it.
  await expect(player.locator('.room-notice')).toBeVisible();
  await expect(player.locator('.pick-card')).toHaveCount(0);
  await player.locator('.room-notice').getByRole('button', { name: 'Got it' }).click();
  await player.locator('.pick-card', { hasText: 'Brenna Oakhand' }).click();
  await expect(player.locator('.party-cards')).toContainText('Your GM puts you on the map');
  await gm.getByRole('button', { name: 'Put on the map' }).click();
  const place = (page) => page.evaluate((me) => {
    const token = [...window.matrixVTTClient.state.tokens.values()].find((t) => t.owner_user_id === me);
    return token ? { id: token.id, col: token.col } : null;
  }, userId('player1'));
  await expect.poll(() => place(player)).not.toBeNull();
  await expect(player.locator('.party-cards')).not.toContainText('Your GM puts you on the map');
  await expect(gm.getByRole('button', { name: 'Put on the map' })).toHaveCount(0);
  const { id, col } = await place(player);
  await player.evaluate((tokenId) => {
    document.getElementById('map-canvas').focus();
    window.matrixVTTClient.ui.mapRenderer.setSelectedToken(tokenId);
  }, id);
  await player.keyboard.press('ArrowRight');
  await player.keyboard.press('Enter');
  await expect.poll(async () => (await place(gm))?.col).toBe(col + 1);
});
