/** Who sees a roll: everyone, the GM only, or the roller alone, across a real homeserver. */
import { test, expect, signIn, createCampaign, joinCampaign } from './fixtures/live.js';

const feed = (page) => page.locator('.log-panel__feed');

/** Rolls a d20 with the given visibility from the dice strip and returns the total. */
async function rollD20(page, visibility) {
  await page.evaluate((mode) => window.matrixVTTClient.ui.setRollVisibility(mode), visibility);
  await page.locator('[data-dice="d20"]').click();
  const total = page.locator('#dice-result .dice-result__total');
  await expect(total).toHaveText(/^\d+$/);
  return total.innerText();
}

/** A chat line sent after a roll; once the other side shows it, the roll would have arrived too. */
async function marker(from, to, text) {
  await from.locator('#chat-input').fill(text);
  await from.locator('#chat-send').click();
  await expect(feed(to)).toContainText(text);
}

const rollLines = (page, name) => feed(page).getByText(new RegExp(`${name} rolled 1d20`));

test('a GM-only or self roll never shows for the player, and a player roll for the GM reaches the GM', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Rolls ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  await joinCampaign(gm, player, 'player1', campaign);
  await gm.locator('[data-dice-strip-toggle]').click();
  await player.locator('[data-dice-strip-toggle]').click();

  // GM only, then only me: the player sees neither.
  await rollD20(gm, 'hidden');
  await rollD20(gm, 'self');
  await marker(gm, player, 'After two quiet rolls');
  await expect(rollLines(player, 'gm')).toHaveCount(0);

  // Everyone: the player sees it.
  const shown = await rollD20(gm, 'public');
  await expect(feed(player)).toContainText(`gm rolled 1d20: ${shown}`);
  await expect(rollLines(player, 'gm')).toHaveCount(1);

  // A player's GM-only roll reaches the GM.
  const secret = await rollD20(player, 'hidden');
  await expect(feed(gm)).toContainText(`player1 rolled 1d20: ${secret}`);
});
