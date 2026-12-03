/**
 * Combat and initiative: starting combat rolls an order for the seeded
 * tokens, broadcasts it as a com.matrixvtt.yjs.update timeline event
 * through the fake client, and the initiative tracker reflects the
 * live turn - including advancing to the next combatant.
 */
import { test, expect, seedPage, waitForVttReady, openMapPane, showMobilePane } from './fixtures/logged-in.js';

async function startCombat(page) {
  await openMapPane(page);
  // While the first-run checklist is up, its Start combat chip stands in
  // for the idle tracker button; both roll initiative.
  await page.getByRole('button', { name: /^Start combat/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Randomize all' }).click();
  await page.waitForFunction(() => window.matrixVTTClient.state.initiative.active === true);
}

test.describe('combat and initiative', () => {
  test('rolling initiative starts combat and broadcasts the order', async ({ page }) => {
    await waitForVttReady(page);
    await startCombat(page);

    const initiative = await page.evaluate(() => window.matrixVTTClient.state.initiative);
    expect(initiative.round).toBe(1);
    expect(initiative.current_index).toBe(0);
    expect(initiative.order).toHaveLength(2);
    expect(initiative.order.map((e) => e.token_id).sort()).toEqual(['tok-aria', 'tok-orc']);

    await page.waitForFunction(() => (window.__VTT_E2E_SENT_EVENTS || [])
      .some((e) => e.type === 'com.matrixvtt.yjs.update'));
  });

  test('initiative tracker shows the round and highlights the current combatant', async ({ page }) => {
    await waitForVttReady(page);
    await startCombat(page);

    // Starting combat switches the table into Combat phase, which swaps
    // the header subtitle to "Round N · <current name>" and replaces the
    // narrative InitiativeBar with the CombatInitiativeStrip.
    const currentName = await page.evaluate(() => {
      const { order, current_index } = window.matrixVTTClient.state.initiative;
      return order[current_index].name;
    });
    await expect(page.locator('.vtt-header__subtitle')).toHaveText(`Round 1 · ${currentName}`);
    await expect(page.locator('.combat-init-strip__row[data-current="true"]')).toContainText(currentName);
  });

  test('the GM reorders the on-map strip with an arrow key and keeps focus', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the map-edge strip is desktop only');
    await waitForVttReady(page);
    await startCombat(page);

    const before = await page.evaluate(() =>
      window.matrixVTTClient.state.initiative.order.map((e) => e.token_id));
    const first = page.locator('.combat-init-strip__row').first();
    await first.focus();
    await page.keyboard.press('ArrowRight');

    await page.waitForFunction(
      (id) => window.matrixVTTClient.state.initiative.order[1]?.token_id === id,
      before[0],
    );
    await expect(page.locator('.combat-init-strip__row').nth(1)).toBeFocused();
  });

  test('ending a turn advances to the next combatant', async ({ page, isMobile }) => {
    await waitForVttReady(page);
    await startCombat(page);

    const before = await page.evaluate(() => window.matrixVTTClient.state.initiative.current_index);
    // The companion panel carries the control in both layouts; the
    // map-edge strip carries a second copy on desktop only, so scope to
    // the panel rather than matching both. On a phone the panel is its
    // own pane.
    if (isMobile) await showMobilePane(page, 'panel');
    await page.locator('#shell-sheet-drawer [data-action="end-turn"]').click();

    await page.waitForFunction(
      (i) => window.matrixVTTClient.state.initiative.current_index !== i,
      before,
    );
    const after = await page.evaluate(() => window.matrixVTTClient.state.initiative.current_index);
    expect(after).toBe((before + 1) % 2);

    await page.waitForFunction(() => (window.__VTT_E2E_SENT_EVENTS || [])
      .some((e) => e.type === 'com.matrixvtt.yjs.update'));
  });

  test('ending combat clears the initiative order', async ({ page, isMobile }) => {
    await waitForVttReady(page);
    await startCombat(page);

    // The companion panel carries End combat in both layouts; the
    // map-edge strip has a second copy on desktop only.
    if (isMobile) await showMobilePane(page, 'panel');
    await page.locator('#shell-sheet-drawer [data-action="end-combat"]').click();
    await page.getByRole('dialog').getByRole('button', { name: 'End combat', exact: true }).click();

    await page.waitForFunction(() => window.matrixVTTClient.state.initiative.active === false);
    const initiative = await page.evaluate(() => window.matrixVTTClient.state.initiative);
    expect(initiative.order).toHaveLength(0);
  });

  test('hidden token does not appear in player chat announcements or .combat-init-strip', async ({ page, context, isMobile }) => {
    await waitForVttReady(page);
    await page.waitForFunction(
      () => window.matrixVTTClient?.state?.tokens?.get('tok-orc')?.visible === true
        && window.matrixVTTClient?.clientManager?._client?.status === 'connected',
      null,
      { timeout: 15_000 },
    );

    const playerPage = await context.newPage();
    await seedPage(playerPage, {
      userId: '@guest:fake.matrix.test',
      displayName: 'Guest Player',
      powerLevel: 0,
    });
    await waitForVttReady(playerPage);
    await playerPage.waitForFunction(
      () => window.matrixVTTClient?.state?.tokens?.get('tok-orc')?.visible === true
        && window.matrixVTTClient?.clientManager?._client?.status === 'connected'
        && window.matrixVTTClient?.state?.isGM?.() === false,
      null,
      { timeout: 15_000 },
    );

    await page.evaluate(async () => {
      const sm = window.matrixVTTClient.state;
      await sm.updateFog({ mode: 'none', revealed: [] });
      const orc = sm.tokens.get('tok-orc');
      await sm.updateToken('tok-orc', { ...orc, visible: false });
    });

    await playerPage.waitForFunction(
      () => !window.matrixVTTClient?.state?.tokens?.has('tok-orc')
        && window.matrixVTTClient?.state?.fog?.mode === 'none',
      null,
      { timeout: 15_000 },
    );

    if (isMobile) await showMobilePane(page, 'map');
    await page.getByRole('button', { name: /^Start combat/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Randomize all' }).click();
    await page.waitForFunction(() => window.matrixVTTClient.state.initiative.active === true);

    await playerPage.waitForFunction(
      () => window.matrixVTTClient?.state?.initiative?.active === true,
      null,
      { timeout: 15_000 },
    );

    if (!isMobile) {
      await expect(page.locator('.combat-init-strip')).toContainText('Orc War Boss', { timeout: 10_000 });
      const playerStrip = playerPage.locator('.combat-init-strip');
      await expect(playerStrip).toBeVisible({ timeout: 10_000 });
      await expect(playerStrip).toContainText('Aria Blackwood');
      await expect(playerStrip).not.toContainText('Orc War Boss');
    }

    if (isMobile) await showMobilePane(playerPage, 'chat');
    const playerFeed = playerPage.locator('.log-panel__feed');
    await expect(playerFeed).toContainText('Combat started.', { timeout: 10_000 });
    await expect(playerFeed).toContainText('Aria Blackwood');
    await expect(playerFeed).not.toContainText('Orc War Boss');

    await playerPage.close();
  });
});
