// Buttons repeated on every row carry the row's name, so a screen reader's button list tells them apart.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, h } from 'preact';
import { act } from 'preact/test-utils';
import { EntityList } from '../ui/EntityList.jsx';
import { renderActiveList, renderRecentList, renderInviteList } from '../standalone/DiscoveryCards.jsx';
import { PresenceBadge } from '../ui/PresenceBadge.jsx';
import { ENTITY_TYPES } from '../utils/constants.js';

const labels = (root) => [...root.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));

let host;
beforeEach(() => {
  document.body.innerHTML = '<div id="host"></div>';
  host = document.getElementById('host');
});

describe('row button names', () => {
  it('character cards name the character on edit and delete', () => {
    const ui = /** @type {any} */ ({
      state: {
        isGM: () => true,
        characters: new Map([['c1', { name: 'Kael', hp_max: 10, hp_current: 5 }]]),
        npcs: new Map(),
        canEditEntity: () => true,
      },
      widgetManager: { userId: '@me:s' },
    });
    render(h(EntityList, { ui, type: ENTITY_TYPES.PC }), host);
    expect(labels(host)).toEqual(expect.arrayContaining(['Edit Kael', 'Delete Kael']));
  });

  it('room cards name the room on remove, leave and decline', () => {
    const handlers = { join: vi.fn(), leave: vi.fn(), resume: vi.fn(), remove: vi.fn(), accept: vi.fn(), decline: vi.fn() };
    renderRecentList(host, [{ userId: '@me:hs', roomId: '!a:hs', roomName: 'Crypt', lastUsed: Date.now(), access: {} }], handlers);
    expect(labels(host)).toContain('Remove Crypt from this browser');
    renderActiveList(host, [{ id: '!b:hs', name: 'Keep', vttState: { name: 'Keep campaign' }, access: {} }], handlers);
    expect(labels(host)).toContain('Leave Keep campaign');
    renderInviteList(host, [{ roomId: '!c:hs', name: 'Tower', inviter: 'Ann' }], handlers);
    expect(labels(host)).toContain('Decline invite to Tower');
  });

  it('member rows name the person on kick and ban', () => {
    const ui = /** @type {any} */ ({
      state: { roomMembers: [{ userId: '@a:s', displayname: 'Ann' }, { userId: '@gm:s', displayname: 'GM' }], settings: { gm_user_ids: ['@gm:s'] } },
      widgetManager: { userId: '@gm:s' },
    });
    render(h(PresenceBadge, { ui, isGM: true }), host);
    expect(labels(host)).toEqual(expect.arrayContaining(['Kick Ann', 'Ban Ann']));
  });
});

describe('presence popover', () => {
  function open() {
    const ui = /** @type {any} */ ({
      state: { roomMembers: [{ userId: '@a:s', displayname: 'Ann' }], settings: { gm_user_ids: [] } },
      widgetManager: { userId: '@me:s' },
    });
    act(() => { render(h(PresenceBadge, { ui, isGM: false }), host); });
    const trigger = host.querySelector('.presence-badge__trigger');
    act(() => { trigger.click(); });
    return trigger;
  }

  const popoverOpen = () => host.querySelector('.presence-popover').classList.contains('open');

  it('lists members as list items', () => {
    open();
    const list = host.querySelector('.presence-popover');
    expect(list.getAttribute('role')).toBe('list');
    expect(list.querySelectorAll(':scope > [role="listitem"]')).toHaveLength(1);
  });

  it('closes on Escape and returns focus to the trigger', () => {
    const trigger = open();
    expect(popoverOpen()).toBe(true);
    act(() => {
      host.querySelector('.presence-popover').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(popoverOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('stays open for clicks inside and closes on a click outside', () => {
    open();
    act(() => { host.querySelector('.presence-member').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    expect(popoverOpen()).toBe(true);
    act(() => { document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    expect(popoverOpen()).toBe(false);
  });
});
