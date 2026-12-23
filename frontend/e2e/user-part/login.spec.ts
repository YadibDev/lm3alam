import { COMPUTER, PHONE } from './playwright.config';
import {
  expect,
  expectKeyboardReachesAll,
  expectLabelledFields,
  expectNoSideScroll,
  giveSession,
  inArabic,
  signIn,
  test,
  testUser,
} from './helpers';

for (const [screen, size] of Object.entries({ phone: PHONE, computer: COMPUTER })) {
  test(`first login on a ${screen}: the form is shown once, then the wanted page`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto('/account'); // signed out
    await expect(page).toHaveURL('/login?next=%2Faccount');
    await expect(page.getByRole('heading', { name: 'Connectez-vous' })).toBeVisible();
    await expectNoSideScroll(page);
    await page.screenshot({ path: `test-results/login-${screen}.png` });

    await giveSession(page.context(), testUser('--new'));
    await page.goto('/account');
    await expect(page).toHaveURL('/welcome?next=%2Faccount');
    await expect(page.getByLabel('Nom complet')).toHaveValue('Salma Alaoui');
    await page.getByRole('button', { name: 'Enregistrer et continuer' }).click();
    await expect(page.getByText(/Écrivez un numéro marocain/)).toBeVisible();
    await expectLabelledFields(page);
    await expectNoSideScroll(page);
    await expectKeyboardReachesAll(page);
    await page.screenshot({ path: `test-results/welcome-${screen}.png`, fullPage: true });

    // the page follows the chosen language at once
    await page.getByLabel('العربية').check();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    // a real click and the keyboard: `fill` works even when a click does not reach the field
    await page.getByLabel('رقم الهاتف').click();
    await page.keyboard.type('0612345678');
    await page.screenshot({ path: `test-results/welcome-ar-${screen}.png`, fullPage: true });
    await page.getByRole('button', { name: 'حفظ ومتابعة' }).click();

    await expect(page).toHaveURL('/account');
    await expect(page.getByText('+212 6 12 34 56 78')).toBeVisible();
    await expectNoSideScroll(page);
    await page.screenshot({ path: `test-results/account-ar-${screen}.png` });

    await page.goto('/welcome'); // not shown again
    await expect(page).toHaveURL('/home');

    // a new browser uses the language of the account
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');

    await page.goto('/account');
    await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
    await expect(page).toHaveURL('/login');
    await page.goto('/account');
    await expect(page).toHaveURL('/login?next=%2Faccount');
  });
}

test('the login page in Arabic, with an error of Google', async ({ page }) => {
  await inArabic(page);
  await page.goto('/login?error=oauth');
  await expect(page.getByRole('alert')).toBeVisible();
  // only this page: the helper of person 4 has its own texts
  const words = (await page.locator('app-login main').innerText()).match(/[A-Za-zÀ-ÿ]+/g);
  expect(words).toBeNull();
  await expectNoSideScroll(page);
  await page.screenshot({ path: 'test-results/login-ar-phone.png' });
});

test('a language chosen while signed in is kept in the account', async ({ page }) => {
  await signIn(page, 'Karima Idrissi');
  await page.goto('/home');
  const saved = page.waitForResponse('**/api/auth/profile');
  await page.getByRole('button', { name: 'العربية' }).click();
  expect((await (await saved).json()).language).toBe('ar');
});
