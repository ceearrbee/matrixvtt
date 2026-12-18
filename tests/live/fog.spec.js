/** Fog and hidden tokens through a real homeserver: what the player can see and search for. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast } from './fixtures/live.js';

const seen = (page, id) => page.evaluate((tokenId) => {
  const { state } = window.matrixVTTClient;
  // A player's client drops a hidden token, so a missing one counts as unseen.
  return state.tokens.has(tokenId) && state.isTokenVisibleToPlayer(state.tokens.get(tokenId));
}, id);

/** Names the player's search finds for a query. */
async function search(page, query) {
  await page.keyboard.press('Control+k');
  await page.locator('#cp-input').fill(query);
  // The index builds on open; give the rows a moment before reading them.
  await page.waitForTimeout(300);
  const names = await page.locator('.cp-row .cp-row__name').allInnerTexts();
  await page.keyboard.press('Escape');
  await expect(page.locator('#command-palette')).toHaveCount(0);
  return names;
}

test('fog and a hidden token keep a monster from the player', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Fog ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  const cast = await seedCast(gm);
  await joinCampaign(gm, player, 'player1', campaign);
  // A new map starts under fog, so the player sees neither token.
  await expect.poll(() => player.evaluate((id) => window.matrixVTTClient.state.tokens.has(id), cast.npcToken)).toBe(true);
  expect(await seen(player, cast.npcToken)).toBe(false);
  expect(await seen(player, cast.pcToken)).toBe(false);

  // One cell opens under Aria (2,3). The orc at 5,3 stays in fog.
  await gm.evaluate(() => window.matrixVTTClient.state.updateFog({ mode: 'hidden', revealed: ['2,3'] }));
  await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.fog?.revealed)).toEqual(['2,3']);
  await expect.poll(() => seen(player, cast.pcToken)).toBe(true);
  expect(await seen(player, cast.npcToken)).toBe(false);
  const found = await search(player, 'Live');
  expect(found).toContain('Aria Live');
  expect(found).not.toContain('Orc Live');
  expect(await seen(gm, cast.npcToken)).toBe(true);

  // Revealing the orc's cell shows it.
  await gm.evaluate(() => window.matrixVTTClient.state.updateFog({ mode: 'hidden', revealed: ['2,3', '5,3'] }));
  await expect.poll(() => seen(player, cast.npcToken)).toBe(true);
  expect(await search(player, 'Orc')).toContain('Orc Live');

  // A token the GM hides stays out of sight and search, revealed cell or not.
  await gm.evaluate((id) => {
    const { state } = window.matrixVTTClient;
    return state.updateToken(id, { ...state.tokens.get(id), visible: false });
  }, cast.npcToken);
  await expect.poll(() => seen(player, cast.npcToken)).toBe(false);
  expect(await search(player, 'Orc')).not.toContain('Orc Live');

  // Turning party sight off reaches the player's settings.
  await gm.evaluate(() => {
    const { state } = window.matrixVTTClient;
    return state.updateSettings({ ...state.settings, share_sight: false });
  });
  await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.settings.share_sight)).toBe(false);
});
