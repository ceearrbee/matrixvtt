/**
 * Join an invite link as a guest: no sign-in, just a display name. The
 * server decides whether guests exist, so registration is attempted
 * when the player asks and a refusal falls back to the sign-in options
 * already on the screen. Success ends in app.completeLogin, the same
 * hook every other login uses, which then joins the parked invite.
 */

import { setActiveRefresher } from '../client/token-refresh.js';
import { homeserverBaseUrl } from '../client/homeserver.js';

export const GUEST_WARNING = 'A guest account lasts only on this device. If you sign out or clear your browser data, you lose it and your characters. Guests cannot upload images.';

export const MAX_GUEST_NAME = 40;

/** The server to register on: the one named in the room alias or ID, else the first via hint. */
export function inviteServer(invite) {
  const fromTarget = /^[#!][^:\s]+:(\S+)$/.exec(invite?.target ?? '')?.[1];
  const host = fromTarget ?? invite?.via?.[0] ?? '';
  return host ? homeserverBaseUrl(host) : '';
}

export function guestNameError(name) {
  if (!name) return 'Enter the name your table will see.';
  if (name.length > MAX_GUEST_NAME) return `Use ${MAX_GUEST_NAME} characters or fewer.`;
  return '';
}

export function guestErrorMessage(err) {
  const code = err?.errcode || err?.data?.errcode;
  if (code === 'M_GUEST_ACCESS_FORBIDDEN' || err?.httpStatus === 403) {
    return 'This server does not allow guests. Create an account or sign in instead.';
  }
  if (code === 'M_LIMIT_EXCEEDED') return 'The server is busy. Wait a moment and try again.';
  return 'Could not join as a guest. Create an account or sign in instead.';
}

export async function joinAsGuest(app, { invite, displayName }) {
  const name = displayName.trim();
  const server = inviteServer(invite);
  if (!server) throw Object.assign(new Error('No server in invite'), { errcode: 'M_GUEST_ACCESS_FORBIDDEN' });
  const homeserver = await app.MatrixClient.discoverHomeserver(server);
  const creds = await app.MatrixClient.registerGuest(homeserver, name);
  setActiveRefresher(null);
  const client = new app.MatrixClient({
    homeserver,
    accessToken: creds.access_token,
    userId: creds.user_id,
  });
  app.completeLogin({
    homeserver,
    accessToken: creds.access_token,
    userId: creds.user_id,
    displayName: name,
    guest: true,
    client,
  });
}
