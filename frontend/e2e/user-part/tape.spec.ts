import { expect, signIn, test } from './helpers';

/** The price tape (section 6): finger, mouse, keyboard and the − / + buttons. */
test('the price tape works with a finger, a mouse and the keyboard', async ({ page }) => {
  await signIn(page, 'Karima Idrissi');
  await page.goto('/new/plumber');
  await page.getByRole('button', { name: /Fuite d.eau/ }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();

  const range = page.getByLabel('Votre prix en dirhams');
  const value = async () => Number(await range.inputValue());
  const box = (await page.locator('app-price-picker .box').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  // Finger: the tape follows the finger; moving it to the left shows bigger prices.
  const before = await value();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x - i * 15, y }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(value).toBeGreaterThan(before);
  expect((await value()) % 10).toBe(0); // always a round price

  // Mouse: dragging to the right shows smaller prices.
  const afterFinger = await value();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 6 });
  await page.mouse.up();
  await expect.poll(value).toBeLessThan(afterFinger);

  // Keyboard: arrows move by 10 DH
  const afterMouse = await value();
  await range.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(value).toBe(afterMouse + 10);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(value).toBe(afterMouse - 10);

  // − and + buttons, and the ends of the tape
  await page.getByRole('button', { name: 'Monter de 10 dirhams' }).click();
  await expect.poll(value).toBe(afterMouse);
  await page.getByRole('button', { name: 'Baisser de 10 dirhams' }).click();
  await expect.poll(value).toBe(afterMouse - 10);
  await range.focus();
  await page.keyboard.press('Home');
  await expect(page.getByRole('button', { name: 'Baisser de 10 dirhams' })).toBeDisabled();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Monter de 10 dirhams' })).toBeDisabled();
});
