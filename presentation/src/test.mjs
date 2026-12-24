/*
  Plays the finished presentation in a real browser and checks it.
    node presentation/src/test.mjs             (all, about a minute)
    node presentation/src/test.mjs talk fast   (some parts only)
  Two pages at most at the same time: more would slow the computer down and give false alarms.
*/
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHelper } from './engine/bouch3ayb.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const FILE = pathToFileURL(process.env.DECK ?? join(HERE, '../maalem.html')).href;
const { chromium } = createRequire(join(HERE, '../../frontend/package.json'))('@playwright/test');

let failed = 0;
function check(what, good, detail = '') {
  if (!good) failed++;
  console.log(good ? '  ok  ' : ' FAIL ', what, good ? '' : JSON.stringify(detail));
}

const browser = await chromium.launch();
async function open(hash = '', { width = 1280, height = 720, before, media } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, ...media });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.problems = [];
  page.on('pageerror', (error) => page.problems.push(String(error)));
  page.on('request', (request) => /^https?:/.test(request.url()) && page.problems.push('internet: ' + request.url()));
  if (before) await page.addInitScript(before);
  await page.goto(FILE + hash);
  await page.waitForFunction(() => window.deck?.page >= 0);
  await page.waitForTimeout(300);
  page.press = (key) => page.keyboard.press(key);
  page.state = () => page.evaluate(() => [deck.page + 1, deck.step, deck.busy, document.querySelectorAll('.page.on').length].join());
  page.idle = () => page.waitForFunction(() => deck.opened && !deck.busy);
  page.clean = async (part) => { check(`${part}: no error, no internet`, !page.problems.length && !(await page.evaluate(() => deck.errors.length)), [page.problems, await page.evaluate(() => deck.errors)]); await context.close(); };
  return page;
}

const PARTS = {
  async talk() { // the whole talk with one key, first half
    const page = await open();
    await page.mouse.move(300, 415);
    await page.mouse.down();
    await page.mouse.move(1000, 415, { steps: 10 });
    await page.mouse.up();
    await page.idle();
    check('pulling the tape opens page 1', (await page.state()) === '1,0,false,1', await page.state());
    const seen = [];
    for (let i = 0; i < 40 && seen.at(-1) !== '7,0'; i++) {
      await page.press('ArrowRight');
      await page.idle();
      const [n, step, , visible] = (await page.state()).split(',');
      seen.push(`${n},${step}`);
      if (visible !== '1') check('one page at a time', false, seen);
    }
    check('pages 1 to 7, every step once', seen.join(' ') === '2,0 2,1 2,2 2,3 3,0 3,1 4,0 4,1 4,2 4,3 4,4 5,0 5,1 6,0 6,1 6,2 7,0', seen);
    await page.clean('talk');
  },
  async talk2() { // second half, the end, and back by the tape
    const page = await open('#7');
    const seen = [];
    for (let i = 0; i < 40 && seen.at(-1) !== '13,0'; i++) {
      await page.press('PageDown');
      await page.idle();
      seen.push((await page.state()).split(',').slice(0, 2).join());
    }
    check('pages 7 to the questions', seen.join(' ') === '7,1 7,2 7,3 8,0 8,1 9,0 9,1 9,2 10,0 10,1 10,2 11,0 11,1 11,2 11,3 11,4 12,0 13,0', seen);
    await page.waitForTimeout(700);
    await page.getByText('The film', { exact: true }).last().click();
    await page.idle();
    check('a name on the tape goes to its page', (await page.state()).startsWith('5,0'), await page.state());
    await page.clean('talk2');
  },
  async price() {
    const page = await open('#3.1');
    await page.waitForTimeout(1500);
    await page.mouse.move(900, 460);
    await page.mouse.down();
    await page.mouse.move(600, 460, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(600);
    const price = Number(await page.textContent('#price .value span'));
    check('dragging the tape changes the price', price > 180, price);
    check('Hassan and Youssef accept it', (await page.locator('#price .agrees').count()) === 2);
    await page.press('ArrowDown');
    await page.waitForTimeout(1000);
    check('arrow down takes 10 away', Number(await page.textContent('#price .value span')) === price - 10);
    await page.clean('price');
  },
  async yes() {
    const page = await open('#6');
    await page.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('#yes .result').textContent.includes('Refused'));
    check('cheating gives 409', (await page.textContent('#yes .stamp')) === '409');
    await page.locator('#yes .refuse').click();
    await page.waitForFunction(() => document.querySelector('#yes .stamp').textContent === '50 DH');
    await page.locator('#yes .accept').click();
    await page.waitForFunction(() => document.querySelector('#yes .stamp').textContent === '200');
    check('refuse, then accept, by clicks in the phone', true);
    await page.clean('yes');
  },
  async film() {
    const page = await open('#5');
    await page.waitForTimeout(900);
    const time = () => page.evaluate(() => deck.pages[4].film.time);
    await page.press('ArrowRight');
    await page.waitForTimeout(1500);
    const start = await time();
    check('the film plays', start > 0.7, start);
    await page.mouse.click(1280 * (19.3 / 50.6), 690);
    await page.waitForTimeout(400);
    check('the time bar moves the film', Math.abs((await time()) - 19.7) < 1, await time());
    check('the caption follows', (await page.textContent('#film h3')) === 'Mohamed compares and chooses');
    check('the tape between the phones shows what was sent', (await page.textContent('#film .wire b')) === 'Offer: 50 DH' && await page.locator('#film .wire').isVisible());
    await page.clean('film');
  },
  async plain() { // no WebCodecs: the ordinary video player
    const page = await open('#5', { before: () => { delete window.VideoDecoder; } });
    await page.waitForTimeout(900);
    await page.press('ArrowRight');
    await page.waitForTimeout(1800);
    check('the film plays without WebCodecs', (await page.evaluate(() => deck.pages[4].film.time)) > 0.5);
    await page.clean('plain');
  },
  async helper() {
    const page = await open('#7');
    const ask = async (question) => {
      await page.press('a');
      await page.keyboard.type(question);
      await page.press('Enter');
      await page.press('Escape');
      await page.waitForFunction(() => document.querySelectorAll('#helper .bubble small').length === 1, null, { timeout: 9000 });
      return page.textContent('#helper .bubble:last-child');
    };
    check('a leak in Darija', (await ask('lma kaysil mn ta7t lavabo')).includes('Taman l3adi dyal fuite'));
    check('something else: he does not guess', (await ask('Qui est le président ?')).includes('Je ne sais pas répondre'));
    check('typing does not change the page', (await page.state()).startsWith('7,0'), await page.state());
    await page.press('ArrowRight');
    await page.idle();
    check('Escape gives the arrows back', (await page.state()).startsWith('7,1'));
    const { checks, ...data } = JSON.parse(readFileSync(join(HERE, 'assets/bouch3ayb.json'), 'utf8')), brain = createHelper(data);
    const different = checks.filter(([question, ids]) => brain.search(question).map(({ fact }) => fact.id).join() !== ids.join());
    check(`same answers as the Python search on ${checks.length} questions`, !different.length, different);
    // the longest answers must stay in their place
    const long = await page.evaluate(() => {
      const helper = deck.pages[6], out = [];
      for (const fact of DATA.helper.facts) for (const lang of ['fr', 'da', 'ar']) {
        helper.clear();
        helper.bubble('Lma kaysil mn ta7t lavabo', { mine: true });
        helper.bubble(fact.answers[lang], { english: helper.texts.english[fact.id] });
        if (!helper.texts.english[fact.id] || helper.chat.scrollHeight > helper.chat.clientHeight + 2) out.push(fact.id + lang);
      }
      return out;
    });
    check('every answer fits and has its English meaning', !long.length, long);
    await page.clean('helper');
  },
  async arabic() {
    const page = await open('#8.1');
    await page.press('ArrowRight');
    await page.idle();
    check('after the Arabic page all is left to right again', await page.evaluate(() => !deck.mirrored && !document.querySelector('.mirrored#camera')));
    await page.press('ArrowLeft');
    await page.idle();
    check('back on the Arabic page, still turned', (await page.state()) === '8,1,false,1' && await page.evaluate(() => deck.mirrored), await page.state());
    await page.clean('arabic');
  },
  async fast() { // keys pressed much too fast
    const page = await open('#8.1');
    for (let i = 0; i < 30; i++) { await page.press('ArrowLeft'); await page.waitForTimeout(40); }
    await page.idle();
    for (let i = 0; i < 90; i++) { await page.press('ArrowRight'); await page.waitForTimeout(30); }
    await page.waitForTimeout(500);
    await page.idle();
    check('fast keys: one page, nothing left over', (await page.state()).endsWith('false,1') && await page.evaluate(() => [...document.querySelectorAll('.page')].every((one) => !one.style.transform) && document.querySelector('#pull').hidden), await page.state());
    await page.press('1');
    await page.press('1');
    await page.press('Enter');
    await page.idle();
    await page.waitForFunction(() => deck.page === 10);
    check('11 then Enter goes to page 11', true);
    await page.clean('fast');
  },
  async notes() {
    const page = await open('', { width: 1024, height: 768 });
    const [notes] = await Promise.all([page.waitForEvent('popup'), page.press('p')]);
    await page.bringToFront();
    await page.press('ArrowRight');
    await page.idle();
    await notes.click('#next');
    await page.waitForFunction(() => deck.page === 1 && !deck.busy);
    await notes.keyboard.press('ArrowRight');
    await page.waitForFunction(() => deck.step === 1);
    check('the notes window drives the talk', /Who does he call/.test(await notes.textContent('.now')));
    await page.reload();
    await page.waitForFunction(() => window.deck?.page === 1);
    check('after a reload: same page, same step', (await page.state()).startsWith('2,1'), await page.state());
    await page.clean('notes');
  },
  async broken() { // tricks that break on purpose: the talk must go on
    const page = await open('#2');
    await page.evaluate(() => {
      deck.pages[2].play = () => { throw Error('test: broken step'); };
      deck.pages[2].frame = () => { throw Error('test: broken picture'); };
      deck.pages[3].leave = () => new Promise(() => {}); // never ends
      console.error = () => {};
    });
    await page.press('3');
    await page.press('Enter');
    await page.waitForFunction(() => deck.page === 2 && !deck.busy);
    for (const n of [1, 2]) { await page.press('ArrowRight'); await page.idle(); await page.waitForTimeout(n); }
    check('a page with errors does not stop the talk', (await page.state()).startsWith('4,0'), await page.state());
    await page.press('6');
    await page.press('Enter');
    await page.waitForFunction(() => deck.page === 5 && !deck.busy, null, { timeout: 9000 });
    check('a stuck page lets go after 7 seconds', (await page.state()).endsWith('false,1'));
    await page.context().close();
  },
  async skipped() { // straight to the end: the pages that were never opened must not be empty in the last trick
    const page = await open('#12');
    await page.press('ArrowRight');
    await page.idle();
    const empty = await page.evaluate(() => deck.pages.filter(({ root }) => !root.innerText?.trim() && !root.textContent.trim()).map(({ id }) => id));
    check('the last trick works after a jump', (await page.state()).startsWith('13,0') && !empty.length, empty);
    await page.clean('skipped');
  },
  async calm() { // no 3D, no movement
    const page = await open('', {
      media: { reducedMotion: 'reduce' },
      before: () => {
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); };
      },
    });
    await page.press('ArrowRight');
    await page.idle();
    check('without 3D, the flat Bouch3ayb', await page.locator('#cover .flat').isVisible());
    for (let i = 0; i < 40; i++) { await page.press('ArrowRight'); await page.idle(); }
    check('without 3D and movement: reaches the end', (await page.state()).startsWith('13,0'), await page.state());
    await page.clean('calm');
  },
};

const wanted = process.argv.slice(2), queue = Object.keys(PARTS).filter((name) => !wanted.length || wanted.includes(name));
const began = Date.now();
async function worker() {
  for (let name; (name = queue.shift());) await PARTS[name]().catch((error) => check(`${name} stopped`, false, String(error).slice(0, 400)));
}
await Promise.all([worker(), worker()]);
await browser.close();
console.log(failed ? `${failed} FAILED` : 'all good', Math.round((Date.now() - began) / 1000) + ' s');
process.exit(failed ? 1 : 0);
