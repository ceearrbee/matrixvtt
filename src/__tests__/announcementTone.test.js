import { describe, it, expect, vi } from 'vitest';
import {
  postDiceRollToChat,
  announceDamage,
  announceHeal,
  announceMapChange,
  announceInitiativeOrder,
  announceTurn,
} from '../chat/announcements.js';
import { resolveAttack } from '../ui/attack-modal.js';

const EMOJI = /\p{Extended_Pictographic}/u;

function makeChat() {
  return {
    state: { settings: {} },
    announcements: { damage: true, combat: true, mapChanges: true },
    clientManager: { userId: '@gm:hs' },
    _send: vi.fn().mockResolvedValue({}),
  };
}

function expectCalm(body) {
  expect(body).not.toMatch(EMOJI);
  expect(body).not.toContain('!');
}

describe('room announcements read calmly', () => {
  it('dice, damage, heal, map, initiative and turn posts carry no emoji or exclamation marks', async () => {
    const chat = makeChat();
    await postDiceRollToChat(chat, { expression: '1d20', results: [12], modifiers: 0, total: 12, label: null });
    await announceDamage(chat, 'Aria', 7, 3, 10);
    await announceHeal(chat, 'Aria', 4, 7, 10);
    await announceMapChange(chat, 'Crypt');
    await announceInitiativeOrder(chat, [{ name: 'Aria', initiative: 15 }]);
    await announceTurn(chat, 2, 'Aria');
    expect(chat._send).toHaveBeenCalledTimes(6);
    for (const [body] of chat._send.mock.calls) expectCalm(body);
  });

  it('states the turn plainly', async () => {
    const chat = makeChat();
    await announceTurn(chat, 2, 'Aria');
    expect(chat._send).toHaveBeenCalledWith(
      "**Round 2.** Aria's turn.",
      { vtt_action: expect.objectContaining({ type: 'turn', round: 2 }) },
    );
  });

  it('an attack post carries no emoji or exclamation marks', async () => {
    const tokens = new Map([['a', { name: 'Aria' }], ['t', { name: 'Kael', ac: 10 }]]);
    const ui = {
      state: { tokens, settings: { systemConfig: {} } },
      diceRoller: { roll: vi.fn().mockReturnValueOnce({ rolls: [20], result: 25 }).mockReturnValueOnce({ result: 9 }) },
      chat: { _send: vi.fn().mockResolvedValue({}) },
      _toast: vi.fn(),
      _log: vi.fn(),
    };
    await resolveAttack(ui, 'a', 't', { name: 'Sword', damage: '1d6' }, null);
    expectCalm(ui.chat._send.mock.calls[0][0]);
  });
});
