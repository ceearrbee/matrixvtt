/** Guide text for the GM: maps and notes, building a map, creatures and content, fights and people. */
import { hasRulebook, hasSpells } from '../guide-needs.js';
import { AT } from '../guide-targets.js';

const NO_MAP = 'This appears once a map is down.';
const NO_FIGHT = 'This appears once a fight starts.';

/** @type {import('../guide-topics.js').Chapter[]} */
export const GM_CHAPTERS = [
  {
    id: 'screen', title: 'Your things', for: 'gm', topics: [
      {
        id: 'creature', title: 'Run a creature', words: 'npc monster attack actions',
        text: ['Select its token, or pick it under People.', 'Press Sheet for its numbers and actions.', 'Press an action to use it.'],
        show: AT.SHEET,
      },
      {
        id: 'put-down', title: 'Show a map', words: 'look put down put away switch',
        text: ['Open Maps & handouts. Look opens a map for you alone.', 'Put down gives it to everyone.', 'Put away brings the open book back.'],
        show: AT.SHOW,
      },
      {
        id: 'show-handout', title: 'Show a handout', words: 'letter picture take back',
        text: ['Open Maps & handouts and add a handout. Press Show when players may read it.', 'Take back hides it again.'],
        show: AT.SHOW,
      },
      {
        id: 'give-handout', title: 'Give a handout to one player', words: 'letter secret private',
        text: ['In Maps & handouts, press Give and pick a player, or drag the handout onto their name card.', 'The other players do not see it here.', 'Anyone in this room can still read it in another Matrix app.'],
        show: AT.SHOW,
      },
      {
        id: 'drag-past', title: 'Drag it onto the map', words: 'drag reveal',
        text: ['Open Maps & handouts and drag a map or handout onto the map, where the outline shows.', 'Let go, and everyone gets it. Let go anywhere else, and nothing happens.', 'It does the same as Put down and Show.'],
        show: AT.SHOW,
      },
      {
        id: 'gm-notes', title: 'Your notes', words: 'prep private',
        text: ['Open Notes. Write a note adds a page that players do not see here.', 'Anyone in this room can read it in another chat app, so keep real secrets elsewhere.'],
        show: AT.NOTES,
      },
      {
        id: 'view-as-player', title: 'See what players see', words: 'view preview',
        text: ['Open Map tools and press Player view.', 'The map then looks as it does for your players, fog included.', 'Press it again to go back.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
    ],
  },
  {
    id: 'build', title: 'Building a map', for: 'gm', topics: [
      {
        id: 'new-map', title: 'Make a map', words: 'background texture dungeon cavern upload image source',
        text: ['In Maps & handouts, press Add or edit maps, then New map.', 'Source offers built-in textures, a generated dungeon or cavern, your own image, or only a grid.'],
        show: AT.SHOW,
      },
      {
        id: 'import-map', title: 'Import a map file', words: 'dungeondraft dd2vtt uvtt universal',
        text: ['In Maps & handouts, press Add or edit maps, then Import UVTT.', 'It reads Dungeondraft and Universal VTT files, walls and lights included.'],
        show: AT.SHOW,
      },
      {
        id: 'grid', title: 'Fit the grid', words: 'size cell offset hex square calibrate layers lighting',
        text: ['Open the map under Add or edit maps.', 'Set its width and height until the grid fits the picture. Advanced has the cell size.', 'The same form has extra layers and the lighting.'],
        show: AT.SHOW,
      },
      {
        id: 'add-token', title: 'Put tokens on the map', words: 'place party bring move',
        text: ['Press Token in the map tools, then press the map.', 'Pick a character or NPC from the list, or type a name for a new token.', 'To bring tokens from another map, right-click or press and hold a square, then choose Place Tokens Here.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'token-tools', title: 'Hide, copy or remove a token', words: 'duplicate visible facing hp public',
        text: ['Select it and press Hide to keep it from players, or Remove to take it off the map.', 'Remove asks first.', 'Right-click, or press and hold, for Duplicate and Set Facing.', 'For an NPC it also has Show HP to players.'],
        show: AT.MAP,
      },
      {
        id: 'several-tokens', title: 'Change several tokens at once', words: 'group select box damage heal condition',
        text: ['With Select, drag a box over them, or hold Shift and press each one.', 'Damage, Heal and Condition then change all of them.', 'On a phone there is no box.'],
        show: AT.MAP,
      },
      {
        id: 'fog', title: 'Fog', words: 'hide reveal brush box explore',
        text: ['Press Fog in the map tools.', 'Reveal parts with a box or a brush.', 'Players see only what you reveal and what their own tokens see.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'walls', title: 'Walls', words: 'sight block',
        text: ['Press Walls in the map tools, then drag, or tap both ends.', 'Walls block sight and tokens.', 'Press a wall with the tool in hand to open it for sight, but not for tokens.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'doors', title: 'Doors', words: 'wall open close secret hide portal',
        text: ['With Walls in hand, pick Door at the top of the map, then drag along a wall.', 'Press a door to open or close it. A press by a player asks you.', 'Right-click it, or press and hold, to hide it from players or remove it.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'lights', title: 'Lights and sight', words: 'torch lamp dark vision share',
        text: ['Press Lights in the map tools, then press the map.', 'Players see what it lights.', 'In Settings, Players share sight lets them see through each other\'s tokens.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'pins', title: 'Pins and travel', words: 'note marker door stairs party move',
        text: ['Press Pins in the map tools, then press the map.', 'A pin can hold a note or lead to a pin on another map.', 'Press such a pin to move the party through. A press by a player asks you.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'bring-everyone', title: 'Bring everyone to a spot', words: 'focus view camera follow look here',
        text: ['Right-click the map, or press and hold. Pick Bring Everyone Here.', 'The map of every player moves to that spot, and a ring marks it.'],
        show: AT.MAP, waits: NO_MAP,
      },
      {
        id: 'connected-maps', title: 'Connect two maps', words: 'neighbour beside link next side',
        text: ['Right-click the map, or press and hold. Pick Connect a map.', 'Press the other map to look at it, put it down or move the party there.', 'Edit its pin to let players see it too, or to draw a trail between the two.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'paths', title: 'Paths between pins', words: 'connect route road pointcrawl travel line',
        text: ['Press Paths in the map tools. Click one pin, then another.', 'Fill in a label and a cost, such as 2 days.', 'Players see a path only when you show it and both pins.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
    ],
  },
  {
    id: 'content', title: 'NPCs and content', for: 'gm', topics: [
      {
        id: 'create', title: 'Create something new', words: 'character npc item spell map handout page scene table token',
        text: ['Press the campaign name, then Create new.', 'Everything you can make is in one list.'],
        show: AT.PLATE,
      },
      {
        id: 'npcs', title: 'Your NPCs', words: 'list find monster companion control',
        text: ['Open People for the whole list.', 'Press a name for its sheet, where you can choose a player who runs it.', 'The edit form can also hide it from players.'],
        show: AT.PEOPLE,
      },
      {
        id: 'rulebook', title: 'Add from the rulebook', words: 'srd compendium search monster', needs: hasRulebook,
        text: ['Open People, or the items or spells on a sheet.', 'Press SRD.', 'Search by name, then add what you need.'],
        show: AT.PEOPLE,
      },
      {
        id: 'gm-items', title: 'Hand out items', words: 'treasure loot give',
        text: ['Open a full sheet, then Items, then All items.', 'You can see who holds each thing, edit it, or add one.'],
        show: AT.SHEET,
      },
      {
        id: 'gm-spells', title: 'Add a spell', words: 'spellbook magic', needs: hasSpells,
        text: ['Open the sheet of the character who gets it.', 'Press Create new, then Spell. The character can then prepare and cast it.'],
        show: AT.PLATE,
      },
      {
        id: 'roll-tables', title: 'Roll tables', words: 'random loot encounter',
        text: ['Open GM tools in the menu, then Tables.', 'Each entry has a weight, and a higher weight comes up more often.', 'A result can go to a character or onto the map.'],
        show: AT.PLATE,
      },
      {
        id: 'clocks', title: 'Clocks', words: 'countdown threat timer danger segments',
        text: ['Open GM tools in the menu, then Clocks.', 'Add a clock, then press plus or minus to fill or empty a segment.', 'Tick Show to players, and they see it by the campaign name.'],
        show: AT.PLATE,
      },
      {
        id: 'guides', title: 'Adventures', words: 'guide scripted scene walkthrough beats checks unlock tutorial',
        text: ['Open GM tools in the menu, then Adventures, and press Start.', 'Players see a card with the first beat, its checks and a Continue button.', 'An adventure can hide dice, sheets and other parts until a beat unlocks them. Stop brings everything back.'],
        show: AT.PLATE,
      },
      {
        id: 'guide-write', title: 'Write or share an adventure', words: 'guide edit new beats text library pack import clocks maps add',
        text: [
          'In Adventures, press New adventure, or Edit on one, to set its beats and what each beat unlocks.',
          'The first button on the form opens it all as text, where checks and choices are written.',
          'The library button keeps an adventure or clock for other campaigns.',
          'Import pack, under Backup in Settings, adds adventures, clocks and maps and keeps what is here.',
        ],
        show: AT.PLATE,
      },
      {
        id: 'weather', title: 'Time of day and weather', words: 'environment night rain snow fog storm',
        text: [
          'Open GM tools in the menu, then Environment.', 'Pick a time and the weather.',
          'Rain, snow and fog move over the map. A map with its own Lighting shows neither.',
        ],
        show: AT.PLATE,
      },
      {
        id: 'library', title: 'Use things again', words: 'library save template another campaign',
        text: ['Press the library button on a character, NPC, item or map to keep it.', 'Content library in the menu puts it into any campaign.'],
        show: AT.PLATE,
      },
    ],
  },
  {
    id: 'run-fight', title: 'Running a fight', for: 'gm', topics: [
      {
        id: 'start-fight', title: 'Start a fight', words: 'combat initiative roll',
        text: ['Put the tokens on the map and press Start combat.', 'Choose who rolls for the order.', 'Settings can make this one roll per side, or no roll.'],
        show: AT.START_FIGHT, waits: 'Start combat appears once a map is down and nobody is fighting.',
      },
      {
        id: 'run-turns', title: 'Pass the turn', words: 'next previous marker brass end',
        text: ['Press Next turn to end any turn.', 'Previous turn steps back. It is in the menu beside Next turn.'],
        show: AT.MARKER, waits: NO_FIGHT,
      },
      {
        id: 'change-order', title: 'Change the order', words: 'drag reorder add remove initiative',
        text: ['Drag a card to another place, or use the arrow keys on it.', 'Right-click a token, or press and hold, to add it to the fight or take it out.'],
        show: AT.ORDER, waits: NO_FIGHT,
      },
      {
        id: 'end-fight', title: 'End a fight', words: 'stop combat',
        text: ['Open the menu beside Next turn and press End combat.', 'It ends the fight for everyone.'],
        show: AT.MARKER, waits: NO_FIGHT,
      },
      {
        id: 'after-fight', title: 'After a fight', words: 'heal all clear conditions damage log',
        text: ['Press Ctrl+K and type heal to heal every token.', 'Type clear to take all conditions away.', 'GM tools has a log of the damage.'],
        show: AT.PLATE,
      },
    ],
  },
  {
    id: 'people', title: 'People', for: 'gm', topics: [
      {
        id: 'invite', title: 'Invite players', words: 'link join guest matrix',
        text: ['Press Invite players in the menu and copy the link.', 'The same window says who can join with it.', 'It can also let guests in with only a name.'],
        show: AT.PLATE,
      },
      {
        id: 'requests', title: 'Let someone in', words: 'knock approve deny request',
        text: ['A request to join appears above the turn cards, and in People.', 'Press Approve to let the person in.'],
        show: AT.PEOPLE,
      },
      {
        id: 'remove-person', title: 'Remove someone', words: 'kick ban',
        text: ['Open the menu and press the number of people online.', 'Beside each name are buttons to remove or ban.'],
        show: AT.PLATE,
      },
      {
        id: 'second-gm', title: 'A second GM', words: 'co-gm moderator promote',
        text: ['Open the menu and press the number of people online.', 'Press Make GM beside the name.', 'Only the person who made the room has this button.', 'Another Matrix app can take the role away again.'],
        show: AT.PLATE,
      },
      {
        id: 'assign', title: 'Give a character to a player', words: 'owner assign release',
        text: ['Open the full sheet of the character.', 'Choose a person under Assign to player.'],
        show: AT.SHEET,
      },
    ],
  },
];

/** @type {import('../guide-topics.js').Chapter[]} */
export const SETTINGS_CHAPTERS = [
  {
    id: 'settings', title: 'Settings', topics: [
      {
        id: 'look', title: 'Look and theme', words: 'classic dark light contrast motion labels',
        text: ['Open Settings, then Appearance.', 'Look switches between Table and Classic for you alone.', 'Nondescript uses Classic.'],
        show: AT.PLATE,
      },
      {
        id: 'alerts', title: 'Turn alerts and announcements', words: 'sound chime notify',
        text: ['Open Settings, then Player.', 'Choose how you hear about your turn and which of your actions post a line to the story.'],
        show: AT.PLATE,
      },
      {
        id: 'campaign', title: 'Campaign settings', words: 'name grid draw fog initiative', for: 'gm',
        text: ['Open Settings, then GM · Campaign.', 'It has the name, the grid for new maps, and whether players can draw.', 'It also has how fights start.'],
        show: AT.PLATE,
      },
      {
        id: 'backup', title: 'Back up the campaign', words: 'export restore save file', for: 'gm',
        text: ['Open Settings, then GM · Campaign, then Backup.', 'It saves the whole campaign to a file.', 'Restoring one replaces everything in this campaign.'],
        show: AT.PLATE,
      },
      {
        id: 'system', title: 'Change the game system', words: 'ruleset import custom', for: 'gm',
        text: ['Open Settings, then Ruleset. Pick a system and press Save settings.', 'Import ruleset is under Advanced.', 'Back up first, because sheets change with it.'],
        show: AT.PLATE,
      },
      {
        id: 'repair', title: 'When something looks wrong', words: 'reload autosave sync server delete',
        text: ['Open Settings, then About, then the Advanced part.', 'Reload from server fetches everything again.', 'The GM can also delete the campaign there.'],
        show: AT.PLATE,
      },
    ],
  },
];
