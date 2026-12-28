/** The Table look on a real homeserver: the map tools of GM and player, a fight, and a roll both stories record. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, claimCharacter, waitForConnected, userId } from './fixtures/live.js';

// The shelf is the desktop layout.
test.use({ viewport: { width: 1280, height: 800 } });

/** Campaign setup runs in Classic, whose ids the helpers read; then the page reopens in the Table look. */
async function intoTable(page) {
  await page.evaluate(() => localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table' })));
  await page.reload();
  await expect(page.locator('[data-shell="table"]')).toBeVisible();
  await waitForConnected(page);
  await page.getByRole('button', { name: 'Map tools' }).click();
  await expect(page.locator('.map-tray')).toBeVisible();
}

const setup = (page) => page.locator('.map-tray').getByRole('group', { name: 'Map setup' });
const currentToken = (page) => page.evaluate(() => {
  const { order, current_index } = window.matrixVTTClient.state.initiative;
  return order[current_index]?.token_id;
});

test('the map tools fit the role, a fight passes the turn, and a roll reaches both stories', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Table ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  const cast = await seedCast(gm);
  await joinCampaign(gm, player, 'player1', campaign);
  await claimCharacter(player, cast.character);
  await expect.poll(() => gm.evaluate(
    (id) => window.matrixVTTClient.state.tokens.get(id)?.owner_user_id, cast.pcToken,
  )).toBe(userId('player1'));

  await intoTable(gm);
  await intoTable(player);
  await expect(setup(gm)).toBeVisible();
  await expect(setup(player)).toHaveCount(0);

  await gm.getByRole('button', { name: 'Start combat' }).click();
  await gm.getByRole('dialog').getByRole('button', { name: 'Randomize all' }).click();
  await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.initiative.active)).toBe(true);
  if ((await currentToken(gm)) !== cast.npcToken) await gm.getByRole('button', { name: 'Next turn' }).click();
  await expect.poll(() => currentToken(player)).toBe(cast.npcToken);
  await expect(player.locator('.turn-marker')).not.toHaveText('End turn');
  await gm.getByRole('button', { name: 'Next turn' }).click();
  await expect(player.locator('.turn-marker')).toHaveText('End turn');
  await player.locator('.turn-marker').click();
  await expect.poll(() => currentToken(gm)).toBe(cast.npcToken);

  await gm.getByRole('button', { name: 'Roll d6' }).click();
  const total = await gm.locator('.throw-card strong').innerText();
  await expect(gm.locator('.notebook')).toContainText('1d6');
  await expect(player.locator('.notebook')).toContainText(new RegExp(`1d6\\D+${total}\\b`));
});
