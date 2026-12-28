/** Part 2: talking, dice and handouts. */
import { expect, userId } from '../fixtures/live.js';
import { escape, inState, menu, ready, say, story, take, putBack } from './hands.js';

const dice = (page) => page.locator('.dice-tray');

/** Opens Options by the dice and runs `use` with the popup. */
async function options(page, use) {
  await dice(page).getByRole('button', { name: 'Options', exact: true }).click();
  const box = page.getByRole('dialog', { name: 'Dice options' });
  await use(box);
  await escape(page, box);
}

export const TALK = [
  {
    name: 'speaks, describes and talks out of character', who: 'Everyone', covers: ['speak'],
    run: async ({ gm, aria, sora }) => {
      await say(gm, 'The gate stands open. Nobody is on the wall.');
      await aria.locator('#chat-input').click();
      await aria.getByRole('radio', { name: 'Describe' }).click();
      await say(aria, 'checks the gate for traps.');
      await aria.locator('#chat-input').click();
      await expect(aria.getByRole('radio', { name: 'Say' })).toBeChecked();
      await sora.locator('#chat-input').click();
      await sora.getByRole('radio', { name: 'Out of character' }).click();
      await say(sora, 'Back in two minutes, tea.');
      await expect(story(gm)).toContainText('checks the gate for traps.');
      await expect(story(gm)).toContainText('Back in two minutes, tea.');
      await expect(story(aria)).toContainText('Nobody is on the wall.');
      await sora.locator('#chat-input').click();
      await sora.getByRole('radio', { name: 'Say' }).click();
    },
  },
  {
    name: 'speaks as the War Boss', who: 'GM', covers: ['speak-as'],
    run: async ({ gm, aria }) => {
      await gm.locator('#chat-input').click();
      await gm.getByRole('button', { name: 'Speak as a character' }).click();
      await gm.locator('#speak-as-select').selectOption({ label: 'War Boss' });
      await say(gm, 'Little thieves. Come closer.');
      await expect(story(aria).locator('.log-msg', { hasText: 'Little thieves.' })).toContainText('War Boss');
      await gm.locator('#chat-input').click();
      await gm.getByRole('button', { name: 'Stop speaking as War Boss' }).click();
    },
  },
  {
    name: 'whispers to Player 1, and Player 2 does not see it', who: 'GM', covers: ['aside'],
    run: async ({ gm, aria, sora }) => {
      await say(gm, `/w ${userId('player1')} You hear breathing behind the door.`);
      await expect(story(aria)).toContainText('breathing behind the door');
      await say(gm, 'The wind drops.');
      await expect(story(sora)).toContainText('The wind drops.');
      await expect(story(sora)).not.toContainText('breathing behind the door');
    },
  },
  {
    name: 'reacts to a message and replies to it', who: 'Player 2', covers: ['reply'],
    run: async ({ gm, sora }) => {
      const line = story(sora).locator('.log-msg', { hasText: 'Little thieves.' }).first();
      await line.hover();
      await line.getByRole('button', { name: /^React with/ }).first().click();
      await expect(story(gm).locator('.log-msg', { hasText: 'Little thieves.' }).locator('.reaction-badge').first()).toBeVisible();
      await line.hover();
      await line.getByRole('button', { name: /^Reply/ }).first().click();
      await say(sora, 'We are guests.');
      await expect(story(gm)).toContainText('We are guests.');
    },
  },
  {
    name: 'throws a die, several dice, and with advantage', who: 'Player 1', covers: ['throw', 'advantage'],
    run: async ({ gm, aria }) => {
      await dice(aria).getByRole('button', { name: 'Roll d20' }).click();
      await expect(gm.locator('.dice-overlay')).toContainText('1d20');
      await options(aria, async (box) => {
        await box.getByRole('button', { name: 'Add d6' }).click();
        await box.getByRole('button', { name: 'Add d6' }).click();
        await box.getByRole('button', { name: 'Roll 2d6' }).click();
        await box.getByRole('button', { name: 'Roll with advantage' }).click();
      });
      await expect(story(gm)).toContainText('2d6');
      await expect(story(gm)).toContainText('2d20kh1');
    },
  },
  {
    name: 'adds 3 in the mod box, and types a roll', who: 'Player 2', covers: ['modifier', 'typed-rolls'],
    run: async ({ gm, sora }) => {
      await sora.getByRole('spinbutton', { name: 'Dice modifier' }).fill('3');
      await dice(sora).getByRole('button', { name: 'Roll d8' }).click();
      await sora.getByRole('spinbutton', { name: 'Dice modifier' }).fill('0');
      await say(sora, '/roll 1d4+1');
      await expect(story(gm)).toContainText('1d8+3');
      await expect(story(gm)).toContainText('1d4+1');
    },
  },
  {
    name: 'saves the last roll and rolls it again', who: 'Player 2', covers: ['saved-rolls'],
    run: async ({ sora }) => {
      await options(sora, async (box) => {
        await box.getByRole('button', { name: 'Save roll' }).click();
        const saved = box.getByRole('combobox', { name: 'Saved dice macros' });
        await expect(saved.locator('option')).not.toHaveCount(1);
        await saved.selectOption({ index: 1 });
        await box.getByRole('button', { name: 'Roll the chosen macro' }).click();
      });
    },
  },
  {
    name: 'rolls in secret, and the players see nothing', who: 'GM', covers: ['who-sees', 'roll-audience'],
    run: async ({ gm, aria }) => {
      const audience = (mode) => options(gm, (box) => box.getByLabel('Who sees your rolls').selectOption(mode));
      await audience('hidden');
      await say(gm, '/roll 1d12+77');
      await expect(story(gm)).toContainText('1d12+77');
      await audience('public');
      await say(gm, 'Something moves.');
      await expect(story(aria)).toContainText('Something moves.');
      await expect(story(aria)).not.toContainText('1d12+77');
    },
  },
  {
    name: 'asks Player 1 for a Stealth check, and it is answered', who: 'GM', covers: ['ask-roll', 'answer-roll'],
    run: async ({ gm, aria }) => {
      await dice(gm).getByRole('button', { name: 'Options', exact: true }).click();
      await gm.getByRole('dialog', { name: 'Dice options' }).getByRole('button', { name: 'Ask for a roll' }).click();
      const form = gm.getByRole('dialog', { name: 'Ask for a roll' });
      await ready(form);
      await form.getByLabel('Who rolls').selectOption({ label: 'Aria Blackwood' });
      await form.getByLabel('Check').selectOption({ label: 'Stealth' });
      await form.getByLabel('Target number').fill('12');
      await form.getByLabel('What is at stake').fill('The guard wakes');
      await form.getByRole('button', { name: 'Ask', exact: true }).click();
      const card = aria.locator('.dice-row .roll-request');
      await expect(card).toContainText('At stake: The guard wakes.');
      await card.getByRole('button').click();
      await expect(card).toHaveCount(0);
      await expect(story(gm)).toContainText(/Aria Blackwood, Stealth check \d+, (success|failure)/);
    },
  },
  {
    name: 'shows a notice to everyone and gives Player 1 a letter', who: 'GM', covers: ['show-handout', 'give-handout', 'read-handouts'],
    run: async ({ gm, aria, sora }) => {
      await take(gm, 'Maps & handouts');
      await gm.getByRole('button', { name: 'Show Notice on the gate' }).click();
      await gm.getByRole('button', { name: 'Give A letter for Aria' }).click();
      await gm.getByRole('dialog', { name: /^Give / }).locator('.give-list__player', { hasText: 'Aria' }).click();
      const letter = aria.locator('.letter');
      await expect(letter).toContainText('A letter for Aria');
      await letter.click();
      const paper = aria.getByRole('dialog', { name: 'A letter for Aria' });
      await expect(paper).toContainText('Burn this.');
      await paper.getByRole('button', { name: 'Close' }).click();
      await expect(story(sora)).toContainText('Notice on the gate');
      await expect(sora.locator('.letter')).toHaveCount(0);
      await gm.getByRole('button', { name: 'Take back Notice on the gate' }).click();
      await expect.poll(async () => (await inState(sora, 'handouts', 'ho-notice'))?.visible_to_players).toBeFalsy();
      await putBack(gm, 'Maps & handouts');
    },
  },
  {
    name: 'pauses the game without a name, and the GM resumes', who: 'Player 2', covers: ['pause'],
    run: async ({ gm, aria, sora }) => {
      await menu(sora, 'Pause the game');
      const strip = (page) => page.getByRole('region', { name: 'Pause' });
      for (const page of [gm, aria, sora]) await expect(strip(page)).toContainText('The game is paused');
      await strip(gm).getByRole('button', { name: 'Resume' }).click();
      for (const page of [gm, aria, sora]) await expect(strip(page)).toHaveCount(0);
    },
  },
];
