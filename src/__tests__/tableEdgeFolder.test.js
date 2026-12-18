/** The edge folder's tabs, and which one is open as the moment changes. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TAB, folderTabs, shortName, startFolder, folderStep } from '../ui/table/edge-folder.js';

const ids = (view) => folderTabs(view).map((t) => t.id);

describe('folderTabs', () => {
  it('gives the GM Play, Map, Draw, Fight and More', () => {
    expect(ids({ isGM: true })).toEqual([TAB.PLAY, TAB.MAP, TAB.DRAW, TAB.FIGHT, TAB.MORE]);
  });

  it('puts a tab named after the selected token on top', () => {
    const tabs = folderTabs({ isGM: true, tokenLabel: 'Orc' });
    expect(tabs[0]).toMatchObject({ id: TAB.TOKEN, label: 'Orc', moment: true });
    expect(tabs).toHaveLength(6);
  });

  it('gives a player Me, Play, Draw and More', () => {
    expect(ids({ isGM: false, hasCharacter: true })).toEqual([TAB.ME, TAB.PLAY, TAB.DRAW, TAB.MORE]);
  });

  it('gives a player without a character Play, Draw and More', () => {
    expect(ids({ isGM: false })).toEqual([TAB.PLAY, TAB.DRAW, TAB.MORE]);
  });

  it('adds Turn on top of a player on their turn', () => {
    const tabs = folderTabs({ isGM: false, hasCharacter: true, myTurn: true });
    expect(tabs.map((t) => t.id)).toEqual([TAB.TURN, TAB.ME, TAB.PLAY, TAB.DRAW, TAB.MORE]);
    expect(tabs[0].moment).toBe(true);
  });

  it('never gives a player Map, Draw, Fight, More or a token tab', () => {
    const all = ids({ isGM: false, hasCharacter: true, myTurn: true, tokenLabel: 'Orc' });
    for (const id of [TAB.MAP, TAB.FIGHT, TAB.TOKEN]) expect(all).not.toContain(id);
  });
});

describe('shortName', () => {
  it('keeps the first word', () => {
    expect(shortName('Orc Chieftain')).toBe('Orc');
    expect(shortName('  Goblin ')).toBe('Goblin');
  });

  it('falls back for a token without a name', () => {
    expect(shortName('')).toBe('Token');
    expect(shortName(undefined)).toBe('Token');
  });
});

describe('folderStep', () => {
  const play = startFolder();

  it('starts on Play with nothing new', () => {
    expect(play).toEqual({ open: TAB.PLAY, back: TAB.PLAY, fresh: null });
  });

  it('opens a tab the moment brings, marks it new, and remembers where it was', () => {
    const onMap = folderStep(play, { type: 'pick', id: TAB.MAP });
    expect(folderStep(onMap, { type: 'moment', id: TAB.TOKEN })).toEqual({ open: TAB.TOKEN, back: TAB.MAP, fresh: TAB.TOKEN });
  });

  it('takes the new mark off when the user opens that tab', () => {
    const fresh = folderStep(play, { type: 'moment', id: TAB.TOKEN });
    expect(folderStep(fresh, { type: 'pick', id: TAB.TOKEN }).fresh).toBeNull();
  });

  it('keeps the new mark while the user looks at another tab', () => {
    const fresh = folderStep(play, { type: 'moment', id: TAB.TOKEN });
    const away = folderStep(fresh, { type: 'pick', id: TAB.MAP });
    expect(away).toEqual({ open: TAB.MAP, back: TAB.MAP, fresh: TAB.TOKEN });
  });

  it('opens the previous tab again when the moment ends on its tab', () => {
    const onMap = folderStep(play, { type: 'pick', id: TAB.MAP });
    const during = folderStep(onMap, { type: 'moment', id: TAB.TURN });
    expect(folderStep(during, { type: 'moment', id: null })).toEqual({ open: TAB.MAP, back: TAB.MAP, fresh: null });
  });

  it('stays on the tab the user chose when the moment ends elsewhere', () => {
    const during = folderStep(play, { type: 'moment', id: TAB.TOKEN });
    const onFight = folderStep(during, { type: 'pick', id: TAB.FIGHT });
    expect(folderStep(onFight, { type: 'moment', id: null })).toEqual({ open: TAB.FIGHT, back: TAB.FIGHT, fresh: null });
  });

  it('does not remember a moment tab as the one to come back to', () => {
    const during = folderStep(play, { type: 'moment', id: TAB.TOKEN });
    expect(folderStep(during, { type: 'pick', id: TAB.TOKEN }).back).toBe(TAB.PLAY);
  });
});

describe('edge-folder.css', () => {
  const css = readFileSync(`${process.cwd()}/src/ui/table/edge-folder.css`, 'utf8');

  it('holds no picture, hex or colour function, so another look can swap them through tokens', () => {
    expect(css.match(/url\(|rgba?\(|hsla?\(|color-mix\(|#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
  });

  it('makes a black plastic cover, a paper sheet and paper tabs from tokens', () => {
    expect(css).toContain('background: var(--table-grain), var(--table-plastic);');
    expect(css).toMatch(/edge-folder__sheet \{[^}]*background: var\(--table-screen-paper\);/);
    expect(css).toMatch(/edge-folder__tab \{[^}]*background: var\(--table-screen-paper\);/);
  });

  it('shades a closed tab and marks a new one with the focus colour', () => {
    expect(css).toMatch(/edge-folder__tab \{[^}]*filter: brightness\(0\.88\);/);
    expect(css).toMatch(/edge-folder__tab--fresh::after \{[^}]*background: var\(--color-focus\);/);
  });

  it('marks the tool in use on its left edge with the focus colour, and fills nothing', () => {
    expect(css).toMatch(/dtb-btn--active:hover \{[^}]*background: none;[^}]*box-shadow: inset 2px 0 0 var\(--color-focus\);/);
  });
});

describe('the token bar under the map', () => {
  it('hides on a full desktop, where the folder token tab holds the same actions', () => {
    const css = readFileSync(`${process.cwd()}/src/ui/table/edge-folder.css`, 'utf8');
    expect(css).toMatch(/\[data-low="false"\]:has\(\.edge-folder\) \.token-action-bar \{ display: none; \}/);
  });
});
