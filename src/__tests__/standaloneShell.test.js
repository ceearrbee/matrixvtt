import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  saveAuthSession, loadAuthSession, upsertRecentSession, loadRecentSessions,
} from '../standalone/sessionStore.js';
import { STORAGE_KEYS } from '../utils/constants.js';

const ROOT = process.cwd();

describe('standalone shell markup', () => {
  it('points the skip link at the main pane, not an empty anchor after the content', () => {
    const appHtml = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
    const shell = fs.readFileSync(path.join(ROOT, 'src/standalone/StandaloneShell.jsx'), 'utf8');

    expect(appHtml).toContain('href="#standalone-main"');
    expect(appHtml).not.toContain('vtt-root-anchor');
    expect(shell).toMatch(/h\('main',\s*\{[^}]*id: 'standalone-main'[^}]*tabindex: -1/);
    expect(appHtml).not.toContain('id="main-content" tabindex="-1"');
  });

  it('puts the main pane above the sidebar on narrow screens', () => {
    const appHtml = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
    const narrow = appHtml.slice(appHtml.indexOf('@media (max-width: 768px)'));

    expect(narrow).toMatch(/\.standalone-main\s*\{[^}]*order:\s*-1/);
  });

  it('keeps main-content reserved for the rendered VTT main landmark', () => {
    const mapShell = fs.readFileSync(path.join(ROOT, 'src/ui/MapStrip.jsx'), 'utf8');

    expect(mapShell).toMatch(/id:\s*['"]main-content['"]|id="main-content"/);
  });

  it('app.html boots through the standalone bootstrap module', () => {
    const appHtml = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
    expect(appHtml).toContain("import { bootstrapStandaloneApp } from '/src/standalone/bootstrap.js'");
  });
});

describe('standalone session storage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('saveAuthSession keeps the session in localStorage and clears the legacy sessionStorage copy', () => {
    sessionStorage.setItem(STORAGE_KEYS.AUTH_SESSION, '{"accessToken":"stale"}');
    const auth = { homeserver: 'https://hs.example', accessToken: 'tok', userId: '@u:hs.example', displayName: 'U' };

    expect(saveAuthSession(auth)).toBe(true);

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.AUTH_SESSION))).toEqual(auth);
    expect(sessionStorage.getItem(STORAGE_KEYS.AUTH_SESSION)).toBeNull();
    expect(loadAuthSession()).toEqual(auth);
  });

  it('saveAuthSession(null) removes the stored session', () => {
    saveAuthSession({ homeserver: 'https://hs.example', accessToken: 'tok', userId: '@u:hs.example', displayName: 'U' });
    saveAuthSession(null);
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_SESSION)).toBeNull();
  });

  it('recent sessions keep metadata only, never the access token', () => {
    upsertRecentSession({
      homeserver: 'https://hs.example', accessToken: 'secret', userId: '@u:hs.example',
      displayName: 'U', roomId: '!r:hs.example', roomName: 'Room',
    });
    const raw = localStorage.getItem(STORAGE_KEYS.RECENT_SESSIONS);
    expect(raw).not.toContain('secret');
    expect(loadRecentSessions()[0]).toMatchObject({ userId: '@u:hs.example', roomId: '!r:hs.example' });
  });
});
