# Matrix Integration Guide

MatrixVTT utilizes Matrix as its primary synchronization and persistence layer. 

## Matrix Protocol Architecture

Matrix operates as a decentralized, event-driven protocol providing:
- **Synchronization**: `/sync` endpoint for real-time event streaming.
- **Persistence**: Room state storage on homeservers.
- **Access Control**: Power levels for state mutability restrictions.
- **Conflict Resolution**: Operational transformation and eventual consistency across federated networks.

## Widget API Implementation

MatrixVTT operates within an iframe, communicating with the Matrix client via the `postMessage` protocol (Widget API).

### Lifecycle

1. **Initialization**: Widget establishes `postMessage` channel.
2. **Capability Negotiation**: Requests specific Matrix capabilities.
3. **Execution**: Bidirectional event propagation between Widget and Homeserver via Matrix Client.

### Required Capabilities

| Capability | Scope |
|------------|-------|
| `receive.state_event:com.vtt.*` | Read application state |
| `receive.state_event:m.room.encryption` | Refuse encrypted rooms |
| `send.state_event:com.vtt.*` | Write application state |
| `receive.event:m.room.message` | Read timeline events |
| `send.event:m.room.message` | Write timeline events |
| `send.event` and `receive.event` for `com.vtt.action` | Combat actions without a chat line |
| `org.matrix.msc3819.send.to_device` and `receive.to_device` for `com.vtt.ping`, `com.vtt.measure` | Pings and measure lines outside room history (optional) |
| `timeline:*` | Access historical events |

## Security Model

1. **Trust Boundary**: MatrixVTT uses unencrypted events and refuses to open encrypted rooms. Everything it stores in a room is readable by every member of that room, from any Matrix client.
2. **State Validation**: All event validation occurs client-side. Production environments require a server-side validation bot to mitigate malicious state injection.
3. **Power Levels**:
   - `0`: Default execution privilege.
   - `50`: Moderator execution privilege (Required for `com.vtt.map`, `com.vtt.npc`, `com.vtt.ui_mode`).
4. **Data Sanitization**: Implementation requires strict escaping of text content and HTML sanitization for rich text descriptions.
5. **Origin Controls**: Widgets require deployment over HTTPS with stable domains and client-side configuration allowlisting.

## State Management

### Event Typology

- **State Events (`com.vtt.[entity].[id]`)**: Persistent, queryable data (e.g., token positions, character sheets).
- **Timeline Events**: Ephemeral, chronological data (e.g., dice rolls, chat).

### Concurrency and Conflict Resolution

Matrix resolves state conflicts via lexicographical sorting of event IDs. The widget implements optimistic UI updates, reverting to server-authoritative state upon echo reception.

### Capacity Constraints

Matrix imposes a soft limit of 64KB per state event. Complex structures are segmented into discrete namespaces or offloaded to the Matrix media repository via `mxc://` URIs.

## Schema Versioning

Schemas employ additive versioning. Clients must implement graceful degradation for unrecognized fields and enforce default values for missing attributes.

## Performance Optimization

1. **Initial Load**: The `/sync` endpoint restricts data retrieval to current state, optimizing initialization time.
2. **Offline Caching**: Client-side state snapshots utilize `localStorage`.
3. **Throttling**: High-frequency operations (e.g., pointer drag events) require batching or debouncing to prevent server rate limiting.

## Error Recovery

The widget queue implementation buffers outbound state events during network discontinuities, automatically transmitting queued operations upon reconnection. Malformed incoming events are quarantined via schema validation.

## Deployment Architecture

Widgets require HTTPS deployment. Element clients require explicit whitelisting in `config.json`. The widget origin must implement strict Content Security Policies (`frame-ancestors`).

## Operational Semantics

### Join and Authentication

Standalone initialization flow (`src/standalone/session.js`):
1. Execute `/sync` to establish existing memberships.
2. For missing memberships, invoke `POST /_matrix/client/v3/join/{id}`.
3. Handle access rejection (`M_FORBIDDEN`) by initiating `/knock/{id}`.

### State Reclamation

Tombstoning executes by updating `com.vtt.*` events with empty content objects. Critical structural capacity limits necessitate full room upgrades via `POST /_matrix/client/v3/rooms/{id}/upgrade`, purging non-essential state objects. Entity creation (`src/utils/stable-id.js`) reuses existing tombstoned positional slots to cap total state volume.

### Rate Limit Coordination

Bulk operations integrate rate limit monitoring via `VTT_EVENTS.RATE_LIMITED`. Throttled operations yield to server-specified `retry_after_ms` parameters.

## External Data Structures

### Document Store (`com.vtt.page`)

Journal and lore documents utilize Yjs CRDTs serialized over Matrix. Operations fan out via `com.matrixvtt.yjs.update`.

### Chat and Threading

Outgoing chat utilizes the `org.matrix.custom.html` format. Threading leverages standard `m.thread` relationships, scoped explicitly to active narrative scenes to prevent cross-contamination. Messages from other clients are displayed and never acted on, so a room's own bots keep working alongside MatrixVTT.

### Combat actions (`vtt_action`)

Rolls, attacks, damage, healing and turn changes go out as chat messages with a structured `vtt_action` field next to the text. The log builds turn blocks and result cards from it, and the map shows the result over the token. Other Matrix clients show only the text.

```jsonc
{
  "msgtype": "m.text",
  "body": "...",
  "vtt_action": {
    "v": 1, "type": "attack", "action_id": "...",
    "round": 2, "turn_token_id": "...",
    "actor_token_id": "...", "target_token_id": "...",
    "roll": { "total": 17 }, "outcome": "hit", "delta": -8
  }
}
```

| Field | Description |
|-------|-------------|
| `v`, `type`, `action_id` | Required. `v` is 1. `type` is `roll`, `attack`, `damage`, `heal`, `turn`, `round`, `combat_start` or `combat_end`. An attack and its damage share one `action_id`. |
| `round`, `turn_token_id` | Set while combat runs. |
| `actor_token_id`, `target_token_id` | Tokens involved. |
| `roll.total` | The total. The target's defense is never sent. |
| `outcome` | `hit`, `miss`, `crit` or `fumble`. |
| `delta` | Change in hit points, negative for damage. |
| `effect` | Short result text, up to 120 characters, such as "Shaken and 1 wound". |
| `hp` | `{ after, max }`, left out when hit points are hidden. |

When a GM turns chat announcements off, the same content goes out as a `com.vtt.action` event. MatrixVTT still logs it, and other clients show nothing.

Any room member can write this field, so it is checked on arrival. A malformed payload is ignored and the message shows as plain chat. A GM's action is trusted. A player's attack, damage or healing counts only for a token they own, and `hp` from a player is dropped.

### Pings and measure lines

`com.vtt.ping` and `com.vtt.measure` are sent as to-device messages to every other joined member, so they stay out of room history. The content carries `room_id`. A receiver drops a message for another room or from someone who is not a joined member.

Widget mode needs the host client to grant the MSC3819 capabilities above. Without them, or when a to-device send fails for a reason other than a rate limit, the event goes to the room timeline. Measure lines are sent at most every 250 ms over to-device and every 500 ms over the timeline.

### Rooms with no campaign

A room opens straight to its chat when it holds no campaign. Until a GM chooses to set one up, MatrixVTT sends nothing to the room beyond the user's own chat.

### Content Library (`com.vtt.library`, `com.vtt.library_entry`)

Reusable content (rulesets, characters, NPCs, items, spells, maps) is stored in a **personal library room** separate from any campaign room. Standalone (app) mode only; widget mode hides the feature because the widget bridge is single-room scoped (`WidgetManager.getMatrixClient()` returns `null`).

- **`com.vtt.library`** (empty `state_key`): marks a joined room as the user's library. Content `{ vtt_version: 1 }`.
- **`com.vtt.library_entry`** (`state_key` = entry id): one entry, content `{ vtt_version, kind, name, updated_at, data }` where `kind` is one of `character | npc | item | spell | map | ruleset` and `data` is the cloned entity (for rulesets, `{ system, ...systemConfig }`). Deletion writes empty content (standard tombstone). Entries are hard-capped at 60KB (`LIBRARY_ENTRY_MAX_BYTES`) to stay under the 64KB state-event limit; only rulesets approach it.

Discovery (`src/library/discovery.js`) scans `getJoinedRooms()` for the marker and caches the room id in user-scoped `localStorage` (`vtt:library-room`), re-verifying the cache with a single marker probe before trusting it. The room is created lazily on the first library write, with the marker in `initial_state`. Campaign syncers ignore library-room events because `MatrixApiAdapter` filters incoming events by the active `roomId`.

**Limitation:** map `image_url` values are `mxc://` URIs scoped to the homeserver they were uploaded to. Inserting a library map into a campaign on a different homeserver stores the same URI, which that server cannot resolve; the image will not render. There is no cross-homeserver media re-upload.

A map with a **generated background** has no `image_url` at all: it
carries `background: { kind: 'generated', generator, seed, palette,
style, params }`, roughly 160 bytes, and every client paints the same
layout from the seed. Those are portable across homeservers precisely
because no media is involved. The same is true of a bundled terrain
tile, `background: { kind: 'tile', tile, scale }`, which resolves to a
file served with the app.

## Media

Uploads go to the homeserver's media repository through
`uploadMedia(file)` and are stored as `mxc://` URIs. Every successful
upload is also recorded in the room's `assets` collection, so an image
uploaded once can be reused rather than uploaded again; see
[Data Model Spec](/DATA-MODEL-SPEC).

**Reading media requires authentication.** Matrix 1.11 moved downloads
to `GET /_matrix/client/v1/media/download/{server}/{id}`, and Synapse
enforces it from 1.146, so the older `/_matrix/media/v3/download/` path
returns 404 on a current homeserver. A browser cannot put an
`Authorization` header on an `<img src>`, so `src/utils/media-cache.js`
fetches media with the session's access token and hands the page an
object URL instead. It falls back to the legacy path, cached so the
failure cannot become a retry loop, when the fetch fails or the
homeserver predates the endpoint.

**Widget mode goes through the host.** `requestOpenIDConnectToken`
yields an identity token, not a client access token, so a widget has no
credential the media endpoint accepts. It asks the host client instead,
via MSC4039 (`org.matrix.msc4039.upload_file` and
`download_file`, both in `buildCapabilities`). `WidgetManager` implements
the same `downloadMedia` the standalone client does, and both publish it
through `mediaDownloaderSignal`, so `media-cache.js` has one path and no
idea which transport it is talking to. A host that refuses the
capability falls back to the legacy URL.
