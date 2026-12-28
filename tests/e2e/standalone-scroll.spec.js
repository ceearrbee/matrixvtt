/**
 * The login and discovery screens on a short window: html and body never
 * scroll (the VTT owns the viewport), so anything below the fold was out
 * of reach. The wheel is the user's scroll, not scrollIntoView, which
 * moves even an overflow: hidden box.
 */
import { test, expect, openCreateCampaign } from './fixtures/fresh-visitor.js';

test.skip(({ isMobile }) => isMobile, 'mobile WebKit has no mouse wheel');

const SHORT = { width: 1280, height: 480 };

test.use({ viewport: SHORT });

// Firefox clamps one wheel event to about one page of scroll, so a tall
// screen needs several events. Events past the end scroll nothing.
const WHEEL_EVENTS = 6;

async function wheelOver(page, selector) {
  const box = await page.locator(selector).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height, 400) / 2);
  for (let i = 0; i < WHEEL_EVENTS; i++) await page.mouse.wheel(0, 4000);
}

// Signs in on a tall window so filling the form scrolls nothing, then
// shrinks it.
async function signIn(page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('app.html');
  await page.fill('#username', 'playwright');
  await page.fill('#password', 'hunter2');
  await page.click('#login-form button[type="submit"]');
  await expect(page.locator('#discovery-userid')).toContainText('@playwright');
  await openCreateCampaign(page);
  await page.setViewportSize(SHORT);
}

test.describe('standalone screens scroll on a short window', () => {
  test('the login screen scrolls down to its last line', async ({ page }) => {
    await page.goto('app.html');
    await page.locator('.auth-advanced summary').click();
    const last = page.locator('.auth-beta-notice');
    await expect(last).toBeVisible({ timeout: 15_000 });
    await expect(last).not.toBeInViewport();
    await wheelOver(page, '.standalone-main');
    await expect(last).toBeInViewport();
  });

  test('discovery scrolls down to the create campaign controls', async ({ page }) => {
    await signIn(page);
    await expect(page.locator('#create-room-knock')).not.toBeInViewport();
    await wheelOver(page, '.standalone-main');
    await expect(page.locator('#create-room-knock')).toBeInViewport();
  });

  test('discovery scrolls to the bottom with every other room shown', async ({ page }) => {
    await signIn(page);
    await page.locator('#other-rooms-toggle').click();
    await expect(page.locator('#other-list .room-card')).not.toHaveCount(0);
    await wheelOver(page, '.standalone-main');
    await expect(page.locator('#create-room-knock')).toBeInViewport();
  });

  test('on a phone the login form comes first and the sidebar stacks at full height below it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto('app.html');
    const submit = page.locator('#login-form button[type="submit"]');
    await expect(submit).toBeInViewport({ timeout: 15_000 });
    const clipped = await page.locator('.standalone-sidebar')
      .evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(clipped).toBeLessThanOrEqual(1);
    await wheelOver(page, '.standalone-main');
    await expect(page.getByRole('link', { name: 'Source code' })).toBeInViewport();
  });

  test('the sidebar scrolls down to its reference links', async ({ page }) => {
    await signIn(page);
    const sourceLink = page.getByRole('link', { name: 'Source code' });
    await expect(sourceLink).not.toBeInViewport();
    await wheelOver(page, '.standalone-sidebar');
    await expect(sourceLink).toBeInViewport();
  });
});
