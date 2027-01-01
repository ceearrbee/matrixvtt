/** Part 4: a fight, from the first roll to the rest after it. */
import { expect } from '../fixtures/live.js';
import { watchHealing, inState, isMyTurn, select, story, take, tokenOf } from './hands.js';

const initiative = (page) => page.evaluate(() => window.matrixVTTClient.state.initiative);
const hp = async (page, id) => (await inState(page, 'tokens', id)).hp_current;
const bar = (page, action) => page.locator(`#token-action-bar [data-bar-action="${action}"]`);
const next = (gm) => gm.locator('.turn-marker').click();

/** The GM passes turns until a sheet's token has the turn. */
async function turnOf(gm, sheet, player = gm) {
  const { order } = await initiative(gm);
  for (let i = 0; i < order.length && !(await isMyTurn(gm, sheet)); i++) {
    const { current_index } = await initiative(gm);
    // The button takes no press while the turn before is still being saved.
    await expect(async () => {
      await next(gm);
      await expect.poll(async () => (await initiative(gm)).current_index, { timeout: 1000 }).not.toBe(current_index);
    }).toPass();
  }
  await expect.poll(() => isMyTurn(player, sheet)).toBe(true);
}

export async function harm(gm, token, action, amount) {
  await select(gm, token);
  await bar(gm, action).click();
  await gm.locator('#dmg-amount').fill(String(amount));
  await gm.locator('#dmg-apply-btn').click();
}

export const FIGHT = [
  {
    name: 'starts the fight, and everyone sees the order', who: 'GM', covers: ['start-fight', 'turn-order'], needed: true,
    run: async ({ gm, aria, sora }) => {
      await gm.getByRole('button', { name: 'Start combat' }).click();
      await gm.getByRole('dialog').getByRole('button', { name: 'Randomize all' }).click();
      for (const page of [gm, aria, sora]) {
        await expect.poll(async () => (await initiative(page)).active).toBe(true);
        await expect(page.locator('.combat-init-strip__row').first()).toBeVisible();
      }
      expect((await initiative(gm)).order.map((e) => e.name)).not.toContain('Healing Potion');
    },
  },
  {
    name: 'passes the turn and takes it back', who: 'GM', covers: ['run-turns'],
    run: async ({ gm, aria }) => {
      await next(gm);
      await expect.poll(async () => (await initiative(aria)).current_index).toBe(1);
      await gm.getByRole('button', { name: 'Fight controls' }).click();
      await gm.locator('[data-action="prev-turn"]').click();
      await expect.poll(async () => (await initiative(aria)).current_index).toBe(0);
    },
  },
  {
    name: 'attacks an orc with a big bonus typed in the mod box', who: 'Player 1', covers: ['attack', 'cards', 'beads'],
    run: async ({ gm, aria }) => {
      await turnOf(gm, 'chr-aria', aria);
      await expect(aria.locator('.turn-marker')).toHaveText('End turn');
      await take(aria, 'Cards');
      await aria.getByRole('spinbutton', { name: 'Dice modifier' }).fill('30');
      await aria.locator('.hand').getByRole('region', { name: 'Attacks' }).locator('.hand-line__play').first().click();
      const attack = aria.locator('#attack-modal');
      await attack.locator('#attack-target').selectOption({ label: 'Orc Guard 1' });
      await attack.getByRole('button', { name: 'Roll the attack dice' }).click();
      await expect(attack.locator('#attack-result-area')).not.toBeEmpty();
      const post = attack.locator('#post-damage-btn');
      // A natural 1 misses whatever the bonus.
      if (await post.isVisible()) await post.click();
      await attack.getByRole('button', { name: 'Close attack modal' }).click();
      await aria.getByRole('spinbutton', { name: 'Dice modifier' }).fill('0');
      await expect(story(gm)).toContainText(/Aria.* attacks/);
      await expect(aria.locator('.turn-beads').getByRole('button', { name: 'Action', exact: true })).toHaveAttribute('aria-pressed', 'true');
    },
  },
  {
    name: 'plays a card that is spent, by a second press', who: 'Player 1', covers: ['sunk-cards'],
    run: async ({ gm, aria }) => {
      await take(aria, 'Cards');
      const dodge = aria.locator('.hand-line__play', { has: aria.locator('.hand-line__name').getByText('Dodge', { exact: true }) });
      await dodge.click();
      await expect(dodge).toContainText('Press again to play anyway.');
      await dodge.click();
      await expect(story(gm)).toContainText('played anyway');
    },
  },
  {
    name: 'keeps a card in hand, then ends the turn', who: 'Player 1', covers: ['hand', 'end-turn'],
    run: async ({ gm, aria }) => {
      await take(aria, 'Cards');
      await aria.getByRole('button', { name: 'Keep Dodge in your hand', exact: true }).click();
      await expect(aria.locator('.hand').getByRole('region', { name: 'Hand' })).toContainText('Dodge');
      await aria.locator('.turn-marker').click();
      await expect.poll(() => isMyTurn(gm, 'chr-aria')).toBe(false);
    },
  },
  {
    name: 'deals the damage to the orc, then undoes it', who: 'GM', covers: ['harm'],
    run: async ({ gm, aria }) => {
      const before = await hp(gm, 'tok-orc-1');
      await harm(gm, 'tok-orc-1', 'damage', 5);
      await expect.poll(() => hp(aria, 'tok-orc-1')).toBe(before - 5);
      await gm.locator('#map-canvas').focus();
      await gm.keyboard.press('Control+z');
      await expect.poll(() => hp(aria, 'tok-orc-1')).toBe(before);
      await harm(gm, 'tok-orc-1', 'damage', before);
      await expect.poll(() => hp(aria, 'tok-orc-1')).toBe(0);
    },
  },
  {
    name: 'knocks the War Boss prone for 2 rounds', who: 'GM', covers: ['conditions'],
    run: async ({ gm, aria }) => {
      await select(gm, 'tok-boss');
      await bar(gm, 'condition').click();
      await gm.locator('#cond-chk-prone').check();
      await gm.locator('#cond-dur-prone').fill('2');
      await gm.locator('#cond-apply-btn').click();
      await expect.poll(async () => (await inState(aria, 'tokens', 'tok-boss')).conditions).toContain('prone');
    },
  },
  {
    name: 'attacks Player 1 as the War Boss', who: 'GM', covers: ['creature'],
    run: async ({ gm, aria, ariaToken }) => {
      await turnOf(gm, 'npc-boss');
      await select(gm, 'tok-boss');
      const before = await hp(aria, ariaToken);
      await gm.getByRole('spinbutton', { name: 'Dice modifier' }).fill('30');
      await gm.locator('.name-card[data-large="true"] .name-card__action', { hasText: 'Greataxe' }).click();
      const attack = gm.locator('#attack-modal');
      await attack.locator('#attack-target').selectOption({ label: 'Aria Blackwood' });
      await attack.getByRole('button', { name: 'Roll the attack dice' }).click();
      const apply = attack.locator('#apply-damage-btn');
      await expect(attack.locator('#attack-result-area')).not.toBeEmpty();
      if (await apply.isVisible()) {
        await apply.click();
        await expect.poll(() => hp(aria, ariaToken)).toBeLessThan(before);
      }
      await attack.getByRole('button', { name: 'Close attack modal' }).click();
      await gm.getByRole('spinbutton', { name: 'Dice modifier' }).fill('0');
      // A natural 1 misses, and the potion later needs a wound.
      if (await hp(aria, ariaToken) === before) await harm(gm, ariaToken, 'damage', 5);
    },
  },
  {
    name: 'casts a spell, and it costs a slot', who: 'Player 2', covers: ['spells'],
    run: async ({ gm, sora }) => {
      await turnOf(gm, 'chr-sora', sora);
      const used = async () => Object.values((await inState(gm, 'characters', 'chr-sora')).spell_slots).reduce((n, s) => n + s.used, 0);
      const before = await used();
      await take(sora, 'Cards');
      await sora.locator('.hand').getByRole('region', { name: 'Spells' }).locator('.hand-line__play', { hasText: 'Magic Missile' }).click();
      await expect.poll(used).toBe(before + 1);
      await expect(story(gm)).toContainText('Magic Missile');
    },
  },
  {
    name: 'hurts Player 2, whose concentration is tested', who: 'GM', covers: ['concentration'],
    run: async ({ gm, sora, soraToken }) => {
      await select(gm, soraToken);
      await bar(gm, 'condition').click();
      await gm.locator('#cond-chk-concentration').check();
      await gm.locator('#cond-apply-btn').click();
      await expect.poll(async () => (await inState(sora, 'tokens', soraToken)).conditions).toContain('concentration');
      await harm(gm, soraToken, 'damage', 4);
      for (const page of [gm, sora]) await expect(story(page)).toContainText('At stake: concentration on Web');
      await story(sora).getByRole('button', { name: 'Roll Constitution save' }).last().click();
      await expect(story(gm)).toContainText('Constitution save, ');
    },
  },
  {
    name: 'drinks a potion from the cards', who: 'Player 1', covers: ['items'],
    run: async ({ gm, aria }) => {
      await turnOf(gm, 'chr-aria', aria);
      const left = async () => (await inState(gm, 'items', 'itm-potion-1')).quantity;
      const before = await left();
      const healed = await watchHealing(gm, 'chr-aria');
      await take(aria, 'Cards');
      await aria.locator('.hand').getByRole('region', { name: 'Items' }).locator('.hand-line__play', { hasText: 'Healing Potion' }).click();
      await expect.poll(left).toBe(before - 1);
      await healed();
    },
  },
  {
    name: 'moves a card in the turn order', who: 'GM', covers: ['change-order'],
    run: async ({ gm, aria }) => {
      const order = async (page) => (await initiative(page)).order.map((e) => e.token_id);
      const before = await order(gm);
      const card = gm.locator('.combat-init-strip__row').first();
      await card.focus();
      await gm.keyboard.press('Space');
      await gm.keyboard.press('ArrowRight');
      await gm.keyboard.press('Space');
      await expect.poll(() => order(aria)).not.toEqual(before);
    },
  },
  {
    name: 'ends the fight and heals everyone', who: 'GM', covers: ['end-fight', 'after-fight'],
    run: async ({ gm, aria, soraToken }) => {
      await gm.getByRole('button', { name: 'Fight controls' }).click();
      await gm.getByRole('menuitem', { name: 'End combat' }).click();
      await gm.getByRole('dialog').getByRole('button', { name: 'End combat' }).click();
      await expect.poll(async () => (await initiative(aria)).active).toBeFalsy();
      await gm.keyboard.press('Control+k');
      await gm.locator('#cp-input').fill('heal every');
      await gm.locator('.cp-row', { hasText: 'Heal every token' }).click();
      await gm.getByRole('dialog', { name: 'Heal all' }).getByRole('button', { name: 'Heal all' }).click();
      await expect.poll(async () => { const t = await inState(aria, 'tokens', soraToken); return t.hp_current === t.hp_max; }).toBe(true);
    },
  },
  {
    name: 'opens the full sheet and rests, which brings the spell slots back', who: 'Player 2', covers: ['full-sheet', 'rest'],
    run: async ({ gm, sora }) => {
      await take(sora, 'Sheet');
      const sheet = sora.getByRole('dialog', { name: 'Full sheet' });
      await expect(sheet).toContainText('Sora Moonwhisper');
      // The healing before this step writes the same sheet, and the later write wins.
      await expect.poll(async () => { const s = await inState(sora, 'characters', 'chr-sora'); return s.hp_current === s.hp_max; }).toBe(true);
      await sheet.getByRole('button', { name: /rest/i }).first().click();
      const sure = sora.locator('[data-confirm]');
      if (await sure.isVisible()) await sure.click();
      await expect.poll(async () => Object.values((await inState(gm, 'characters', 'chr-sora')).spell_slots).reduce((n, s) => n + s.used, 0)).toBe(0);
      await expect.poll(async () => (await tokenOf(gm, 'chr-sora')).conditions).not.toContain('concentration');
      await sheet.getByRole('button', { name: 'Close sheet' }).click();
      expect(await tokenOf(gm, 'chr-sora')).not.toBeNull();
    },
  },
];
