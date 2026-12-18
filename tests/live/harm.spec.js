/** Damage, healing, conditions, Heal all and a rest on a real homeserver, then a PbtA harm pool. */
import { readFileSync } from 'node:fs';
import { test, expect, signIn, createCampaign, joinCampaign, seedCast, claimCharacter, userId } from './fixtures/live.js';

const ruleset = (name) => JSON.parse(readFileSync(`src/content/rulesets/${name}.json`, 'utf8'));

const tokenOf = (page, id) => page.evaluate((tokenId) => window.matrixVTTClient.state.tokens.get(tokenId), id);
const hpOf = async (page, id) => (await tokenOf(page, id))?.hp_current;

const useRuleset = (gm, name) => gm.evaluate(([system, systemConfig]) => {
  const { state } = window.matrixVTTClient;
  return state.updateSettings({ ...state.settings, system, systemConfig });
}, [name, ruleset(name)]);

test('harm and recovery written by one side reach the other', async ({ openUser }) => {
  const gm = await openUser('gm');
  const player = await openUser('player1');
  const campaign = `Harm ${Date.now()}`;

  await signIn(gm, 'gm');
  await createCampaign(gm, campaign);
  await useRuleset(gm, 'dnd5e');
  const cast = await seedCast(gm);
  await joinCampaign(gm, player, 'player1', campaign);
  await claimCharacter(player, cast.character);
  await expect.poll(() => gm.evaluate(
    (id) => window.matrixVTTClient.state.tokens.get(id)?.owner_user_id, cast.pcToken,
  )).toBe(userId('player1'));

  // Damage and healing from the GM's map.
  const mr = (page, fn, ...args) => page.evaluate(([name, a]) => window.matrixVTTClient.ui.mapRenderer[name](...a), [fn, args]);
  await mr(gm, 'applyDamage', cast.npcToken, 5);
  await expect.poll(() => hpOf(player, cast.npcToken)).toBe(15);
  await mr(gm, 'applyHealing', cast.npcToken, 3);
  await expect.poll(() => hpOf(player, cast.npcToken)).toBe(18);

  // A condition, then Heal all: hit points come back and the condition stays.
  await gm.evaluate((id) => {
    const { state } = window.matrixVTTClient;
    return state.updateToken(id, { ...state.tokens.get(id), conditions: ['prone'] });
  }, cast.npcToken);
  await expect.poll(async () => (await tokenOf(player, cast.npcToken))?.conditions).toEqual(['prone']);
  await mr(gm, 'applyDamage', cast.pcToken, 8);
  await expect.poll(() => hpOf(player, cast.pcToken)).toBe(12);
  await gm.evaluate(() => window.matrixVTTClient.ui.healAll());
  await gm.getByRole('dialog', { name: 'Heal all' }).getByRole('button', { name: 'Heal all' }).click();
  await expect.poll(() => hpOf(player, cast.npcToken)).toBe(20);
  await expect.poll(() => hpOf(player, cast.pcToken)).toBe(20);
  expect((await tokenOf(player, cast.npcToken)).conditions).toEqual(['prone']);

  // The player rests their own character, and the GM sees it whole.
  await mr(gm, 'applyDamage', cast.pcToken, 6);
  await expect.poll(() => player.evaluate(
    (id) => window.matrixVTTClient.state.characters.get(id)?.hp_current, cast.character,
  )).toBe(14);
  await player.evaluate((id) => window.matrixVTTClient.ui.selectCharacterById(id), cast.character);
  await player.evaluate(() => window.matrixVTTClient.ui.applyRest());
  await expect.poll(() => gm.evaluate(
    (id) => window.matrixVTTClient.state.characters.get(id)?.hp_current, cast.character,
  )).toBe(20);
  await expect.poll(() => hpOf(gm, cast.pcToken)).toBe(20);

  // In PbtA harm is a pool on the sheet; damage writes it to the token, where the bar reads it.
  await useRuleset(gm, 'pbta');
  await gm.evaluate((id) => {
    const { state } = window.matrixVTTClient;
    return state.updateNPC(id, { ...state.npcs.get(id), harm_current: 6, harm_max: 6 });
  }, cast.npc);
  await expect.poll(() => player.evaluate(() => window.matrixVTTClient.state.settings.system)).toBe('pbta');
  await mr(gm, 'applyDamage', cast.npcToken, 2);
  await expect.poll(async () => {
    const token = await tokenOf(player, cast.npcToken);
    return [token?.harm_current, token?.harm_max];
  }).toEqual([4, 6]);
  expect(await hpOf(player, cast.npcToken)).toBe(20);
});
