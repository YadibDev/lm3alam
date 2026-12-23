import { expect, signIn, test } from './helpers';

/** `/` presents maalem to visitors; someone signed in goes straight to the home page. */
test('a visitor sees the first page, someone signed in the home page', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Le bon maalem');
  await page.getByRole('link', { name: 'Trouver un maalem' }).first().click();
  await expect(page).toHaveURL('/home');
  await expect(page.getByRole('link', { name: /Plombier/ }).first()).toBeVisible();

  await signIn(page, 'Karima Idrissi');
  await page.goto('/');
  await expect(page).toHaveURL('/home');
  await expect(page.getByRole('link', { name: /Plombier/ }).first()).toBeVisible();
});
