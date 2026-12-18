/** The Table look on a real homeserver: the edge folder's tabs for GM and player, and a roll on the GM's board. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, claimCharacter, waitForConnected, userId } from './fixtures/live.js';

// The edge folder is the desktop layout; a phone gets the tool rail.
test.use({ viewport: { width: 1280, height: 800 } });

/** Campaign setup runs in Classic, whose ids the helpers read; then the page reopens in the Table look. */
async function intoTable(page) {
  await page.evaluate(() => localStorage.setItem('vtt:accessibility', JSON.stringify({ look: 'table' })));
  await page.reload();
  await expect(page.locator('[data-shell="table"]')).toBeVisible();
  await waitForConnected(page);
  await expect(page.locator('.edge-folder')).toBeVisible();
}

const tabNames = (page) => page.locator('.edge-folder__tabs .edge-folder__label').allInnerTexts();
const openTab = (page) => page.locator('.edge-folder__tabs [aria-selected="true"] .edge-folder__label').innerText();
const select = (page, tokenId) => page.evaluate((id) => { window.matrixVTTClient.state.selectedToken = id; }, tokenId);
const currentToken = (page) => page.evaluate(() => {
  const { order, current_index } = window.matrixVTTClient.state.initiative;
  return order[current_index]?.token_id;
});

test('the folder tabs follow the moment for GM and player, and a board roll reaches both', async ({ openUser }) => {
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
  expect(await tabNames(gm)).toEqual(['Play', 'Map', 'Draw', 'Fight', 'More']);
  await expect.poll(() => tabNames(player)).toEqual(['Me', 'Play', 'Draw', 'More']);

  // A selected token puts its own tab on top and opens it; clearing it opens Play again.
  await select(gm, cast.npcToken);
  await expect.poll(() => tabNames(gm)).toEqual(['Orc', 'Play', 'Map', 'Draw', 'Fight', 'More']);
  expect(await openTab(gm)).toBe('Orc');
  await select(gm, null);
  await expect.poll(() => openTab(gm)).toBe('Play');

  // Combat from the Fight tab gives the player a Turn tab on their turn only.
  await gm.getByRole('tab', { name: 'Fight' }).click();
  await gm.locator('#edge-folder-panel').getByRole('button', { name: /^Start combat/ }).click();
  await gm.getByRole('dialog').getByRole('button', { name: 'Randomize all' }).click();
  await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.initiative.active)).toBe(true);
  if ((await currentToken(gm)) !== cast.npcToken) await gm.getByRole('button', { name: 'Next turn' }).click();
  await expect.poll(() => currentToken(player)).toBe(cast.npcToken);
  expect(await tabNames(player)).not.toContain('Turn');
  await gm.getByRole('button', { name: 'Next turn' }).click();
  await expect.poll(() => tabNames(player)).toEqual(['Turn', 'Me', 'Play', 'Draw', 'More']);
  expect(await openTab(player)).toBe('Turn');
  await player.getByRole('button', { name: 'End my turn' }).click();
  await expect.poll(() => currentToken(gm)).toBe(cast.npcToken);
  await expect.poll(() => tabNames(player)).toEqual(['Me', 'Play', 'Draw', 'More']);

  // The GM throws on the board's felt; both books record the roll.
  const board = gm.getByRole('region', { name: 'Your screen' });
  await board.getByRole('button', { name: 'Pick d6' }).click();
  await board.locator('.felt').click();
  await expect(board.locator('.felt__total')).toHaveText(/^\d+$/);
  const total = await board.locator('.felt__total').innerText();
  await expect(gm.locator('.notebook')).toContainText(`1d6`);
  await expect(player.locator('.notebook')).toContainText(new RegExp(`1d6\\D+${total}\\b`));
});
