/** People, opened from the shelf: the party and the NPCs as one list, and what a row offers to whom. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent, within } from '@testing-library/preact';
import { OpenedThing } from '../ui/table/OpenThing.jsx';
import { THING } from '../ui/table/things.js';
import { pendingKnocksSignal } from '../state/signals.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const ME = '@me:m';
const MARA = { id: 'c-mara', type: 'pc', name: 'Mara', class_level: 'Rogue 5', hp_current: 9, hp_max: 12, ac: 15, player_user_id: ME };
const BRAN = { id: 'c-bran', type: 'pc', name: 'Bran', hp_current: 7, hp_max: 7, ac: 11 };
const ORC = { id: 'n-orc', type: 'npc', name: 'Orc', cr: 2, size_category: 'Medium', hp_current: 8, hp_max: 11, ac: 13 };
const WOLF = { id: 'n-wolf', type: 'npc', name: 'Wolf', hp_current: 5, hp_max: 5, ac: 12, controlled_by: ME };

function mount({ isGM = true, characters = [MARA, BRAN], npcs = [WOLF, ORC], system = 'dnd5e' } = {}) {
  const byId = (list) => new Map(list.map((e) => [e.id, e]));
  const ui = /** @type {any} */ ({
    state: {
      isGM: () => isGM, characters: byId(characters), npcs: byId(npcs), tokens: new Map(), items: new Map(), spells: new Map(),
      settings: { system, systemConfig: ruleset(system) }, widgetManager: { userId: ME }, getCurrentCharacter: () => null,
      canEditEntity: (e) => isGM || e.player_user_id === ME,
    },
    widgetManager: { userId: ME, inviteUser: vi.fn(async () => {}), kickUser: vi.fn(async () => {}) }, _toast: vi.fn(),
    selectCharacterById: vi.fn(), selectNPCById: vi.fn(), showCharacterWizard: vi.fn(), showAddNPCForm: vi.fn(),
    showEditCharacterForm: vi.fn(), showEntityForm: vi.fn(), deleteCharacter: vi.fn(), deleteNPC: vi.fn(), claimCharacter: vi.fn(),
  });
  const view = render(h(OpenedThing, { ui, thing: THING.PEOPLE, onClose: vi.fn() }));
  const names = () => [...view.container.querySelectorAll('.person__name')].map((n) => n.textContent);
  const row = (name) => within(view.getByRole('button', { name }).closest('li'));
  const press = (name) => fireEvent.click(view.getByRole('button', { name }));
  return { ui, names, row, press, ...view };
}

afterEach(() => { cleanup(); pendingKnocksSignal.value = []; });

describe('who is on the list', () => {
  it('is the party and then every NPC for the GM, each by name', () => {
    const { names, getAllByRole } = mount();
    expect(getAllByRole('heading', { level: 3 }).map((t) => t.textContent)).toEqual(['Party', 'NPCs']);
    expect(names()).toEqual(['Bran', 'Mara', 'Orc', 'Wolf']);
  });

  it('is the party and their own companions for a player', () => {
    const { names, getAllByRole, queryByRole } = mount({ isGM: false });
    expect(getAllByRole('heading', { level: 3 }).map((t) => t.textContent)).toEqual(['Party', 'Companions']);
    expect(names()).toEqual(['Bran', 'Mara', 'Wolf']);
    expect(queryByRole('button', { name: 'Add NPC' })).toBeNull();
  });

  it('leaves the companions out for a player who has none', () => {
    const { getAllByRole } = mount({ isGM: false, npcs: [ORC] });
    expect(getAllByRole('heading', { level: 3 }).map((t) => t.textContent)).toEqual(['Party']);
  });

  it('says how the party starts while it is empty', () => {
    expect(mount({ characters: [] }).getByText('Characters appear here once you or your players make one.')).toBeTruthy();
    cleanup();
    expect(mount({ characters: [], isGM: false }).getByText('Make a character, or wait for the GM to give you one.')).toBeTruthy();
  });
});

describe('a row', () => {
  it('tells the kind, the harm and the defence', () => {
    const { row } = mount();
    expect(row('Mara').getByText('HP 9/12')).toBeTruthy();
    expect(row('Mara').getByText('Rogue 5 · AC 15')).toBeTruthy();
    expect(row('Orc').getByText('CR 2 · Medium · AC 13')).toBeTruthy();
  });

  it('takes the names from the ruleset, which may have no hit points and no defence', () => {
    const fate = { id: 'c-fate', type: 'pc', name: 'Zird' };
    const { row, container } = mount({ system: 'fate', characters: [fate], npcs: [] });
    expect(row('Zird')).toBeTruthy();
    expect(container.textContent).not.toMatch(/\bHP\b|\bAC\b/);
  });

  it('opens the sheet', () => {
    const { ui, press } = mount();
    press('Mara');
    expect(ui.selectCharacterById).toHaveBeenCalledWith('c-mara');
    press('Orc');
    expect(ui.selectNPCById).toHaveBeenCalledWith('n-orc');
  });

  it('is changed and deleted by whoever may edit it', () => {
    const { ui, press } = mount();
    press('Edit Mara'); press('Edit Orc'); press('Delete Bran'); press('Delete Orc');
    expect(ui.showEditCharacterForm).toHaveBeenCalledWith('c-mara');
    expect(ui.showEntityForm).toHaveBeenCalledWith('npc', 'n-orc');
    expect(ui.deleteCharacter).toHaveBeenCalledWith('c-bran');
    expect(ui.deleteNPC).toHaveBeenCalledWith('n-orc');
    cleanup();
    const player = mount({ isGM: false });
    expect(player.queryByRole('button', { name: 'Edit Mara' })).not.toBeNull();
    expect(player.queryByRole('button', { name: 'Edit Bran' })).toBeNull();
    expect(player.queryByRole('button', { name: 'Delete Wolf' })).toBeNull();
  });

  it('offers a free character to a player, and not to the GM', () => {
    const { ui, press, queryByRole } = mount({ isGM: false });
    press('Claim Bran');
    expect(ui.claimCharacter).toHaveBeenCalledWith('c-bran');
    expect(queryByRole('button', { name: 'Claim Mara' })).toBeNull();
    cleanup();
    expect(mount().queryByRole('button', { name: 'Claim Bran' })).toBeNull();
  });
});

describe('new people', () => {
  it('are made from the heads of the list', () => {
    const { ui, press } = mount();
    press('Create character'); press('Add NPC');
    expect(ui.showCharacterWizard).toHaveBeenCalled();
    expect(ui.showAddNPCForm).toHaveBeenCalled();
  });

  it('who ask to join stand first, for the GM', () => {
    pendingKnocksSignal.value = [{ userId: '@new:m', displayname: 'Newcomer' }];
    const { ui, getByRole } = mount();
    const asks = within(getByRole('region', { name: 'Join requests' }));
    expect(asks.getByText('Newcomer')).toBeTruthy();
    fireEvent.click(asks.getByRole('button', { name: 'Approve' }));
    expect(ui.widgetManager.inviteUser).toHaveBeenCalledWith('@new:m');
  });
});
