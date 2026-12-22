import type { APIRequestContext, Page } from '@playwright/test';
import path from 'node:path';

import { COMPUTER } from './playwright.config';
import {
  cancelOpenJobs,
  DevUser,
  expect,
  expectKeyboardReachesAll,
  expectLabelledFields,
  expectNoSideScroll,
  fake,
  sendJob,
  signIn,
  test,
} from './helpers';

/**
 * Section 12: a picture of each page at 390×844 and 1440×900, saved in e2e/user-part/screens/
 * with the names of the design pictures (design/mobile, design/desktop) to compare them.
 * On each page: no sideways scrolling at 360px, every field has a label, Tab reaches every button.
 */

const SCREENS = path.join(__dirname, 'screens');

async function check(page: Page, folder: string, name: string): Promise<void> {
  await page.mouse.move(0, 0); // no button under the mouse in the picture
  await page.screenshot({ path: path.join(SCREENS, folder, `${name}.png`), animations: 'disabled' });
  await expectLabelledFields(page);
  await expectKeyboardReachesAll(page);
  if (folder === 'mobile') {
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 360, height: 780 });
    await expectNoSideScroll(page);
    await page.setViewportSize(size);
  }
}

async function walk(page: Page, request: APIRequestContext, user: DevUser, folder: 'mobile' | 'desktop'): Promise<void> {
  const headers = { 'X-Dev-User': String(user.id) };
  const job = async (id: number) => (await request.get(`/api/v1/jobs/${id}`, { headers })).json();

  await cancelOpenJobs(request, user);
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Plombier/ }).first()).toBeVisible();
  await check(page, folder, 'home');

  await page.goto('/new/plumber');
  await page.getByRole('button', { name: /Fuite d.eau/ }).click();
  if (folder === 'mobile') {
    await check(page, folder, 'new-job-problem');
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.getByRole('button', { name: /Envoyer à \d+ plombiers/ })).toBeVisible();
    await check(page, folder, 'new-job-price');
  } else {
    await expect(page.getByRole('button', { name: /Envoyer à \d+ plombiers/ })).toBeVisible();
    await check(page, folder, 'new-job');
  }

  const id = await sendJob(request, user, 150);
  await page.goto(`/jobs/${id}`);
  await expect(page.getByRole('heading', { name: 'Votre demande est envoyée' })).toBeVisible();
  await check(page, folder, 'sent');

  fake('offers', id);
  await expect(page.getByRole('link', { name: /3\s*offres pour/ })).toBeVisible({ timeout: 8000 });
  await check(page, folder, 'sent-offers-arrived');

  await page.goto(`/jobs/${id}/offers`);
  await expect(page.getByRole('article')).toHaveCount(3);
  await check(page, folder, 'offers');

  const said = ((await (await request.get(`/api/v1/jobs/${id}/offers`, { headers })).json()) as { id: number; amount: number; maalem: { name: string } }[]).find(
    (offer) => offer.maalem.name === 'Said',
  )!;
  await request.post(`/api/v1/offers/${said.id}/accept`, { headers, data: { amount: said.amount } });
  await page.goto(`/jobs/${id}`);
  await expect(page.getByText('Said arrive dans')).toBeVisible();
  await check(page, folder, 'on-the-way');

  fake('arrive', id);
  fake('price', id, 250, '--reason', 'Le tuyau sous l’évier est cassé. Je dois le remplacer.');
  await expect(page.getByRole('heading', { name: /Acceptez-vous le prix final/ })).toBeVisible({ timeout: 8000 });
  await check(page, folder, 'final-price');

  const pending = (await job(id)).pending_price;
  await request.post(`/api/v1/price-changes/${pending.id}/accept`, { headers, data: { amount: pending.amount } });
  fake('start', id);
  fake('finish', id);
  await expect(page.getByRole('heading', { name: /Combien avez-vous payé/ })).toBeVisible({ timeout: 8000 });
  await check(page, folder, 'finish');

  await request.post(`/api/v1/jobs/${id}/confirm`, { headers, data: { amount_paid: 250 } });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Travail terminé' })).toBeVisible();
  await check(page, folder, 'closed');
}

test('every page on a phone (390×844, and 360px wide)', async ({ page, request }) => {
  const user = await signIn(page, 'Fatima Zahra');
  await walk(page, request, user, 'mobile');
});

test.describe('computer', () => {
  test.use({ viewport: COMPUTER, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('every page on a computer (1440×900)', async ({ page, request }) => {
    const user = await signIn(page, 'Fatima Zahra');
    await walk(page, request, user, 'desktop');
  });
});
