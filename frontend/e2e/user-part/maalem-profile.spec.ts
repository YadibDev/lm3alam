import type { Locator } from '@playwright/test';

import { COMPUTER, PHONE } from './playwright.config';
import {
  cancelOpenJobs,
  expect,
  expectKeyboardReachesAll,
  expectNoSideScroll,
  fake,
  inArabic,
  sendJob,
  signIn,
  test,
  testUser,
} from './helpers';

// A test that stopped halfway can leave a maalem busy on a job of Fatima: three offers need them all free.
test.beforeEach(({ request }) => cancelOpenJobs(request, testUser('Fatima Zahra')));

/** Nothing (Bouch3ayb) stands on the button: its price can be read and pressed from side to side. */
async function expectNothingOver(button: Locator): Promise<void> {
  await button.page().waitForTimeout(1500); // Bouch3ayb comes a little after the page
  const free = await button.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return [box.left + 14, box.left + box.width / 2, box.right - 14].map((x) => {
      const top = document.elementFromPoint(x, box.top + box.height / 2);
      return top === el || el.contains(top);
    });
  });
  expect(free).toEqual([true, true, true]);
}

test('from an offer to the profile of the maalem, and accept there', async ({ page, request }) => {
  const nadia = await signIn(page, 'Nadia Amrani');
  await cancelOpenJobs(request, nadia);
  const job = await sendJob(request, nadia);
  fake('offers', job);
  await page.goto(`/jobs/${job}/offers`);
  await page.getByRole('link', { name: 'Profil de Said' }).click();

  await expect(page).toHaveURL(/\/maalems\/\d+$/);
  await expect(page.getByRole('heading', { name: 'Said' })).toBeVisible();
  await expect(page.getByText('Plombier à Agadir')).toBeVisible();
  await expect(page.locator('.stat')).toHaveText([
    /sur \d+ avis/,
    /travaux faits/,
    /15 min.*pour arriver/s,
  ]);
  await expect(page.getByText('Il a expliqué le prix avant de commencer.')).toBeVisible();
  const accept = page.getByRole('button', { name: 'Accepter la visite, 50 DH' });
  await expect(accept).toBeVisible();
  await expectNothingOver(accept);
  await expect(page.getByRole('main')).not.toContainText('+212'); // rule 2
  await expectNoSideScroll(page);
  await expectKeyboardReachesAll(page);
  await page.screenshot({ path: 'test-results/maalem-phone.png' });

  // back to the offers, then here again
  await page.getByRole('link', { name: '3 offres' }).click();
  await expect(page).toHaveURL(`/jobs/${job}/offers`);
  await page.getByRole('link', { name: 'Profil de Said' }).click();

  // a new price is shown before it can be accepted
  fake('reprice', job, 'said', 70);
  await page.getByRole('button', { name: 'Accepter la visite, 70 DH' }).click();
  await expect(page).toHaveURL(`/jobs/${job}`);
  await expect(page.getByText('Said arrive dans')).toBeVisible();
  await cancelOpenJobs(request, nadia);
});

test('an old price is refused, and an offer that goes away says so', async ({ page, request }) => {
  const nadia = await signIn(page, 'Nadia Amrani');
  await cancelOpenJobs(request, nadia);
  const job = await sendJob(request, nadia);
  fake('offers', job);
  await page.goto(`/jobs/${job}/offers`);
  await page.getByRole('link', { name: 'Profil de Youssef' }).click();
  await expect(page.getByRole('button', { name: 'Accepter, 180 DH' })).toBeVisible();

  // the page still shows 180 DH while the maalem asks 200
  let old: string | null = null;
  await page.route(`**/api/v1/jobs/${job}/offers`, async (route) => {
    old ??= (await (await route.fetch()).text()).replace('"amount":200', '"amount":180');
    await route.fulfill({ contentType: 'application/json', body: old });
  });
  fake('reprice', job, 'youssef', 200);
  await page.route('**/api/v1/offers/*/accept', async (route) => {
    await page.unroute(`**/api/v1/jobs/${job}/offers`); // from now on the page sees the new price
    await route.continue();
  });
  await page.getByRole('button', { name: 'Accepter, 180 DH' }).click();
  await expect(page.getByRole('alert')).toContainText('Le prix a changé');
  await expect(page).toHaveURL(/\/maalems\//);
  await expect(page.getByRole('button', { name: 'Accepter, 200 DH' })).toBeVisible();

  fake('withdraw', job, 'youssef');
  await expect(page.getByText('Youssef vient de prendre un autre travail.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Accepter/ })).toHaveCount(0);
  await cancelOpenJobs(request, nadia);
});

for (const [screen, size] of Object.entries({ phone: PHONE, computer: COMPUTER })) {
  test(`a profile without an offer, in Arabic, on a ${screen}`, async ({ page, request }) => {
    await page.setViewportSize(size);
    const nadia = await signIn(page, 'Nadia Amrani');
    await inArabic(page);
    await cancelOpenJobs(request, nadia);
    const job = await sendJob(request, nadia);
    fake('offers', job);
    const offers = (await (
      await request.get(`/api/v1/jobs/${job}/offers`, { headers: nadia.headers })
    ).json()) as { maalem: { id: number; name: string } }[];
    const said = offers.find((offer) => offer.maalem.name === 'Said')!.maalem.id;

    await page.goto(`/maalems/${said}`);
    const accept = page.getByRole('button', { name: /قبول الزيارة/ });
    await expect(accept).toBeVisible();
    await expectNothingOver(accept);
    await expectNoSideScroll(page);
    await page.screenshot({ path: `test-results/maalem-ar-${screen}.png`, fullPage: true });

    await cancelOpenJobs(request, nadia);
    await page.reload();
    await expect(page.locator('.stat')).toHaveCount(2); // no time to arrive without an offer
    await expect(page.getByRole('button', { name: /قبول/ })).toHaveCount(0);
    const text = await page.locator('main .who p, main .stats').allInnerTexts();
    expect(text.join(' ').match(/[A-Za-zÀ-ÿ]+/g)).toBeNull();
  });
}

test('a wrong address, and a visitor who is not signed in', async ({ page }) => {
  await page.goto('/maalems/1');
  await expect(page).toHaveURL(/\/login\?next=%2Fmaalems%2F1$/);
  const nadia = await signIn(page, 'Nadia Amrani');
  for (const id of [nadia.id, 999999, 'abc']) {
    await page.goto(`/maalems/${id}`);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('alert').getByRole('link')).toHaveAttribute('href', '/home');
  }
});
