/** Sign in, create a campaign, sign out, sign back in and resume it. */
import { test, expect, signIn, submitLogin, createCampaign, isGM, userId } from './fixtures/live.js';

test('the creator of a campaign is its GM, also after signing back in', async ({ openUser }) => {
  const page = await openUser('gm');
  const name = `Campaign ${Date.now()}`;

  await signIn(page, 'gm');
  await createCampaign(page, name);
  expect(await isGM(page)).toBe(true);
  const room = await page.evaluate(() => {
    const { clientManager, state } = window.matrixVTTClient;
    return { version: clientManager._client.sdk.getRoom(clientManager.roomId).getVersion(), name: state.settings.name };
  });
  // Room version 12 lists its creator with no power level of their own.
  expect(room).toEqual({ version: '12', name });

  await page.getByRole('button', { name: 'Campaigns' }).click();
  await page.locator('#signout-btn').click();
  await expect(page.locator('#login-form')).toBeVisible();

  await submitLogin(page, 'gm');
  await page.locator('.session-card, .room-card').filter({ hasText: name })
    .getByRole('button', { name: /^(Resume|Join)$/ }).first().click();
  await expect(page.locator('.shell[data-ui-mode]')).toBeVisible();
  await expect.poll(() => isGM(page)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.matrixVTTClient.state.settings.name)).toBe(name);
  expect(await page.evaluate(() => window.matrixVTTClient.clientManager.userId)).toBe(userId('gm'));
});
