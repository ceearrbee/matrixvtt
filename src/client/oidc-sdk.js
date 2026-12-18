/**
 * The matrix-js-sdk end of OIDC sign-in. Everything here touches the
 * network; the decisions live in oidc-helpers.js. The SDK keeps no
 * sign-in state of its own, so the flight record carries what the
 * callback needs. `MatrixClient` forwards these as statics so the e2e
 * fake client can replace them.
 */

import * as sdk from 'matrix-js-sdk';
import { homeserverBaseUrl } from './homeserver.js';
import {
  oidcSupport, oidcClientMetadata, randomState, saveFlight, loadClientId, saveClientId,
} from './oidc-helpers.js';

/** The server's auth metadata when it supports in-app OIDC, else null. */
export async function getOidcMetadata(server) {
  try {
    const base = homeserverBaseUrl(server);
    if (!base) return null;
    const metadata = await sdk.createClient({ baseUrl: base }).getAuthMetadata();
    const { available, canCreate } = oidcSupport(metadata);
    return available ? { ...metadata, canCreate } : null;
  } catch {
    return null;
  }
}

/**
 * Register (or reuse) this app as an OIDC client and build the
 * authorization URL. `create` asks the server for its sign-up page.
 * The query response mode is what the callback parser reads.
 */
export async function beginOidcAuth({ homeserver, metadata, create, origin, base }) {
  const clientMetadata = oidcClientMetadata({ origin, base });
  const redirectUri = clientMetadata.redirect_uris[0];
  let clientId = loadClientId(metadata.issuer, redirectUri);
  if (!clientId) {
    clientId = await sdk.OAuth2.registerClient(metadata, /** @type {any} */ (clientMetadata));
    saveClientId(metadata.issuer, redirectUri, clientId);
  }
  const oauth = new sdk.OAuth2(metadata, { clientId });
  const state = randomState();
  const url = await oauth.generateAuthorizationCodeGrantUrl(
    state,
    redirectUri,
    'query',
    create && metadata.canCreate ? 'create' : undefined,
  );
  saveFlight({
    issuer: metadata.issuer,
    issRequired: metadata.authorization_response_iss_parameter_supported === true,
    tokenEndpoint: metadata.token_endpoint,
    revocationEndpoint: metadata.revocation_endpoint,
    state,
    clientId,
    redirectUri,
    homeserver: homeserverBaseUrl(homeserver),
    codeVerifier: oauth.context.codeVerifier,
    deviceId: oauth.context.deviceId,
  });
  return url;
}

/** Exchange the callback's code for tokens. Throws when the server refuses the code. */
export async function completeOidcAuth(code, flight) {
  // The code exchange reads only the token endpoint from the metadata.
  const oauth = new sdk.OAuth2(
    /** @type {any} */ ({ token_endpoint: flight.tokenEndpoint }),
    { clientId: flight.clientId, deviceId: flight.deviceId, codeVerifier: flight.codeVerifier },
  );
  const tokens = await oauth.completeAuthorizationCodeGrant(code, flight.redirectUri);
  return {
    homeserver: flight.homeserver,
    clientId: flight.clientId,
    issuer: flight.issuer,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: typeof tokens.expires_in === 'number' ? Date.now() + tokens.expires_in * 1000 : null,
  };
}
