import type { Locator, Page } from '@playwright/test';

import { cancelOpenJobs, expect, jobIdFrom, signIn, test } from './helpers';

/**
 * The place of the house: no list of hays any more, a big map, all of Morocco.
 * A touch places the house (and comes closer when the map is far), the keyboard can do it too,
 * a place outside Morocco is refused, and the server names the place by the nearest town.
 */

const AGADIR_HOME = { lat: 30.4116, lng: -9.564 }; // the phone's position in playwright.config.ts

/** Step 1 (a problem), then step 2 where the place and the price are. */
async function toStep2(page: Page): Promise<void> {
  await page.goto('/new/plumber');
  await page.getByRole('button', { name: /Fuite d.eau/ }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page).toHaveURL(/step=2/);
}

/** The zoom of the map, read from the address of its pictures (…/{zoom}/{x}/{y}.png). */
async function zoomOf(map: Locator): Promise<number> {
  await expect(map.locator('.leaflet-tile-loaded').first()).toBeAttached();
  const src = (await map.locator('.leaflet-tile-loaded').last().getAttribute('src')) ?? '';
  return Number(src.split('/').at(-3));
}

/** Where a point is on a Web Mercator map, from the centre of the map, in pixels. */
function offset(
  point: { lat: number; lng: number },
  centre: { lat: number; lng: number },
  zoom: number,
) {
  const size = 256 * 2 ** zoom;
  const x = (lng: number) => (size * (lng + 180)) / 360;
  const y = (lat: number) => {
    const r = (lat * Math.PI) / 180;
    return (size * (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI)) / 2;
  };
  return { x: x(point.lng) - x(centre.lng), y: y(point.lat) - y(centre.lat) };
}

test('the place window has a big map and no list; a touch moves the house', async ({ page }) => {
  await signIn(page);
  await toStep2(page);
  await expect(page.locator('.place-row')).toContainText('Agadir'); // the phone's position

  await page.getByRole('button', { name: 'Changer' }).click();
  const sheet = page.getByRole('dialog', { name: 'Où est la maison ?' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('radio')).toHaveCount(0);
  await expect(sheet.getByText('Touchez la carte pour placer la maison.')).toBeVisible();

  const map = sheet.locator('.leaflet-container');
  const box = (await map.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(300);
  expect(box.width).toBeGreaterThanOrEqual(340);
  // Everything fits in the window of a phone: no scrolling inside it
  expect(await sheet.evaluate((dialog) => dialog.scrollHeight <= dialog.clientHeight + 1)).toBe(
    true,
  );
  expect(await zoomOf(map)).toBe(15);

  // A touch in the street next door moves the house there
  await map.click({ position: { x: box.width * 0.8, y: box.height * 0.35 } });
  await sheet.getByLabel('Rue, immeuble, étage').fill('Rue 12, 2e étage');
  const counted = page.waitForRequest(/\/api\/v1\/trades\?lat=/);
  await sheet.getByRole('button', { name: 'Continuer' }).click();
  const url = new URL((await counted).url());
  const moved = {
    lat: Number(url.searchParams.get('lat')),
    lng: Number(url.searchParams.get('lng')),
  };
  expect(moved.lat).not.toBeCloseTo(AGADIR_HOME.lat, 4);
  expect(moved.lng).toBeGreaterThan(AGADIR_HOME.lng); // to the right, so to the east
  await expect(page.locator('.place-row')).toContainText('Agadir');

  // "Changer" again: the house and the street are kept
  await page.getByRole('button', { name: 'Changer' }).click();
  await expect(sheet.getByLabel('Rue, immeuble, étage')).toHaveValue('Rue 12, 2e étage');
  await sheet.getByRole('button', { name: 'Fermer' }).click();
});

test.describe('without the position of the phone', () => {
  test.use({ permissions: ['microphone'] });

  test('the user places the house on the map of Morocco, and the server names the town', async ({
    page,
    request,
  }) => {
    const user = await signIn(page);
    await cancelOpenJobs(request, user);
    await toStep2(page);
    await expect(page.getByText('Position refusée. Placez la maison sur la carte.')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('button', { name: /^Envoyer/ })).toBeDisabled();

    await page.getByRole('button', { name: 'Choisir sur la carte' }).click();
    const sheet = page.getByRole('dialog', { name: 'Où est la maison ?' });
    await expect(
      sheet.getByText('Touchez votre ville sur la carte, puis la maison.'),
    ).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Continuer' })).toBeDisabled();

    // All of Morocco: touch Casablanca; each touch comes closer (town, then street)
    const map = sheet.locator('.leaflet-container');
    expect(await zoomOf(map)).toBe(5);
    const box = (await map.boundingBox())!;
    const shift = offset({ lat: 33.585, lng: -7.61 }, { lat: 29.3, lng: -8.8 }, 5);
    await map.click({ position: { x: box.width / 2 + shift.x, y: box.height / 2 + shift.y } });
    await expect.poll(() => zoomOf(map)).toBe(9);
    await expect(sheet.getByRole('button', { name: 'Continuer' })).toBeEnabled();
    await map.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await expect.poll(() => zoomOf(map)).toBe(13);
    await map.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await expect.poll(() => zoomOf(map)).toBe(15);
    await sheet.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.locator('.place-row')).toContainText('Casablanca');

    // No maalem near Casablanca in the test data: the job waits; the server writes the town
    await expect(page.getByText(/Aucun plombier libre près de vous/)).toBeVisible();
    await page.getByRole('button', { name: 'Envoyer ma demande' }).click();
    await expect(page).toHaveURL(/\/jobs\/\d+$/);
    const job = await (
      await request.get(`/api/v1/jobs/${jobIdFrom(page)}`, {
        headers: { 'X-Dev-User': String(user.id) },
      })
    ).json();
    expect(job.area_name).toBe('Casablanca');
    expect(job.maalems_told).toBe(0);
    await cancelOpenJobs(request, user);
  });
});

test.describe('far from Morocco', () => {
  test.use({ geolocation: { latitude: 40.4168, longitude: -3.7038 } }); // Madrid

  test('the page says so; with the keyboard the house goes in Morocco, never outside', async ({
    page,
  }) => {
    await signIn(page);
    await toStep2(page);
    await expect(
      page.getByText('Vous semblez hors du Maroc. Placez la maison sur la carte.'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Choisir sur la carte' }).click();
    const sheet = page.getByRole('dialog', { name: 'Où est la maison ?' });
    const map = sheet.locator('.leaflet-container');
    await expect(map).toHaveAttribute('tabindex', '0');
    await expect(sheet.getByRole('application')).toHaveAccessibleName(
      /Entrée\s*: placer la maison au centre/,
    );

    // Enter places the house in the middle of the map (in Morocco) and comes closer
    await map.focus();
    await page.keyboard.press('Enter');
    await expect(sheet.getByRole('button', { name: 'Continuer' })).toBeEnabled();
    await expect.poll(() => zoomOf(map)).toBe(9);

    // Far out and north, out of Morocco, with the keys: Enter there is refused, the house stays in Morocco
    for (const zoom of [8, 7, 6, 5]) {
      await page.keyboard.press('-');
      await expect.poll(() => zoomOf(map)).toBe(zoom);
      await expect(map.locator('.leaflet-zoom-anim')).toHaveCount(0); // a key during the zoom is not counted
    }
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowUp');
      await page.waitForTimeout(300); // the map moves by steps
    }
    await page.keyboard.press('Enter');
    await expect(sheet.getByRole('alert')).toHaveText(
      'Pour le moment, nous travaillons seulement au Maroc.',
    );

    // The "use my position" button says the same about Madrid
    await sheet.getByRole('button', { name: 'Utiliser ma position' }).click();
    await expect(sheet.getByRole('alert')).toHaveText(
      'Vous semblez hors du Maroc. Placez la maison sur la carte.',
    );

    await sheet.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.locator('.place-row')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Choisir sur la carte' })).toHaveCount(0);
  });
});
