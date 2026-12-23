import type { APIRequestContext } from '@playwright/test';

import {
  cancelOpenJobs,
  TestUser,
  expect,
  fake,
  jobIdFrom,
  sendJob,
  signIn,
  test,
} from './helpers';

/** The problem table of docs/user-part.md (section 5), each line on a phone screen. */

let user: TestUser;

test.beforeEach(async ({ page, request }) => {
  user = await signIn(page, 'Nadia Amrani');
  await cancelOpenJobs(request, user);
});

async function acceptOffer(request: APIRequestContext, jobId: number, name: string): Promise<void> {
  const headers = user.headers;
  const offers = (await (
    await request.get(`/api/v1/jobs/${jobId}/offers`, { headers })
  ).json()) as {
    id: number;
    amount: number;
    maalem: { name: string };
  }[];
  const offer = offers.find((one) => one.maalem.name === name)!;
  const response = await request.post(`/api/v1/offers/${offer.id}/accept`, {
    headers,
    data: { amount: offer.amount },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

test('a second open job is refused with a clear sentence', async ({ page, request }) => {
  const first = await sendJob(request, user);
  await page.goto('/new/plumber');
  await page.getByRole('button', { name: /Fuite d.eau/ }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: /Envoyer/ }).click();
  await expect(page.getByText('Vous avez déjà une demande ouverte.')).toBeVisible();
  await page.getByRole('link', { name: 'Voir ma demande' }).click();
  await expect(page).toHaveURL(new RegExp(`/jobs/${first}$`));
});

test('no offer after 5 minutes: "sous le prix habituel" only when it is true', async ({
  page,
  request,
}) => {
  // the usual price of a leak is 100 to 200 DH (stand-in data)
  const cheap = await sendJob(request, user, 80);
  fake('age', cheap, 6);
  await page.goto(`/jobs/${cheap}`);
  await expect(page.getByRole('heading', { name: 'Pas encore d’offre' })).toBeVisible();
  await expect(page.getByText('Votre prix est sous le prix habituel.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Envoyer ce prix/ })).toBeDisabled();

  await cancelOpenJobs(request, user);
  const fair = await sendJob(request, user, 150);
  fake('age', fair, 6);
  await page.goto(`/jobs/${fair}`);
  await expect(page.getByRole('heading', { name: 'Pas encore d’offre' })).toBeVisible();
  await expect(page.getByText('Votre prix est sous le prix habituel.')).toHaveCount(0);
  // a new price is sent from this page
  await page.getByRole('button', { name: 'Monter de 10 dirhams' }).click();
  await page.getByRole('button', { name: /Envoyer ce prix\s*:\s*160 DH/ }).click();
  await expect
    .poll(
      async () =>
        (
          await (
            await request.get(`/api/v1/jobs/${fair}`, {
              headers: user.headers,
            })
          ).json()
        ).customer_price,
    )
    .toBe(160);
});

test('an offer is taken while the user looks at the list', async ({ page, request }) => {
  const jobId = await sendJob(request, user);
  fake('offers', jobId);
  await page.goto(`/jobs/${jobId}/offers`);
  await expect(page.getByRole('article')).toHaveCount(3);
  fake('take', jobId, 'youssef');
  await expect(page.getByText('Youssef vient de prendre un autre travail.')).toBeVisible({
    timeout: 8000,
  });
  await expect(page.getByRole('article')).toHaveCount(2);
});

test('a new offer comes at the bottom; the list is sorted only when the user asks', async ({
  page,
  request,
}) => {
  const jobId = await sendJob(request, user);
  fake('offers', jobId);
  await page.goto(`/jobs/${jobId}/offers`);
  const names = () =>
    page
      .getByRole('article')
      .evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')));
  await expect.poll(names).toEqual(['Youssef', 'Said', 'Hassan']); // Arrivée: 10, 15, 25 min
  await page.getByRole('button', { name: 'Prix' }).click();
  await expect.poll(names).toEqual(['Said', 'Hassan', 'Youssef']); // 50, 150, 180 DH
  fake('reprice', jobId, 'youssef', 40);
  await expect(page.getByRole('article', { name: 'Youssef' })).toContainText('40', {
    timeout: 8000,
  });
  await expect.poll(names).toEqual(['Said', 'Hassan', 'Youssef']); // not moved by itself
});

test('the price shown changed: nothing is accepted, the new price is shown', async ({
  page,
  request,
}) => {
  const jobId = await sendJob(request, user);
  fake('offers', jobId);
  // The page keeps getting the first list until "Accepter" is sent: it cannot see the change before
  // the press (else the live update of the new price shows it at once).
  let first: string | null = null;
  let pressed = false;
  page.on('request', (sent) => {
    if (sent.url().endsWith('/accept')) pressed = true;
  });
  await page.route('**/api/v1/jobs/*/offers', async (route) => {
    if (first && !pressed)
      return route.fulfill({ status: 200, contentType: 'application/json', body: first });
    const response = await route.fetch();
    first ??= await response.text();
    return route.fulfill({ response });
  });
  await page.goto(`/jobs/${jobId}/offers`);
  await expect(page.getByRole('article', { name: 'Said' })).toContainText('50');
  fake('reprice', jobId, 'said', 70);
  await page
    .getByRole('article', { name: 'Said' })
    .getByRole('button', { name: 'Accepter' })
    .click();
  await expect(
    page.getByText('Le prix a changé. Regardez le nouveau prix avant d’accepter.'),
  ).toBeVisible();
  await expect(page.getByRole('article', { name: 'Said' })).toContainText('70');
  await expect(page).toHaveURL(/\/offers$/);
});

test('the maalem is 20 minutes late: the user sends the job again', async ({ page, request }) => {
  const jobId = await sendJob(request, user);
  fake('offers', jobId);
  await acceptOffer(request, jobId, 'Youssef');
  fake('late', jobId, 25);
  await page.goto(`/jobs/${jobId}`);
  await expect(page.getByRole('heading', { name: 'Youssef a 25 minutes de retard' })).toBeVisible();
  await page.getByRole('button', { name: 'Chercher un autre plombier' }).click();
  await expect(page.getByRole('heading', { name: 'Votre demande est envoyée' })).toBeVisible();
  await expect(page.getByText('Youssef ne vient plus.', { exact: false })).toBeVisible();
  await expect(page.getByText('30 min').first()).toBeVisible();
});

test('the maalem cancels: the job opens again for 30 minutes', async ({ page, request }) => {
  const jobId = await sendJob(request, user);
  fake('offers', jobId);
  await acceptOffer(request, jobId, 'Hassan');
  await page.goto(`/jobs/${jobId}`);
  await expect(page.getByText('Hassan arrive dans')).toBeVisible();
  fake('cancel', jobId);
  await expect(
    page.getByText(/Hassan a annulé\. Votre demande est de nouveau ouverte/),
  ).toBeVisible({ timeout: 8000 });
  await expect(page.getByText('30 min').first()).toBeVisible();
});

test('nobody was chosen in time: the user sends it again', async ({ page, request }) => {
  const jobId = await sendJob(request, user);
  fake('expire', jobId);
  await page.goto(`/jobs/${jobId}`);
  await expect(
    page.getByText('Personne n’a été choisi en 30 minutes. Votre demande est fermée.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Envoyer à nouveau' }).click();
  await expect(page).not.toHaveURL(new RegExp(`/jobs/${jobId}$`));
  await expect(page.getByRole('heading', { name: 'Votre demande est envoyée' })).toBeVisible();
  expect(jobIdFrom(page)).toBeGreaterThan(jobId);
});

test('the user cancels a job with a maalem: a reason is asked', async ({ page, request }) => {
  const jobId = await sendJob(request, user);
  fake('offers', jobId);
  await acceptOffer(request, jobId, 'Hassan');
  await page.goto(`/jobs/${jobId}`);
  await page.getByRole('button', { name: 'Annuler ce travail' }).click();
  await page.getByRole('button', { name: 'Oui, annuler' }).click();
  await expect(page.getByText('Choisissez une raison.')).toBeVisible();
  await page.getByLabel('J’ai trouvé quelqu’un d’autre').check();
  await page.getByRole('button', { name: 'Oui, annuler' }).click();
  await expect(page.getByText('Vous avez annulé cette demande.')).toBeVisible();
});

test('the connection is lost, then comes back', async ({ page, request }) => {
  const jobId = await sendJob(request, user);
  await page.goto(`/jobs/${jobId}`);
  await expect(page.getByRole('heading', { name: 'Votre demande est envoyée' })).toBeVisible();
  // The whole connection: the live updates too, else the page asks only every 30 s (base/job-changes.ts).
  await page.context().setOffline(true);
  await expect(page.getByText('Connexion perdue. On réessaie.')).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole('heading', { name: 'Votre demande est envoyée' })).toBeVisible(); // the last view stays
  await page.context().setOffline(false);
  await expect(page.getByText('Connexion perdue. On réessaie.')).toHaveCount(0, { timeout: 8000 });
});

/** The open jobs of the user: what the server really has, whatever the page showed. */
async function openJobs(request: APIRequestContext): Promise<number[]> {
  const response = await request.get('/api/v1/jobs?state=active', { headers: user.headers });
  const jobs = (await response.json()) as { id: number; status: string }[];
  return jobs.filter((job) => job.status === 'open').map((job) => job.id);
}

test('a request sent without connection waits, then leaves when the connection is back', async ({
  page,
  request,
}) => {
  await page.goto('/new/plumber');
  await page.getByRole('button', { name: /Fuite d.eau/ }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.context().setOffline(true);
  await page.getByRole('button', { name: /Envoyer/ }).click();
  await expect(page.locator('.send-error')).toHaveText('Connexion perdue. On réessaie.');
  await expect(page).toHaveURL(/\/new\/plumber/); // the request is kept, nothing to type again
  expect(await openJobs(request)).toEqual([]);

  await page.context().setOffline(false); // nobody presses anything
  await expect(page).toHaveURL(/\/jobs\/\d+$/, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Votre demande est envoyée' })).toBeVisible();
  expect(await openJobs(request)).toEqual([Number(/\/jobs\/(\d+)$/.exec(page.url())![1])]);
});

test('the answer to a request is lost: it is sent again, and the server keeps one job', async ({
  page,
  request,
}) => {
  let first = true;
  await page.route('**/api/v1/jobs', async (route) => {
    if (route.request().method() !== 'POST' || !first) return route.continue();
    first = false;
    await route.fetch(); // the server makes the job...
    return route.abort('internetdisconnected'); // ...but the answer never comes back
  });
  await page.goto('/new/plumber');
  await page.getByRole('button', { name: /Fuite d.eau/ }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: /Envoyer/ }).click();
  await expect(page.locator('.send-error')).toHaveText('Connexion perdue. On réessaie.');

  await expect(page).toHaveURL(/\/jobs\/\d+$/, { timeout: 20_000 });
  const shown = Number(/\/jobs\/(\d+)$/.exec(page.url())![1]);
  expect(await openJobs(request)).toEqual([shown]); // the same job, not a second one
});

test('a page that cannot load says so and can try again', async ({ page, request }) => {
  const jobId = await sendJob(request, user);
  await page.route('**/api/v1/jobs/*', (route) => route.fulfill({ status: 500, body: '{}' }));
  await page.goto(`/jobs/${jobId}`);
  await expect(page.getByRole('alert')).toContainText('Un problème est arrivé. Réessayez.');
  await page.unroute('**/api/v1/jobs/*');
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByRole('heading', { name: 'Votre demande est envoyée' })).toBeVisible();

  await page.goto('/jobs/999999');
  await expect(page.getByRole('alert')).toContainText('Cette page n’existe pas.');
  await expect(page.getByRole('link', { name: 'Retour à l’accueil' })).toBeVisible();
});
