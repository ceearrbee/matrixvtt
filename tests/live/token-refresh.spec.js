/** A session stays signed in and keeps writing past the server's 60 s token lifetime. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast } from './fixtures/live.js';

test('a signed-in GM still writes after 70 seconds', async ({ openUser }) => {
  test.slow();
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Refresh ${Date.now()}`;

  // Synapse issues an expiring token only to a login that asks for a refresh token.
  let refreshToken;
  gm.on('response', async (res) => {
    if (res.url().endsWith('/_matrix/client/v3/login')) refreshToken = (await res.json()).refresh_token;
  });
  await signIn(gm, 'gm');
  test.info().annotations.push({
    type: 'note',
    description: refreshToken ? 'password login got a refresh token' : 'password login got no refresh token, so Synapse never expires it',
  });

  await createCampaign(gm, campaign);
  const cast = await seedCast(gm);
  await joinCampaign(gm, player, 'player1', campaign);

  await gm.waitForTimeout(70_000);

  await gm.locator('#chat-input').fill('Still here after a minute');
  await gm.locator('#chat-send').click();
  await expect(player.locator('.log-panel__feed')).toContainText('Still here after a minute');
  await gm.evaluate((id) => window.matrixVTTClient.state.updateTokenPosition(id, 6, 6), cast.npcToken);
  await expect.poll(() => player.evaluate(
    (id) => window.matrixVTTClient.state.tokens.get(id)?.col, cast.npcToken,
  )).toBe(6);
  await expect(gm.locator('#login-form')).toHaveCount(0);
});
