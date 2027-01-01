import { expect, test } from '@playwright/test';

/** Pictures of every screen state, to be looked at by a person. Saved in e2e/.artifacts/screens. */
for (const colorScheme of ['light', 'dark'] as const)
  test(`every screen in ${colorScheme} mode`, async ({ browser }) => {
    // Over a hundred pages, and GitHub's computers are slower than most.
    test.setTimeout(300_000);
    const page = await (await browser.newContext({ colorScheme })).newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/dev/gallery');
    await expect(page.getByRole('button', { name: 'welcome', exact: true })).toBeVisible();
    const names = await page.getByRole('button').allInnerTexts();
    const screens = names.map((n) => n.trim()).filter((n) => /^[a-z-]+$/.test(n));
    expect(screens.length).toBeGreaterThan(50);
    for (const name of screens) {
      await page.goto(`/dev/gallery?show=${name}`);
      // Every screen but this one shows the loading screen first, and its spinner waits half a second.
      if (name === 'loading') await page.waitForTimeout(1500);
      else await expect(page.getByRole('heading').or(page.getByRole('button')).first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // The newest week lands a moment after the screen does.
      await page.waitForTimeout(name.startsWith('after-talked') ? 1600 : 250);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(wide, `${name} is wider than the phone`).toBe(false);
      await page.screenshot({ path: `.artifacts/screens/${colorScheme}/${name}.png` });
    }
    expect(errors).toEqual([]);
  });
