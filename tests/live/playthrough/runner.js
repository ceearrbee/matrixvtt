/** Plays the story step by step. A failed step is kept with its pictures, and the story goes on unless it was needed. */
import { stripVTControlCharacters } from 'node:util';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CHAPTERS } from '../../../src/ui/table/guide/guide-topics.js';
import { renderStatus } from './status.js';

const NAMES = { gm: 'GM', aria: 'Player 1', sora: 'Player 2' };
const actors = (who) => { const one = Object.keys(NAMES).filter((key) => NAMES[key] === who); return one.length > 0 ? one : Object.keys(NAMES); };
const plain = (text) => stripVTControlCharacters(String(text));

/** The guide lists every feature the app explains to people, so it is what a playthrough is measured against. */
export const TOPICS = CHAPTERS.flatMap((c) => c.topics).map(({ id, title }) => ({ id, title }));

/**
 * @param {Awaited<ReturnType<typeof import('./windows.js').openWindows>>} windows
 * @param {{ name: string, who: string, covers?: string[], needed?: boolean, run: (table: any) => Promise<void> }[]} story
 *   `needed`: nothing after it can work without it
 * @param {string} dir where the report goes
 * @param {string} look
 */
export async function play(windows, story, dir, look) {
  const known = new Set(TOPICS.map((t) => t.id));
  const wrong = story.flatMap((s) => s.covers ?? []).filter((id) => !known.has(id));
  if (wrong.length > 0) throw new Error(`The guide has no topics called ${wrong.join(', ')}`);

  const { status, close, ...people } = windows;
  const steps = story.map(({ name, who, covers = [] }) => /** @type {any} */ ({ name, who, covers, state: 'waiting', pictures: [] }));
  let pageErrors = [];
  for (const [key, page] of Object.entries(people)) page.on('pageerror', (err) => pageErrors.push(`${NAMES[key]}, browser error: ${err.message}`));
  const show = async () => {
    await status.setContent(renderStatus({ look, topics: TOPICS, steps }));
    await status.evaluate(() => document.getElementById('now')?.scrollIntoView({ block: 'center' }));
  };

  await mkdir(dir, { recursive: true });
  const table = { ...people, look };
  for (const [i, { run, needed }] of story.entries()) {
    const step = steps[i];
    step.state = 'running';
    await show();
    const started = Date.now();
    const errors = [];
    /** Keeps a picture for the report, of a page or of a part of it. */
    table.picture = async (what, title) => {
      const file = `picture-${i + 1}-${step.pictures.length + 1}.jpg`;
      await what.screenshot({ path: join(dir, file), type: 'jpeg', quality: 85 });
      step.pictures.push({ file, title });
    };
    try {
      await run(table);
    } catch (err) {
      errors.push(plain(err.message));
    }
    for (const [key, page] of Object.entries(people)) {
      if (await page.getByText('MatrixVTT hit an unexpected error').isVisible()) errors.push(`${NAMES[key]}: the app stopped with "Something went wrong"`);
    }
    errors.push(...pageErrors);
    pageErrors = [];
    step.seconds = (Date.now() - started) / 1000;
    step.state = errors.length > 0 ? 'failed' : 'passed';
    console.log(`${step.state === 'passed' ? '✓' : '✗'} ${step.who}: ${step.name} (${step.seconds.toFixed(1)} s)`);
    if (errors.length === 0) {
      if (step.pictures.length === 0) for (const key of actors(step.who)) await table.picture(people[key], NAMES[key]);
      continue;
    }
    step.error = errors.join('\n');
    step.shots = [];
    for (const [key, page] of Object.entries(people)) {
      const file = `step-${i + 1}-${key}.png`;
      await page.screenshot({ path: join(dir, file) });
      step.shots.push(file);
      // Whatever the step left open must not lie in the way of the next one.
      if (!needed) for (let n = 0; n < 2; n++) await page.keyboard.press('Escape');
    }
    if (needed) break;
  }
  await show();

  const recorded = Object.entries(people).map(([key, page]) => [`${key}.webm`, page.video()]);
  await close();
  for (const [file, video] of recorded) await copyFile(await video.path(), join(dir, file));
  await writeFile(join(dir, 'report.html'), renderStatus({ look, topics: TOPICS, steps, videos: recorded.map(([file]) => file) }));
  return steps;
}
