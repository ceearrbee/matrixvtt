/** What the active ruleset must have for a topic to make sense. No check names a system. */
import { DEFAULT_ACTION_ECONOMY } from '../../../utils/constants.js';
import { hasCompendium } from '../../../content/compendium/index.js';
import { seatSections } from '../seat.js';

/** @typedef {{ system?: string, ruleset?: any }} GuideRules */

export const harmTracks = ({ ruleset }) => seatSections(ruleset, null).tracks.length > 0;
export const hasPools = ({ ruleset }) => seatSections(ruleset, null).pools.length > 0;
export const hasSpells = ({ ruleset }) => ruleset?.spell_schools?.length > 0;
export const hasRest = ({ ruleset }) => typeof ruleset?.rest_label === 'string';
export const hasAdvantage = ({ ruleset }) => !!(ruleset?.rolls?.advantage || ruleset?.rolls?.disadvantage);
export const countsActions = ({ ruleset }) => (ruleset?.action_economy ?? DEFAULT_ACTION_ECONOMY).length > 0;
export const addsToRolls = ({ ruleset }) => ruleset?.cards?.piles?.some((p) => p.source === 'tagged_list') === true;
export const hasRulebook = ({ system }) => hasCompendium(system);
export const remindsConcentration = ({ ruleset }) => !!ruleset?.spellcasting?.concentration_prompt;
