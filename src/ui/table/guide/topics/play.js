/** Guide text for everyone: where things are, the map and the character. */
import { harmTracks, hasSpells, hasPools, hasRest } from '../guide-needs.js';
import { AT } from '../guide-targets.js';

const NO_MAP = 'The tools appear once a map is down.';
const NO_SHEET = 'This appears once you have a character.';

/** @type {import('../guide-topics.js').Chapter[]} */
export const PLAY_CHAPTERS = [
  {
    id: 'start', title: 'Start here', topics: [
      {
        id: 'layout', title: 'What lies where',
        text: ['Everyone shares the middle: the open book, or a map.', 'Your own place runs along the front edge.', 'The menu, the map tools and the turn cards are on the left.'],
        show: AT.MAP,
      },
      {
        id: 'phone', title: 'On a phone',
        text: ['Three buttons at the foot switch the view.', 'Table has the map and dice, and Book has the story and journal.', 'The third opens your sheet, or the screen if you are the GM.'],
      },
      {
        id: 'who-sees', title: 'Who sees what',
        text: ['Everyone sees the middle and the story.', 'A choice by the dice decides who sees your rolls.', 'Private notes and asides are only hidden here. Anyone in this room can read them in another chat app.'],
      },
      {
        id: 'search', title: 'Find anything', words: 'search palette command',
        text: ['Press Ctrl+K, or Cmd+K on a Mac.', 'It searches the whole campaign and runs any command by name.', 'The menu has it too, as Search or run a command.'],
        show: AT.PLATE,
      },
      {
        id: 'shortcuts', title: 'Keyboard shortcuts', words: 'keys',
        text: ['Press the campaign name, then Keyboard shortcuts.', 'The question mark key opens the same list.', 'Single letter keys can be turned off in Settings.'],
        show: AT.PLATE,
      },
      {
        id: 'notices', title: 'Notifications, feedback and more help', words: 'documentation bell unread',
        text: ['A number by the campaign name counts unread notifications.', 'The menu opens them.', 'Send feedback and Documentation are in the same menu.'],
        show: AT.PLATE,
      },
      {
        id: 'connection', title: 'The green dot', words: 'offline sync reconnect',
        text: ['Green means your changes reach everyone.', 'While you are offline the dot changes colour and reads Reconnecting.', 'Press it for details.'],
        show: AT.PLATE,
      },
      {
        id: 'leave', title: 'Switch or leave a campaign',
        text: ['Switch campaign takes you to your list, and you stay a member.', 'Leave campaign takes you out of the room. It asks first.'],
        show: AT.PLATE,
      },
    ],
  },
  {
    id: 'map', title: 'The map', topics: [
      {
        id: 'move', title: 'Move a token', words: 'drag arrow keys',
        text: ['Drag a token you control, or select it and use the arrow keys.', 'With the keys, Enter keeps the move and Escape takes it back.', 'In a fight, players move only on their own turn.'],
        show: AT.MAP,
      },
      {
        id: 'token-bar', title: 'Act on a token', words: 'select damage heal attack right-click',
        text: ['Press a token to select it.', 'Buttons such as Sheet, Damage and Heal appear for a token you control.', 'Right-click, or press and hold, for a longer menu.'],
        show: AT.MAP,
      },
      {
        id: 'token-form', title: 'Change how a token looks', words: 'picture portrait size colour aura tracker vision darkvision facing',
        text: ['Select your token and press Edit token.', 'You can change its name, size, colour and picture.', 'Advanced has sight, auras and trackers of your own.', 'In a fight, players save it only on their own turn.'],
        show: AT.MAP,
      },
      {
        id: 'zoom', title: 'Zoom and move the view', words: 'pan fit',
        text: ['Scroll or pinch to zoom.', 'Hold Space and drag to move the view, or drag with one finger.', 'More has Zoom in, Zoom out and Fit to screen.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'measure', title: 'Measure a distance', words: 'ruler range',
        text: ['Press Measure, then drag from one spot to another.', 'The others see the line while you drag.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'ping', title: 'Point at a spot', words: 'ping',
        text: ['Press Ping, then press the map.', 'A ring shows everyone the spot.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'draw', title: 'Draw on the map', words: 'pencil line rectangle circle colour erase clear',
        text: ['Press Draw, then pick a pencil, line, rectangle or circle.', 'Everyone sees what you draw.', 'Erase removes your own marks.', 'The GM can clear all drawings, and can turn drawing off for players.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'templates', title: 'Mark the area of an effect', words: 'template cone line square circle spell',
        text: ['Press Draw, then Template.', 'Pick a circle, cone, line or square and place it on the map.', 'It stays until someone removes it.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'undo', title: 'Undo', words: 'redo mistake',
        text: ['More has Undo and Redo, or press Ctrl+Z and Ctrl+Y.', 'They only cover your own changes to the map.'],
        show: AT.TOOLS, waits: NO_MAP,
      },
      {
        id: 'lower', title: 'Make room for the map', words: 'raise focus', for: 'player',
        text: ['Press Lower above your cards to fold your place down.', 'Raise brings it back.', 'On a phone an arrow does the same.'],
        show: AT.CARDS, waits: 'This appears once a map is down and you have cards.',
      },
    ],
  },
  {
    id: 'character', title: 'Your character', topics: [
      {
        id: 'claim', title: 'Get a character', words: 'claim create wizard ready-made', for: 'player',
        text: ['Pick a card under Who are you?', 'You can take one the GM prepared, take a ready-made one, or make your own.', 'Just watch lets you pick later.'],
      },
      {
        id: 'harm', title: 'Change your harm track', words: 'hp hit points stress wounds damage heal', needs: harmTracks,
        text: ['It is at the top of your sheet.', 'Change it there when you are hurt or healed.', 'A token linked to the sheet follows.'],
        show: AT.SHEET, waits: NO_SHEET,
      },
      {
        id: 'conditions', title: 'Conditions', words: 'status prone poisoned',
        text: ['Press + Condition on the sheet to add one.', 'Press a condition to remove it.', 'The buttons appear while the token is on the open map.'],
        show: AT.SHEET, waits: NO_SHEET,
      },
      {
        id: 'full-sheet', title: 'The full sheet', words: 'skills items inventory spells edit',
        text: ['Press Full sheet for everything on the character.', 'Tabs hold the overview, skills, items and more.', 'Edit changes the character.'],
        show: AT.SHEET, waits: NO_SHEET,
      },
      {
        id: 'items', title: 'Items', words: 'inventory equip use equipment',
        text: ['Open the full sheet, then Items.', 'Add, equip or edit things there.', 'Things you can use up also become cards.'],
        show: AT.SHEET, waits: NO_SHEET,
      },
      {
        id: 'spells', title: 'Spells and slots', words: 'prepare cast cantrip', needs: hasSpells,
        text: ['Open the full sheet, then Spells.', 'Prepare the spells you want to cast.', 'Press a slot to mark it spent.'],
        show: AT.SHEET, waits: NO_SHEET,
      },
      {
        id: 'rest', title: 'Rest', words: 'long rest recover restore heal slots stress wounds', needs: hasRest,
        text: ['The full sheet has a rest button, named by your system.', 'It refills hit points and spell slots, and clears stress and wounds.', 'Only systems with a rest rule have it.'],
        show: AT.SHEET, waits: NO_SHEET,
      },
      {
        id: 'pools', title: 'Points you can spend', words: 'pool bonus refresh', needs: hasPools,
        text: ['The dots by your dice show how many you have.', 'Plus and minus change the number.', 'On a phone they are in the Sheet view.'],
        show: AT.SHEET, waits: NO_SHEET,
      },
      {
        id: 'switch', title: 'More than one character', words: 'switch change', for: 'player',
        text: ['Open the full sheet and pick another of your characters.', 'Your sheet and cards change with it.'],
        show: AT.SHEET, waits: NO_SHEET,
      },
    ],
  },
];
