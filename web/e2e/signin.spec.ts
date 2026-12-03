/**
 * Signing in with the emailed 6-digit code, with the preview's fake sign-in (ui/boot.ts: "Email
 * code" sends nothing, any 6 digits sign in): the home page's card opens the email form in place,
 * then the code box with what was sent; a code of the wrong length is refused under the box; the
 * right one signs in. On a phone the card keeps the buttons' labels and the page does not scroll
 * sideways. Fails on any Content-Security-Policy violation: the preview sends the live site's
 * headers, the sign-in panel's style block among them (by hash).
 */
import { expect, test, type Page } from '@playwright/test';

function watchCsp(page: Page): string[] {
  const seen: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content Security Policy|Refused to/i.test(m.text())) seen.push(m.text());
  });
  return seen;
}

for (const width of [1280, 390]) {
  test(`sign in with the emailed code at ${width}px`, async ({ page }) => {
    const csp = watchCsp(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const card = page.locator('.signin-card');
    await expect(card.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    const toggle = card.getByRole('button', { name: 'Email code' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // The label shows on a phone too, inside the card.
    await expect(toggle.locator('.hw-signin-label')).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const email = card.getByRole('textbox', { name: 'Email for a sign-in code' });
    await expect(email).toBeFocused();
    await email.fill('me@example.com');
    await card.getByRole('button', { name: 'Email me a sign-in code' }).click();

    const code = card.getByRole('textbox', { name: 'Sign-in code' });
    await expect(code).toBeFocused();
    await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    await expect(code).toHaveAttribute('inputmode', 'numeric');
    await expect(card.getByRole('status')).toContainText('We sent a 6-digit code to me@example.com.');
    await expect(card.getByRole('button', { name: 'Send a new code' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Use a different email address' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

    await code.fill('12345');
    await code.press('Enter');
    await expect(card.getByRole('alert')).toHaveText('A sign-in code is 6 digits. Check the email and type the code again.');
    await expect(code).toHaveAttribute('aria-invalid', 'true');

    await code.fill('123 456');
    await card.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Repositories' })).toBeVisible();

    // Settings: the person, whose panel holds "Delete my account", and Sign out.
    await page.getByRole('link', { name: 'Settings' }).click();
    const person = page.getByRole('button', { name: 'Signed in as preview@example.com' });
    await expect(person).toBeVisible();
    await expect(page.locator('#account').getByRole('button', { name: 'Sign out' })).toBeVisible();
    await person.click();
    await expect(page.getByText('Delete my account', { exact: true }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.locator('#account').getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Understand the code an AI wrote' })).toBeVisible();
    expect(csp).toEqual([]);
  });
}
