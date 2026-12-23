import { COMPUTER, PHONE } from './playwright.config';
import {
  cancelOpenJobs,
  expect,
  expectKeyboardReachesAll,
  expectLabelledFields,
  expectNoSideScroll,
  sendJob,
  signIn,
  test,
} from './helpers';

for (const [screen, size] of Object.entries({ phone: PHONE, computer: COMPUTER })) {
  test(`the account page on a ${screen}: jobs, information, language`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize(size);
    const nadia = await signIn(page, 'Nadia Amrani');
    await cancelOpenJobs(request, nadia);
    await sendJob(request, nadia);
    await cancelOpenJobs(request, nadia); // one cancelled job
    const open = await sendJob(request, nadia);
    await page.goto('/account');

    // the job of now first, then the cancelled one, then the paid ones
    const jobs = page.locator('.jobs .job');
    await expect(jobs.first()).toHaveAttribute('href', `/jobs/${open}`);
    const words = page.locator('.jobs .word');
    await expect(words.nth(0)).toHaveText('En cours');
    await expect(words.nth(1)).toHaveText('Annulée');
    await expect(page.locator('.jobs .price').first()).toContainText('DH');
    if (screen === 'phone') {
      await expect(jobs).toHaveCount(5);
      await page.screenshot({ path: 'test-results/account-short-phone.png', fullPage: true });
      await page.getByRole('button', { name: 'Voir tous mes travaux' }).click();
    }
    await expect(jobs.nth(5)).toBeVisible(); // more than five: the list redraws after the press
    await expectNoSideScroll(page);
    await expectKeyboardReachesAll(page);
    await page.screenshot({ path: `test-results/account-${screen}.png` });

    // a wrong number is refused, a good one is saved and shown
    await page.getByRole('button', { name: 'Modifier mes informations' }).click();
    const phone = page.getByLabel('Numéro de téléphone');
    await expect(phone).toHaveValue(/^6 /);
    await expectLabelledFields(page);
    await phone.click({ clickCount: 3 });
    await page.keyboard.type('12');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText(/Écrivez un numéro marocain/)).toBeVisible();
    await page.screenshot({ path: `test-results/account-edit-${screen}.png` });
    await phone.click({ clickCount: 3 });
    await page.keyboard.type('0677889900');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.locator('.who .phone')).toHaveText('+212 6 77 88 99 00');

    // the language, kept in the account
    await page.getByRole('button', { name: /Langue/ }).click();
    const saved = page.waitForResponse('**/api/auth/profile');
    await page.getByRole('dialog').getByRole('button', { name: 'العربية' }).click();
    expect(await (await saved).json()).toMatchObject({ language: 'ar', phone: '+212677889900' });
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const latin = await page.locator('.settings').innerText();
    expect(latin.match(/[A-Za-zÀ-ÿ]+/g)).toBeNull();
    await expectNoSideScroll(page);
    await page.screenshot({ path: `test-results/account-jobs-ar-${screen}.png` });

    // a row opens the job
    await jobs.first().click();
    await expect(page).toHaveURL(`/jobs/${open}`);
  });
}

test('without jobs, the account page leads to the home page', async ({ page }) => {
  await signIn(page, 'Fatima Zahra');
  await page.route('**/api/v1/jobs?*', (route) => route.fulfill({ json: [] }));
  await page.goto('/account');
  await page.getByRole('link', { name: 'Trouver un maalem' }).click();
  await expect(page).toHaveURL('/home'); // `/` is the first page; someone signed in goes on to /home
});
