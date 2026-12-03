/**
 * Inline-help term registry. Each entry pairs a `title` (the modal
 * heading, in the words the UI itself uses), a one-sentence `short`
 * (the HelpIcon button's title attribute) and a longer `long`
 * paragraph (the click-open info modal body). Centralizing the copy
 * here keeps it consistent across panels and out of UI files.
 *
 * The key is an identifier and never reaches the user: deriving the
 * heading from it showed "About: Msgtype" over a pill labelled OOC.
 */
export const HELP_TERMS = {
  ruleset: {
    title: 'Game systems',
    short: 'The game system rules - like D&D 5e or Fate - that determine character math.',
    long: 'A ruleset configures the math and content of your campaign: ability scores, ' +
      'skills, conditions, dice expressions, and which fields appear on character sheets. ' +
      'Roll20 calls this a "character sheet template," Foundry calls it a "game system." ' +
      'You can switch the built-in system at setup or import a ruleset file of your own.',
    docPath: 'RULESET-SPEC',
  },
  fog: {
    title: 'Fog of war',
    short: 'Hides parts of the map from players until you reveal them.',
    long: 'Fog of War lets the GM control what players can see on the map. With fog on, ' +
      'players see only the regions you have revealed; turn fog off to share the whole ' +
      'map. Reveal All clears fog without disabling it; Hide All re-covers everything. ' +
      'Player tokens always see their own surroundings within their darkvision radius.',
  },
  initiative: {
    title: 'Initiative',
    short: 'The combat turn order. Tokens act from highest initiative roll to lowest.',
    long: 'Initiative tracks whose turn it is in combat. Click "Start combat" to roll ' +
      'for every token on the map; the tracker then steps through them in order using ' +
      'Previous turn / End turn. Drag entries to reorder, or use the keyboard arrows when an entry is ' +
      'focused. Each round all action pips reset.',
  },
  ooc: {
    title: 'Out of character',
    short: 'Out of character: speak as yourself, not as your character.',
    long: 'Out of character messages are table talk: scheduling, rules questions, ' +
      'jokes. They appear in the chat log styled differently from in-character speech ' +
      'so the story stays readable. Pick Out of character above the chat box, and the ' +
      'log filter can show or hide these lines.',
  },
  scene: {
    title: 'Scenes',
    short: 'A scene groups chat under a story beat, like a chapter heading.',
    long: 'Starting a scene ("The throne room confrontation") groups the conversation ' +
      'under that beat, so it can be reread on its own later. Scenes are listed in the ' +
      'Scenes section of the left index. Start one from the chat box, and leave it from ' +
      'the banner above the chat box.',
  },
  persona: {
    title: 'Speaking as someone else',
    short: "Speak as an NPC: your messages appear under that character's name.",
    long: 'A persona lets the GM speak as a specific NPC in chat. Pick a persona in the ' +
      "composer and messages are labeled with the NPC's name and portrait until you " +
      'switch back to speaking as yourself.',
  },
  personaPlayer: {
    title: 'Speaking as your character',
    short: "Speak as your character: your messages appear under that character's name.",
    long: 'Pick one of your characters in the chat box and your messages carry its name ' +
      'and portrait until you switch back to speaking as yourself. You can only pick ' +
      'characters you own. Out of character lines always post as you.',
  },
  msgtype: {
    title: 'Say, Describe and Out of character',
    short: 'Three ways to post a line: in character, as an action, or as yourself.',
    long: 'Say posts your line as speech, in character. Describe posts an action in the ' +
      'third person, such as "Mira draws her sword." Out of character posts as yourself, ' +
      'for table talk, and ignores any character you are speaking as. Dice results and ' +
      'automatic announcements post as system lines, so they do not read as someone talking.',
  },
  tone: {
    title: 'Tone',
    short: 'Adds a label such as [Whispered] to the start of your line.',
    long: 'A tone puts its name in square brackets at the start of your message, for ' +
      'example "[Whispered] Keep your voice down." Everyone reads how you said it, in any ' +
      'chat app. Tone only applies to Say. Speaking as a character is about who is ' +
      'saying it, and the two combine freely.',
  },
  dice: {
    title: 'Rolling dice',
    short: 'A d20 is one 20-sided die. Click a die to roll it, or type /roll 2d6+3 in chat.',
    long: 'Dice are written as a count, the letter d and the number of sides: 1d20 is one ' +
      'twenty-sided die, 2d6 is two six-sided dice added together. Click a die to roll ' +
      'it at once with your modifier added. For anything else, type /roll in the chat ' +
      'box, for example /roll 2d6+3. The star saves your last roll as a macro you can repeat.',
  },
  modifier: {
    title: 'Dice modifier',
    short: 'A number added to your next roll, such as 3 or -1.',
    long: 'The modifier is added to the total of the next roll you make with a die, Roll, ' +
      'Adv or Dis. Type a negative number to subtract. Set it before you click a die, ' +
      'because a die rolls the moment you click it.',
  },
  advantage: {
    title: 'Advantage and disadvantage',
    short: 'Adv rolls twice and keeps the higher result. Dis keeps the lower.',
    long: 'Advantage rolls twice and keeps the higher result. Disadvantage keeps the ' +
      'lower one. Both add your modifier once. The exact dice come from your game ' +
      'system, and a system without these rolls hides the buttons.',
  },
  rollVisibility: {
    title: 'Who sees your rolls',
    short: 'Choose whether everyone, only the GM, or only you sees your dice results.',
    long: 'Everyone posts the roll to the chat for the whole table. GM only hides it ' +
      'from other players in this app, but other chat apps in the same room still show ' +
      'it. GM only, private room sends it to the GM\'s private room. Only me shows the ' +
      'result to you and posts nothing to the chat.',
  },
};
