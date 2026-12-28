/** A thrown die is a film of a real throw. The page prints the numbers, so it always ends on the result. */
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, act } from '@testing-library/preact';
import films from '../ui/table/dice-films.json';
import { thrownDice } from '../ui/table/dice-faces.js';
import { DICE, facesOnDie, filmOf } from '../ui/table/throw-film.js';
import { ThrownDie, loadFilm } from '../ui/table/ThrownDie.jsx';
import { darkInk } from '../ui/table/dice-color.js';

const opposite = (film, i) => film.opposite?.[i];

describe('the films', () => {
  it('has two throws of every kind of die, each with its pictures and no others', () => {
    expect(Object.keys(films).sort()).toEqual([4, 6, 8, 10, 12, 20].flatMap((n) => [`d${n}a`, `d${n}b`]).sort());
    expect(readdirSync('public/table/dice').sort()).toEqual(Object.keys(films).flatMap((n) => [`${n}.webp`, `${n}-shadow.webp`]).sort());
    for (const sides of [4, 6, 8, 10, 12, 20]) expect(existsSync(`public/table/die-${sides}.webp`)).toBe(true);
  });

  it.each(Object.keys(films))('%s ends with its result in sight', (name) => {
    const film = films[name];
    expect(film.frames.at(-1).marks.some(([face]) => face === film.top)).toBe(true);
  });
});

describe('the numbers on a die', () => {
  it.each(Object.keys(DICE))('of kind %s show the result on top, for every result', (sides) => {
    const { body, faces } = DICE[sides];
    for (const film of ['a', 'b'].map((take) => films[`d${body}${take}`])) {
      for (const text of faces) {
        const on = facesOnDie(film, sides, text);
        expect(on[film.top]).toBe(text);
        expect([...on].sort()).toEqual([...faces].sort());
      }
    }
  });

  it.each(['6', '8', '12', '20'])('opposite faces of a d%s add up as on a real one', (sides) => {
    const film = films[`d${sides}a`];
    const on = facesOnDie(film, sides, '2');
    on.forEach((text, i) => expect(Number(text) + Number(on[opposite(film, i)])).toBe(Number(sides) + 1));
  });

  it('prints only the result of a die that has no body of its own', () => {
    const on = facesOnDie(films.d20a, '30', '27');
    expect(on[films.d20a.top]).toBe('27');
    expect(on.filter(Boolean)).toEqual(['27']);
    expect(filmOf('30', 0)).toBe('d20a');
  });

  it('takes the other throw for the second die of one body', () => {
    expect([0, 1, 2].map((n) => filmOf('3', n))).toEqual(['d6a', 'd6b', 'd6a']);
  });
});

describe('the dice of a roll', () => {
  const shown = (expression, ...results) => thrownDice({ expression, results }).dice.map((d) => [d.sides, d.text]);

  it('shows 0 on a d10 for ten', () => {
    expect(shown('2d10', 10, 3)).toEqual([['10', '0'], ['10', '3']]);
  });

  it('throws a d100 as two d10, one of them with tens', () => {
    expect(shown('1d100', 73)).toEqual([['100', '70'], ['10', '3']]);
    expect(shown('1d100', 100)).toEqual([['100', '00'], ['10', '0']]);
    expect(shown('1d100', 5)).toEqual([['100', '00'], ['10', '5']]);
    expect(shown('1d100', 40)).toEqual([['100', '40'], ['10', '0']]);
  });

  it('counts both dice of a d100 against the six that fit', () => {
    const thrown = thrownDice({ expression: '4d100', results: [1, 2, 3, 4] });
    expect(thrown.dice).toHaveLength(6);
    expect(thrown.more).toBe(2);
  });
});

describe('a die on the table', () => {
  const die = { sides: '20', text: '17', dropped: false, film: 'd20a', order: 0, place: { x: 50, y: 50 }, color: '#1f5fa8' };
  const top = (c) => c.querySelector('.throw-die [data-top="true"]')?.textContent;
  const play = (ms) => { for (let t = 0; t < ms; t += 20) act(() => { vi.advanceTimersByTime(20); }); };
  const spot = (c) => c.querySelector('.throw-die__body').getAttribute('style');

  beforeAll(() => loadFilm('d20a'));
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); document.documentElement.classList.remove('reduced-motion'); });

  it('moves, then lies still on its result', () => {
    const { container } = render(h(ThrownDie, die));
    const first = spot(container);
    play(300);
    expect(spot(container)).not.toBe(first);
    play(2000);
    expect(top(container)).toBe('17');
    const last = spot(container);
    play(500);
    expect(spot(container)).toBe(last);
  });

  it('lies on its result at once for people who want less motion', () => {
    document.documentElement.classList.add('reduced-motion');
    const { container } = render(h(ThrownDie, die));
    expect(top(container)).toBe('17');
  });
});

it('prints dark numbers on a die too pale for white ones', () => {
  expect(['#ffffff', '#f2d024', '#7fd0ff'].map(darkInk)).toEqual([true, true, true]);
  expect(['#1f5fa8', '#000000', '#c8102e', undefined, 'red'].map(darkInk)).toEqual([false, false, false, false, false]);
});
