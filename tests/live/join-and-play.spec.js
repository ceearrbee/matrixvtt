/** Invite a player, see the map, claim a character, chat and roll dice. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, claimCharacter, userId } from './fixtures/live.js';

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
