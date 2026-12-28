/** Fills the local Synapse for hand testing. Run with `npm run showcase`; it leaves the server up. */
import { test, signIn } from './fixtures/live.js';
import { addPlayers, importIntoNewRoom, openCampaign, playSession, showcaseCampaign, smallCampaigns } from './fixtures/showcase.js';

test.skip(!process.env.SHOWCASE_SEED, 'npm run showcase runs this');
test.setTimeout(180_000);

test('seed a small room for each other ruleset', async ({ openUser }) => {
  const gm = await openUser('gm');
  await signIn(gm, 'gm');
  for (const campaign of smallCampaigns()) {
    await addPlayers(await importIntoNewRoom(gm, campaign));
    await gm.getByRole('button', { name: 'Return to campaigns' }).click();
  }
});

test('seed the full showcase room', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = await showcaseCampaign();
  await signIn(gm, 'gm');
  await addPlayers(await importIntoNewRoom(gm, campaign));
  await signIn(player, 'player1');
  await openCampaign(player, campaign);
  await playSession(gm, player);
});
