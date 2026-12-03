/**
 * Writes survive the two failures a homeserver hands out most: a 429
 * while editing fast, and a dropped sync connection. The fake injects
 * the 429 through __VTT_E2E_FAIL_NEXT and drops the connection through
 * __VTT_E2E_SYNC_STATE; a second page proves the edit still arrives.
 */
import { test, expect, seedPage, waitForVttReady } from './fixtures/logged-in.js';

const SECOND_USER = '@playwright-two:fake.matrix.test';
const YJS_UPDATE = 'com.matrixvtt.yjs.update';
const SYNC_VECTOR = 'com.matrixvtt.yjs.sync_vector';

async function twoPages(page, context) {
  const other = await context.newPage();
  await seedPage(other, { userId: SECOND_USER, displayName: 'Playwright Two' });
  await waitForVttReady(page);
  await waitForVttReady(other);
  await expect.poll(() => other.evaluate(
    () => window.matrixVTTClient.state.tokens.get('tok-orc')?.col,
  )).toBe(8);
  // Let the first state-vector exchange (5 s after boot) and its diff
  // replies finish, so the next anti-entropy round is a minute away and
  // only the retry path can deliver the edit inside the test.
  for (const p of [page, other]) {
    await expect.poll(() => sentCount(p, SYNC_VECTOR), { timeout: 10_000 }).toBeGreaterThan(0);
  }
  await page.waitForTimeout(1_000);
  return other;
}

function sentCount(page, type) {
  return page.evaluate((t) => (window.__VTT_E2E_SENT_EVENTS || [])
    .filter((e) => e.kind === 'room' && e.type === t).length, type);
}

function moveOrc(page, col, row) {
  return page.evaluate(async ([c, r]) => {
    const sm = window.matrixVTTClient.state;
    await sm.updateToken('tok-orc', { ...sm.tokens.get('tok-orc'), col: c, row: r });
  }, [col, row]);
}

function orcCell(page) {
  return page.evaluate(() => {
    const t = window.matrixVTTClient.state.tokens.get('tok-orc');
    return `${t?.col},${t?.row}`;
  });
}

function clientStatus(page) {
  return page.evaluate(() => window.matrixVTTClient.clientManager._client.status);
}

test.describe('writes survive send failures', () => {
  test('an edit sent while rate limited lands after the retry', async ({ page, context }) => {
    const other = await twoPages(page, context);

    await page.evaluate((type) => {
      window.__VTT_E2E_FAIL_NEXT = [{ type, status: 429, retry_after_ms: 500 }];
    }, YJS_UPDATE);
    await moveOrc(page, 2, 3);

    await expect.poll(() => page.evaluate(() => (window.__VTT_E2E_SENT_EVENTS || [])
      .some((e) => e.kind === 'injected-failure' && e.failure.status === 429))).toBe(true);
    await expect.poll(() => orcCell(other), { timeout: 15_000 }).toBe('2,3');
    expect(await page.evaluate(() => window.__VTT_E2E_FAIL_NEXT)).toEqual([]);

    await other.close();
  });

  test('edits made while the connection is down arrive after it recovers', async ({ page, context }) => {
    const other = await twoPages(page, context);

    await page.evaluate(() => window.__VTT_E2E_SYNC_STATE('ERROR'));
    await expect.poll(() => clientStatus(page)).toBe('offline');
    const sentBeforeEdit = await sentCount(page, YJS_UPDATE);

    await moveOrc(page, 3, 4);
    await moveOrc(page, 4, 4);
    await page.waitForTimeout(1_000);
    expect(await sentCount(page, YJS_UPDATE)).toBe(sentBeforeEdit);
    expect(await orcCell(other)).toBe('8,5');

    await page.evaluate(() => window.__VTT_E2E_SYNC_STATE('RECONNECTING'));
    await expect.poll(() => clientStatus(page)).toBe('connecting');
    await page.evaluate(() => window.__VTT_E2E_SYNC_STATE('SYNCING'));
    await expect.poll(() => clientStatus(page)).toBe('connected');

    await expect.poll(() => orcCell(other), { timeout: 15_000 }).toBe('4,4');

    await other.close();
  });
});
