import {
  cancelOpenJobs,
  expect,
  expectNoSideScroll,
  giveSession,
  sendJob,
  signIn,
  test,
  testUser,
} from './helpers';
import { PHONE } from './playwright.config';

/** The two people of a job, each on a phone, with nothing played by a script. */
test('a customer and a maalem do a whole job together', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const fatima = await signIn(page, 'Fatima Zahra');
  await cancelOpenJobs(request, fatima);
  const id = await sendJob(request, fatima, 150);
  await page.goto(`/jobs/${id}/offers`);

  const context = await browser.newContext({ baseURL, viewport: PHONE, locale: 'fr-FR' });
  await giveSession(context, testUser('Said'));
  const maalem = await context.newPage();
  await maalem.addInitScript(() => localStorage.setItem('maalem.lang', 'fr'));

  // Said offers a visit; Fatima sees it without reloading and accepts
  await maalem.goto(`/maalem/jobs/${id}`);
  await maalem
    .getByRole('button', { name: /visite/i })
    .first()
    .click();
  await maalem.getByRole('button', { name: /^Proposer .*visite/i }).click();
  await expect(maalem.getByRole('heading', { name: 'Votre offre est envoyée' })).toBeVisible();
  const offer = page.getByRole('article', { name: 'Said' });
  await offer.getByRole('button', { name: 'Accepter' }).click();
  await expect(page.getByText('Said arrive dans')).toBeVisible();

  // Said arrives and sends the final price
  await expect(maalem.getByRole('heading', { name: 'Votre offre est acceptée' })).toBeVisible();
  await expectNoSideScroll(maalem);
  await maalem.getByRole('button', { name: 'Je suis arrivé' }).click();
  await expect(maalem.getByRole('heading', { name: 'Vous êtes chez le client' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Said est chez vous' })).toBeVisible();
  await maalem.getByLabel('Pourquoi ce prix').fill('Le tuyau est cassé.');
  await maalem.getByRole('button', { name: /^Envoyer le prix final/ }).click();
  await expect(maalem.getByRole('heading', { name: 'Votre prix est envoyé' })).toBeVisible();

  // Fatima accepts, Said works and finishes
  await expect(page.getByText('Le tuyau est cassé.')).toBeVisible();
  await page.getByRole('button', { name: 'Accepter 150 DH' }).click();
  await maalem.getByRole('button', { name: 'Commencer le travail' }).click();
  await expect(maalem.getByRole('heading', { name: 'Le travail a commencé' })).toBeVisible();
  await maalem.getByRole('button', { name: 'Travail terminé' }).click();
  await maalem.getByRole('button', { name: 'Oui, c’est terminé' }).click();
  await expect(maalem.getByRole('heading', { name: 'Travail terminé' })).toBeVisible();

  // Fatima confirms the amount and rates; Said sees the money
  await expect(page.getByLabel('Montant payé en dirhams')).toHaveValue('150');
  await page.locator('label', { hasText: '5 étoiles' }).click();
  await page.getByRole('button', { name: 'Confirmer et terminer' }).click();
  await expect(page.getByText('Merci pour votre note.')).toBeVisible();
  await expect(maalem.getByRole('heading', { name: 'Travail payé' })).toBeVisible();
  await maalem.goto('/maalem/earnings');
  await expect(maalem.getByText('150').first()).toBeVisible();
  await context.close();
});

test('the chosen maalem cancels: the job is open again', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const omar = await signIn(page, 'Omar Benali');
  await cancelOpenJobs(request, omar);
  const id = await sendJob(request, omar, 150);
  const context = await browser.newContext({
    baseURL,
    viewport: PHONE,
    locale: 'fr-FR',
  });
  await giveSession(context, testUser('Said'));
  const maalem = await context.newPage();
  await maalem.addInitScript(() => localStorage.setItem('maalem.lang', 'fr'));
  await maalem.goto(`/maalem/jobs/${id}`);
  await maalem.getByRole('button', { name: 'Accepter 150 DH' }).click(); // the customer's price
  await maalem.getByRole('button', { name: 'Proposer 150 DH' }).click();
  await expect(maalem.getByRole('heading', { name: 'Votre offre est envoyée' })).toBeVisible();
  await page.goto(`/jobs/${id}/offers`);
  await page
    .getByRole('article', { name: 'Said' })
    .getByRole('button', { name: 'Accepter' })
    .click();
  await maalem.getByRole('button', { name: 'Annuler ce travail' }).click();
  await maalem.getByRole('button', { name: /^Oui/ }).click();
  await expect(
    page.getByText(/Said a annulé\. Votre demande est de nouveau ouverte/),
  ).toBeVisible();
  await context.close();
});
