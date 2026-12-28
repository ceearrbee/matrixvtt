/** Pictures of every surface for a person to judge, by day and in the dark. Each step also checks that what it shows is in view. */
import { expect } from '../fixtures/live.js';
import { mapsManager, putBack, say, select, take } from './hands.js';

/** By day and in the dark, as the system would ask for it. */
async function dayAndDark(t, page, title, what = page) {
  for (const [colorScheme, light] of [['light', 'day'], ['dark', 'dark']]) {
    await page.emulateMedia({ colorScheme });
    // The set's pictures load the first time a light is on.
    await page.waitForTimeout(700);
    await t.picture(what, `${title}, ${light}`);
  }
  await page.emulateMedia({ colorScheme: null });
}

/** Runs with a page of a size. A page that takes the size of its window is resized through the browser itself. */
async function atSize(page, [width, height], run) {
  const normal = page.viewportSize();
  const screen = await page.context().newCDPSession(page);
  if (normal) await page.setViewportSize({ width, height });
  else await screen.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  try {
    await run();
  } finally {
    if (normal) await page.setViewportSize(normal);
    else await screen.send('Emulation.clearDeviceMetricsOverride');
    await screen.detach();
  }
}

const view = (page, name) => page.getByRole('navigation', { name: 'Main views' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
const opened = (page, name) => page.getByRole('group', { name, exact: true });

/** Opens an object from the shelf, takes its pictures and puts it back. */
async function openObject(t, page, who, name) {
  await take(page, name);
  await expect(opened(page, name)).toBeInViewport();
  await dayAndDark(t, page, `${who}, ${name}`);
  await putBack(page, name);
}

const setTheme = (page, theme) => page.evaluate((value) => {
  const kept = JSON.parse(localStorage.getItem('vtt:accessibility'));
  localStorage.setItem('vtt:accessibility', JSON.stringify({ ...kept, theme: value }));
}, theme);

async function inTheme(page, theme, run) {
  await setTheme(page, theme);
  await page.reload();
  await expect(page.locator('#map-canvas canvas').first()).toBeVisible();
  try {
    await run();
  } finally {
    await setTheme(page, 'auto');
    await page.reload();
    await expect(page.locator('#map-canvas canvas').first()).toBeVisible();
  }
}

export const TABLE_PICTURES = [
  {
    name: 'To judge, phases 1 to 3: the whole table, its shared parts and the shelf', who: 'Everyone',
    run: async (t) => {
      const { gm, aria } = t;
      await dayAndDark(t, gm, 'GM, the table');
      await dayAndDark(t, aria, 'Player, the table');
      const shelf = gm.getByRole('navigation', { name: 'Your things' });
      await expect(shelf).toBeVisible();
      for (const name of ['Maps & handouts', 'Sheet', 'Guide']) {
        await shelf.getByRole('button', { name: new RegExp(`^${name}`) }).hover();
        // The film of the object plays to its end.
        await gm.waitForTimeout(900);
        await t.picture(shelf, `Pointer on ${name}`);
      }
    },
  },
  {
    name: 'To judge, phase 4: opened things', who: 'Everyone',
    run: async (t) => {
      for (const name of ['Maps & handouts', 'People', 'Notes']) await openObject(t, t.gm, 'GM', name);
      await openObject(t, t.aria, 'Player', 'Cards');
      await take(t.aria, 'Guide');
      const guide = t.aria.getByRole('dialog', { name: 'Guide' });
      await expect(guide).toBeInViewport();
      await dayAndDark(t, t.aria, 'Player, Guide');
      await guide.getByRole('button', { name: /^Close/ }).click();
    },
  },
  {
    name: 'To judge, phase 5: the tray of map tools', who: 'Everyone',
    run: async (t) => {
      await openObject(t, t.gm, 'GM', 'Map tools');
      await openObject(t, t.aria, 'Player', 'Map tools');
    },
  },
  {
    name: 'To judge, phase 6: the sheet as a printed form', who: 'Player 2',
    run: async (t) => {
      const { sora } = t;
      await take(sora, 'Sheet');
      const sheet = sora.getByRole('dialog', { name: 'Full sheet' });
      const tabs = sheet.locator('.sheet-tabs').getByRole('tab');
      await expect(tabs.first()).toBeVisible();
      for (const label of await tabs.allInnerTexts()) {
        await tabs.filter({ hasText: label }).click();
        await dayAndDark(t, sora, `Sheet, ${label}`);
      }
      await tabs.first().click();
      await sheet.getByRole('button', { name: 'Close sheet' }).click();
    },
  },
  {
    name: 'To judge, phase 7: the map, its board and the token rims', who: 'GM',
    run: async (t) => {
      const { gm, ariaToken } = t;
      await select(gm, ariaToken);
      await expect(gm.locator('#token-action-bar')).toBeInViewport();
      await dayAndDark(t, gm, 'A selected token', gm.locator('.almanac-map'));
      await gm.evaluate(() => { window.matrixVTTClient.state.selectedToken = null; });
    },
  },
  {
    name: 'To judge, phase 8: filmed dice, and a colour of your own', who: 'Player 1',
    run: async (t) => {
      const { aria } = t;
      const card = aria.locator('.throw-card');
      const roll = (name) => aria.locator('.dice-tray').getByRole('button', { name }).click();
      for (const [name, start] of [['d20', () => roll('Roll d20')], ['d6', () => roll('Roll d6')], ['d100', () => say(aria, '/roll 1d100')]]) {
        await start();
        await aria.waitForTimeout(500);
        await t.picture(aria, `${name}, in the air`);
        await expect(card.locator('strong')).toBeVisible();
        await aria.waitForTimeout(1500);
        await t.picture(aria, `${name}, the result`);
        await expect(card).toHaveCount(0);
      }
      await aria.locator('.dice-tray').getByRole('button', { name: 'Options', exact: true }).click();
      await t.picture(aria, 'Options, with the colour of the dice');
      await aria.keyboard.press('Escape');
    },
  },
  {
    name: 'To judge, phase 9: the phone', who: 'Player 2',
    run: async (t) => {
      const { sora } = t;
      await atSize(sora, [390, 780], async () => {
        for (const name of ['Table', 'Story', 'Sheet', 'Dice', 'Things']) {
          await view(sora, name);
          await dayAndDark(t, sora, `Phone, ${name}`);
        }
        await sora.keyboard.press('Escape');
        await view(sora, 'Table');
      });
    },
  },
  {
    name: 'To judge, phase 10: 320 px, 200% zoom and High Contrast', who: 'Everyone',
    run: async (t) => {
      const { gm, sora } = t;
      for (const [size, name] of [[[320, 640], '320 px'], [[640, 400], '200% zoom']]) {
        await atSize(sora, size, async () => {
          for (const thing of ['Map tools', 'People']) {
            await view(sora, 'Things');
            await sora.locator('.phone-drawer').getByRole('button', { name: new RegExp(`^${thing}`) }).click();
            await expect(opened(sora, thing)).toBeInViewport();
            await t.picture(sora, `${name}, ${thing}`);
            await putBack(sora, thing);
          }
          await view(sora, 'Story');
          await t.picture(sora, `${name}, Story`);
          await view(sora, 'Table');
        });
      }
      await inTheme(gm, 'high-contrast', async () => {
        await t.picture(gm, 'High Contrast, the table');
        await take(gm, 'Map tools');
        await t.picture(gm, 'High Contrast, Map tools');
      });
    },
  },
];

export const CLASSIC_PICTURES = [
  {
    name: 'To judge: Classic, every panel', who: 'Everyone',
    run: async (t) => {
      const { gm, aria } = t;
      const panel = gm.getByRole('complementary', { name: 'Companion' });
      for (const [id, name] of [['party', 'Party'], ['npc', 'NPCs'], ['sheet', 'Sheet']]) {
        await panel.locator(`.companion-tabs [data-tab="${id}"]`).click();
        await expect(panel.locator('#companion-content')).not.toBeEmpty();
        await dayAndDark(t, gm, `GM, ${name}`);
      }
      await dayAndDark(t, aria, 'Player');
      const maps = await mapsManager(gm);
      await expect(maps).toBeVisible();
      await dayAndDark(t, gm, 'GM, Maps manager');
      await gm.keyboard.press('Escape');
      await expect(maps).toHaveCount(0);
    },
  },
  {
    name: 'To judge: Classic on a phone', who: 'Player 2',
    run: async (t) => {
      const { sora } = t;
      await atSize(sora, [390, 780], async () => {
        for (const name of ['Chat', 'Map', 'Sheet', 'Journal']) {
          await view(sora, name);
          await dayAndDark(t, sora, `Phone, ${name}`);
        }
        await view(sora, 'Map');
      });
    },
  },
];
