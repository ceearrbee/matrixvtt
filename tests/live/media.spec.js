/** Map and token images through Synapse's media repository: upload, authenticated download and thumbnails. */
import { deflateSync, crc32 } from 'node:zlib';
import { test, expect, signIn, createCampaign, joinCampaign, seedCast } from './fixtures/live.js';

/** A solid red PNG, big enough that Synapse makes a real thumbnail of it. */
function redPng(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([255, 0, 0]))]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const RED = { name: 'red.png', mimeType: 'image/png', buffer: redPng(400, 300) };

const redOnBoard = (page) => page.evaluate(() => [...document.querySelectorAll('#map-canvas canvas')].filter((c) => c.width > 0).some((canvas) => {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let red = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 240 && data[i + 1] < 20 && data[i + 2] < 20) red++;
  return red > 1000;
}));

const activeMap = (page) => page.evaluate(() => {
  const { state } = window.matrixVTTClient;
  return state.maps.get(state.settings.active_map_id);
});

test('an uploaded map image and token portrait reach the player, and the GM list uses thumbnails', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Media ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  const cast = await seedCast(gm);
  await joinCampaign(gm, player, 'player1', campaign);

  const thumbnails = [];
  gm.on('response', (res) => { if (res.url().includes('/_matrix/client/v1/media/thumbnail/')) thumbnails.push(res.status()); });

  // The GM uploads the active map's image; it lands in the media repo as an mxc URL.
  await gm.evaluate(() => window.matrixVTTClient.ui.openMapsPanel(window.matrixVTTClient.state.settings.active_map_id));
  await gm.locator('#map-source-type').selectOption('upload');
  await gm.locator('#map-upload').setInputFiles(RED);
  await gm.getByRole('button', { name: 'Save map' }).click();
  await expect(gm.locator('#maps-panel-modal')).toHaveCount(0);
  await expect.poll(async () => (await activeMap(gm))?.image_url).toMatch(/^mxc:\/\/localhost\//);
  await expect.poll(() => redOnBoard(gm)).toBe(true);
  await expect.poll(async () => (await activeMap(player))?.image_url).toMatch(/^mxc:\/\//);
  await expect.poll(() => redOnBoard(player)).toBe(true);

  // The GM's map list asks the authenticated thumbnail endpoint and draws its answer.
  await gm.evaluate(() => window.matrixVTTClient.ui.openMapsPanel());
  await expect.poll(() => thumbnails).toContain(200);
  const thumb = gm.locator('#maps-list .map-thumb').first();
  await expect.poll(() => thumb.evaluate((el) => (el instanceof HTMLImageElement
    ? el.naturalWidth
    : el.getContext('2d').getImageData(56, 42, 1, 1).data[0]))).toBeGreaterThan(0);
  await gm.keyboard.press('Escape');
  await expect(gm.locator('#maps-panel-modal')).toHaveCount(0);

  // A portrait uploaded in the token form is saved as an mxc URL that the player reads.
  await gm.evaluate((id) => window.matrixVTTClient.ui.showTokenForm(id), cast.npcToken);
  await gm.locator('#token-image-upload').setInputFiles(RED);
  await expect(gm.locator('.token-portrait-preview img')).toBeVisible();
  await gm.getByRole('button', { name: 'Save token' }).click();
  await expect(gm.locator('#token-form-modal')).toHaveCount(0);
  await expect.poll(() => player.evaluate(
    (id) => window.matrixVTTClient.state.tokens.get(id)?.image_url, cast.npcToken,
  )).toMatch(/^mxc:\/\/localhost\//);
  await expect.poll(() => player.evaluate(
    (id) => window.matrixVTTClient.state.tokens.get(id)?.image_url, cast.npcToken,
  )).toBe(await gm.evaluate((id) => window.matrixVTTClient.state.tokens.get(id).image_url, cast.npcToken));
});
