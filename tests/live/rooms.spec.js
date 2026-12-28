/** Rooms that hold no campaign: a plain room opens as chat, an encrypted room is refused. */
import { test, expect, signIn, HOMESERVER } from './fixtures/live.js';

/** Creates a room as the GM straight through the client-server API. */
async function makeRoom(name, initialState = []) {
  const login = await fetch(`${HOMESERVER}/_matrix/client/v3/login`, {
    method: 'POST',
    body: JSON.stringify({ type: 'm.login.password', identifier: { type: 'm.id.user', user: 'gm' }, password: 'live-gm-pw' }),
  }).then((r) => r.json());
  const auth = { Authorization: `Bearer ${login.access_token}` };
  const room = await fetch(`${HOMESERVER}/_matrix/client/v3/createRoom`, {
    method: 'POST', headers: auth,
    body: JSON.stringify({ name, preset: 'private_chat', initial_state: initialState }),
  }).then((r) => r.json());
  /** The state event types in the room now. */
  const stateTypes = async () => (await fetch(
    `${HOMESERVER}/_matrix/client/v3/rooms/${encodeURIComponent(room.room_id)}/state`, { headers: auth },
  ).then((r) => r.json())).map((e) => e.type);
  return { roomId: room.room_id, stateTypes };
}

async function openByAddress(page, roomId) {
  await page.locator('#new-session-input').fill(roomId);
  await page.locator('#new-session-btn').click();
  const preview = page.locator('#room-preview-modal [data-confirm]');
  await expect(preview.or(page.locator('.shell[data-ui-mode]'))).toBeVisible();
  if (await preview.isVisible()) await preview.click();
}

test('a plain room opens as chat and gets no campaign state', async ({ openUser }) => {
  const { roomId, stateTypes } = await makeRoom(`Plain ${Date.now()}`);
  const before = await stateTypes();
  const gm = await openUser('gm');
  await signIn(gm, 'gm');

  await openByAddress(gm, roomId);
  await expect(gm.locator('.shell[data-ui-mode]')).toBeVisible();
  // The setup card waits until the privacy note is read.
  await gm.getByRole('button', { name: 'Got it' }).click();
  await expect(gm.locator('.setup-card')).toContainText('You run this room');
  await expect(gm.locator('#setup-wizard')).toHaveCount(0);
  await gm.locator('#chat-input').fill('Just talking here');
  await gm.locator('#chat-send').click();
  await expect(gm.locator('.log-panel__feed')).toContainText('Just talking here');

  // The first sync check would go out at five seconds.
  await gm.waitForTimeout(7_000);
  expect((await stateTypes()).sort()).toEqual(before.sort());
});

test('an encrypted room is refused before anything loads', async ({ openUser }) => {
  const { roomId } = await makeRoom(`Secret ${Date.now()}`, [
    { type: 'm.room.encryption', state_key: '', content: { algorithm: 'm.megolm.v1.aes-sha2' } },
  ]);
  const gm = await openUser('gm');
  await signIn(gm, 'gm');

  // The preview names the refusal and offers no join.
  await gm.locator('#new-session-input').fill(roomId);
  await gm.locator('#new-session-btn').click();
  const preview = gm.locator('#room-preview-modal');
  await expect(preview).toContainText('This room is encrypted');
  await expect(preview.locator('[data-confirm]')).toHaveCount(0);
  await expect(gm.locator('.shell[data-ui-mode]')).toHaveCount(0);
});
