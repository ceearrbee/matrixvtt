/** Saving on a real homeserver: the GM's snapshot, a reload that restores the table, and export then import. */
import { readFileSync } from 'node:fs';
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, waitForConnected, userId, HOMESERVER } from './fixtures/live.js';

const SNAPSHOT = 'com.matrixvtt.yjs.snapshot';

/** Senders of the room's snapshot state events, read as the GM through the client-server API. */
async function snapshotSenders(roomId) {
  const login = await fetch(`${HOMESERVER}/_matrix/client/v3/login`, {
    method: 'POST',
    body: JSON.stringify({ type: 'm.login.password', identifier: { type: 'm.id.user', user: 'gm' }, password: 'live-gm-pw' }),
  }).then((r) => r.json());
  const state = await fetch(`${HOMESERVER}/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/state`, {
    headers: { Authorization: `Bearer ${login.access_token}` },
  }).then((r) => r.json());
  return [...new Set(state.filter((e) => e.type === SNAPSHOT && Object.keys(e.content).length > 0).map((e) => e.sender))];
}

const tokenAt = (page, id) => page.evaluate(
  (tokenId) => { const t = window.matrixVTTClient.state.tokens.get(tokenId); return t && [t.col, t.row]; }, id,
);
const hasStroke = (page) => page.evaluate(() => window.matrixVTTClient.state.drawings.some((s) => s.id === 'save-stroke'));

async function reload(page) {
  await page.reload();
  await expect(page.locator('.shell[data-ui-mode]')).toBeVisible();
  await waitForConnected(page);
}

test('the GM alone publishes snapshots, and a reload restores both sides', async ({ openUser }) => {
  test.slow();
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Save ${Date.now()}`;
  const errors = [];
  player.on('console', (m) => { if (m.type() === 'error' && /snapshot/i.test(m.text())) errors.push(m.text()); });

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  const cast = await seedCast(gm);
  await joinCampaign(gm, player, 'player1', campaign);
  const roomId = await gm.evaluate(() => window.matrixVTTClient.state.widgetManager.roomId);

  // An edit from each side, then the snapshot debounce (15 s) runs out.
  await gm.evaluate((id) => window.matrixVTTClient.state.updateTokenPosition(id, 7, 6), cast.npcToken);
  await player.evaluate((mapId) => window.matrixVTTClient.state.addDrawing({
    id: 'save-stroke', map_id: mapId, type: 'line', points: [{ x: 0, y: 0 }, { x: 40, y: 40 }],
  }), cast.map_id);
  await expect.poll(() => hasStroke(gm)).toBe(true);
  await gm.waitForTimeout(17_000);
  expect(await snapshotSenders(roomId)).toEqual([userId('gm')]);

  await reload(gm);
  await reload(player);
  await expect.poll(() => tokenAt(gm, cast.npcToken)).toEqual([7, 6]);
  await expect.poll(() => tokenAt(player, cast.npcToken)).toEqual([7, 6]);
  expect(await hasStroke(gm)).toBe(true);
  expect(await hasStroke(player)).toBe(true);
  expect(errors).toEqual([]);
});

test('an exported campaign imports into another room', async ({ openUser }) => {
  const gm = await openUser('gm');
  await signIn(gm, 'gm');
  await createCampaign(gm, `Export ${Date.now()}`);
  const cast = await seedCast(gm);

  const download = gm.waitForEvent('download');
  await gm.evaluate(() => window.matrixVTTClient.ui.exportState());
  const file = readFileSync(await (await download).path(), 'utf8');
  expect(JSON.parse(file)).toBeTruthy();

  // A fresh campaign takes the file and holds the same cast.
  await gm.getByRole('button', { name: 'Return to campaigns' }).click();
  await createCampaign(gm, `Import ${Date.now()}`);
  expect(await gm.evaluate((id) => window.matrixVTTClient.state.npcs.has(id), cast.npc)).toBe(false);
  await gm.evaluate((text) => {
    window.matrixVTTClient.ui.importCampaign(new File([text], 'campaign.json', { type: 'application/json' }));
  }, file);
  const confirm = gm.locator('#campaign-import-confirm');
  await confirm.getByRole('textbox').fill('REPLACE');
  await confirm.getByRole('button', { name: 'Replace' }).click();
  await expect.poll(() => gm.evaluate((id) => window.matrixVTTClient.state.npcs.get(id)?.name, cast.npc)).toBe('Orc Live');
  await expect.poll(() => tokenAt(gm, cast.npcToken)).toEqual([5, 3]);
});
