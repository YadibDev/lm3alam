import {
  cancelOpenJobs,
  expect,
  expectNoFrench,
  fake,
  inArabic,
  sendJob,
  signIn,
  test,
} from './helpers';

/**
 * The maalem side cannot move a job forward yet, so the user does it: "Youssef est arrivé",
 * then "Le travail est terminé" (with a question first), then the amount paid and the stars.
 */
test('the user says the maalem arrived, then that the work is over, then rates', async ({
  page,
  request,
}) => {
  const fatima = await signIn(page, 'Fatima Zahra');
  await cancelOpenJobs(request, fatima);
  const jobId = await sendJob(request, fatima, 180);
  fake('offers', jobId);

  await page.goto(`/jobs/${jobId}/offers`);
  await page
    .getByRole('article', { name: 'Youssef' })
    .getByRole('button', { name: 'Accepter' })
    .click();
  await expect(page.getByText('Youssef arrive dans')).toBeVisible();

  await page.getByRole('button', { name: 'Youssef est arrivé' }).click();
  await expect(page.getByRole('heading', { name: 'Youssef est chez vous' })).toBeVisible();
  await expect(page.locator('.step.now')).toContainText('Sur place');

  // "Pas encore" keeps the job as it is
  await page.getByRole('button', { name: 'Le travail est terminé' }).click();
  await expect(page.getByRole('heading', { name: 'Youssef a fini le travail ?' })).toBeVisible();
  await page.getByRole('button', { name: 'Pas encore' }).click();
  await expect(page.getByRole('heading', { name: 'Youssef est chez vous' })).toBeVisible();

  await page.getByRole('button', { name: 'Le travail est terminé' }).click();
  await page.getByRole('button', { name: 'Oui, c’est terminé' }).click();
  await expect(page.getByRole('heading', { name: /Combien avez-vous payé/ })).toBeVisible();
  await expect(page.getByLabel('Montant payé en dirhams')).toHaveValue('180');
  await page.locator('label', { hasText: '4 étoiles' }).click();
  await page.getByRole('button', { name: 'Confirmer et terminer' }).click();
  await expect(page.getByRole('heading', { name: 'Travail terminé' })).toBeVisible();

  const closed = await (
    await request.get(`/api/v1/jobs/${jobId}`, { headers: fatima.headers })
  ).json();
  expect(closed.status).toBe('closed');
  expect(closed.amount_paid).toBe(180);
  expect(closed.my_rating.stars).toBe(4);
});

/** In Arabic, with a visit: no final price can come from the maalem side, the user writes the amount. */
test('in Arabic, a visit without final price is finished and rated', async ({ page, request }) => {
  const fatima = await signIn(page, 'Fatima Zahra');
  await inArabic(page);
  await cancelOpenJobs(request, fatima);
  const jobId = await sendJob(request, fatima, 200);
  fake('offers', jobId);
  const offers = await (
    await request.get(`/api/v1/jobs/${jobId}/offers`, { headers: fatima.headers })
  ).json();
  const said = offers.find((o: { maalem: { name: string } }) => o.maalem.name === 'Said');
  expect(said.kind).toBe('visit');
  await request.post(`/api/v1/offers/${said.id}/accept`, {
    headers: fatima.headers,
    data: { amount: said.amount },
  });

  await page.goto(`/jobs/${jobId}`);
  await page.getByRole('button', { name: /وصل.*Said/ }).click();
  await expect(page.getByRole('button', { name: 'انتهى العمل' })).toBeVisible();
  await expectNoFrench(page);
  await page.getByRole('button', { name: 'انتهى العمل' }).click();
  await expect(page.getByRole('heading', { name: /هل أنهى.*Said.*العمل؟/ })).toBeVisible();
  await page.getByRole('button', { name: 'نعم، انتهى' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0); // the error of before: "حدث خطأ"

  const amount = page.getByLabel('المبلغ المدفوع بالدرهم');
  await expect(amount).toHaveValue('50'); // the visit; the user writes what they paid
  await amount.fill('250');
  await page.locator('label', { hasText: /5/ }).first().click();
  await page.getByRole('button', { name: /تأكيد/ }).click();
  await expect(page.getByText('شكرًا على تقييمك.')).toBeVisible();

  const closed = await (
    await request.get(`/api/v1/jobs/${jobId}`, { headers: fatima.headers })
  ).json();
  expect(closed.status).toBe('closed');
  expect(closed.amount_paid).toBe(250);
  expect(closed.my_rating.stars).toBe(5);
});
