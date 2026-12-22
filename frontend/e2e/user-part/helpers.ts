import { expect, Page, test as base, APIRequestContext } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { deflateSync } from 'node:zlib';

/** Every test page: map pictures are not fetched from OpenStreetMap (a grey square instead). */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(/tile\.openstreetmap\.org/, (route) =>
      route.fulfill({ status: 200, contentType: 'image/png', body: png(1, 1, [218, 226, 236]) }),
    );
    await use(page);
  },
});
export { expect };

export interface DevUser {
  id: number;
  name: string;
}

/** STAND-IN login: chooses a test person before the page loads. */
export async function signIn(page: Page, name = 'Fatima Zahra'): Promise<DevUser> {
  const user = await devUser(page.request, name);
  await page.addInitScript((id) => localStorage.setItem('maalem.devUser', String(id)), user.id);
  return user;
}

export async function devUser(request: APIRequestContext, name: string): Promise<DevUser> {
  const response = await request.get('/api/v1/dev/users');
  expect(response.ok()).toBeTruthy();
  const users = (await response.json()) as DevUser[];
  const user = users.find((one) => one.name === name);
  if (!user) throw new Error(`no stand-in user ${name}`);
  return user;
}

/** The pages in Arabic from the first load (the choice is kept in the browser, like the switch does). */
export async function inArabic(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('maalem.lang', 'ar'));
}

/** Latin words allowed in an Arabic page: the logo, the map credit, the names of the test people. */
const LATIN_ALLOWED = new Set([
  'maalem',
  'OpenStreetMap',
  ...['Fatima', 'Zahra', 'Omar', 'Benali', 'Nadia', 'Amrani', 'Karima', 'Idrissi'],
  ...['Youssef', 'Said', 'Hassan'],
]);

/**
 * No French left in an Arabic page: its texts, the names screen readers say, the tab title.
 * Left out: what people wrote themselves ([dir=auto]) and what is in French on purpose ([lang=fr]).
 */
export async function expectNoFrench(page: Page): Promise<void> {
  const words = await page.evaluate(() => {
    const skipped = (el: Element | null) =>
      !!el?.closest('[lang=fr], [dir=auto], script, style, noscript');
    const found = new Set<string>();
    const add = (text: string | null | undefined) => {
      for (const word of (text ?? '').match(/[A-Za-zÀ-ÿ]{2,}/g) ?? []) found.add(word);
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!skipped(node.parentElement)) add(node.textContent);
    }
    for (const el of document.querySelectorAll(
      '[aria-label], [aria-valuetext], [placeholder], [title], [alt]',
    )) {
      if (skipped(el)) continue;
      for (const name of ['aria-label', 'aria-valuetext', 'placeholder', 'title', 'alt'])
        add(el.getAttribute(name));
    }
    add(document.title);
    return [...found];
  });
  expect(
    words.filter((word) => !LATIN_ALLOWED.has(word)),
    `French words in ${page.url()}`,
  ).toEqual([]);
}

/** A job sent straight to the server (faster than the pages when the test is about something else). */
export async function sendJob(
  request: APIRequestContext,
  user: DevUser,
  price: number | null = 150,
): Promise<number> {
  const response = await request.post('/api/v1/jobs', {
    headers: { 'X-Dev-User': String(user.id) },
    data: {
      trade_id: 'plumber',
      problem_type_id: 'leak',
      description: '',
      media_ids: [],
      lat: 30.4116, // Hay Mohammadi, Agadir: the server names it Agadir
      lng: -9.564,
      address_note: '',
      customer_price: price,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).id;
}

/** Ends the open jobs of a user, so a test can send a new one (rule: one open job at a time). */
export async function cancelOpenJobs(request: APIRequestContext, user: DevUser): Promise<void> {
  const headers = { 'X-Dev-User': String(user.id) };
  const response = await request.get('/api/v1/jobs?state=active', { headers });
  for (const job of (await response.json()) as { id: number; status: string }[]) {
    if (job.status === 'open' || job.status === 'assigned') {
      await request.post(`/api/v1/jobs/${job.id}/cancel`, {
        headers,
        data: { reason: 'Test', send_again: false },
      });
    }
  }
}

/** The maalem side (STAND-IN for person 2): `fake('offers', 12)`, `fake('price', 12, 250)`... */
export function fake(...args: (string | number)[]): string {
  return execFileSync('bash', [path.join(__dirname, 'fake.sh'), ...args.map(String)], {
    encoding: 'utf8',
  });
}

export function jobIdFrom(page: Page): number {
  const match = /\/jobs\/(\d+)/.exec(page.url());
  if (!match) throw new Error(`not a job page: ${page.url()}`);
  return Number(match[1]);
}

/** No sideways scrolling (a phone's window grows with the page, so the page is measured against its own box). */
export async function expectNoSideScroll(page: Page): Promise<void> {
  const sizes = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(
    sizes.scroll,
    `page is ${sizes.scroll}px wide in a ${sizes.width}px screen`,
  ).toBeLessThanOrEqual(sizes.width);
}

/** Every field has a name a screen reader can say. */
export async function expectLabelledFields(page: Page): Promise<void> {
  const unnamed = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLInputElement>('input:not([type=hidden]), textarea, select')]
      .filter(
        (field) =>
          !(
            field.labels?.length ||
            field.getAttribute('aria-label') ||
            field.getAttribute('aria-labelledby')
          ),
      )
      .map((field) => field.outerHTML.slice(0, 120)),
  );
  expect(unnamed, 'fields without a label').toEqual([]);
}

/**
 * The Tab key reaches every button, link and field of the page (one per group of radio buttons).
 * `within`: only this part of the page, for an open window (the page behind it is out of reach on purpose).
 */
export async function expectKeyboardReachesAll(page: Page, within = 'body'): Promise<void> {
  await page.evaluate((within) => {
    // marks of an earlier check on the same page would be counted too
    for (const el of document.querySelectorAll<HTMLElement>('[data-kb]')) delete el.dataset['kb'];
    let n = 0;
    for (const el of document
      .querySelector(within)!
      .querySelectorAll<HTMLElement>('a[href], button, input, textarea, select, [tabindex]')) {
      el.dataset['kb'] = String(n++);
    }
    (document.activeElement as HTMLElement | null)?.blur();
  }, within);
  const wanted = await page.evaluate(() => {
    const groups = new Set<string>();
    const ids: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('[data-kb]')) {
      const field = el as HTMLInputElement;
      if (el.tabIndex < 0 || field.disabled || !el.checkVisibility() || el.closest('[inert]'))
        continue;
      if (field.type === 'radio') {
        if (groups.has(field.name)) continue;
        groups.add(field.name);
        ids.push(`radio:${field.name}`);
      } else {
        ids.push(el.dataset['kb']!);
      }
    }
    return ids;
  });
  const reached = new Set<string>();
  for (let i = 0; i < wanted.length + 10; i++) {
    await page.keyboard.press('Tab');
    const id = await page.evaluate(() => {
      const el = document.activeElement as HTMLInputElement | null;
      if (!el) return null;
      return el.type === 'radio' ? `radio:${el.name}` : (el.dataset['kb'] ?? null);
    });
    if (id) reached.add(id);
  }
  const missed = wanted.filter((id) => !reached.has(id));
  const names = await page.evaluate(
    (ids) =>
      ids.map((id) => document.querySelector(`[data-kb="${id}"]`)?.outerHTML.slice(0, 100) ?? id),
    missed,
  );
  expect(names, 'not reached with the Tab key').toEqual([]);
}

/** A small PNG picture made here, used as the photo of the problem. */
export function png(width: number, height: number, rgb: [number, number, number]): Buffer {
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set(rgb, 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function crc32(data: Buffer): number {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}
