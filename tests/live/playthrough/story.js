import { OPENING } from './opening.js';
import { TALK } from './talk.js';
import { WORLD } from './world.js';
import { FIGHT } from './fight.js';
import { EVENING, LEAVING } from './evening.js';
import { BUILDING, GOODBYE } from './building.js';
import { NEIGHBOURS } from './neighbours.js';
import { RARE } from './rare.js';
import { CLASSIC } from './classic.js';
import { inClassicLook } from './looks.js';
import { CLASSIC_PICTURES, TABLE_PICTURES } from './pictures.js';

const session = (pictures) => [...OPENING, ...TALK, ...WORLD, ...pictures, ...FIGHT, ...EVENING, ...BUILDING, ...NEIGHBOURS, ...RARE, ...LEAVING, ...GOODBYE];

/** The session, in the order it is played, for each look. */
export const STORIES = { table: session(TABLE_PICTURES), classic: inClassicLook(session(CLASSIC_PICTURES), CLASSIC) };
