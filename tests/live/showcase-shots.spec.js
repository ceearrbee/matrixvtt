/** Screenshots of the showcase room for visual review, in test-results/showcase/. */
import { test, expect, signIn, waitForConnected } from './fixtures/live.js';
import { addPlayers, importIntoNewRoom, openCampaign, playSession, renamed, showcaseCampaign } from './fixtures/showcase.js';

test.skip(!process.env.SHOWCASE_SHOTS, 'run with SHOWCASE_SHOTS=1 to take screenshots');

const SIZES = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };

/** Reopen the room in a look; everyone sees the map the room is on. */
async function useLook(page, look) {
  await page.evaluate((l) => localStorage.setItem('vtt:accessibility', JSON.stringify({ look: l })), look);
  await page.reload();
  await expect(page.locator('[data-shell], .shell[data-ui-mode]').first()).toBeVisible();
  await waitForConnected(page);
}

const shot = async (page, name) => {
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `test-results/showcase/${name}.png` });
};

test('screenshots of both looks for the GM and both players', async ({ openUser }) => {
  test.setTimeout(300_000);
  const campaign = renamed(await showcaseCampaign());
  const pages = { gm: await openUser('gm'), player1: await openUser('player1'), player2: await openUser('player2') };
  await signIn(pages.gm, 'gm');
  await addPlayers(await importIntoNewRoom(pages.gm, campaign));
  for (const name of ['player1', 'player2']) {
    await signIn(pages[name], name);
    await openCampaign(pages[name], campaign);
  }
  await playSession(pages.gm, pages.player1);

  for (const look of ['table', 'classic']) {
    for (const [name, page] of Object.entries(pages)) {
      await page.setViewportSize(SIZES.desktop);
      await useLook(page, look);
      for (const [size, viewport] of Object.entries(SIZES)) {
        await page.setViewportSize(viewport);
        await shot(page, `${look}-${name}-${size}`);
      }
    }
  }

  // Every map, as the GM and as player1, without the shell around it.
  for (const page of Object.values(pages)) await page.setViewportSize({ width: 1600, height: 1000 });
  for (const { id } of campaign.maps) {
    await pages.gm.evaluate((mapId) => window.matrixVTTClient.state.switchMap(mapId), id);
    await expect.poll(() => pages.player1.evaluate(() => window.matrixVTTClient.state.activeMapId)).toBe(id);
    await shot(pages.gm, `${id}-gm`);
    await shot(pages.player1, `${id}-player1`);
  }
});
