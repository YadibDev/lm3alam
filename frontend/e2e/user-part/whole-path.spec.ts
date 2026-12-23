import type { Browser, Page } from '@playwright/test';

import { PHONE } from './playwright.config';
import {
  cancelOpenJobs,
  TestUser,
  testUser,
  expect,
  fake,
  giveSession,
  jobIdFrom,
  png,
  sendJob,
  signIn,
  test,
} from './helpers';

/**
 * Steps 2 to 4 of docs/user-part.md, on a phone screen, as a person would do them:
 * send a job with a photo, a voice message and 170 DH, sign in, see the offers come without
 * reloading, accept Said, accept his final price, confirm the amount and give 5 stars.
 */
test('the whole path on a phone', async ({ page, request }) => {
  const fatima = testUser('Fatima Zahra');
  await cancelOpenJobs(request, fatima);

  // The first page → Home → Plombier (signed out: the draft waits for the login)
  await page.goto('/');
  await page.getByRole('link', { name: 'Trouver un maalem' }).first().click();
  await expect(page).toHaveURL('/home');
  await page
    .getByRole('link', { name: /Plombier/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/new\/plumber/);

  // Step 1: the problem, a photo, a voice message
  await page.getByRole('button', { name: /Fuite d.eau/ }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'fuite.png',
    mimeType: 'image/png',
    buffer: png(80, 60, [70, 110, 200]),
  });
  await expect(page.getByRole('button', { name: 'Retirer la photo 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer un message vocal' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /Arrêter/ }).click();
  await expect(page.getByRole('button', { name: 'Écouter' })).toBeVisible();
  await page.getByRole('button', { name: 'Continuer' }).click();

  // Step 2: 170 DH with the keyboard on the tape, then send
  const tape = page.getByLabel('Votre prix en dirhams');
  await tape.focus();
  const start = Number(await tape.inputValue());
  const key = start < 170 ? 'ArrowRight' : 'ArrowLeft';
  for (let i = 0; i < Math.abs(170 - start) / 10; i++) await page.keyboard.press(key);
  await expect(tape).toHaveValue('170');
  await page.getByRole('button', { name: /Envoyer à \d+ plombiers/ }).click();

  // The login page keeps the draft and sends it right after
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(page.getByText(/Plombier · Fuite d.eau · 170 DH/)).toBeVisible();
  const next = new URL(page.url()).searchParams.get('next')!;
  const google = page.getByRole('link', { name: 'Continuer avec Google' });
  const link = new URL((await google.getAttribute('href'))!, page.url());
  expect(link.pathname).toBe('/api/auth/google/login');
  expect(link.searchParams.get('next')).toBe(next);
  // Google cannot be used here: the session is set, then the page the server would send back to
  await signIn(page);
  await page.goto(next);
  await expect(page).toHaveURL(/\/jobs\/\d+$/);
  const jobId = jobIdFrom(page);
  await expect(page.getByRole('heading', { name: 'Votre demande est envoyée' })).toBeVisible();
  await expect(page.locator('.price-block .amount, .price-block .num').first()).toContainText(
    '170',
  );

  // After a reload: the same job, the same price, the time left
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Votre demande est envoyée' })).toBeVisible();
  await expect(page.locator('.price-block').first()).toContainText('170');
  await expect(page.getByText(/^(30|29) min$/).first()).toBeVisible();
  const sent = await (
    await request.get(`/api/v1/jobs/${jobId}`, { headers: fatima.headers })
  ).json();
  expect(sent.customer_price).toBe(170);
  expect(sent.media.map((m: { kind: string }) => m.kind).sort()).toEqual(['photo', 'voice']);

  // Step 3: three offers come without reloading the page
  fake('offers', jobId);
  await expect(page.getByRole('link', { name: /3\s*offres pour votre fuite d.eau/ })).toBeVisible({
    timeout: 8000,
  });
  await page.getByRole('link', { name: /3\s*offres pour votre fuite d.eau/ }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  await page
    .getByRole('article', { name: 'Said' })
    .getByRole('button', { name: 'Accepter' })
    .click();
  await expect(page.getByText('Said arrive dans')).toBeVisible();
  await expect(page.getByText(/Visite acceptée\s*:\s*50 DH/)).toBeVisible();

  // Step 4: Said is there and sends 250 DH; Fatima accepts
  fake('arrive', jobId);
  fake('price', jobId, 250, '--reason', 'Le tuyau est cassé.');
  await expect(page.getByRole('heading', { name: /Acceptez-vous le prix final/ })).toBeVisible({
    timeout: 8000,
  });
  await page.getByRole('button', { name: 'Accepter 250 DH' }).click();
  await expect(page.getByRole('heading', { name: 'Said est chez vous' })).toBeVisible();

  fake('start', jobId);
  fake('finish', jobId);
  await expect(page.getByRole('heading', { name: /Combien avez-vous payé/ })).toBeVisible({
    timeout: 8000,
  });
  await expect(page.getByLabel('Montant payé en dirhams')).toHaveValue('250');
  await page.locator('label', { hasText: '5 étoiles' }).click();
  await page
    .getByLabel('Un mot pour les autres clients')
    .fill('Il a tout expliqué avant de commencer.');
  await page.getByRole('button', { name: 'Confirmer et terminer' }).click();
  await expect(page.getByRole('heading', { name: 'Travail terminé' })).toBeVisible();
  await expect(page.getByText('Merci pour votre note.')).toBeVisible();

  const closed = await (
    await request.get(`/api/v1/jobs/${jobId}`, { headers: fatima.headers })
  ).json();
  expect(closed.status).toBe('closed');
  expect(closed.amount_paid).toBe(250);
  expect(closed.my_rating.stars).toBe(5);
});

/** Rule 10: two people press "Accepter" on the same maalem at the same time: one wins. */
test('two users accept the same maalem: one winner', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const fatima = await signIn(page, 'Fatima Zahra');
  const omar = testUser('Omar Benali');
  await cancelOpenJobs(request, fatima);
  await cancelOpenJobs(request, omar);
  const jobA = await sendJob(request, fatima);
  const jobB = await sendJob(request, omar);
  fake('offers', jobA);
  fake('offers', jobB);

  const other = await phonePage(browser, baseURL!, omar);
  await page.goto(`/jobs/${jobA}/offers`);
  await other.goto(`/jobs/${jobB}/offers`);
  const acceptA = page
    .getByRole('article', { name: 'Said' })
    .getByRole('button', { name: 'Accepter' });
  const acceptB = other
    .getByRole('article', { name: 'Said' })
    .getByRole('button', { name: 'Accepter' });
  await expect(acceptA).toBeVisible();
  await expect(acceptB).toBeVisible();

  await Promise.all([acceptA.click(), acceptB.click()]);

  const won = async (p: Page) =>
    (await p.getByText('Said arrive dans').isVisible()) || /\/jobs\/\d+$/.test(p.url());
  await expect
    .poll(async () => [await won(page), await won(other)].filter(Boolean).length, {
      timeout: 10_000,
    })
    .toBe(1);
  const loser = (await won(page)) ? other : page;
  await expect(loser.getByText('Said vient de prendre un autre travail.')).toBeVisible();
  await expect(loser.getByRole('article', { name: 'Said' })).toHaveCount(0);
  await other.context().close();
});

async function phonePage(browser: Browser, baseURL: string, user: TestUser): Promise<Page> {
  const context = await browser.newContext({
    baseURL,
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    locale: 'fr-FR',
    timezoneId: 'Africa/Casablanca',
  });
  await context.route(/tile\.openstreetmap\.org/, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: png(1, 1, [218, 226, 236]) }),
  );
  await giveSession(context, user);
  return context.newPage();
}
