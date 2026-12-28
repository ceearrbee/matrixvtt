/** A feature that people can reach from a menu or toolbar needs a guide topic. A new one fails here until it has one. */
import { describe, it, expect, vi } from 'vitest';

vi.mock('../ui/pwa/install.js', () => ({ installAvailable: () => true, promptInstall: () => {} }));
vi.mock('../ui/library/open-library.js', () => ({ libraryAvailable: () => true, openLibraryBrowser: () => {} }));

const { buildGlobalMenuItems } = await import('../ui/global-menu-items.js');
const { buildPaletteCommands } = await import('../ui/palette-commands.js');
const { createGroups } = await import('../ui/NewEntityMenu.jsx');
const { TOOLS, GM_TOOLS } = await import('../ui/DrawToolbar.jsx');
const { buildMoreItems } = await import('../ui/toolbar/more-menu-items.js');
const { ROLL_VISIBILITY_MODES } = await import('../ui/roll-visibility.js');
const { CHAPTERS } = await import('../ui/table/guide/guide-topics.js');
const { TOOL_GROUPS } = await import('../utils/constants.js');

/** Reached without help, or the help itself. */
const NEEDS_NONE = null;

const TOPIC_FOR = {
  menu: {
    settings: 'look', invite: 'invite', maps: 'new-map', 'gm-tools': 'roll-tables', library: 'library', leave: 'leave',
    notifications: 'notices', feedback: 'notices', docs: 'notices', palette: 'search', pause: 'pause', recap: 'last-time', 'write-recap': 'last-time',
    guide: NEEDS_NONE, 'take-tour': NEEDS_NONE, install: NEEDS_NONE,
  },
  command: {
    'token-facing': 'token-tools', 'token-duplicate': 'token-tools', 'token-hp-visibility': 'token-tools', 'token-initiative': 'change-order',
    'group-damage': 'several-tokens', 'group-heal': 'several-tokens', 'group-condition': 'several-tokens',
    'roll-initiative': 'start-fight', 'end-combat': 'end-fight', 'fog-toggle': 'fog', 'reveal-all': 'fog', 'hide-all': 'fog',
    'add-token': 'add-token', maps: 'new-map', 'bring-tokens': 'add-token', 'heal-all': 'after-fight', 'clear-conditions': 'after-fight',
    invite: 'invite', 'roll-dice': 'typed-rolls', 'new-character': 'create', settings: 'look', shortcuts: 'shortcuts',
    'gm-quickstart': 'notices', guide: NEEDS_NONE, 'take-tour': NEEDS_NONE,
  },
  tool: {
    pointer: 'token-bar', pencil: 'draw', line: 'draw', rect: 'draw', circle: 'draw', 'template-circle': 'templates', measure: 'measure',
    wall: 'walls', light: 'lights', pin: 'pins', connect: 'paths',
  },
  more: { undo: 'undo', redo: 'undo', 'zoom-in': 'zoom', 'zoom-out': 'zoom', 'zoom-fit': 'zoom', 'clear-drawings': 'draw' },
  create: {
    character: 'create', npc: 'npcs', token: 'add-token', item: 'gm-items', spell: 'gm-spells', table: 'roll-tables',
    map: 'new-map', scene: 'scenes', handout: 'show-handout', page: 'pages',
  },
  audience: { public: 'roll-audience', hidden: 'roll-audience', 'gm-room': 'roll-audience', self: 'roll-audience' },
};

const ui = /** @type {any} */ ({
  widgetManager: { userId: '@gm:m', isAppClient: true },
  state: { settings: { recap: { text: 'x', at: 1 }, systemConfig: { spell_schools: ['Evocation'] } }, initiative: { order: [] } },
});
const commands = (combatActive) => buildPaletteCommands(ui, {
  isGM: true, combatActive, selectedToken: { id: 't', name: 'Wolf', type: 'npc' }, selectionSize: 2,
}).map((c) => c.id);

const FOUND = {
  menu: buildGlobalMenuItems(ui, { isGM: true, canLeave: true }).map((i) => i.key),
  command: [...new Set([...commands(true), ...commands(false)])],
  tool: [...TOOLS, ...GM_TOOLS].filter(Boolean).map(([id]) => id),
  more: buildMoreItems(ui, TOOL_GROUPS.DRAWING).map((i) => i.key),
  create: createGroups(ui).flatMap((g) => g.items).map((i) => i.key),
  audience: ROLL_VISIBILITY_MODES.map((m) => m.id),
};

describe('guide coverage', () => {
  it.each(Object.keys(FOUND))('every %s entry has a topic, and no entry is left over', (kind) => {
    expect(Object.keys(TOPIC_FOR[kind]).sort()).toEqual([...FOUND[kind]].sort());
  });

  it('names topics that exist', () => {
    const ids = new Set(CHAPTERS.flatMap((c) => c.topics).map((t) => t.id));
    const named = Object.values(TOPIC_FOR).flatMap((m) => Object.values(m)).filter(Boolean);
    expect(named.filter((id) => !ids.has(id))).toEqual([]);
  });
});
