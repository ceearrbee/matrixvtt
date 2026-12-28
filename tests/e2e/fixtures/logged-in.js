/**
 * Playwright fixture for specs that need a logged-in VTT shell.
 *
 * Each test:
 *  1. Installs `tests/e2e/fixtures/fake-matrix-client.js` via
 *     `addInitScript` so the app picks up the fake before any of its
 *     own scripts run (the inline bootstrap in app.html reads
 *     window.__VTT_E2E_MATRIX_CLIENT_CLASS).
 *  2. Seeds localStorage with valid auth + active-room records (the
 *     store the app actually persists to; see sessionStore.js), so
 *     StandaloneShell's restore path skips the login screen entirely.
 *
 * Use the exported `test` from this module instead of the bare
 * `@playwright/test` import for any spec that needs to land in the
 * VTT shell.
 */
import { test as base, expect } from '@playwright/test';
import { resolve } from 'path';
import * as Y from 'yjs';

const FAKE_SCRIPT = resolve(import.meta.dirname, 'fake-matrix-client.js');

// `com.vtt.*` event type → Y.Map name in the runtime Y.Doc. Mirrors the
// collection list in src/state/YjsManager.js. Settings is the only
// singleton (keyed by ''); everything else uses `state_key` as the key.
// Update when YjsManager gains a new collection AND a spec needs to
// seed it.
const COLLECTION_BY_EVENT_TYPE = {
  'com.vtt.settings':  { map: 'settings',   singleton: true },
  'com.vtt.map':       { map: 'maps' },
  'com.vtt.character': { map: 'characters' },
  'com.vtt.npc':       { map: 'npcs' },
  'com.vtt.token':     { map: 'tokens' },
  'com.vtt.item':      { map: 'items' },
  'com.vtt.spell':     { map: 'spells' },
  'com.vtt.handout':   { map: 'handouts' },
  'com.vtt.table':     { map: 'tables' },
  'com.vtt.wall':      { map: 'walls' },
  'com.vtt.light':     { map: 'lights' },
  'com.vtt.pin':       { map: 'pins' },
  'com.vtt.template':  { map: 'templates' },
};

/**
 * Encode the fixture's seed events into a base64-encoded Yjs update
 * that the fake-matrix-client serves as `com.matrixvtt.yjs.snapshot`.
 *
 * Post-Yjs-migration, `syncer.handleStateEvent` ignores every raw
 * entity state event - the only entity source on join is the Yjs
 * snapshot loaded by `loadLatestSnapshot`. Building the snapshot here
 * keeps the existing `SEED_INITIAL_STATE` shape as the fixture API
 * while routing through the production load path.
 */
export function buildYjsSnapshotBase64(initialState) {
  const doc = new Y.Doc();
  for (const evt of initialState) {
    const route = COLLECTION_BY_EVENT_TYPE[evt.type];
    if (!route || !evt.content) continue;
    const key = route.singleton ? '' : (evt.state_key ?? '');
    doc.getMap(route.map).set(key, evt.content);
  }
  const bytes = Y.encodeStateAsUpdate(doc);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return Buffer.from(bin, 'binary').toString('base64');
}

const SEED_AUTH = {
  homeserver: 'https://fake.matrix.test',
  accessToken: 'fake_access_token_e2e',
  userId: '@playwright:fake.matrix.test',
  displayName: 'Playwright User',
};
const SEED_ACTIVE_ROOM = {
  roomId: '!playwright-room:fake.matrix.test',
  roomName: 'Playwright Test Room',
};

// Seed enough room state that the welcome / setup wizard doesn't auto-
// open. The render-policy opens the wizard when `noMap` is true or
// when `_forceWizard && residual === 0`. Seeding a map + settings event
// with the test user as a GM gives us a "live campaign" room.
export const SEED_INITIAL_STATE = [
  // isGM reads m.room.power_levels, not gm_user_ids; the test user is
  // the room creator (PL 100), as createRoom would set up.
  {
    type: 'm.room.power_levels',
    state_key: '',
    content: {
      users: { '@playwright:fake.matrix.test': 100 },
      users_default: 0,
      state_default: 50,
    },
  },
  {
    type: 'com.vtt.settings',
    state_key: '',
    content: {
      name: 'Playwright Campaign',
      system: 'generic',
      gm_user_ids: ['@playwright:fake.matrix.test'],
      grid_px: 50,
      // Mirror production: settings carries which map is active. Without
      // this, sm.activeMapId stays null and any spec that touches the
      // map renderer hits a null-active-map branch.
      active_map_id: 'playwright-map',
    },
  },
  {
    type: 'com.vtt.map',
    state_key: 'playwright-map',
    // Entities round-trip with their state_key as the id field in
    // production writes (see src/state/writers/world-writers.js).
    content: {
      id: 'playwright-map',
      name: 'Playwright Map',
      width_cells: 20, height_cells: 20, cell_px: 50,
      image_url: null,
    },
  },
  // One character + one NPC so the sheet-open specs have something to
  // click. Schemas live in src/utils/schemas/actors.js - required
  // fields: id, name, type. Everything else is optional.
  {
    type: 'com.vtt.character',
    state_key: 'chr-aria',
    content: {
      id: 'chr-aria',
      name: 'Aria Blackwood',
      type: 'pc',
      hp_max: 30, hp_current: 30, ac: 14, speed: 30,
      class_level: 'Wizard 3',
      species: 'Half-elf',
    },
  },
  {
    type: 'com.vtt.npc',
    state_key: 'npc-orc',
    content: {
      id: 'npc-orc',
      name: 'Orc War Boss',
      type: 'npc',
      hp_max: 25, hp_current: 25, ac: 13, speed: 30,
      cr: '2',
      size_category: 'Medium',
    },
  },
  // Two tokens on the seeded map so map / combat specs have something
  // to select and fight with. Schema (src/utils/schemas/actors.js)
  // requires id, map_id, sheet_id (nullable), col, row.
  {
    type: 'com.vtt.token',
    state_key: 'tok-aria',
    content: {
      id: 'tok-aria', name: 'Aria Blackwood', type: 'pc',
      map_id: 'playwright-map', sheet_id: 'chr-aria',
      col: 5, row: 5, size: 1, visible: true,
      hp_max: 30, hp_current: 30,
      owner_user_id: '@playwright:fake.matrix.test',
    },
  },
  {
    type: 'com.vtt.token',
    state_key: 'tok-orc',
    content: {
      id: 'tok-orc', name: 'Orc War Boss', type: 'npc',
      map_id: 'playwright-map', sheet_id: 'npc-orc',
      col: 8, row: 5, size: 1, visible: true,
      hp_max: 25, hp_current: 25,
    },
  },
];

// Pre-built once per Node process - the seed is constant, the Y.Doc
// encode is ~1ms but no reason to repeat per test.
const SEED_YJS_SNAPSHOT_B64 = buildYjsSnapshotBase64(SEED_INITIAL_STATE);

// Variant for player-perspective specs: a set-up room (settings + map)
// with no authored actors, so the welcome's empty-room copy fires.
const ACTORLESS_TYPES = new Set(['m.room.power_levels', 'com.vtt.settings', 'com.vtt.map']);
export const SEED_INITIAL_STATE_NO_ACTORS = SEED_INITIAL_STATE.filter((e) => ACTORLESS_TYPES.has(e.type));
export const SEED_YJS_SNAPSHOT_NO_ACTORS_B64 = buildYjsSnapshotBase64(SEED_INITIAL_STATE_NO_ACTORS);

/**
 * Install the fake client and the seeded session on a page. The
 * `loggedIn` fixture does this for the spec's own `page`; call it
 * directly for a second page in the same context (see
 * `tests/e2e/two-browsers.spec.js`), optionally as a different user.
 */
export async function seedPage(page, { userId, displayName, powerLevel, roomMembers } = {}) {
  const auth = { ...SEED_AUTH, ...(userId ? { userId } : {}), ...(displayName ? { displayName } : {}) };
  await page.addInitScript({ path: FAKE_SCRIPT });
  await page.addInitScript(
    ({ auth: seedAuth, activeRoom, initialState, yjsSnapshot, powerLevel: pl, roomMembers: members }) => {
      localStorage.setItem('vtt-auth-session', JSON.stringify(seedAuth));
      localStorage.setItem('vtt:active-room', JSON.stringify(activeRoom));
      // Answer the tour offer, so it takes no room in specs about other things.
      localStorage.setItem(`vtt:tour-seen::${seedAuth.userId}`, '1');
      // Tell the fake what initial Matrix state to advertise (raw
      // entity events are kept for any spec that reads them
      // directly, plus the Yjs snapshot blob that the syncer's
      // loadLatestSnapshot path picks up to hydrate sm.characters
      // / sm.npcs / sm.tokens - the only entity source the runtime
      // honours post-migration).
      const patch = {
        initialState,
        yjsSnapshot,
        userId: seedAuth.userId,
        displayName: seedAuth.displayName,
      };
      if (pl !== undefined) patch.powerLevel = pl;
      if (members !== undefined) patch.roomMembers = members;
      window.__VTT_E2E_CONFIG = Object.assign(window.__VTT_E2E_CONFIG || {}, patch);
    },
    {
      auth,
      activeRoom: SEED_ACTIVE_ROOM,
      initialState: SEED_INITIAL_STATE,
      yjsSnapshot: SEED_YJS_SNAPSHOT_B64,
      powerLevel,
      roomMembers,
    },
  );
  return { auth, activeRoom: SEED_ACTIVE_ROOM };
}

export const test = base.extend({
  loggedIn: [async ({ page }, use) => {
    await use(await seedPage(page));
  }, { auto: true }],
});

export { expect };

/**
 * Wait until the VTT shell has rendered (initVTT resolved and Preact
 * has mounted the screen). The readiness marker is the conversation
 * shell grid itself - `.shell[data-ui-mode]` renders unconditionally in
 * every phase, so it's a phase-agnostic boot signal. (The old
 * ModeSelector group marker was retired with the phase-model refactor.)
 */
export async function waitForVttShell(page) {
  await page.goto('app.html');
  await expect(page.locator('#screen-vtt.active, #screen-vtt')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.shell[data-ui-mode]')).toBeVisible({ timeout: 15_000 });
}

/**
 * Bring one of the four phone panes on screen. The bottom tab bar is
 * `display: none` above the 768px breakpoint, so on desktop every
 * surface is already laid out and this is a no-op.
 */
export async function showMobilePane(page, pane) {
  const tab = page.locator(`[data-mobile-tab="${pane}"]`);
  if (await tab.isVisible()) await tab.click();
}

/**
 * Ensure the right-side companion (sheet/combat/party tabs) is reachable.
 * On desktop the rail is always mounted and visible; on a phone it is the
 * `panel` pane, reached through the bottom tab bar. The `mode` arg is
 * accepted for backwards-compat with existing specs but is now a no-op.
 */
export async function openSheetRail(page, { mode = 'narrative' } = {}) {
  await waitForVttShell(page);
  await showMobilePane(page, 'panel');
  await expect(page.locator('#shell-sheet-drawer')).toBeVisible({ timeout: 5_000 });
}

/** Bring the Konva map on screen: its own pane on a phone, always up on desktop. */
export async function openMapPane(page) {
  await waitForVttShell(page);
  await showMobilePane(page, 'map');
}

/**
 * Open the global menu. It hangs off the accordion's foot on desktop and
 * off the icon rail under the Journal pane on a phone; both routes end at
 * the same menu, so specs should never reach for either button directly.
 */
export async function openGlobalMenu(page) {
  await waitForVttShell(page);
  await showMobilePane(page, 'journal');
  const items = page.locator('[data-menu-item="settings"]');
  if (await items.isVisible()) return;
  const railMenu = page.locator('[data-drawer="menu"]');
  if (await railMenu.isVisible()) await railMenu.click();
  else await page.locator('.left-index__menu-btn').click();
}

/**
 * Open the Journal and return the element holding it. `JournalDrawer` is
 * the same component either way, but its container is not: an accordion
 * section on desktop, a rail drawer under the Journal pane on a phone.
 * Callers scope their queries to the returned locator.
 */
export async function openJournal(page) {
  await waitForVttShell(page);
  await showMobilePane(page, 'journal');
  const section = page.locator('.left-index__section[data-section="journal"]');
  if (await section.isVisible()) return section;
  const drawer = page.locator('.icon-rail__drawer[aria-label="Journal"]');
  if (!(await drawer.isVisible())) await page.locator('[data-drawer="journal"]').click();
  await expect(drawer).toBeVisible({ timeout: 5_000 });
  return drawer;
}

/** Open the Settings modal and wait for the dialog. */
export async function openSettings(page) {
  await openGlobalMenu(page);
  await page.locator('[data-menu-item="settings"]').click();
  await expect(page.locator('[role="dialog"][aria-labelledby="settings-modal-title"]')).toBeVisible();
}

/**
 * Wait until `window.matrixVTTClient.state` is non-null - i.e. the
 * post-login VTT runtime is fully bootstrapped. Some specs need to
 * dispatch helpers via the runtime, not just observe DOM.
 */
export async function waitForVttReady(page) {
  await waitForVttShell(page);
  await page.waitForFunction(() => !!window.matrixVTTClient?.state, null, { timeout: 15_000 });
}
