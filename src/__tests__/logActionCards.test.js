/**
 * mergeActionCards folds the entries of one action (an attack and the damage
 * it caused) into one card model. describeCard turns a card into the sentence
 * the log shows.
 */
import { describe, it, expect } from 'vitest';
import { mergeActionCards, describeCard, cardNames } from '../ui/log-action-cards.js';

const entry = (id, action) => ({
  kind: 'chat', eventId: `$${id}`, sender: '@gm:hs', text: id, html: id, ts: '10:00', action,
});
const item = (id, action) => ({ kind: 'action', entry: entry(id, action) });
const act = (type, action_id, extra = {}) => ({ v: 1, type, action_id, ...extra });
const chatGroup = (id) => ({ kind: 'group', sender: '@a:hs', head: entry(id), entries: [entry(id)] });

const attack = (extra = {}) => act('attack', 'a1', {
  actor_token_id: 'ireena', target_token_id: 'zombie',
  roll: { total: 17 }, outcome: 'hit', delta: -8, ...extra,
});
const damage = (extra = {}) => act('damage', 'a1', {
  actor_token_id: 'ireena', target_token_id: 'zombie',
  delta: -8, hp: { after: 14, max: 22 }, ...extra,
});

const names = { actorName: 'Ireena', targetName: 'Zombie', hpLabel: 'HP' };

describe('mergeActionCards', () => {
  it('folds an attack and its damage into one card', () => {
    const out = mergeActionCards([item('dmg', damage()), item('atk', attack())]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      kind: 'card', actionId: 'a1', type: 'attack',
      actorId: 'ireena', targetId: 'zombie',
      roll: 17, outcome: 'hit', delta: -8,
      hpBefore: 22, hpAfter: 14, hpMax: 22,
    });
    expect(out[0].entries.map((e) => e.text)).toEqual(['atk', 'dmg']);
  });

  it('puts the card where the attack was, not where the damage landed', () => {
    const out = mergeActionCards([
      chatGroup('chat-new'),
      item('dmg', damage()),
      item('mid', act('roll', 'r1')),
      item('atk', attack()),
      chatGroup('chat-old'),
    ]);
    expect(out.map((i) => i.kind)).toEqual(['group', 'action', 'card', 'group']);
    expect(out[2].actionId).toBe('a1');
  });

  it('keeps the damage the table applied when it differs from the roll', () => {
    const out = mergeActionCards([item('dmg', damage({ delta: -4, hp: { after: 18, max: 22 } })), item('atk', attack())]);
    expect(out[0]).toMatchObject({ delta: -4, hpBefore: 22, hpAfter: 18 });
  });

  it('a miss card has no damage and no hit points', () => {
    const out = mergeActionCards([item('atk', act('attack', 'm1', {
      actor_token_id: 'ireena', target_token_id: 'zombie', roll: { total: 8 }, outcome: 'miss',
    }))]);
    expect(out[0]).toMatchObject({ type: 'attack', outcome: 'miss', roll: 8 });
    expect(out[0].delta).toBeUndefined();
    expect(out[0].hpAfter).toBeUndefined();
  });

  it('a heal card carries the amount and the hit points either side', () => {
    const out = mergeActionCards([item('heal', act('heal', 'h1', {
      target_token_id: 'zombie', delta: 5, hp: { after: 19, max: 22 },
    }))]);
    expect(out[0]).toMatchObject({ kind: 'card', type: 'heal', targetId: 'zombie', delta: 5, hpBefore: 14, hpAfter: 19 });
  });

  it('a damage with no attack behind it is a card on its own', () => {
    const out = mergeActionCards([item('dmg', damage())]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: 'card', type: 'damage', targetId: 'zombie', delta: -8 });
  });

  it('leaves hit points out when the payload has none', () => {
    const out = mergeActionCards([item('dmg', damage({ hp: undefined }))]);
    expect(out[0].hpAfter).toBeUndefined();
    expect(out[0].hpBefore).toBeUndefined();
  });

  it('does not guess the old hit points when damage may have been clamped at 0', () => {
    const out = mergeActionCards([item('dmg', damage({ delta: -20, hp: { after: 0, max: 22 } }))]);
    expect(out[0].hpAfter).toBe(0);
    expect(out[0].hpBefore).toBeUndefined();
  });

  it('does not guess the old hit points when healing may have been clamped at max', () => {
    const out = mergeActionCards([item('heal', act('heal', 'h2', {
      target_token_id: 'zombie', delta: 9, hp: { after: 22, max: 22 },
    }))]);
    expect(out[0].hpAfter).toBe(22);
    expect(out[0].hpBefore).toBeUndefined();
  });

  it('keeps two actions as two cards', () => {
    const out = mergeActionCards([
      item('atk2', act('attack', 'b', { target_token_id: 'zombie', outcome: 'miss' })),
      item('atk1', attack()),
    ]);
    expect(out.map((i) => i.actionId)).toEqual(['b', 'a1']);
  });

  it('passes turns, rolls, chat groups and local rows through untouched', () => {
    const turn = item('turn', act('turn', 't1', { round: 1 }));
    const roll = item('roll', act('roll', 'r1', { roll: { total: 12 } }));
    const group = { kind: 'group', sender: '@a:hs', head: entry('g'), entries: [entry('g')] };
    const synth = { kind: 'synth', entry: { kind: 'combat', text: 'x', eventId: null } };
    const input = [turn, roll, group, synth];
    expect(mergeActionCards(input)).toEqual(input);
  });
});

describe('describeCard', () => {
  const full = () => mergeActionCards([item('dmg', damage()), item('atk', attack())])[0];

  it('reads as one sentence for a GM', () => {
    const { lead, detail } = describeCard(full(), names);
    expect(`${lead}: ${detail}`).toBe('Ireena attacks Zombie: 17, hit, 8 damage, 22 to 14 HP');
  });

  it('ignores a vs value an old event carried', () => {
    const card = mergeActionCards([item('atk', attack({ roll: { total: 17, vs: 13 } }))])[0];
    expect(card).not.toHaveProperty('vs');
    expect(describeCard(card, names).detail).not.toContain('vs');
  });

  it('names the damage track from the ruleset', () => {
    const body = { ...names, hpLabel: 'Body Points' };
    expect(describeCard(full(), body).detail).toBe('17, hit, 8 damage, 22 to 14 Body Points');
    const heal = mergeActionCards([item('heal', act('heal', 'h1', {
      target_token_id: 'zombie', delta: 5, hp: { after: 19, max: 22 },
    }))])[0];
    expect(describeCard(heal, body)).toEqual({ lead: 'Zombie regains 5 Body Points', detail: '14 to 19 Body Points' });
    const clamped = mergeActionCards([item('dmg', damage({ delta: -20, hp: { after: 0, max: 22 } }))])[0];
    expect(describeCard(clamped, body).detail).toBe('0/22 Body Points');
  });

  it('describes a miss', () => {
    const card = mergeActionCards([item('atk', attack({ roll: { total: 8 }, outcome: 'miss', delta: undefined }))])[0];
    expect(describeCard(card, names)).toEqual({ lead: 'Ireena attacks Zombie', detail: '8, miss' });
  });

  it('names a critical hit and a fumble in words', () => {
    const crit = mergeActionCards([item('c', attack({ outcome: 'crit' }))])[0];
    const fumble = mergeActionCards([item('f', attack({ outcome: 'fumble', delta: undefined }))])[0];
    expect(describeCard(crit, names).detail).toContain('critical hit');
    expect(describeCard(fumble, names).detail).toContain('fumble');
  });

  it('shows a hit that has no damage applied yet without hit points', () => {
    const card = mergeActionCards([item('atk', attack())])[0];
    expect(describeCard(card, names).detail).toBe('17, hit, 8 damage');
  });

  it('shows no hit point numbers when the payload omits them', () => {
    const card = mergeActionCards([item('dmg', damage({ hp: undefined })), item('atk', attack())])[0];
    expect(describeCard(card, names).detail).not.toContain('HP');
  });

  it('shows the remaining hit points alone when the old value is unknown', () => {
    const card = mergeActionCards([item('dmg', damage({ delta: -20, hp: { after: 0, max: 22 } }))])[0];
    expect(describeCard(card, names)).toEqual({ lead: 'Zombie takes 20 damage', detail: '0/22 HP' });
  });

  it('describes a heal', () => {
    const card = mergeActionCards([item('heal', act('heal', 'h1', {
      target_token_id: 'zombie', delta: 5, hp: { after: 19, max: 22 },
    }))])[0];
    expect(describeCard(card, names)).toEqual({ lead: 'Zombie regains 5 HP', detail: '14 to 19 HP' });
  });

  it('describes damage on its own', () => {
    const card = mergeActionCards([item('dmg', damage())])[0];
    expect(describeCard(card, names)).toEqual({ lead: 'Zombie takes 8 damage', detail: '22 to 14 HP' });
  });

  it('has an empty detail when there is nothing more to say', () => {
    const card = mergeActionCards([item('dmg', damage({ hp: undefined }))])[0];
    expect(describeCard(card, names)).toEqual({ lead: 'Zombie takes 8 damage', detail: '' });
  });

  it('returns null when the target is unknown so the log falls back to the message', () => {
    expect(describeCard(full(), { ...names, targetName: null })).toBeNull();
  });

  it('returns null for an attack whose attacker is unknown', () => {
    expect(describeCard(full(), { ...names, actorName: null })).toBeNull();
  });

  it('returns null for a damage with no amount', () => {
    const card = mergeActionCards([item('dmg', damage({ delta: undefined }))])[0];
    expect(describeCard(card, names)).toBeNull();
  });
});

describe('cardNames', () => {
  const ui = (systemConfig) => ({
    state: {
      tokens: new Map([['ireena', { name: 'Ireena' }], ['zombie', { name: 'Zombie' }]]),
      settings: { systemConfig },
    },
  });
  const card = { actorId: 'ireena', targetId: 'zombie' };
  const vigor = {
    harm_model: { type: 'pool', track_key: 'vigor' },
    character_sheet: { sections: [{ kind: 'resource_track', id: 'vigor', label: 'Vigor' }] },
  };

  it('reads token names from the room state', () => {
    expect(cardNames(ui({}), card)).toMatchObject({ actorName: 'Ireena', targetName: 'Zombie' });
  });

  it('reads the damage track label from the active ruleset', () => {
    expect(cardNames(ui(vigor), card).hpLabel).toBe('Vigor');
  });

  it('falls back to HP when the ruleset names no damage track', () => {
    expect(cardNames(ui({}), card).hpLabel).toBe('HP');
    expect(cardNames({}, card).hpLabel).toBe('HP');
  });

  it('no longer carries a defense label', () => {
    expect(cardNames(ui({ combat: { defenseKey: 'ac' } }), card)).not.toHaveProperty('defenseLabel');
  });

  it('gives null for a token that is gone', () => {
    expect(cardNames(ui({}), { actorId: 'x', targetId: 'y' })).toMatchObject({ actorName: null, targetName: null });
  });

  it('survives a ui with no state', () => {
    expect(cardNames({}, card)).toMatchObject({ actorName: null, targetName: null });
  });
});
