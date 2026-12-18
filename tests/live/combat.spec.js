/** Combat across two browsers: turn order, previous turn, and who may move. */
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, claimCharacter, userId } from './fixtures/live.js';

const initiative = (page) => page.evaluate(() => window.matrixVTTClient.state.initiative);
const currentToken = async (page) => {
  const { order, current_index } = await initiative(page);
  return order[current_index].token_id;
};
const tokenAt = (page, id) => page.evaluate(
  (tokenId) => { const t = window.matrixVTTClient.state.tokens.get(tokenId); return [t.col, t.row]; }, id,
);

test('combat runs for the GM, and the player moves only on their turn', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Combat ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  const cast = await seedCast(gm);
  await joinCampaign(gm, player, 'player1', campaign);
  await claimCharacter(player, cast.character);
  await expect.poll(() => gm.evaluate(
    (id) => window.matrixVTTClient.state.tokens.get(id)?.owner_user_id, cast.pcToken,
  )).toBe(userId('player1'));

  // Start combat: both pages see the same order.
  await gm.getByRole('button', { name: /^Start combat/ }).click();
  await gm.getByRole('dialog').getByRole('button', { name: 'Randomize all' }).click();
  await expect.poll(async () => (await initiative(player)).active).toBe(true);
  const started = await initiative(gm);
  expect(started.order.map((e) => e.token_id).sort()).toEqual([cast.npcToken, cast.pcToken].sort());
  expect(started.round).toBe(1);

  // Next turn and previous turn, from the GM's panel.
  const panel = gm.locator('#shell-sheet-drawer');
  const first = await currentToken(gm);
  await panel.locator('[data-action="end-turn"]').click();
  await expect.poll(() => currentToken(player)).not.toBe(first);
  const second = await currentToken(gm);
  await panel.locator('[data-action="prev-turn"]').click();
  await expect.poll(() => currentToken(player)).toBe(first);
  await panel.locator('[data-action="end-turn"]').click();
  await expect.poll(() => currentToken(player)).toBe(second);

  // Off turn the player cannot move; on turn they can, and the GM sees it.
  const move = (col, row) => player.evaluate(
    ([id, c, r]) => window.matrixVTTClient.state.updateTokenPosition(id, c, r), [cast.pcToken, col, row],
  );
  const [col, row] = await tokenAt(gm, cast.pcToken);
  if (second === cast.pcToken) await panel.locator('[data-action="end-turn"]').click();
  await expect.poll(() => currentToken(player)).toBe(cast.npcToken);
  await expect(move(col + 1, row)).rejects.toThrow(/denied/i);
  expect(await tokenAt(gm, cast.pcToken)).toEqual([col, row]);

  await panel.locator('[data-action="end-turn"]').click();
  await expect.poll(() => currentToken(player)).toBe(cast.pcToken);
  await move(col + 1, row);
  await expect.poll(() => tokenAt(gm, cast.pcToken)).toEqual([col + 1, row]);

  // End combat clears it for everyone.
  await panel.locator('[data-action="end-combat"]').click();
  await gm.getByRole('dialog').getByRole('button', { name: 'End combat' }).click();
  await expect.poll(async () => (await initiative(player)).active).toBeFalsy();
  expect((await initiative(gm)).active).toBeFalsy();
});
