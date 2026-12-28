/** Guide text for everyone: cards, dice, the story, the journal and fights. */
import { addsToRolls, countsActions, hasAdvantage, remindsConcentration } from '../guide-needs.js';
import { AT } from '../guide-targets.js';

const NO_CARDS = 'You get cards once you have a character.';
const NO_CHAT_BOX = 'There is no chat box here. Write in the chat app that MatrixVTT runs in.';
const NO_FIGHT = 'This appears once a fight starts.';

/** @type {import('../guide-topics.js').Chapter[]} */
export const TABLE_CHAPTERS = [
  {
    id: 'cards', title: 'Cards', topics: [
      {
        id: 'cards', title: 'Play a card', words: 'attack check skill spell item', for: 'player',
        text: ['Each card lists one kind of thing your character can do.', 'Open your cards and press a line to play it. Two also lie on your name card.', 'On a phone, the buttons above switch between the cards.'],
        show: AT.CARDS, waits: NO_CARDS,
      },
      {
        id: 'sunk-cards', title: 'A line in grey', words: 'cannot card spent played anyway', for: 'player',
        text: ['It costs something you have spent, or waits for your turn.', 'Press it once, then again to play it anyway.', 'The story then tells everyone it was played anyway.'],
        show: AT.CARDS, waits: NO_CARDS,
      },
      {
        id: 'hand', title: 'Keep cards in your hand', words: 'pin favourite bookmark', for: 'player',
        text: ['Press the bookmark on a line.', 'It then stands on the Hand card too, which comes first.', 'Only you see this choice.'],
        show: AT.CARDS, waits: NO_CARDS,
      },
      {
        id: 'roll-bonus', title: 'Add a bonus to a roll', words: 'invoke aspect', for: 'player', needs: addsToRolls,
        text: ['Some cards add a number to a roll.', 'Played after a roll, they change its total.', 'Played before one, they wait for your next check card.'],
        show: AT.CARDS, waits: NO_CARDS,
      },
    ],
  },
  {
    id: 'dice', title: 'Dice', topics: [
      {
        id: 'throw', title: 'Throw dice', words: 'roll d20 felt colour color',
        text: ['Press a die to throw it.', 'For several dice at once, press Options and add each one, then press Roll.', 'Options also has the colour of your dice.'],
        show: AT.DICE,
      },
      {
        id: 'ask-roll', title: 'Ask for a roll', words: 'request check difficulty dc target stake risk', for: 'gm',
        text: ['Press Options, then Ask for a roll. A character sheet has it too.', 'Pick who rolls, which check and what is at stake.', 'The story says how it went, and repeats the stake after a failure.'],
        show: AT.DICE,
      },
      {
        id: 'answer-roll', title: 'When the GM asks for a roll', words: 'request check target stake', for: 'player',
        text: ['A card appears by your dice and in the story.', 'It names the check and what is at stake.', 'Press Roll to answer. There is no timer.'],
        show: AT.DICE,
      },
      {
        id: 'modifier', title: 'Add a number', words: 'modifier plus minus mod',
        text: ['Type it in the mod box before you throw.', 'A negative number subtracts.'],
        show: AT.DICE,
      },
      {
        id: 'advantage', title: 'Advantage and disadvantage', words: 'adv dis', needs: hasAdvantage,
        text: ['Press Options, then Adv or Dis.', 'Adv keeps the better result, and Dis keeps the worse one.'],
        show: AT.DICE,
      },
      {
        id: 'roll-audience', title: 'Who sees a roll', words: 'secret hidden gm only private',
        text: ['Press Options and choose under Who sees your rolls.', 'Only me posts nothing.', 'GM only hides a roll here, but other chat apps in this room still show it.'],
        show: AT.DICE,
      },
      {
        id: 'saved-rolls', title: 'Save a roll', words: 'macro star repeat',
        text: ['Press Options, then the star. It saves your last roll.', 'Pick it from the list beside the star to roll it again.'],
        show: AT.DICE,
      },
      {
        id: 'typed-rolls', title: 'Type a roll', words: 'slash command /roll /r',
        text: ['Write /roll 2d6+3 in the chat box and send it.', 'The short form is /r.'],
        show: AT.COMPOSER, waits: NO_CHAT_BOX,
      },
    ],
  },
  {
    id: 'story', title: 'The story', topics: [
      {
        id: 'speak', title: 'Say, Describe, Out of character', words: 'talk chat ooc tone whispered',
        text: ['Press the chat box, and the choices appear above it.', 'Say is speech, and Describe is an action.', 'Out of character is you, talking to the group.', 'A tone adds a word such as [Whispered] to what you say.'],
        show: AT.COMPOSER, waits: NO_CHAT_BOX,
      },
      {
        id: 'speak-as', title: 'Speak as a character', words: 'persona npc voice /as /asd',
        text: ['Press the chat box, then Speak as, and pick who speaks.', 'The list has the tokens on the map. Players see only their own.', 'You can also write /as and a name.'],
        show: AT.COMPOSER, waits: NO_CHAT_BOX,
      },
      {
        id: 'aside', title: 'An aside to one person', words: 'whisper private /w',
        text: ['Write /w, the person, then your message.', 'Only the two of you see it here.', 'Anyone in this room can read it in another chat app.'],
        show: AT.COMPOSER, waits: NO_CHAT_BOX,
      },
      {
        id: 'reply', title: 'Reply and react', words: 'emoji answer',
        text: ['Point at a message, or tap it on a phone.', 'Pick an emoji, or press Reply.', 'Replies stay together under the message.'],
        show: AT.STORY,
      },
      {
        id: 'filter', title: 'Find something in the story', words: 'search filter older log',
        text: ['Press the three dots at the top of the story.', 'Search for a word or show one kind of entry.', 'Load older brings back earlier entries.'],
        show: AT.STORY,
      },
      {
        id: 'long-post', title: 'Write a long post', words: 'editor paragraphs',
        text: ['Press the pencil beside the chat box.', 'It opens a larger editor with several paragraphs.'],
        show: AT.COMPOSER, waits: NO_CHAT_BOX,
      },
    ],
  },
  {
    id: 'journal', title: 'Journal and scenes', topics: [
      {
        id: 'pages', title: 'Write a page', words: 'notes lore fiction prep journal',
        text: ['Open the journal and press Write a page.', 'Pick a kind, such as Lore or Fiction, to sort it.', 'Press a page to read it or comment on it.', 'The writer can edit it, and so can the GM once it is shared.'],
        show: AT.JOURNAL,
      },
      {
        id: 'page-readers', title: 'Who can read a page', words: 'visibility private share',
        text: ['A new page starts as Only me.', 'Change Visibility to share it with the GM or with all players.', 'Anyone in this room can still read it in another chat app.'],
        show: AT.JOURNAL,
      },
      {
        id: 'read-handouts', title: 'Read a handout', words: 'letter picture', for: 'player',
        text: ['What the GM shows you is in the journal, under Handouts.', 'Press one to open it.', 'One for you alone also lies folded beside the map until you open it.'],
        show: AT.JOURNAL,
      },
      {
        id: 'scenes', title: 'Scenes', words: 'chapter start enter leave',
        text: ['A scene keeps its messages together, like a chapter.', 'Start one from the journal or the chat box.', 'What you write in a scene stays in it until you leave.'],
        show: AT.JOURNAL,
      },
    ],
  },
  {
    id: 'fight', title: 'Fighting', topics: [
      {
        id: 'turn-order', title: 'Turn order', words: 'initiative round timer',
        text: ['Everyone in the fight is listed on a card.', 'The marked card has the turn.', 'The round and a timer are above the cards.', 'A card with a Roll button is waiting for its initiative roll.'],
        show: AT.ORDER, waits: NO_FIGHT,
      },
      {
        id: 'end-turn', title: 'End your turn', words: 'marker brass next', for: 'player',
        text: ['Press End turn when you are done.', 'While someone else has the turn the button shows their name.'],
        show: AT.MARKER, waits: NO_FIGHT,
      },
      {
        id: 'beads', title: 'Actions you have left', words: 'beads action bonus reaction economy', needs: countsActions,
        text: ['Each dot is something you can still do this turn.', 'Playing a card spends the dot it costs.', 'On your turn you can also press a dot yourself.'],
        show: AT.MARKER, waits: NO_FIGHT,
      },
      {
        id: 'attack', title: 'Attack and damage', words: 'hit target',
        text: ['Play an attack, pick a target and roll.', 'A hit rolls its damage too.', 'The GM can apply it, and a player can post it to the story.', 'Without a map the attack rolls at once.'],
      },
      {
        id: 'concentration', title: 'Concentration', words: 'spell save', needs: remindsConcentration,
        text: ['Give your token the Concentrating condition when you cast the spell.', 'The app counts your first prepared concentration spell as the one you hold.', 'When you take damage, the story says what to roll to keep it.'],
      },
    ],
  },
];
