/**
 * Puts the showcase campaigns (tests/live/showcase) on the local Synapse:
 * uploads the images, creates the room, imports through the app, brings the
 * players in and plays the parts an import cannot hold.
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { expect, HOMESERVER, userId, createCampaign } from './live.js';
import { buildShowcase } from '../showcase/index.js';
import { buildSmallRooms } from '../showcase/small-rooms.js';

const PUBLIC = new URL('../../../public/', import.meta.url);
const RENDERED = new URL('../showcase/images/', import.meta.url);
export const USERS = { gm: userId('gm'), player1: userId('player1'), player2: userId('player2') };
const tile = (name) => new URL(`backgrounds/tiles/${name}.webp`, PUBLIC);
// The rendered keep is not in the public repository, so a floor tile stands in for it there.
const rendered = (name, standIn) => {
  const file = new URL(name, RENDERED);
  return existsSync(file) ? file : tile(standIn);
};
const IMAGES = {
  map: tile('sand'),
  layer: tile('lava'),
  portrait: tile('moss'),
  handout: tile('marble'),
  keep: rendered('keep.webp', 'stone-floor'),
  tunnel: rendered('keep-tunnel.webp', 'lava'),
};

const sessions = new Map();

async function call(path, options) {
  const res = await fetch(`${HOMESERVER}${path}`, options);
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

/** One request to the client-server API as a user, on one session per user. */
async function as(name, path, { body, type = 'application/json' } = {}) {
  if (!sessions.has(name)) {
    const { access_token } = await call('/_matrix/client/v3/login', {
      method: 'POST',
      body: JSON.stringify({ type: 'm.login.password', identifier: { type: 'm.id.user', user: name }, password: `live-${name}-pw` }),
    });
    sessions.set(name, access_token);
  }
  return call(path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sessions.get(name)}`, 'Content-Type': type },
    body: type === 'application/json' ? JSON.stringify(body ?? {}) : body,
  });
}

export async function uploadImages() {
  const media = {};
  for (const [use, file] of Object.entries(IMAGES)) {
    const { content_uri } = await as('gm', `/_matrix/media/v3/upload?filename=${use}.webp`, {
      body: await readFile(file), type: 'image/webp',
    });
    media[use] = content_uri;
  }
  return media;
}

export const showcaseCampaign = async () => buildShowcase({ users: USERS, media: await uploadImages() });
/** A copy under its own name, so a rerun never opens an older room. */
export const renamed = (campaign) => ({ ...campaign, settings: { ...campaign.settings, name: `${campaign.settings.name} ${Date.now()}` } });

export const smallCampaigns = () => buildSmallRooms({ users: USERS });

/** The GM, on the room list, creates a room and imports a campaign file into it. Returns the room id. */
export async function importIntoNewRoom(gm, campaign) {
  const { name } = campaign.settings;
  await createCampaign(gm, name);
  await gm.evaluate((text) => {
    window.showcaseImport = window.matrixVTTClient.ui.importCampaign(new File([text], 'campaign.json', { type: 'application/json' }));
  }, JSON.stringify(campaign));
  const confirm = gm.locator('#campaign-import-confirm');
  await confirm.getByRole('textbox').fill('REPLACE');
  await confirm.getByRole('button', { name: 'Replace' }).click();
  await gm.evaluate(() => window.showcaseImport);
  await expect(gm.locator('#sonner-root')).toContainText('Campaign imported successfully');
  return gm.evaluate(() => window.matrixVTTClient.state.widgetManager.roomId);
}

/** Both players join a room by invite, without a browser. */
export async function addPlayers(roomId) {
  const room = encodeURIComponent(roomId);
  for (const name of ['player1', 'player2']) {
    await as('gm', `/_matrix/client/v3/rooms/${room}/invite`, { body: { user_id: userId(name) } });
    await as(name, `/_matrix/client/v3/rooms/${room}/join`);
  }
}

/** From the room list, open a campaign the user has joined. */
export async function openCampaign(page, campaign) {
  await page.locator('.room-card').filter({ hasText: campaign.settings.name }).getByRole('button', { name: /^(Open|Join|Resume)/ }).first().click();
  await expect(page.locator('.shell[data-ui-mode]')).toBeVisible();
  await page.waitForFunction((n) => window.matrixVTTClient?.state?.settings?.name === n, campaign.settings.name);
}

export async function say(page, text) {
  await page.locator('#chat-input').fill(text);
  await page.locator('#chat-send').click();
  await expect(page.locator('#chat-input')).toHaveValue('');
}

const setRollMode = (page, mode) => page.evaluate((m) => window.matrixVTTClient.ui.setRollVisibility(m), mode);
const feed = (page) => page.locator('.log-panel__feed');

/** Chat, rolls, a scene, a reaction, a page comment, damage and healing, by the GM and player1. */
export async function playSession(gm, player) {
  await say(gm, 'Welcome to the **Sunken Keep**. See [[Welcome to the showcase]].');
  await say(player, 'Aria checks the door for traps.');
  await say(gm, '/as "Old Knight" None who enter come back.');
  await say(gm, '/asd "Old Knight" lowers his lantern.');
  await say(gm, '/w @player1:localhost You hear breathing behind the door.');
  await say(player, '/r 1d20+7');
  for (const mode of ['hidden', 'self', 'public']) {
    await setRollMode(gm, mode);
    await say(gm, '/r 2d6+3');
  }

  const line = feed(player).locator('.log-msg').filter({ hasText: 'None who enter' }).first();
  await expect(line).toBeVisible();
  await line.hover();
  await line.getByRole('button', { name: /^React with/ }).first().click();
  await expect(line.locator('.reaction-badge')).toBeVisible();

  await gm.getByRole('button', { name: 'Start a scene' }).first().click();
  const form = gm.locator('#scene-start-modal');
  await form.locator('#scene-title').fill('At the cellar door');
  await form.locator('#scene-opening').fill('Cold air rises from the stairs.');
  await form.locator('#scene-submit').click();
  await expect(form).toHaveCount(0);
  await say(gm, 'Something scratches on the other side.');

  await gm.locator('.left-index__section[data-section="journal"]').getByText('Session 1 - Smoke on the Horizon').click();
  const page = gm.locator('.floating-doc');
  await page.getByRole('button', { name: 'Show comments' }).click();
  await page.getByLabel('Reply').fill('Check the date of the flood.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.thread-view__replies')).toContainText('Check the date of the flood.');

  await gm.evaluate(() => {
    const mr = window.matrixVTTClient.ui.mapRenderer;
    return mr.applyDamage('tok-finn', 9).then(() => mr.applyHealing('tok-finn', 4));
  });
}
