/** A handout given to one player shows for that player and no other. */
import { test, expect, signIn, createCampaign, joinCampaign, userId } from './fixtures/live.js';

const journal = (page) => page.locator('.left-index__section[data-section="journal"]');

async function addHandout(gm, title, content, readers) {
  await journal(gm).getByRole('button', { name: /add a handout/i }).first().click();
  const form = gm.locator('#handout-form-modal');
  await form.getByLabel('Title').fill(title);
  await form.locator('#handout-content').fill(content);
  await form.locator('#handout-readers').selectOption(readers);
  await form.getByRole('button', { name: 'Create handout' }).click();
  await expect(form).toHaveCount(0);
}

const handoutId = (page, title) => page.evaluate(
  (t) => [...window.matrixVTTClient.state.handouts].find(([, h]) => h.title === t)?.[0], title,
);

test('a handout for one player stays hidden from the other player', async ({ openUser }) => {
  const gm = await openUser('gm');
  const one = await openUser('player1');
  const two = await openUser('player2');
  const campaign = `Handout ${Date.now()}`;
  const title = 'Letter for player one';

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  await joinCampaign(gm, one, 'player1', campaign);
  await joinCampaign(gm, two, 'player2', campaign);
  await gm.waitForFunction(() => window.matrixVTTClient.state.roomMembers.length === 3);
  await addHandout(gm, title, 'Meet me at the mill.', userId('player1'));

  await expect(journal(one).getByText(title)).toBeVisible();
  await expect.poll(() => handoutId(one, title)).toBeTruthy();
  const id = await handoutId(one, title);
  await one.evaluate((docId) => window.matrixVTTClient.ui.openDoc('handout', docId), id);
  await expect(one.locator('.floating-doc')).toContainText('Meet me at the mill.');

  // The handout reached the other player's state, and the app still hides it.
  await two.waitForFunction(
    (t) => [...window.matrixVTTClient.state.handouts.values()].some((h) => h.title === t),
    title,
  );
  await expect(journal(two).getByText(title)).toHaveCount(0);
  await two.evaluate((docId) => window.matrixVTTClient.ui.openDoc('handout', docId), id);
  await expect(two.locator('.floating-doc')).toContainText('Document missing');
  await expect(two.getByText('Meet me at the mill.')).toHaveCount(0);
});

test('a Journal row opens its handout', async ({ openUser }) => {
  const gm = await openUser('gm');
  await signIn(gm, 'gm');
  await createCampaign(gm, `Journal ${Date.now()}`);
  await addHandout(gm, 'Row to open', 'Opened from the row.', 'everyone');

  await journal(gm).getByText('Row to open').click();
  await expect(gm.locator('.floating-doc')).toContainText('Opened from the row.');
});
