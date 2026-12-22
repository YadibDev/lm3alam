import type { APIRequestContext, Page } from '@playwright/test';
import path from 'node:path';

import { COMPUTER } from './playwright.config';
import {
  cancelOpenJobs,
  DevUser,
  expect,
  expectKeyboardReachesAll,
  expectLabelledFields,
  expectNoFrench,
  expectNoSideScroll,
  fake,
  inArabic,
  sendJob,
  signIn,
  test,
} from './helpers';

/**
 * Section 12: a picture of each page at 390×844 and 1440×900, saved in e2e/user-part/screens/
 * with the names of the design pictures (design/mobile, design/desktop) to compare them:
 * in French in mobile/ and desktop/, in Arabic in ar-mobile/ and ar-desktop/.
 * On each page: no sideways scrolling at 360px, every field has a label, Tab reaches every button,
 * and in Arabic no French word left.
 */

const SCREENS = path.join(__dirname, 'screens');

type Language = 'fr' | 'ar';
type Device = 'mobile' | 'desktop';

/** What the walk looks for on the pages, in each language. */
const WORDS: Record<Language, Record<string, string | RegExp>> = {
  fr: {
    plumber: /Plombier/,
    leak: /Fuite d.eau/,
    next: 'Continuer',
    change: 'Changer',
    placeTitle: 'Où est la maison\u00a0?',
    close: 'Fermer',
    sendTo: /Envoyer à \d+ plombiers/,
    sent: 'Votre demande est envoyée',
    offersCame: /3\s*offres pour/,
    saidComing: 'Said arrive dans',
    finalPrice: /Acceptez-vous le prix final/,
    paid: /Combien avez-vous payé/,
    closed: 'Travail terminé',
  },
  ar: {
    plumber: /سبّاك/,
    leak: /تسرّب الماء/,
    next: 'متابعة',
    change: 'تغيير',
    placeTitle: 'أين يوجد المنزل؟',
    close: 'إغلاق',
    sendTo: /إرسال إلى \d+ سبّاك/,
    sent: 'تم إرسال طلبك',
    offersCame: /3\s*عروض ل/,
    saidComing: '\u2068Said\u2069 خلال',
    finalPrice: /هل تقبل الثمن النهائي/,
    paid: /كم دفعت/,
    closed: 'انتهى العمل',
  },
};

async function check(
  page: Page,
  language: Language,
  device: Device,
  name: string,
  within = 'body',
): Promise<void> {
  const folder = language === 'fr' ? device : `${language}-${device}`;
  await page.mouse.move(0, 0); // no button under the mouse in the picture
  await page.screenshot({
    path: path.join(SCREENS, folder, `${name}.png`),
    animations: 'disabled',
  });
  await expectLabelledFields(page);
  await expectKeyboardReachesAll(page, within);
  if (language === 'ar') await expectNoFrench(page);
  if (device === 'mobile') {
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 360, height: 780 });
    await expectNoSideScroll(page);
    await page.setViewportSize(size);
  }
}

async function walk(
  page: Page,
  request: APIRequestContext,
  user: DevUser,
  language: Language,
  device: Device,
): Promise<void> {
  const w = WORDS[language];
  const headers = { 'X-Dev-User': String(user.id) };
  const job = async (id: number) => (await request.get(`/api/v1/jobs/${id}`, { headers })).json();

  await cancelOpenJobs(request, user);
  await page.goto('/');
  await expect(page.getByRole('link', { name: w['plumber'] }).first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');
  await check(page, language, device, 'home');

  await page.goto('/new/plumber');
  await page.getByRole('button', { name: w['leak'] }).click();
  if (device === 'mobile') {
    await check(page, language, device, 'new-job-problem');
    await page.getByRole('button', { name: w['next'] }).click();
    await expect(page.getByRole('button', { name: w['sendTo'] })).toBeVisible();
    await check(page, language, device, 'new-job-price');
  } else {
    await expect(page.getByRole('button', { name: w['sendTo'] })).toBeVisible();
    await check(page, language, device, 'new-job');
  }

  // The place window (not in the design pictures: a big map, no list)
  await page.getByRole('button', { name: w['change'], exact: true }).click();
  const sheet = page.getByRole('dialog', { name: w['placeTitle'] });
  await expect(sheet.locator('.leaflet-marker-icon')).toBeVisible();
  await check(page, language, device, 'new-job-place', 'dialog[open]');
  await sheet.getByRole('button', { name: w['close'], exact: true }).click();
  await expect(sheet).toBeHidden();

  const id = await sendJob(request, user, 150);
  await page.goto(`/jobs/${id}`);
  await expect(page.getByRole('heading', { name: w['sent'] })).toBeVisible();
  await check(page, language, device, 'sent');

  fake('offers', id);
  await expect(page.getByRole('link', { name: w['offersCame'] })).toBeVisible({ timeout: 8000 });
  await check(page, language, device, 'sent-offers-arrived');

  await page.goto(`/jobs/${id}/offers`);
  await expect(page.getByRole('article')).toHaveCount(3);
  await check(page, language, device, 'offers');

  const said = (
    (await (await request.get(`/api/v1/jobs/${id}/offers`, { headers })).json()) as {
      id: number;
      amount: number;
      maalem: { name: string };
    }[]
  ).find((offer) => offer.maalem.name === 'Said')!;
  await request.post(`/api/v1/offers/${said.id}/accept`, {
    headers,
    data: { amount: said.amount },
  });
  await page.goto(`/jobs/${id}`);
  await expect(page.getByText(w['saidComing'])).toBeVisible();
  if (device === 'desktop') {
    // the phone number is read from left to right, in Arabic too
    await expect(page.locator('[dir=ltr]', { hasText: /^\+212[\d ]+$/ })).toBeVisible();
  }
  await check(page, language, device, 'on-the-way');

  fake('arrive', id);
  fake('price', id, 250, '--reason', 'Le tuyau sous l’évier est cassé. Je dois le remplacer.');
  await expect(page.getByRole('heading', { name: w['finalPrice'] })).toBeVisible({ timeout: 8000 });
  await check(page, language, device, 'final-price');

  const pending = (await job(id)).pending_price;
  await request.post(`/api/v1/price-changes/${pending.id}/accept`, {
    headers,
    data: { amount: pending.amount },
  });
  fake('start', id);
  fake('finish', id);
  await expect(page.getByRole('heading', { name: w['paid'] })).toBeVisible({ timeout: 8000 });
  await check(page, language, device, 'finish');

  await request.post(`/api/v1/jobs/${id}/confirm`, { headers, data: { amount_paid: 250 } });
  await page.reload();
  await expect(page.getByRole('heading', { name: w['closed'] })).toBeVisible();
  await check(page, language, device, 'closed');
}

test('every page on a phone (390×844, and 360px wide)', async ({ page, request }) => {
  const user = await signIn(page, 'Fatima Zahra');
  await walk(page, request, user, 'fr', 'mobile');
});

test('every page on a phone, in Arabic', async ({ page, request }) => {
  const user = await signIn(page, 'Fatima Zahra');
  await inArabic(page);
  await walk(page, request, user, 'ar', 'mobile');
});

test.describe('computer', () => {
  test.use({ viewport: COMPUTER, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('every page on a computer (1440×900)', async ({ page, request }) => {
    const user = await signIn(page, 'Fatima Zahra');
    await walk(page, request, user, 'fr', 'desktop');
  });

  test('every page on a computer, in Arabic', async ({ page, request }) => {
    const user = await signIn(page, 'Fatima Zahra');
    await inArabic(page);
    await walk(page, request, user, 'ar', 'desktop');
  });
});
