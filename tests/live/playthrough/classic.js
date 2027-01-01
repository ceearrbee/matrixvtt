/**
 * How the evening is played in Classic, for the steps whose controls lie elsewhere there. A step named
 * here with `null` is about an object only the Table look has. Every other step runs as it is written.
 */
import { claimCharacter, expect, userId } from '../fixtures/live.js';
import { dragCells, escape, watchHealing, inState, isMyTurn, mapsManager, menu, ready, say, select, showTools, story, tapCell, tokenOf, toMap, tool } from './hands.js';
import { writeForm } from './evening.js';
import { harm } from './fight.js';
import { useSystem } from './rare.js';

const panel = (page) => page.getByRole('complementary', { name: 'Companion' });
const tab = (page, id) => panel(page).locator(`.companion-tabs [data-tab="${id}"]`).click();
const section = (page, id) => panel(page).locator(`.sheet-tabs [data-tab="${id}"]`).click();
const journal = (page) => page.locator('.left-index__section[data-section="journal"]');
const initiative = (page) => page.evaluate(() => window.matrixVTTClient.state.initiative);
const mapName = (page) => page.evaluate(() => window.matrixVTTClient.state.map?.name);
const names = (page, field) => page.evaluate((f) => [...window.matrixVTTClient.state[f].values()].map((e) => e.name), field);

/** Opens the dice, and the extra dice tools behind them. */
async function dice(page) {
  const bar = page.getByRole('region', { name: 'Dice and chat' });
  for (const name of ['Show dice toolbar', 'Show extra dice tools']) {
    const closed = bar.getByRole('button', { name });
    if (await closed.isVisible()) await closed.click();
  }
  return bar;
}

const strip = (page) => page.locator('.combat-init-strip');
const next = (gm) => strip(gm).locator('[data-action="end-turn"]').click();

async function turnOf(gm, sheet, player = gm) {
  const { order } = await initiative(gm);
  for (let i = 0; i < order.length && !(await isMyTurn(gm, sheet)); i++) {
    const { current_index } = await initiative(gm);
    await next(gm);
    await expect.poll(async () => (await initiative(gm)).current_index).not.toBe(current_index);
  }
  await expect.poll(() => isMyTurn(player, sheet)).toBe(true);
}

/** The actions of whoever has the turn, in the Combat tab. */
async function act(page, group, name) {
  await tab(page, 'combat');
  await panel(page).getByRole('group', { name: group, exact: true }).getByRole('button', { name }).first().click();
}

async function openSheet(page, name) {
  await tab(page, 'party');
  await panel(page).getByRole('button', { name: `Open ${name}`, exact: true }).click();
}

/** The tab opens on the NPC looked at last. */
async function npcList(gm) {
  await tab(gm, 'npc');
  const back = panel(gm).getByRole('button', { name: 'Back to list' });
  if (await back.isVisible()) await back.click();
}

async function writePage(page, ...content) {
  await journal(page).getByRole('button', { name: 'Write a page' }).click();
  await writeForm(page, ...content);
}

const slotsUsed = async (page) => Object.values((await inState(page, 'characters', 'chr-sora')).spell_slots).reduce((n, s) => n + s.used, 0);

/** @type {Record<string, ((table: any) => Promise<void>) | null>} */
export const CLASSIC = {
  'read who can see the room, and each pick a character': async ({ gm, aria, sora }) => {
    for (const [page, id, user] of [[aria, 'chr-aria', 'player1'], [sora, 'chr-sora', 'player2']]) {
      await page.locator('.room-notice').getByRole('button', { name: 'Got it' }).click();
      await tab(page, 'sheet');
      await claimCharacter(page, id);
      await expect.poll(async () => { const c = await inState(gm, 'characters', id); return c.claimed_by_user_id || c.player_user_id; }).toBe(userId(user));
    }
  },
  'puts both characters on the map': async (t) => {
    const { gm, aria, sora } = t;
    for (const name of ['Aria Blackwood', 'Sora Moonwhisper']) {
      await openSheet(gm, name);
      await panel(gm).getByRole('button', { name: 'Place on map' }).click();
      await expect(panel(gm).getByRole('button', { name: 'Place on map' })).toHaveCount(0);
    }
    await expect.poll(async () => (await tokenOf(aria, 'chr-aria'))?.owner_user_id).toBe(userId('player1'));
    await expect.poll(async () => (await tokenOf(sora, 'chr-sora'))?.owner_user_id).toBe(userId('player2'));
    t.ariaToken = (await tokenOf(gm, 'chr-aria')).id;
    t.soraToken = (await tokenOf(gm, 'chr-sora')).id;
  },
  'puts away the notes that wait on the table, and sees where things lie': async ({ gm, aria, sora }) => {
    await gm.locator('.room-notice').getByRole('button', { name: 'Got it' }).click();
    for (const page of [gm, aria, sora]) {
      const later = page.getByRole('button', { name: /^(Not now|Hide|Dismiss)/ }).first();
      if (await later.isVisible()) await later.click();
      for (const part of [page.locator('#map-canvas'), page.getByRole('navigation', { name: 'Index' }), story(page), panel(page), page.getByRole('region', { name: 'Dice and chat' })]) {
        await expect(part).toBeInViewport();
      }
    }
  },
  'throws a die, several dice, and with advantage': async ({ gm, aria }) => {
    const bar = await dice(aria);
    await bar.locator('[data-dice="d20"]').click();
    await say(aria, '/roll 2d6');
    await bar.getByRole('button', { name: 'Roll with advantage' }).click();
    for (const roll of ['1d20', '2d6', '2d20kh1']) await expect(story(gm)).toContainText(roll);
  },
  'adds 3 in the mod box, and types a roll': async ({ gm, sora }) => {
    const bar = await dice(sora);
    await bar.getByRole('spinbutton', { name: 'Dice modifier' }).fill('3');
    await bar.locator('[data-dice="d8"]').click();
    await bar.getByRole('spinbutton', { name: 'Dice modifier' }).fill('0');
    await say(sora, '/roll 1d4+1');
    await expect(story(gm)).toContainText('1d8+3');
    await expect(story(gm)).toContainText('1d4+1');
  },
  'saves the last roll and rolls it again': async ({ sora }) => {
    const bar = await dice(sora);
    await bar.getByRole('button', { name: 'Save roll' }).click();
    const saved = bar.getByRole('combobox', { name: 'Saved dice macros' });
    await expect(saved.locator('option')).not.toHaveCount(1);
    await saved.selectOption({ index: 1 });
    await bar.getByRole('button', { name: 'Roll the chosen macro' }).click();
  },
  'rolls in secret, and the players see nothing': async ({ gm, aria }) => {
    const audience = (await dice(gm)).getByLabel('Who sees your rolls');
    await audience.selectOption('hidden');
    await say(gm, '/roll 1d12+77');
    await expect(story(gm)).toContainText('1d12+77');
    await audience.selectOption('public');
    await say(gm, 'Something moves.');
    await expect(story(aria)).toContainText('Something moves.');
    await expect(story(aria)).not.toContainText('1d12+77');
  },
  'asks Player 1 for a Stealth check, and it is answered': async ({ gm, aria }) => {
    await (await dice(gm)).getByRole('button', { name: 'Ask for a roll' }).click();
    const form = gm.getByRole('dialog', { name: 'Ask for a roll' });
    await ready(form);
    await form.getByLabel('Who rolls').selectOption({ label: 'Aria Blackwood' });
    await form.getByLabel('Check').selectOption({ label: 'Stealth' });
    await form.getByLabel('Target number').fill('12');
    await form.getByLabel('What is at stake').fill('The guard wakes');
    await form.getByRole('button', { name: 'Ask', exact: true }).click();
    const card = story(aria).locator('.roll-request');
    await expect(card).toContainText('At stake: The guard wakes.');
    // The story can still be scrolling to the card, so the first press may miss.
    const roll = card.getByRole('button', { name: /^Roll/ });
    await expect(async () => {
      if (await roll.isVisible()) await roll.click();
      await expect(roll).toHaveCount(0, { timeout: 2000 });
    }).toPass({ timeout: 10_000 });
    await expect(story(gm)).toContainText(/Aria Blackwood, Stealth check \d+, (success|failure)/);
  },
  'shows a notice to everyone and gives Player 1 a letter': async ({ gm, aria, sora }) => {
    const paper = gm.locator('.floating-doc');
    await journal(gm).getByText('Notice on the gate').click();
    await paper.getByRole('button', { name: 'Show to players' }).click();
    await expect(journal(sora)).toContainText('Notice on the gate');
    await paper.getByRole('button', { name: 'Hide from players' }).click();
    await expect.poll(async () => (await inState(sora, 'handouts', 'ho-notice'))?.visible_to_players).toBeFalsy();
    await paper.getByRole('button', { name: 'Close' }).click();
    await journal(gm).getByText('A letter for Aria').click();
    await paper.getByRole('button', { name: 'Edit' }).click();
    const form = gm.locator('#handout-form-modal');
    await form.locator('#handout-readers').selectOption(userId('player1'));
    await form.getByRole('button', { name: /^(Save|Update)/ }).click();
    await aria.locator('.letter').click();
    await expect(aria.locator('.floating-doc')).toContainText('Burn this.');
    await aria.locator('.floating-doc').getByRole('button', { name: 'Close' }).click();
    await expect(sora.locator('.letter')).toHaveCount(0);
    if (await paper.isVisible()) await paper.getByRole('button', { name: 'Close' }).click();
  },
  'opens the fog over the hall, and the players see the orcs': async ({ gm, aria }) => {
    const sees = (id) => aria.evaluate((tokenId) => {
      const { state } = window.matrixVTTClient;
      return state.tokens.has(tokenId) && state.isTokenVisibleToPlayer(state.tokens.get(tokenId));
    }, id);
    expect(await sees('tok-orc-1')).toBe(false);
    await toMap(gm, 'Reveal box');
    // The head of the toolbar lies over the top left corner of the hall.
    await dragCells(gm, [5, 12], [15, 3]);
    await expect.poll(() => sees('tok-orc-1')).toBe(true);
    expect(await sees('tok-lieutenant')).toBe(false);
  },
  'looks at the map as the players do': async ({ gm }) => {
    const button = gm.locator('#view-as-player');
    await tool(gm, 'Player view');
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
  },
  'presses Move and taps where the character goes': async ({ gm, sora, soraToken }) => {
    // The bar gives way while the sheet of its own token is open.
    await tab(sora, 'party');
    await showTools(sora, false);
    await select(sora, soraToken);
    await sora.locator('#token-action-bar [data-bar-action="move"]').click();
    await expect(sora.locator('.map-mode-banner')).toContainText('Tap where Sora');
    await tapCell(sora, 7, 9);
    await expect.poll(async () => { const { col, row } = await tokenOf(gm, 'chr-sora'); return [col, row]; }).toEqual([7, 9]);
    // The bar lies over the foot of the map, where the next step draws.
    await select(sora, null);
  },
  'marks the area of a spell': async ({ gm, aria }) => {
    const count = () => aria.evaluate(() => window.matrixVTTClient.state.templates.size);
    const before = await count();
    await tool(gm, /^Template/);
    await gm.getByRole('group', { name: 'Template shape' }).getByRole('button', { name: /^Circle/ }).click();
    await showTools(gm, false);
    await tapCell(gm, 4, 10);
    await tapCell(gm, 6, 10);
    await expect.poll(count).toBe(before + 1);
    await gm.evaluate(() => window.matrixVTTClient.ui.setDrawTool('pointer'));
  },
  'passes the turn and takes it back': async ({ gm, aria }) => {
    await next(gm);
    await expect.poll(async () => (await initiative(aria)).current_index).toBe(1);
    await strip(gm).locator('[data-action="prev-turn"]').click();
    await expect.poll(async () => (await initiative(aria)).current_index).toBe(0);
  },
  'attacks an orc with a big bonus typed in the mod box': async ({ gm, aria }) => {
    await turnOf(gm, 'chr-aria', aria);
    await expect(aria.locator('[data-your-turn-banner]')).toContainText('it is your turn');
    const mod = (await dice(aria)).getByRole('spinbutton', { name: 'Dice modifier' });
    await mod.fill('30');
    await act(aria, 'Attacks', /^Use /);
    const attack = aria.locator('#attack-modal');
    await attack.locator('#attack-target').selectOption({ label: 'Orc Guard 1' });
    await attack.getByRole('button', { name: 'Roll the attack dice' }).click();
    await expect(attack.locator('#attack-result-area')).not.toBeEmpty();
    const post = attack.locator('#post-damage-btn');
    // A natural 1 misses whatever the bonus.
    if (await post.isVisible()) await post.click();
    await attack.getByRole('button', { name: 'Close attack modal' }).click();
    await mod.fill('0');
    await expect(story(gm)).toContainText(/Aria.* attacks/);
  },
  'plays a card that is spent, by a second press': null,
  'keeps a card in hand, then ends the turn': async ({ gm, aria }) => {
    await aria.getByRole('button', { name: 'End my turn' }).click();
    await expect.poll(() => isMyTurn(gm, 'chr-aria')).toBe(false);
  },
  'attacks Player 1 as the War Boss': async ({ gm, aria, ariaToken }) => {
    const hp = async () => (await inState(aria, 'tokens', ariaToken)).hp_current;
    await turnOf(gm, 'npc-boss');
    const before = await hp();
    const mod = (await dice(gm)).getByRole('spinbutton', { name: 'Dice modifier' });
    await mod.fill('30');
    await act(gm, 'Attacks', /^Use Greataxe/);
    const attack = gm.locator('#attack-modal');
    await attack.locator('#attack-target').selectOption({ label: 'Aria Blackwood' });
    await attack.getByRole('button', { name: 'Roll the attack dice' }).click();
    await expect(attack.locator('#attack-result-area')).not.toBeEmpty();
    const apply = attack.locator('#apply-damage-btn');
    if (await apply.isVisible()) {
      await apply.click();
      await expect.poll(hp).toBeLessThan(before);
    }
    await attack.getByRole('button', { name: 'Close attack modal' }).click();
    await mod.fill('0');
    if (await hp() === before) await harm(gm, ariaToken, 'damage', 5);
  },
  'casts a spell, and it costs a slot': async ({ gm, sora }) => {
    await turnOf(gm, 'chr-sora', sora);
    const before = await slotsUsed(gm);
    await act(sora, 'Spells', /^Cast Magic Missile/);
    await expect.poll(() => slotsUsed(gm)).toBe(before + 1);
    await expect(story(gm)).toContainText('Magic Missile');
  },
  'drinks a potion from the cards': async ({ gm, aria }) => {
    await turnOf(gm, 'chr-aria', aria);
    const left = async () => (await inState(gm, 'items', 'itm-potion-1')).quantity;
    const before = await left();
    const healed = await watchHealing(gm, 'chr-aria');
    await act(aria, 'Items', /^Use Healing Potion/);
    await expect.poll(left).toBe(before - 1);
    await healed();
  },
  'moves a card in the turn order': async ({ gm, aria }) => {
    const order = async (page) => (await initiative(page)).order.map((e) => e.token_id);
    const before = await order(gm);
    await strip(gm).locator('.combat-init-strip__row').first().focus();
    await gm.keyboard.press('ArrowRight');
    await expect.poll(() => order(aria)).not.toEqual(before);
  },
  'ends the fight and heals everyone': async ({ gm, aria, soraToken }) => {
    await strip(gm).getByRole('button', { name: 'End combat' }).click();
    await gm.getByRole('dialog').getByRole('button', { name: 'End combat' }).click();
    await expect.poll(async () => (await initiative(aria)).active).toBeFalsy();
    await gm.keyboard.press('Control+k');
    await gm.locator('#cp-input').fill('heal every');
    await gm.locator('.cp-row', { hasText: 'Heal every token' }).click();
    await gm.getByRole('dialog', { name: 'Heal all' }).getByRole('button', { name: 'Heal all' }).click();
    await expect.poll(async () => { const t = await inState(aria, 'tokens', soraToken); return t.hp_current === t.hp_max; }).toBe(true);
  },
  'opens the full sheet and rests, which brings the spell slots back': async ({ gm, sora }) => {
    await openSheet(sora, 'Sora Moonwhisper');
    // The healing before this step writes the same sheet, and the later write wins.
    await expect.poll(async () => { const s = await inState(sora, 'characters', 'chr-sora'); return s.hp_current === s.hp_max; }).toBe(true);
    await panel(sora).getByRole('button', { name: /rest/i }).first().click();
    const sure = sora.locator('[data-confirm]');
    if (await sure.isVisible()) await sure.click();
    await expect.poll(() => slotsUsed(gm)).toBe(0);
    await expect.poll(async () => (await tokenOf(gm, 'chr-sora')).conditions).not.toContain('concentration');
  },
  'writes a page for the players, and Player 1 reads it': async ({ gm, aria }) => {
    await writePage(gm, 'The first evening', 'The gate, the hall, and one orc less.', 'players');
    await journal(aria).getByText('The first evening').click();
    const doc = aria.locator('.floating-doc');
    await expect(doc).toContainText('one orc less');
    await doc.getByRole('button', { name: 'Close' }).click();
  },
  'writes a note that players do not see': async ({ gm, aria }) => {
    await writePage(gm, 'The boss bargains', 'He wants the wardstone.', 'gm');
    await expect(journal(gm)).toContainText('The boss bargains');
    await expect(journal(aria)).not.toContainText('The boss bargains');
  },
  'opens a scene, and it is played': async ({ gm, sora }) => {
    await gm.getByRole('button', { name: 'Start a scene' }).first().click();
    const form = gm.locator('#scene-start-modal');
    await ready(form);
    await form.locator('#scene-title').fill('At the cellar door');
    await form.locator('#scene-opening').fill('Cold air rises from the stairs.');
    await form.locator('#scene-submit').click();
    await expect(form).toHaveCount(0);
    await say(gm, 'Something scratches on the other side.');
    await gm.getByRole('button', { name: 'Leave scene' }).click();
    await expect(sora.locator('.left-index__section[data-section="scenes"]')).toContainText('At the cellar door');
  },
  'looks at the crypt alone, while the players keep the keep': async ({ gm, aria }) => {
    const maps = await mapsManager(gm);
    await maps.locator('[data-map-id="map-crypt"]').getByRole('button', { name: 'Preview' }).click();
    await expect(gm.locator('.map-preview-banner')).toContainText('Previewing Sunken Crypt');
    expect(await aria.evaluate(() => window.matrixVTTClient.state.activeMapId)).toBe('map-keep');
    await gm.getByRole('button', { name: 'Stop preview' }).click();
  },
  'opens the guide and finds a topic': null,
  'finds the NPC in the list and adds one from the rulebook': async ({ gm }) => {
    await npcList(gm);
    await expect(panel(gm)).toContainText('Mara the ferrywoman');
    const before = (await names(gm, 'npcs')).length;
    await panel(gm).getByRole('button', { name: /SRD/ }).click();
    const book = gm.locator('.modal-content').last();
    await book.locator('#compendium-search').fill('bandit');
    await book.getByRole('button', { name: /^(Add|Import)/ }).first().click();
    await expect.poll(async () => (await names(gm, 'npcs')).length).toBe(before + 1);
    await escape(gm, gm.locator('#compendium-search'));
  },
  'adds a spell and an item': async ({ gm, aria }) => {
    await openSheet(gm, 'Sora Moonwhisper');
    await section(gm, 'spells');
    await panel(gm).getByRole('button', { name: 'Add new spell to spellbook' }).click();
    await gm.locator('#spell-name').fill('Ember Step');
    await gm.locator('#spell-form').getByRole('button', { name: 'Add spell' }).click();
    await expect.poll(() => names(aria, 'spells')).toContain('Ember Step');
    await section(gm, 'items');
    await panel(gm).getByRole('button', { name: /^Add new item/ }).first().click();
    await gm.locator('#item-name').fill('Brass key');
    await gm.locator('#item-form').getByRole('button', { name: /^Add/ }).last().click();
    await expect.poll(() => names(aria, 'items')).toContain('Brass key');
  },
  'makes a new map and sets its size': async ({ gm }) => {
    await mapsManager(gm);
    await gm.locator('#new-map-btn').click();
    await gm.locator('#map-name').fill('The old mill');
    await gm.locator('#map-width').fill('16');
    await gm.locator('#map-height').fill('12');
    await gm.getByRole('button', { name: 'Save map' }).click();
    await expect.poll(() => gm.evaluate(() => [...window.matrixVTTClient.state.maps.values()].find((m) => m.name === 'The old mill')?.width_cells)).toBe(16);
    await escape(gm, gm.locator('.modal-overlay'));
    const stop = gm.getByRole('button', { name: 'Stop preview' });
    if (await stop.isVisible()) await stop.click();
  },
  'drags the new map onto the table, and the players follow': async ({ gm, aria }) => {
    const back = await mapName(gm);
    for (const name of ['The old mill', back]) {
      const maps = await mapsManager(gm);
      await maps.locator('.map-list-item', { hasText: name }).getByRole('button', { name: 'Preview' }).click();
      await gm.getByRole('button', { name: 'Show to players' }).click();
      await expect.poll(() => mapName(aria)).toBe(name);
    }
  },
  'gives the token a new name': async ({ gm, sora, soraToken }) => {
    await tab(sora, 'party');
    await select(sora, soraToken);
    await sora.locator('#token-action-bar [data-bar-action="edit"]').click();
    await sora.locator('#token-name').fill('Sora of the Moon');
    await sora.locator('#token-form').getByRole('button', { name: /^Save/ }).click();
    await expect.poll(async () => (await inState(gm, 'tokens', soraToken)).name).toBe('Sora of the Moon');
  },
  'keeps Mara in the library for other campaigns': async ({ gm }) => {
    await npcList(gm);
    await panel(gm).locator('[data-npc-card]', { hasText: 'Mara the ferrywoman' }).click();
    await panel(gm).getByRole('button', { name: 'Save Mara the ferrywoman to your library' }).first().click();
    await menu(gm, 'Content library');
    const entries = gm.getByRole('listbox', { name: 'Library entries' });
    await expect(entries).toContainText('Mara the ferrywoman');
    await escape(gm, entries);
  },
  'gives Kael to Player 1, who now has two characters': async ({ gm, aria }) => {
    await openSheet(gm, 'Kael Ironforge');
    await panel(gm).getByRole('combobox', { name: 'Assign owner of Kael Ironforge' }).selectOption(userId('player1'));
    await expect.poll(async () => { const c = await inState(aria, 'characters', 'chr-kael'); return c.player_user_id || c.claimed_by_user_id; }).toBe(userId('player1'));
    await tab(aria, 'sheet');
    const mine = panel(aria).getByRole('combobox', { name: 'Switch active character' });
    await expect(mine).toContainText('Aria Blackwood');
    await expect(mine).toContainText('Kael Ironforge');
  },
  'plays on a phone: the views at the foot, a roll and a message': async ({ gm, sora }) => {
    const screen = await sora.context().newCDPSession(sora);
    await screen.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 0, mobile: false });
    const view = (name) => sora.getByRole('navigation', { name: 'Main views' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
    try {
      await view('Sheet');
      await expect(panel(sora)).toContainText('Sora Moonwhisper');
      await view('Chat');
      await sora.getByRole('button', { name: 'Open dice' }).click();
      await sora.getByRole('dialog', { name: 'Dice and speaking mode' }).getByRole('button', { name: 'Roll d12' }).click();
      await expect(story(gm)).toContainText(/Sora.* rolled 1d12/);
      await sora.keyboard.press('Escape');
      await say(sora, 'Typed on the bus.');
      await expect(story(gm)).toContainText('Typed on the bus.');
      await view('Map');
      await expect(sora.locator('#map-canvas')).toBeVisible();
    } finally {
      await screen.send('Emulation.clearDeviceMetricsOverride');
    }
    await expect(sora.getByRole('navigation', { name: 'Index' })).toBeVisible();
  },
  'changes the game system to Fate, and the players get its cards': async ({ gm, aria }) => {
    await useSystem(gm, aria, 'fate');
    await openSheet(aria, 'Aria Blackwood');
    await expect(panel(aria)).toContainText('Careful');
  },
  'takes two fate points and writes an aspect': async ({ gm, aria }) => {
    const points = async (page) => (await inState(page, 'characters', 'chr-aria')).fate_points ?? 0;
    await openSheet(aria, 'Aria Blackwood');
    const before = await points(aria);
    for (const n of [1, 2]) {
      await panel(aria).getByRole('button', { name: 'Increase Fate Points' }).click();
      await expect.poll(() => points(gm)).toBe(before + n);
    }
    await panel(aria).getByLabel('Add an aspect…').fill('Quiet as a cat');
    await panel(aria).getByLabel('Add an aspect…').press('Enter');
    await expect.poll(async () => (await inState(gm, 'characters', 'chr-aria')).aspects).toContain('Quiet as a cat');
  },
  'rolls, then plays the aspect for 2 more': null,
  'changes back to 5e, and the characters are whole': async ({ gm, aria, sora }) => {
    await useSystem(gm, aria, 'dnd5e');
    await openSheet(aria, 'Aria Blackwood');
    await expect(panel(aria)).toContainText('Shortsword');
    expect((await tokenOf(sora, 'chr-sora')).hp_max).toBe(36);
  },
};
