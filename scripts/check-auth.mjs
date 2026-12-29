// Start "firebase emulators:start --project demo-playspark --only auth" first.
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

const emulator = 'http://127.0.0.1:9099';
await fetch(emulator, { signal: AbortSignal.timeout(3000) });
process.env.VITE_AUTH_EMULATOR = 'true';
const server = await createServer({ server: { host: '127.0.0.1', port: 5390 } });
await server.listen();
const browser = await chromium.launch({ channel: 'chromium' });

try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 840 }, reducedMotion: 'reduce' });
    const guest = page.getByRole('button', { name: 'Grown-up settings' });
    const signIn = page.getByRole('button', { name: 'Sign in with Google' });
    const signOut = page.getByRole('button', { name: 'Sign out' });
    const account = page.getByRole('region', { name: 'Grown-up account' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const openPopup = async () => {
      const popupReady = page.waitForEvent('popup');
      await signIn.press('Enter');
      const popup = await popupReady;
      await popup.waitForURL(emulator + '/**');
      return popup;
    };

    await page.goto(server.resolvedUrls.local[0]);
    await expect(signIn).toHaveCount(0);
    await guest.click();
    await expect(signIn).toBeEnabled({ timeout: 15000 });
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
    const cancel = await openPopup();
    await cancel.close();
    await expect(account.getByRole('alert')).toContainText('cancelled', { timeout: 12000 });

    const popup = await openPopup();
    await popup.getByRole('button', { name: 'Add new account' }).click();
    await popup.locator('#email-input').fill('parent-' + Date.now() + '@example.test');
    await popup.locator('#display-name-input').fill('Pat Example');
    await popup.locator('#sign-in').click();
    await expect(account).toContainText('Signed in as Pat for this tab.');
    await expect(account).not.toContainText('Example');
    await page.reload();
    await guest.click();
    await expect(signOut).toBeVisible();
    await signOut.click();
    await expect(signIn).toBeEnabled();
    await page.context().setOffline(true);
    await expect(account).toContainText('Connect to the internet');
    await expect(signIn).toHaveCount(0);
    await page.context().setOffline(false);
    await expect(signIn).toBeEnabled();
    await page.getByRole('button', { name: 'Back to Playroom' }).click();
    await expect(guest).toBeVisible();
    expect(errors).toEqual([]);
    await page.close();
    console.log('Google sign-in emulator checks passed at ' + width + 'px');
  }
} finally {
  await browser.close();
  await server.close();
}
