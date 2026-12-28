/**
 * Four browser windows: the GM, two players and the status page. On a screen
 * they stand in a two by two grid. Each player window is its own browser,
 * because windows of one browser cover each other's focus.
 */
import { userId } from '../fixtures/live.js';

const SIZE = { width: 1280, height: 800 };
/** The window bar and address bar, which the page does not get. */
const CHROME_HEIGHT = 90;
/** The page takes the size of its window. The config's desktop device sets a scale, which that does not allow. */
const FIT_WINDOW = { viewport: null, deviceScaleFactor: undefined, isMobile: undefined };
const FLAGS = [
  // Wayland ignores window positions, so the windows go through XWayland.
  '--ozone-platform=x11', '--hide-crash-restore-bubble',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
];

/** Playwright moves no visible pointer, so the page draws one. */
function drawPointer() {
  addEventListener('DOMContentLoaded', () => {
    const dot = document.createElement('div');
    dot.setAttribute('aria-hidden', 'true');
    dot.style.cssText = 'position:fixed;left:-40px;top:-40px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;'
      + 'background:rgb(255 80 40 / .55);border:2px solid #fff;box-shadow:0 0 0 1px #000;pointer-events:none;z-index:2147483647';
    document.documentElement.append(dot);
    addEventListener('mousemove', (e) => { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px`; }, true);
    addEventListener('mousedown', () => { dot.style.scale = '.6'; }, true);
    addEventListener('mouseup', () => { dot.style.scale = '1'; }, true);
  });
}

async function place(page, { left, top, width, height }) {
  const session = await page.context().newCDPSession(page);
  const { windowId } = await session.send('Browser.getWindowForTarget');
  await session.send('Browser.setWindowBounds', { windowId, bounds: { left: Math.round(left), top: Math.round(top), width: Math.round(width), height: Math.round(height) } });
}

/** One person's window. It records a video, and starts in the given look past the tour. */
async function personWindow(browser, name, { headless, videoDir, baseURL, look }) {
  const context = await browser.newContext({
    baseURL, ignoreHTTPSErrors: true, bypassCSP: true, storageState: { cookies: [], origins: [] },
    ...(headless ? { viewport: SIZE } : FIT_WINDOW), recordVideo: { dir: videoDir, size: SIZE },
  });
  context.setDefaultTimeout(10_000);
  await context.addInitScript(([id, start]) => {
    localStorage.setItem('vtt-tutorial-completed', 'true');
    localStorage.setItem(`mxvtt:tour-completed::${id}`, '1');
    if (!localStorage.getItem('vtt:accessibility')) localStorage.setItem('vtt:accessibility', JSON.stringify({ look: start }));
  }, [userId(name), look]);
  await context.addInitScript(drawPointer);
  const page = await context.newPage();
  // A thing seen for the first time comes with a short tour, which a person puts away. A second one may follow at once.
  await page.addLocatorHandler(page.locator('.tour-popover'), (tour) => tour.getByRole('button', { name: /^(Skip|Got it)/ }).first().click(), { noWaitAfter: true });
  return page;
}

/**
 * @param {import('@playwright/test').BrowserType} chromium
 * @param {{ headless: boolean, pause: number, videoDir: string, baseURL: string, look: string }} options `pause` is the wait before each action, in ms
 */
export async function openWindows(chromium, options) {
  const { headless, pause } = options;
  const launch = (scale) => chromium.launch({
    headless, slowMo: headless ? 0 : pause, args: headless ? [] : [...FLAGS, `--force-device-scale-factor=${scale}`],
  });
  const statusBrowser = await chromium.launch({ headless, args: headless ? [] : FLAGS });
  const status = await (await statusBrowser.newContext(FIT_WINDOW)).newPage();
  const screen = await status.evaluate(() => ({
    left: /** @type {any} */ (window.screen).availLeft ?? 0, top: /** @type {any} */ (window.screen).availTop ?? 0,
    width: window.screen.availWidth, height: window.screen.availHeight, scale: window.devicePixelRatio,
  }));
  const tile = { width: screen.width / 2, height: screen.height / 2 };
  // Small enough that a quarter of the screen holds a whole desktop table.
  const scale = Math.min(1, tile.width / SIZE.width, tile.height / (SIZE.height + CHROME_HEIGHT));
  const at = (col, row, by = 1) => ({
    left: (screen.left + col * tile.width) / by, top: (screen.top + row * tile.height) / by, width: tile.width / by, height: tile.height / by,
  });
  const browsers = [statusBrowser];
  const people = [];
  for (const [name, col, row] of [['gm', 0, 0], ['player1', 1, 0], ['player2', 0, 1]]) {
    const browser = headless ? statusBrowser : await launch(scale * screen.scale);
    if (browser !== statusBrowser) browsers.push(browser);
    const page = await personWindow(browser, name, options);
    if (!headless) await place(page, at(col, row, scale));
    people.push(page);
  }
  if (!headless) await place(status, at(1, 1));
  const [gm, aria, sora] = people;
  return { gm, aria, sora, status, close: async () => { for (const b of browsers) await b.close(); } };
}
