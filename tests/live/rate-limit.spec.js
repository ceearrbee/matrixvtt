/**
 * Under Synapse's default message limit a burst of GM writes meets 429s, retries, and loses nothing.
 * Run: LIVE_SYNAPSE_RC_DEFAULTS=1 scripts/live-synapse.sh start, then LIVE_SYNAPSE_RC_DEFAULTS=1 npm run test:live
 */
import { test, expect, signIn, createCampaign, joinCampaign } from './fixtures/live.js';

test.skip(!process.env.LIVE_SYNAPSE_RC_DEFAULTS, 'needs Synapse started with LIVE_SYNAPSE_RC_DEFAULTS');

const COUNT = 15;

test('a burst of chat lines is throttled by the server and every line arrives', async ({ openUser }) => {
  test.setTimeout(300_000);
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Limits ${Date.now()}`;
  let limited = 0;
  gm.on('response', (res) => { if (res.status() === 429) limited += 1; });

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  await joinCampaign(gm, player, 'player1', campaign);

  // Each chat line is one room event; the default limit allows a burst of 10.
  for (let i = 0; i < COUNT; i += 1) {
    await gm.locator('#chat-input').fill(`Burst line ${i}`);
    await gm.locator('#chat-send').click();
  }
  const feed = player.locator('.log-panel__feed');
  for (let i = 0; i < COUNT; i += 1) await expect(feed).toContainText(`Burst line ${i}`, { timeout: 120_000 });
  expect(limited).toBeGreaterThan(0);
});
