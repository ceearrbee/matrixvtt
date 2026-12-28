/** A public roll in the Table look lands on the other person's screen too. A roll for the GM only does not. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, claimCharacter, waitForConnected, userId } from './fixtures/live.js';

test.use({ viewport: { width: 1280, height: 800 } });

/** Setup runs in Classic, whose ids the helpers read. */
async function intoTable(page) {
  await page.evaluate(() => localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table' })));
  await page.reload();
  await expect(page.locator('.dice-overlay')).toBeAttached();
  await waitForConnected(page);
}

const rollD20 = async (page, visibility) => {
  await page.evaluate((mode) => window.matrixVTTClient.ui.setRollVisibility(mode), visibility);
  await page.locator('.dice-tray').getByRole('button', { name: /d20/ }).first().click();
};

test('a roll for everyone lands on both screens', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Throw ${Date.now()}`;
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

  const theirCard = gm.locator('.dice-overlay [aria-hidden="true"] .throw-card');
  await rollD20(player, 'public');
  await expect(theirCard).toContainText('Aria Live:');
  await expect(theirCard).toContainText('1d20');
  await expect(gm.locator('.throw-die')).toHaveCount(1);
  await expect(gm.locator('.throw-die')).toHaveCount(0);

  await rollD20(player, 'hidden');
  await expect(gm.locator('.notebook').getByText(/rolled 1d20/)).toHaveCount(2);
  await expect(gm.locator('.throw-die')).toHaveCount(0);
});
