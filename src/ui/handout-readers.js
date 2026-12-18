/**
 * Who may read a handout: only the GM, everyone, or one player
 * (`given_to`). The app hides it from the rest. The room does not.
 */
import { isGmLevel } from '../state/reader.js';
import { memberDisplayName } from './member-name.js';

export const EVERYONE = 'everyone';
export const PRIVATE_HANDOUT_NOTICE = 'Anyone in this room can still read it in another Matrix app.';

export const isGivenTo = (handout, userId) => !!userId && !handout.visible_to_players && handout.given_to === userId;

export function canReadHandout(state, handout) {
  return !!state.isGM?.() || !!handout.visible_to_players || isGivenTo(handout, state.widgetManager?.userId);
}

/** Title to id for the handouts this user may read, so a link never names one that stays hidden. */
export function readableHandoutTitles(state) {
  const titles = new Map();
  for (const [id, ho] of state?.handouts ?? []) if (ho?.title && canReadHandout(state, ho)) titles.set(ho.title, id);
  return titles;
}

/** The readers as one choice: '' for the GM alone, EVERYONE, or a user id. */
export const readersValue = (handout) => (handout?.visible_to_players ? EVERYONE : handout?.given_to ?? '');

/** The handout fields that store a choice. */
export function readersFields(value) {
  const everyone = value === EVERYONE;
  return { visible_to_players: everyone, given_to: everyone ? null : value || null };
}

export function readersText(ui, handout) {
  if (handout.visible_to_players) return 'Everyone can read it';
  return handout.given_to ? `Only ${memberDisplayName(ui, handout.given_to)} can read it` : 'Hidden from players';
}

/** The player behind an owner id, or null for nobody and for a GM. */
const playerOf = (state, userId) => (userId && !isGmLevel(state.powerLevels, userId) ? userId : null);

/** Marks a card as a place to drop a handout for one player. */
export function dropForPlayer(ui, ownerId) {
  const player = ui.state.isGM() ? playerOf(ui.state, ownerId) : null;
  return player && { 'data-player-id': player, 'data-player-name': memberDisplayName(ui, player) };
}

export function handoutPlayers(ui) {
  const characters = [...ui.state.characters.values()];
  return (ui.state.roomMembers ?? []).filter((m) => playerOf(ui.state, m.userId)).map(({ userId }) => ({
    userId,
    name: memberDisplayName(ui, userId),
    character: characters.find((c) => c.player_user_id === userId || c.claimed_by_user_id === userId)?.name ?? '',
  }));
}
