/** Two tabs of one signed-in user see the same table. */
import { test, expect, signIn, createCampaign, seedCast, waitForConnected } from './fixtures/live.js';

const tokenAt = (page, id) => page.evaluate(
  (tokenId) => { const t = window.matrixVTTClient.state.tokens.get(tokenId); return [t?.col, t?.row]; }, id,
);

/** A GM with a campaign open in two tabs of one browser. */
async function twoTabs(openUser) {
  const first = await openUser('gm');
  const campaign = `Tabs ${Date.now()}`;
  await signIn(first, 'gm');
  await createCampaign(first, campaign);
  const cast = await seedCast(first);
  const second = await first.context().newPage();
  await second.goto('app.html');
  await expect(second.locator('.shell[data-ui-mode]')).toBeVisible();
  await waitForConnected(second);
  return { first, second, cast, campaign };
}

test('a second tab opens the same campaign and token edits reach both', async ({ openUser }) => {
  const { first, second, cast, campaign } = await twoTabs(openUser);

  expect(await second.evaluate(() => window.matrixVTTClient.state.settings.name)).toBe(campaign);
  await expect.poll(() => tokenAt(second, cast.npcToken)).toEqual([5, 3]);

  await first.evaluate((id) => window.matrixVTTClient.state.updateTokenPosition(id, 7, 4), cast.npcToken);
  await expect.poll(() => tokenAt(second, cast.npcToken)).toEqual([7, 4]);
  await second.evaluate((id) => window.matrixVTTClient.state.updateTokenPosition(id, 8, 8), cast.npcToken);
  await expect.poll(() => tokenAt(first, cast.npcToken)).toEqual([8, 8]);
});

test('a chat message sent in one tab shows in the other', async ({ openUser }) => {
  const { first, second } = await twoTabs(openUser);

  await second.locator('#chat-input').fill('Typed in the second tab');
  await second.locator('#chat-send').click();
  await expect(second.locator('.log-panel__feed')).toContainText('Typed in the second tab');
  await expect(first.locator('.log-panel__feed')).toContainText('Typed in the second tab');
  // The sending tab logs it once, from its own local row.
  await expect(second.locator('.log-panel__feed').getByText('Typed in the second tab')).toHaveCount(1);
  await expect(first.locator('.log-panel__feed').getByText('Typed in the second tab')).toHaveCount(1);
});
