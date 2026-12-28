/** The showcase campaign on a real homeserver: everything arrives, stays private where it should, and plays. */
import { readFileSync } from 'node:fs';
import { getGameSystemPresets } from '../../src/state/rulesets.js';
import { test, expect, signIn, waitForConnected } from './fixtures/live.js';
import { addPlayers, importIntoNewRoom, openCampaign, playSession, renamed, showcaseCampaign, smallCampaigns } from './fixtures/showcase.js';

const KEYED = ['maps', 'tokens', 'characters', 'npcs', 'items', 'spells', 'handouts', 'tables', 'pages', 'walls', 'lights',
  'pins', 'templates', 'clocks', 'paths', 'guides', 'guideProgress'];

const inState = (page, field, id) => page.evaluate(([f, i]) => window.matrixVTTClient.state[f].get(i) ?? null, [field, id]);
const activeMap = (page) => page.evaluate(() => window.matrixVTTClient.state.activeMapId);

/** Names the page's search finds for a query. */
async function search(page, query) {
  await page.keyboard.press('Control+k');
  await page.locator('#cp-input').fill(query);
  await page.waitForTimeout(300);
  const names = await page.locator('.cp-row .cp-row__name').allInnerTexts();
  await page.keyboard.press('Escape');
  return names.join('\n');
}

/** Every keyed collection as ids, plus the parts that are not keyed. */
const contents = (page) => page.evaluate((fields) => {
  const { state } = window.matrixVTTClient;
  return {
    ...Object.fromEntries(fields.map((f) => [f, [...state[f].keys()].sort()])),
    drawings: state.drawings.map((d) => d.id).sort(),
    order: state.initiative.order.map((e) => e.token_id),
    map: state.activeMapId,
  };
}, KEYED);

async function exported(gm) {
  const download = gm.waitForEvent('download');
  await gm.evaluate(() => window.matrixVTTClient.ui.exportState());
  return JSON.parse(readFileSync(await (await download).path(), 'utf8'));
}

async function gmTools(gm, tab) {
  await gm.locator('.left-index__menu-btn').click();
  await gm.locator('[data-menu-item="gm-tools"]').click();
  const modal = gm.locator('#gm-panel-modal');
  await modal.getByRole('tab', { name: tab }).click();
  return modal;
}

async function closeGmTools(gm) {
  await gm.keyboard.press('Escape');
  await expect(gm.locator('#gm-panel-modal')).toHaveCount(0);
}

async function reload(page) {
  await page.reload();
  await expect(page.locator('.shell[data-ui-mode]')).toBeVisible();
  await waitForConnected(page);
}

test('the showcase campaign arrives whole, keeps its secrets and plays across three browsers', async ({ openUser }) => {
  test.setTimeout(300_000);
  const campaign = renamed(await showcaseCampaign());
  const gm = await openUser('gm');
  const aria = await openUser('player1');
  const sora = await openUser('player2');
  const errors = [];
  for (const page of [gm, aria, sora]) page.on('pageerror', (err) => errors.push(err.message));

  await signIn(gm, 'gm');
  const room = await importIntoNewRoom(gm, campaign);

  await test.step('an export of the room holds what was imported', async () => {
    const file = await exported(gm);
    const byId = (list) => Object.fromEntries(list.map((entry) => [entry.id, entry]));
    for (const field of [...KEYED, 'drawings']) expect(byId(file[field]), field).toMatchObject(byId(campaign[field]));
    expect(file.initiative).toMatchObject(campaign.initiative);
    expect(file.settings).toMatchObject(campaign.settings);
    for (const [id, fog] of Object.entries(campaign.fog)) {
      expect(file.fog[id].mode).toBe(fog.mode);
      expect([...file.fog[id].revealed].sort()).toEqual([...fog.revealed].sort());
    }
  });

  await test.step('a GM reload right after the import keeps the campaign', async () => {
    const before = await contents(gm);
    await reload(gm);
    expect(await contents(gm)).toEqual(before);
  });

  await addPlayers(room);
  for (const [page, name] of [[aria, 'player1'], [sora, 'player2']]) {
    await signIn(page, name);
    await openCampaign(page, campaign);
  }

  await test.step('GM secrets stay with the GM', async () => {
    const secrets = [['tokens', 'tok-lieutenant'], ['tokens', 'tok-scout'], ['npcs', 'npc-scout'], ['clocks', 'clock-orcs'], ['paths', 'path-secret']];
    for (const [field, id] of secrets) {
      expect(await inState(gm, field, id), id).not.toBeNull();
      expect(await inState(aria, field, id), id).toBeNull();
    }
    for (const title of ['GM notes on the keep', 'GM Prep - The Lair Below', 'Personal - GM session journal', 'Loose stone']) {
      expect(await search(gm, title), title).toContain(title);
      expect(await search(aria, title), title).not.toContain(title);
    }
    expect(await search(gm, 'Aria\'s secret')).not.toContain('Aria\'s secret');
    await expect(aria.getByRole('list', { name: 'Clocks' })).toContainText('The dragon returns');
    await expect(aria.getByRole('list', { name: 'Clocks' })).not.toContainText('Orc reinforcements');
  });

  await test.step('each player gets their own handout and sheet', async () => {
    expect(await search(aria, 'A letter for Aria')).toContain('A letter for Aria');
    expect(await search(sora, 'A letter for Aria')).not.toContain('A letter for Aria');
    expect(await search(sora, 'A page for Sora')).toContain('A page for Sora');
    expect(await search(aria, 'A page for Sora')).not.toContain('A page for Sora');
    expect(await search(aria, 'Aria\'s secret')).toContain('Aria\'s secret');
    const canEdit = (page, id) => page.evaluate((i) => {
      const { state } = window.matrixVTTClient;
      return state.canEditEntity(state.characters.get(i));
    }, id);
    expect([await canEdit(aria, 'chr-aria'), await canEdit(aria, 'chr-sora')]).toEqual([true, false]);
    expect([await canEdit(sora, 'chr-sora'), await canEdit(sora, 'chr-aria')]).toEqual([true, false]);
  });

  await test.step('chat, rolls, a scene, comments and harm work on top of it', () => playSession(gm, aria));

  await test.step('a clock the GM fills shows for the players', async () => {
    const modal = await gmTools(gm, 'Clocks');
    await modal.getByRole('button', { name: 'Fill one segment of The dragon returns' }).click();
    await expect(aria.getByRole('img', { name: 'The dragon returns: 4 of 8' })).toBeVisible();
    await closeGmTools(gm);
  });

  await test.step('a door the GM clicks opens for the players', async () => {
    expect((await inState(aria, 'walls', 'door-cellar')).is_open).toBe(false);
    const at = await gm.evaluate(() => {
      const mr = window.matrixVTTClient.ui.mapRenderer;
      const { p1, p2 } = window.matrixVTTClient.state.walls.get('door-cellar');
      const layer = mr.stage.find('Line').find((l) => l._portalClickBound).getLayer();
      const p = layer.getAbsoluteTransform().point({ x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 });
      const box = mr.stage.container().getBoundingClientRect();
      return { x: box.x + p.x, y: box.y + p.y };
    });
    await gm.mouse.click(at.x, at.y);
    await expect.poll(async () => (await inState(aria, 'walls', 'door-cellar')).is_open).toBe(true);
  });

  await test.step('the GM runs a guide: a check rolls, ticks the clock, and the next beat shows for all', async () => {
    const modal = await gmTools(gm, 'Adventures');
    await modal.getByRole('button', { name: 'Reset Into the keep' }).click();
    await modal.getByRole('button', { name: 'Start Into the keep' }).click();
    await closeGmTools(gm);
    const card = (page) => page.getByRole('region', { name: 'Adventure: Into the keep' });
    await expect(card(aria)).toContainText('The gate stands open.');
    await expect(card(gm)).toContainText('Two orcs watch from the hall.');
    await expect(card(aria)).not.toContainText('Two orcs watch from the hall.');
    await card(gm).getByRole('button', { name: 'Roll Spot the watchers' }).click();
    const result = card(gm).locator('.guide-check__result');
    await expect(result).toContainText('Rolled');
    const ticks = { 'You count both orcs': 1, 'One shape moves': 2, 'A horn sounds': 3 };
    const text = await result.innerText();
    const filled = Object.entries(ticks).find(([band]) => text.includes(band))[1];
    await expect.poll(async () => (await inState(gm, 'clocks', 'clock-orcs')).filled).toBe(filled);
    await card(gm).getByRole('button', { name: 'Continue' }).click();
    await expect(card(aria)).toContainText('The War Boss rises');
    const stop = await gmTools(gm, 'Adventures');
    await stop.getByRole('button', { name: 'Stop Into the keep' }).click();
    await closeGmTools(gm);
    await expect(card(aria)).toHaveCount(0);
  });

  await test.step('a player runs the self-paced guide alone', async () => {
    const modal = await gmTools(gm, 'Adventures');
    await modal.getByRole('button', { name: 'Start The old shrine' }).click();
    await closeGmTools(gm);
    const card = (page) => page.getByRole('region', { name: 'Adventure: The old shrine' });
    await card(aria).getByRole('button', { name: 'Leave an offering' }).click();
    await card(aria).getByRole('button', { name: 'Continue' }).click();
    await expect(card(aria)).toContainText('The path back seems shorter.');
    await expect(card(sora)).toContainText('Moss covers a stone face.');
  });

  await test.step('a travel pin takes the party to the next map', async () => {
    await gm.keyboard.press('Control+k');
    await gm.locator('#cp-input').fill('Move the party');
    await gm.locator('.cp-row').filter({ hasText: '(To the woods)' }).click();
    await expect.poll(() => activeMap(aria)).toBe('map-woods');
    await expect.poll(async () => (await inState(aria, 'tokens', 'tok-aria')).map_id).toBe('map-woods');
  });

  await test.step('every map opens for the GM and the players follow', async () => {
    for (const { id } of campaign.maps) {
      await gm.evaluate((mapId) => window.matrixVTTClient.state.switchMap(mapId), id);
      await expect.poll(() => activeMap(aria)).toBe(id);
      await expect.poll(() => activeMap(sora)).toBe(id);
    }
  });

  await test.step('a reload restores each side', async () => {
    for (const page of [gm, aria, sora]) {
      const before = await contents(page);
      await reload(page);
      await expect.poll(() => contents(page)).toEqual(before);
    }
  });

  expect(errors).toEqual([]);
});

for (const small of smallCampaigns()) {
  test(`${small.settings.name} plays: sheet, roll, harm and next turn`, async ({ openUser }) => {
    test.setTimeout(90_000);
    const campaign = renamed(small);
    const gm = await openUser('gm');
    const player = await openUser('player1');
    const errors = [];
    for (const page of [gm, player]) page.on('pageerror', (err) => errors.push(err.message));
    await signIn(gm, 'gm');
    await addPlayers(await importIntoNewRoom(gm, campaign));
    await signIn(player, 'player1');
    // The room list names the imported rules, not the ones the room was created with.
    const rules = getGameSystemPresets()[campaign.settings.system].meta.name;
    await expect(player.locator('.room-card').filter({ hasText: campaign.settings.name })).toContainText(`· ${rules}`);
    await openCampaign(player, campaign);

    // The player's own sheet.
    const [mine] = campaign.characters;
    await player.locator(`[data-character-card="${mine.id}"]`).click();
    await expect(player.locator('#shell-sheet-drawer')).toContainText(mine.name);

    // The ruleset's own check reaches the GM's log.
    const check = await player.evaluate(() => window.matrixVTTClient.state.settings.systemConfig.dice.check);
    await player.getByRole('button', { name: `Roll ${check}`, exact: true }).click();
    await expect(gm.locator('.log-panel__feed')).toContainText(check);

    // The smallest hit that counts: Savage Worlds compares it with toughness.
    const foe = campaign.tokens.find((t) => t.type === 'npc').id;
    const hit = campaign.npcs[0].toughness ?? 1;
    const before = JSON.stringify(await inState(player, 'tokens', foe));
    await gm.evaluate(([id, amount]) => window.matrixVTTClient.ui.mapRenderer.applyDamage(id, amount), [foe, hit]);
    await expect.poll(async () => JSON.stringify(await inState(player, 'tokens', foe))).not.toBe(before);

    await gm.locator('#shell-sheet-drawer').locator('[data-action="end-turn"]').click();
    await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.initiative.current_index)).toBe(1);
    expect(errors).toEqual([]);
  });
}
