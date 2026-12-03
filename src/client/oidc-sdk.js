/**
 * The matrix-js-sdk end of OIDC sign-in. Everything here touches the
 * network or the SDK's own sessionStorage state; the decisions live in
 * oidc-helpers.js. `MatrixClient` forwards these as statics so the e2e
 * fake client can replace them.
 */

import * as sdk from 'matrix-js-sdk';
import { homeserverBaseUrl } from './homeserver.js';
import {
  oidcSupport, oidcClientMetadata, randomNonce, saveFlight, loadClientId, saveClientId,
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
 */
export async function beginOidcAuth({ homeserver, metadata, create, origin, base }) {
  const clientMetadata = oidcClientMetadata({ origin, base });
  const redirectUri = clientMetadata.redirectUris[0];
  let clientId = loadClientId(metadata.issuer, redirectUri);
  if (!clientId) {
    clientId = await sdk.registerOidcClient(metadata, /** @type {any} */ (clientMetadata));
    saveClientId(metadata.issuer, redirectUri, clientId);
  }
  const url = await sdk.generateOidcAuthorizationUrl({
    metadata,
    redirectUri,
    clientId,
    homeserverUrl: homeserverBaseUrl(homeserver),
    nonce: randomNonce(),
    prompt: create && metadata.canCreate ? 'create' : undefined,
  });
  saveFlight({
    issuer: metadata.issuer,
    issRequired: metadata.authorization_response_iss_parameter_supported === true,
    tokenEndpoint: metadata.token_endpoint,
    revocationEndpoint: metadata.revocation_endpoint,
    state: new URL(url).searchParams.get('state'),
  });
  return url;
}

/** Exchange the callback's code for tokens. Throws when the state is unknown or the exchange fails. */
export async function completeOidcAuth(code, state) {
  const grant = await sdk.completeAuthorizationCodeGrant(code, state);
  return {
    homeserver: grant.homeserverUrl,
    clientId: grant.oidcClientSettings.clientId,
    issuer: grant.oidcClientSettings.issuer,
    accessToken: grant.tokenResponse.access_token,
    refreshToken: grant.tokenResponse.refresh_token,
    expiresAt: typeof grant.tokenResponse.expires_in === 'number'
      ? Date.now() + grant.tokenResponse.expires_in * 1000
      : null,
  };
}
