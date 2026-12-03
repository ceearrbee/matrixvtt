import { test, expect } from '@playwright/test';

async function violationsOn(page, path) {
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspViolations.push(`${e.violatedDirective} ${e.sample || e.blockedURI}`);
    });
  });
  await page.goto(path);
  await page.waitForLoadState('load');
  return page.evaluate(() => window.__cspViolations);
}

test.describe('content security policy', () => {
  test('the standalone page runs its inline scripts without a violation', async ({ page }) => {
    expect(await violationsOn(page, 'app.html')).toEqual([]);
  });

  test('the serif stylesheet still swaps in under the hashed policy', async ({ page }) => {
    await page.goto('app.html');
    await expect(page.locator('link[href$="serif-display.css"]').first()).toHaveAttribute('media', 'all');
  });

  test('an injected inline handler is blocked', async ({ page }) => {
    await page.goto('app.html');
    const ran = await page.evaluate(() => new Promise((resolve) => {
      window.__injected = false;
      const img = document.createElement('img');
      img.setAttribute('onerror', 'window.__injected = true');
      img.src = 'data:,not-an-image';
      document.body.appendChild(img);
      setTimeout(() => resolve(window.__injected), 300);
    }));
    expect(ran).toBe(false);
  });
});
