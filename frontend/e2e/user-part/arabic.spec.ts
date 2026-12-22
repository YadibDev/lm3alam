import {
  cancelOpenJobs,
  expect,
  expectNoFrench,
  fake,
  inArabic,
  jobIdFrom,
  sendJob,
  signIn,
  test,
} from './helpers';

/**
 * The Arabic pages: the switch on the home page, right to left, the names from the server
 * in Arabic, a whole job in Arabic with no French left, and the cancel reason still sent in French.
 */

/** A name as the Arabic texts write it: between invisible isolate marks, so it keeps its place. */
const NAME = (name: string) => `\u2068${name}\u2069`;

test('the home page switches to Arabic and back, and remembers it', async ({ page }) => {
  const html = page.locator('html');
  await page.goto('/');
  await expect(html).toHaveAttribute('lang', 'fr');
  await expect(html).toHaveAttribute('dir', 'ltr');

  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(html).toHaveAttribute('lang', 'ar');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'عن أيّ معلّم تبحث؟' })).toBeVisible();
  await expect(page.getByRole('link', { name: /سبّاك/ }).first()).toBeVisible();
  await expectNoFrench(page);

  await page.reload();
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'عن أيّ معلّم تبحث؟' })).toBeVisible();

  await page.getByRole('button', { name: 'Français' }).click();
  await expect(html).toHaveAttribute('lang', 'fr');
  await expect(html).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('link', { name: /Plombier/ }).first()).toBeVisible();
});

test('/ar and /fr choose the language and open the home page', async ({ page }) => {
  await page.goto('/ar');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'عن أيّ معلّم تبحث؟' })).toBeVisible();

  await page.goto('/fr');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('link', { name: /Plombier/ }).first()).toBeVisible();
});

test('a whole job in Arabic on a phone, with no French left', async ({ page, request }) => {
  const fatima = await signIn(page, 'Fatima Zahra');
  await inArabic(page);
  await cancelOpenJobs(request, fatima);

  // Home → سبّاك → the problem
  await page.goto('/');
  await page.getByRole('link', { name: /سبّاك/ }).first().click();
  await expect(page).toHaveTitle('طلب جديد · maalem');
  await page.getByRole('button', { name: 'تسرّب الماء' }).click();
  await expectNoFrench(page);
  await page.getByRole('button', { name: 'متابعة' }).click();

  // The price: the usual price in Arabic; the tape stays left to right (→ is more)
  await expect(page.getByText('الثمن المعتاد لتسرّب الماء: من 100 إلى 200 درهم')).toBeVisible();
  const tape = page.getByLabel('ثمنك بالدرهم');
  await tape.focus();
  const start = Number(await tape.inputValue());
  await page.keyboard.press('ArrowRight');
  await expect(tape).toHaveValue(String(start + 10));
  await expect(tape).toHaveAttribute('aria-valuetext', `${start + 10} درهم`);
  await expectNoFrench(page);
  await page.getByRole('button', { name: /^إرسال إلى \d+ سبّاك/ }).click();

  // Sent; the offers come; Said
  await expect(page).toHaveURL(/\/jobs\/\d+$/);
  const id = jobIdFrom(page);
  await expect(page.getByRole('heading', { name: 'تم إرسال طلبك' })).toBeVisible();
  await expectNoFrench(page);
  fake('offers', id);
  const offers = page.getByRole('link', { name: /3\s*عروض لتسرّب الماء/ });
  await expect(offers).toBeVisible({ timeout: 8000 });
  await offers.click();
  await expect(page.getByRole('article')).toHaveCount(3);
  await expect(page).toHaveTitle('العروض · maalem');
  const said = page.getByRole('article', { name: 'Said' });
  await expect(said).toContainText('للزيارة');
  await expect(said).toContainText('يصل خلال 15 دقيقة');
  await expectNoFrench(page);
  await said.getByRole('button', { name: 'قبول' }).click();

  // On the way: the name keeps its place in the sentence
  await expect(page.getByText(`يصل ${NAME('Said')} خلال`)).toBeVisible();
  await expect(page.getByRole('link', { name: `اتصل بـ${NAME('Said')}` })).toHaveAttribute(
    'href',
    /^tel:\+212/,
  );
  await expectNoFrench(page);

  // The final price (the maalem's own words stay as he wrote them)
  fake('arrive', id);
  fake('price', id, 250, '--reason', 'Le tuyau est cassé.');
  await expect(page.getByRole('heading', { name: 'هل تقبل الثمن النهائي؟' })).toBeVisible({
    timeout: 8000,
  });
  await expect(page.getByText('Le tuyau est cassé.')).toHaveAttribute('dir', 'auto');
  await expectNoFrench(page);
  await page.getByRole('button', { name: 'قبول 250 درهم' }).click();
  await expect(page.getByRole('heading', { name: `${NAME('Said')} في منزلك` })).toBeVisible();

  // Finished: the amount, 5 stars, a word in Arabic
  fake('start', id);
  fake('finish', id);
  await expect(page.getByRole('heading', { name: 'كم دفعت؟' })).toBeVisible({ timeout: 8000 });
  await expect(page.getByLabel('المبلغ المدفوع بالدرهم')).toHaveValue('250');
  await page.locator('label', { hasText: '5 نجمات' }).click();
  await page.getByLabel('كلمة للزبناء الآخرين').fill('عمل نظيف وسريع');
  await expectNoFrench(page);
  await page.getByRole('button', { name: 'تأكيد وإنهاء' }).click();
  await expect(page.getByRole('heading', { name: 'انتهى العمل' })).toBeVisible();
  await expect(page.getByText('شكرًا على تقييمك.')).toBeVisible();
  await expectNoFrench(page);

  const closed = await (
    await request.get(`/api/v1/jobs/${id}`, { headers: { 'X-Dev-User': String(fatima.id) } })
  ).json();
  expect(closed.status).toBe('closed');
  expect(closed.my_rating.stars).toBe(5);
  expect(closed.my_rating.comment).toBe('عمل نظيف وسريع');
});

test('a reason chosen in Arabic is sent to the server in French', async ({ page, request }) => {
  const fatima = await signIn(page, 'Fatima Zahra');
  await inArabic(page);
  await cancelOpenJobs(request, fatima);
  const headers = { 'X-Dev-User': String(fatima.id) };
  const id = await sendJob(request, fatima, 150);
  fake('offers', id);
  const offers = (await (await request.get(`/api/v1/jobs/${id}/offers`, { headers })).json()) as {
    id: number;
    amount: number;
  }[];
  await request.post(`/api/v1/offers/${offers[0].id}/accept`, {
    headers,
    data: { amount: offers[0].amount },
  });

  await page.goto(`/jobs/${id}`);
  await page.getByRole('button', { name: 'إلغاء هذا العمل' }).first().click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: 'إلغاء هذا العمل؟' })).toBeVisible();
  await expectNoFrench(page);
  await sheet.getByText('المعلّم متأخّر').click();
  const sent = page.waitForRequest(
    (r) => r.method() === 'POST' && r.url().endsWith(`/jobs/${id}/cancel`),
  );
  await sheet.getByRole('button', { name: 'نعم، ألغِه' }).click();
  expect((await sent).postDataJSON().reason).toBe('Le maalem est en retard');
  await expect(page.getByText('لقد ألغيت هذا الطلب.')).toBeVisible();
});
