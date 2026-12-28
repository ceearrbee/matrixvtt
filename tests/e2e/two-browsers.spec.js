/**
 * The product's defining claim is that two people see the same table.
 * Every other spec drives one page, so nothing proved it.
 *
 * Two pages in one browser context each boot the fake matrix client;
 * the fake relays timeline events between them over a BroadcastChannel,
 * which is the seam com.matrixvtt.yjs.update travels through in
 * production. The fake is a message bus, not a CRDT: what is under test
 * is that an edit made in one page reaches the other and lands in its
 * runtime state.
 */
import { test, expect, seedPage, waitForVttReady, openMapPane, openGlobalMenu, showMobilePane } from './fixtures/logged-in.js';

const SECOND_USER = '@playwright-two:fake.matrix.test';
const THIRD_USER = '@bystander:fake.matrix.test';
const SHARED_MEMBERS = [
  { userId: '@playwright:fake.matrix.test', displayname: 'Playwright User' },
  { userId: SECOND_USER, displayname: 'Playwright Two' },
  { userId: THIRD_USER, displayname: 'Bystander' },
];

async function selectToken(page, tokenId) {
  await page.waitForFunction(
    (id) => !!window.matrixVTTClient?.ui?.mapRenderer?.stage
      && !!window.matrixVTTClient.ui.mapRenderer.state.tokens.get(id),
    tokenId,
  );
  await page.evaluate((id) => {
    document.getElementById('map-canvas').focus();
    window.matrixVTTClient.ui.mapRenderer.setSelectedToken(id);
  }, tokenId);
}

test.describe('two browsers converge', () => {
  test('a token moved in one page arrives in the other', async ({ page, context }) => {
    const other = await context.newPage();
    await seedPage(other, { userId: SECOND_USER, displayName: 'Playwright Two' });

    await waitForVttReady(page);
    await waitForVttReady(other);

    await expect.poll(() => other.evaluate(
      () => window.matrixVTTClient.state.tokens.get('tok-aria')?.col,
    )).toBe(5);

    await openMapPane(page);
    await selectToken(page, 'tok-aria');
    await page.waitForFunction(
      () => window.matrixVTTClient.ui.mapRenderer.selectedToken === 'tok-aria',
    );
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await other.waitForFunction(() => {
      const t = window.matrixVTTClient.state.tokens.get('tok-aria');
      return t?.col === 6 && t?.row === 6;
    }, null, { timeout: 15_000 });

    await other.close();
  });

  test('an edit in the second page comes back to the first', async ({ page, context }) => {
    const other = await context.newPage();
    await seedPage(other, { userId: SECOND_USER, displayName: 'Playwright Two' });

    await waitForVttReady(page);
    await waitForVttReady(other);

    await page.evaluate(async (owner) => {
      const sm = window.matrixVTTClient.state;
      await sm.updateToken('tok-orc', { ...sm.tokens.get('tok-orc'), owner_user_id: owner });
    }, SECOND_USER);
    await other.waitForFunction(
      (owner) => window.matrixVTTClient.state.tokens.get('tok-orc')?.owner_user_id === owner,
      SECOND_USER,
      { timeout: 15_000 },
    );

    await other.evaluate(async () => {
      const sm = window.matrixVTTClient.state;
      const token = sm.tokens.get('tok-orc');
      await sm.updateToken('tok-orc', { ...token, col: 2, row: 3 });
    });

    await page.waitForFunction(() => {
      const t = window.matrixVTTClient.state.tokens.get('tok-orc');
      return t?.col === 2 && t?.row === 3;
    }, null, { timeout: 15_000 });

    await other.close();
  });

  test('a /w whisper reaches the named recipient and stays hidden from third parties', async ({ page, context, isMobile }) => {
    await page.addInitScript((members) => {
      window.__VTT_E2E_CONFIG = Object.assign(window.__VTT_E2E_CONFIG || {}, {
        roomMembers: members,
      });
    }, SHARED_MEMBERS);
    await waitForVttReady(page);
    await page.waitForFunction(
      (id) => (window.matrixVTTClient?.state?.roomMembers || []).some((m) => m.userId === id)
        && window.matrixVTTClient?.clientManager?._client?.status === 'connected',
      SECOND_USER,
      { timeout: 10_000 },
    );

    const other = await context.newPage();
    await seedPage(other, {
      userId: SECOND_USER,
      displayName: 'Playwright Two',
      powerLevel: 0,
      roomMembers: SHARED_MEMBERS,
    });
    await waitForVttReady(other);
    await other.waitForFunction(
      (id) => window.matrixVTTClient?.clientManager?.userId === id
        && window.matrixVTTClient?.clientManager?._client?.status === 'connected',
      SECOND_USER,
      { timeout: 10_000 },
    );

    const bystander = await context.newPage();
    await seedPage(bystander, {
      userId: THIRD_USER,
      displayName: 'Bystander',
      powerLevel: 0,
      roomMembers: SHARED_MEMBERS,
    });
    await waitForVttReady(bystander);
    await bystander.waitForFunction(
      (id) => window.matrixVTTClient?.clientManager?.userId === id
        && window.matrixVTTClient?.clientManager?._client?.status === 'connected',
      THIRD_USER,
      { timeout: 10_000 },
    );

    if (isMobile) {
      await showMobilePane(page, 'chat');
      await showMobilePane(other, 'chat');
      await showMobilePane(bystander, 'chat');
    }

    await page.fill('#chat-input', '/w @playwright-two Secret rendezvous');
    await page.click('#chat-send');

    await expect(page.locator('.log-panel__feed')).toContainText('Secret rendezvous', { timeout: 10_000 });
    await expect(other.locator('.log-panel__feed')).toContainText('Secret rendezvous', { timeout: 10_000 });

    // Send a public message afterwards so we know bystander's relay is active before asserting absence.
    await page.fill('#chat-input', 'Public tavern chatter');
    await page.click('#chat-send');

    await expect(bystander.locator('.log-panel__feed')).toContainText('Public tavern chatter', { timeout: 10_000 });
    await expect(bystander.locator('.log-panel__feed')).not.toContainText('Secret rendezvous');

    await bystander.close();
    await other.close();
  });

  test('a player pauses without a name, a reload keeps it, and the GM resumes', async ({ page, context }) => {
    const player = await context.newPage();
    await seedPage(player, { userId: SECOND_USER, displayName: 'Playwright Two' });
    await waitForVttReady(page);
    await openGlobalMenu(player);
    await player.waitForFunction(() => window.matrixVTTClient?.clientManager?._client?.status === 'connected');

    await player.getByRole('menuitem', { name: 'Pause the game' }).click();
    const strip = page.getByRole('region', { name: 'Pause' });
    await expect(strip).toContainText('The game is paused');
    await expect(page.locator('#vtt-sr-critical')).toHaveText('The game is paused.');
    await expect(player.getByRole('region', { name: 'Pause' }).getByRole('button')).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify(window.matrixVTTClient.ui.activityLog))).not.toMatch(/playwright/i);

    const sent = await player.evaluate(() => window.__VTT_E2E_SENT_EVENTS.find((e) => e.type === 'com.vtt.action'));
    await page.addInitScript((e) => {
      window.__VTT_E2E_CONFIG = Object.assign(window.__VTT_E2E_CONFIG || {}, { timeline: [e] });
    }, { ...sent, sender: SECOND_USER, event_id: '$paused', origin_server_ts: 1 });
    await waitForVttReady(page);
    await expect(strip).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Playwright Two');

    await strip.getByRole('button', { name: 'Resume' }).click();
    await expect(strip).toHaveCount(0);
    await expect(player.getByRole('region', { name: 'Pause' })).toHaveCount(0);
    await player.close();
  });
});
