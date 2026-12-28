/**
 * A whole session of play by a GM and two players, once in each look, to watch or to leave running.
 * `npm run playthrough` starts it. PLAYTHROUGH_LOOK=table or classic plays one look only. PLAYTHROUGH_HEADLESS=1 opens no windows; PLAYTHROUGH_PAUSE sets the
 * wait before each action in ms.
 */
import { join } from 'node:path';
import { test, expect } from './fixtures/live.js';
import { play } from './playthrough/runner.js';
import { STORIES } from './playthrough/story.js';
import { openWindows } from './playthrough/windows.js';

test.skip(!process.env.PLAYTHROUGH, 'npm run playthrough runs this');
// The run keeps its own videos and pictures.
test.use({ trace: 'off', screenshot: 'off' });

const looks = process.env.PLAYTHROUGH_LOOK ? [process.env.PLAYTHROUGH_LOOK] : Object.keys(STORIES);

for (const look of looks) test(`a GM and two players play a session in the ${look} look`, async ({ playwright, baseURL }, testInfo) => {
  test.setTimeout(30 * 60_000);
  const windows = await openWindows(playwright.chromium, {
    headless: !!process.env.PLAYTHROUGH_HEADLESS, pause: Number(process.env.PLAYTHROUGH_PAUSE ?? 250),
    videoDir: testInfo.outputPath('videos'), baseURL, look,
  });
  const dir = join('playwright-report', 'playthrough', new Date().toISOString().slice(0, 19).replaceAll(':', '-') + `-${look}`);
  const steps = await play(windows, STORIES[look], dir, look);
  console.log(`Report: ${join(process.cwd(), dir, 'report.html')}`);
  expect(steps.filter((s) => s.state !== 'passed').map((s) => `${s.who}: ${s.name}`)).toEqual([]);
});
