/** Sheet edits and journal pages between GM and player on a real homeserver. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, claimCharacter, userId } from './fixtures/live.js';

const journal = (page) => page.locator('.left-index__section[data-section="journal"]');

async function writePage(gm, title, body, visibility) {
  await journal(gm).getByRole('button', { name: 'Write a page' }).click();
  const form = gm.locator('#page-form-modal');
  await form.locator('#page-title').fill(title);
  await form.locator('#page-visibility').selectOption(visibility);
  await form.locator('#page-body').fill(body);
  await form.locator('#page-submit').click();
  await expect(form).toHaveCount(0);
}

test('a player edits their own sheet only, and reads the pages shared with them', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Sheets ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  const cast = await seedCast(gm);
  await joinCampaign(gm, player, 'player1', campaign);
  await claimCharacter(player, cast.character);
  await expect.poll(() => player.evaluate(
    (id) => window.matrixVTTClient.state.characters.get(id)?.claimed_by_user_id, cast.character,
  )).toBe(userId('player1'));

  // The player's sheet edit reaches the GM; an edit to the GM's NPC is refused.
  await player.evaluate((id) => {
    const { state } = window.matrixVTTClient;
    return state.updateCharacter(id, { ...state.characters.get(id), notes: 'Owes the miller a favour.' });
  }, cast.character);
  await expect.poll(() => gm.evaluate(
    (id) => window.matrixVTTClient.state.characters.get(id)?.notes, cast.character,
  )).toBe('Owes the miller a favour.');
  const refused = await player.evaluate((id) => {
    const { state } = window.matrixVTTClient;
    return state.updateNPC(id, { ...state.npcs.get(id), notes: 'Player wrote this' }).then(() => null, (err) => err.message);
  }, cast.npc);
  expect(refused).toBeTruthy();
  await gm.waitForTimeout(1000);
  expect(await gm.evaluate((id) => window.matrixVTTClient.state.npcs.get(id)?.notes, cast.npc)).not.toBe('Player wrote this');

  // A page for players shows in the player's journal and opens; a GM-visible page does not show.
  await writePage(gm, 'The mill', 'Flour and secrets.', 'players');
  await writePage(gm, 'GM prep', 'The miller is the villain.', 'gm');
  await expect(journal(player).getByText('The mill')).toBeVisible();
  await journal(player).getByText('The mill').click();
  await expect(player.locator('.floating-doc')).toContainText('Flour and secrets.');
  await player.waitForFunction(
    () => [...window.matrixVTTClient.state.pages.values()].some((p) => p.title === 'GM prep'),
  );
  await expect(journal(player).getByText('GM prep')).toHaveCount(0);
  await expect(journal(gm).getByText('GM prep')).toBeVisible();
});
