/**
 * The join rules MatrixVTT offers a GM. Anything else (restricted,
 * knock_restricted, private) is left to a full Matrix client, so a
 * typo here never widens a room's access by accident.
 */

import { EVENT_TYPES } from './constants.js';

export const JOIN_RULE = {
  INVITE: 'invite',
  KNOCK: 'knock',
  PUBLIC: 'public',
};

const SETTABLE = [JOIN_RULE.INVITE, JOIN_RULE.KNOCK];

const GUEST_ACCESS = {
  CAN_JOIN: 'can_join',
  FORBIDDEN: 'forbidden',
};

/**
 * The two state events behind "let players join as guests", in the
 * order they must be sent. Opening the room allows guests first and
 * widens the join rule last; closing it narrows the rule first. A
 * failure between the two sends therefore never leaves a public room
 * that refuses guests, or a closed room that still lists them.
 * `public` is reachable only through here, never through setJoinRule.
 */
export function guestAccessStateEvents(enabled) {
  const guests = (value) => ({ type: EVENT_TYPES.GUEST_ACCESS, content: { guest_access: value } });
  const rule = (value) => ({ type: EVENT_TYPES.JOIN_RULES, content: { join_rule: value } });
  return enabled
    ? [guests(GUEST_ACCESS.CAN_JOIN), rule(JOIN_RULE.PUBLIC)]
    : [rule(JOIN_RULE.KNOCK), guests(GUEST_ACCESS.FORBIDDEN)];
}

export function assertJoinRule(rule) {
  if (!SETTABLE.includes(rule)) {
    throw new Error(`Unsupported join rule: ${rule}`);
  }
}
