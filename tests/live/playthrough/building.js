/** Part 6: what a GM makes and arranges, and what each person sets for themselves. */
import { expect, userId } from '../fixtures/live.js';
import { cellAt, escape, inState, menu, openHeader, putBack, ready, say, select, story, take, tapCell, toMap } from './hands.js';

const names = (page, field) => page.evaluate((f) => [...window.matrixVTTClient.state[f].values()].map((e) => e.name), field);
const createNew = async (gm, kind) => {
  await openHeader(gm);
  await gm.getByRole('button', { name: 'Create new' }).click();
  await gm.locator(`[data-new="${kind}"]`).click();
};
const settings = async (page, tab) => {
  await menu(page, 'Settings');
  await page.getByRole('tab', { name: tab }).click();
};

export const BUILDING = [
  {
    name: 'makes an NPC from the list of new things', who: 'GM', covers: ['create'],
    run: async ({ gm }) => {
      await createNew(gm, 'npc');
      const form = gm.locator('#entity-form-modal');
      await form.locator('#entity-name').fill('Mara the ferrywoman');
      await form.locator('#entity-submit-btn').click();
      await expect(form).toHaveCount(0);
      await expect.poll(() => names(gm, 'npcs')).toContain('Mara the ferrywoman');
    },
  },
  {
    name: 'finds the NPC in the list and adds one from the rulebook', who: 'GM', covers: ['npcs', 'rulebook'],
    run: async ({ gm }) => {
      await take(gm, 'People');
      const people = gm.getByRole('region', { name: 'People' });
      await expect(people).toContainText('Mara the ferrywoman');
      const before = (await names(gm, 'npcs')).length;
      await people.getByRole('button', { name: /SRD/ }).click();
      const book = gm.locator('.modal-content').last();
      await book.locator('#compendium-search').fill('bandit');
      await book.getByRole('button', { name: /^(Add|Import)/ }).first().click();
      await expect.poll(async () => (await names(gm, 'npcs')).length).toBe(before + 1);
      await escape(gm, gm.locator('#compendium-search'));
      await gm.getByRole('button', { name: 'Close People' }).click();
    },
  },
  {
    name: 'adds a spell and an item', who: 'GM', covers: ['gm-spells', 'gm-items'],
    run: async ({ gm, aria }) => {
      await gm.getByRole('button', { name: 'Open the sheet of Sora Moonwhisper' }).click();
      await gm.getByRole('dialog', { name: 'Full sheet' }).getByRole('button', { name: 'Close sheet' }).click();
      await createNew(gm, 'spell');
      await gm.locator('#spell-name').fill('Ember Step');
      await gm.locator('#spell-form').getByRole('button', { name: 'Add spell' }).click();
      await expect.poll(() => names(aria, 'spells')).toContain('Ember Step');
      await createNew(gm, 'item');
      await gm.locator('#item-name').fill('Brass key');
      await gm.locator('#item-form').getByRole('button', { name: /^Add/ }).last().click();
      await expect.poll(() => names(aria, 'items')).toContain('Brass key');
    },
  },
  {
    name: 'makes a new map and sets its size', who: 'GM', covers: ['new-map', 'grid'],
    run: async ({ gm }) => {
      await take(gm, 'Maps & handouts');
      await gm.getByRole('button', { name: 'Add or edit maps' }).click();
      await gm.locator('#new-map-btn').click();
      await gm.locator('#map-name').fill('The old mill');
      await gm.locator('#map-width').fill('16');
      await gm.locator('#map-height').fill('12');
      await gm.getByRole('button', { name: 'Save map' }).click();
      await expect.poll(() => gm.evaluate(() => [...window.matrixVTTClient.state.maps.values()].find((m) => m.name === 'The old mill')?.width_cells)).toBe(16);
      await escape(gm, gm.locator('.modal-overlay'));
      await gm.getByRole('button', { name: 'Stop looking' }).click();
    },
  },
  {
    name: 'drags the new map onto the table, and the players follow', who: 'GM', covers: ['drag-past'],
    run: async ({ gm, aria }) => {
      await take(gm, 'Maps & handouts');
      const on = (page) => page.evaluate(() => window.matrixVTTClient.state.map?.name);
      const back = await on(gm);
      const drag = (name) => gm.locator('.show-row', { hasText: name }).locator('small').dragTo(gm.locator('#map-canvas'), { targetPosition: { x: 600, y: 400 } });
      await drag('The old mill');
      await expect.poll(() => on(aria)).toBe('The old mill');
      await gm.getByRole('button', { name: `Put down ${back}` }).click();
      await expect.poll(() => on(aria)).toBe(back);
      await putBack(gm, 'Maps & handouts');
    },
  },
  {
    name: 'joins two pins in the woods with a path', who: 'GM', covers: ['paths'],
    run: async ({ gm, aria }) => {
      const count = (page) => page.evaluate(() => window.matrixVTTClient.state.paths.size);
      const before = await count(gm);
      await toMap(gm, 'Paths');
      await tapCell(gm, 2, 9);
      await tapCell(gm, 9, 2);
      await ready(gm.getByRole('dialog'));
      await gm.locator('#path-label-input').fill('Goat track');
      await gm.locator('#path-cost-input').fill('5 hours');
      await gm.locator('#path-gm-only').uncheck();
      await gm.getByRole('button', { name: 'Add path' }).click();
      await expect.poll(() => count(gm)).toBe(before + 1);
      await expect.poll(() => aria.evaluate(() => [...window.matrixVTTClient.state.paths.values()].some((p) => p.label === 'Goat track'))).toBe(true);
      await gm.evaluate(() => window.matrixVTTClient.ui.setDrawTool('pointer'));
    },
  },
  {
    name: 'selects both characters and heals them together', who: 'GM', covers: ['several-tokens'],
    run: async ({ gm, ariaToken, soraToken }) => {
      await select(gm, ariaToken);
      const { col, row } = await inState(gm, 'tokens', soraToken);
      await gm.keyboard.down('Shift');
      await gm.mouse.click(...await cellAt(gm, col, row));
      await gm.keyboard.up('Shift');
      const heal = gm.locator('#token-action-bar [data-bar-action="heal"]');
      await expect(heal).toHaveText('Heal 2');
      await heal.click();
      await gm.locator('#dmg-amount').fill('3');
      await gm.locator('#dmg-apply-btn').click();
      await expect(gm.locator('#dmg-amount')).toHaveCount(0);
      await gm.keyboard.press('Escape');
    },
  },
  {
    name: 'gives the token a new name', who: 'Player 2', covers: ['token-form'],
    run: async ({ gm, sora, soraToken }) => {
      await sora.getByRole('button', { name: 'Close Cards' }).click();
      await select(sora, soraToken);
      await sora.locator('#token-action-bar [data-bar-action="edit"]').click();
      await sora.locator('#token-name').fill('Sora of the Moon');
      await sora.locator('#token-form').getByRole('button', { name: /^Save/ }).click();
      await expect.poll(async () => (await inState(gm, 'tokens', soraToken)).name).toBe('Sora of the Moon');
    },
  },
  {
    name: 'writes a long post', who: 'Player 1', covers: ['long-post'],
    run: async ({ gm, aria }) => {
      await aria.getByRole('button', { name: 'Open full editor for a long post' }).click();
      await aria.locator('#long-post-textarea').fill('The woods are quiet.\n\nToo quiet, says the thief who made them so.');
      await aria.locator('#long-post-modal').getByRole('button', { name: /^(Send|Post)/ }).click();
      await expect(story(gm)).toContainText('Too quiet, says the thief');
    },
  },
  {
    name: 'searches the story', who: 'Player 2', covers: ['filter'],
    run: async ({ sora }) => {
      await sora.getByRole('button', { name: /^Open log filters/ }).click();
      const box = sora.getByRole('dialog', { name: 'Filter log' });
      await box.locator('#log-search').fill('thief');
      await expect(story(sora)).toContainText('Too quiet');
      await expect(story(sora)).not.toContainText('Goat track');
      await box.getByRole('button', { name: 'Clear' }).click();
      await escape(sora, box);
    },
  },
  {
    name: 'keeps Mara in the library for other campaigns', who: 'GM', covers: ['library'],
    run: async ({ gm }) => {
      await gm.evaluate(() => {
        const { state, ui } = window.matrixVTTClient;
        ui.selectNPCById([...state.npcs.values()].find((n) => n.name === 'Mara the ferrywoman').id);
      });
      const sheet = gm.getByRole('dialog', { name: 'Full sheet' });
      await sheet.getByText('More', { exact: true }).click();
      await sheet.getByRole('button', { name: 'Save Mara the ferrywoman to your library' }).first().click();
      await sheet.getByRole('button', { name: 'Close sheet' }).click();
      await menu(gm, 'Content library');
      const entries = gm.getByRole('listbox', { name: 'Library entries' });
      await expect(entries).toContainText('Mara the ferrywoman');
      await escape(gm, entries);
    },
  },
  {
    name: 'gives Kael to Player 1, who now has two characters', who: 'GM', covers: ['assign', 'switch'],
    run: async ({ gm, aria }) => {
      await gm.getByRole('button', { name: 'Open the sheet of Kael Ironforge' }).click();
      const sheet = gm.getByRole('dialog', { name: 'Full sheet' });
      await sheet.getByRole('combobox', { name: 'Assign owner of Kael Ironforge' }).selectOption(userId('player1'));
      await expect.poll(async () => { const c = await inState(aria, 'characters', 'chr-kael'); return c.player_user_id || c.claimed_by_user_id; }).toBe(userId('player1'));
      await sheet.getByRole('button', { name: 'Close sheet' }).click();
      await take(aria, 'Sheet');
      const mine = aria.getByRole('dialog', { name: 'Full sheet' });
      await expect(mine).toContainText('Aria Blackwood');
      await expect(mine).toContainText('Kael Ironforge');
      await mine.getByRole('button', { name: 'Close sheet' }).click();
    },
  },
  {
    name: 'renames the campaign in Settings', who: 'GM', covers: ['campaign'],
    run: async ({ gm, aria, campaign }) => {
      await settings(gm, /Campaign/);
      const name = gm.locator('#settings-name');
      await name.fill(`${campaign.settings.name}, part 2`);
      await gm.getByRole('button', { name: 'Save settings' }).click();
      await expect(aria.locator('.campaign-plate__text, .vtt-header__title')).toContainText('part 2');
      await escape(gm, gm.locator('.modal-overlay'));
    },
  },
  {
    name: 'opens turn alerts in Settings', who: 'Player 1', covers: ['alerts'],
    run: async ({ aria }) => {
      await settings(aria, /Player/);
      const box = aria.getByRole('dialog', { name: /Settings/ });
      const alert = box.getByRole('checkbox').first();
      const before = await alert.isChecked();
      await alert.click();
      expect(await alert.isChecked()).toBe(!before);
      await alert.click();
      await box.getByRole('button', { name: 'Close', exact: true }).click();
      const discard = aria.getByRole('button', { name: 'Discard' });
      if (await discard.isVisible()) await discard.click();
      await expect(aria.locator('.modal-overlay')).toHaveCount(0);
    },
  },
  {
    name: 'reads the notifications, the shortcuts and the connection', who: 'Player 2', covers: ['notices', 'shortcuts', 'connection'],
    run: async ({ sora }) => {
      await menu(sora, 'Notifications');
      const log = sora.locator('.notification-log');
      await expect(log).toBeVisible();
      await escape(sora, log);
      await openHeader(sora);
      await sora.getByRole('button', { name: 'Keyboard shortcuts' }).click();
      const keys = sora.getByRole('dialog', { name: /shortcuts/i });
      await expect(keys).toContainText('Ctrl+Z');
      await escape(sora, keys);
      await expect(sora.locator('[data-sync-status]')).toHaveAttribute('aria-label', /^Connection status: Live/);
      await sora.locator('[data-sync-status]').click();
      await expect(sora.getByRole('dialog', { name: /Settings/ })).toBeVisible();
      await escape(sora, sora.locator('.modal-overlay'));
    },
  },
];

export const GOODBYE = [
  {
    name: 'removes Player 2 from the room', who: 'GM', covers: ['remove-person'],
    run: async ({ gm, sora }) => {
      await say(gm, 'Thanks, see you next week.');
      await expect(story(sora)).toContainText('see you next week');
      await openHeader(gm);
      await gm.getByRole('button', { name: /\d+ online/ }).click();
      await gm.getByRole('listitem').getByRole('button', { name: /^Kick .*(Sora|player2)/ }).click();
      await gm.locator('[data-confirm]').click();
      await expect.poll(() => gm.evaluate((id) => window.matrixVTTClient.state.roomMembers.some((m) => m.userId === id), userId('player2'))).toBe(false);
    },
  },
];
