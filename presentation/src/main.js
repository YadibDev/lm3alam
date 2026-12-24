/* The start: puts the texts, the pages and the engine together. */
import { $, clamp, el } from './engine/dom.js';
import { startClock } from './engine/clock.js';
import { guard } from './engine/safe.js';
import { fitStage, redrawAll } from './engine/stage.js';
import { addPage, deck, firstPage } from './engine/deck.js';
import { openGate, setupGate, skipGate } from './engine/gate.js';
import { setupControls } from './engine/controls.js';
import { setupSpeaker, startTalkClock } from './engine/speaker.js';
import { recall, remember } from './engine/memory.js';
import cover from './pages/cover.js';
import leak from './pages/leak.js';
import price from './pages/price.js';
import steps from './pages/steps.js';
import film from './pages/film.js';
import yes from './pages/yes.js';
import helper from './pages/helper.js';
import arabic from './pages/arabic.js';
import doors from './pages/doors.js';
import tests from './pages/tests.js';
import team from './pages/team.js';
import next from './pages/next.js';
import end from './pages/end.js';

/* content.js chooses the pages and their order: the talk, then the questions, then the extra pages. */
const ALL = [cover, leak, price, steps, film, yes, helper, arabic, doors, tests, team, next];
const named = (ids) => ids.map((id) => ALL.find((page) => page.id === id)).filter(Boolean);
const PAGES = [...named(CONTENT.talk), end, ...named(CONTENT.extra)];

const FONTS = [
  ['Readex Pro', 'readex', '160 700', 'U+0000-05FF,U+1E00-1FFF,U+2000-2FFF'],
  ['Readex Pro', 'readexArabic', '160 700', 'U+0600-06FF,U+0750-077F,U+FB50-FDFF,U+FE70-FEFF'],
  ['Barlow Condensed', 'barlow', '700', 'U+0000-FFFF'],
];

async function loadFonts() {
  const style = el('style');
  style.textContent = FONTS.map(([family, file, weight, letters]) =>
    `@font-face{font-family:'${family}';src:url(${DATA.fonts[file]}) format('woff2');font-weight:${weight};unicode-range:${letters}}`).join('');
  document.head.append(style);
  await Promise.all(['700 40px "Readex Pro"', '700 40px "Barlow Condensed"'].map((font) => document.fonts.load(font)));
}

/* Where to start: #5.1 in the address (page 5, step 1), or the page before a reload, or the opening. */
function startingPoint() {
  const reloaded = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  const [page, step] = location.hash ? location.hash.slice(1).split('.').map(Number) : reloaded ? recall('at', [1, 0]) : [1, 0];
  const n = clamp((page || 1) - 1, 0, PAGES.length - 1);
  return [n, clamp(step || 0, 0, PAGES[n].steps)];
}

/* The screen does not sleep during the talk. */
function stayAwake() {
  const ask = () => document.visibilityState === 'visible' && navigator.wakeLock?.request('screen').catch(() => {});
  ask();
  document.addEventListener('visibilitychange', ask);
}

async function start() {
  const texts = window.CONTENT;
  document.documentElement.dataset.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const page of PAGES) addPage(page, texts.pages[page.id]);
  fitStage();
  addEventListener('resize', fitStage);
  setupGate(texts.gate);
  setupControls(texts.help);
  setupSpeaker(texts.speaker, texts.limit);
  await guard('fonts', loadFonts);
  redrawAll();

  const [page, step] = startingPoint();
  deck.onChange((n, s) => { if (deck.opened) { startTalkClock(); remember('at', [n + 1, s]); } });
  startClock();
  if (page) skipGate();
  firstPage(page, step);
  stayAwake();
  setTimeout(() => guard('film', () => film.prepare()), 300); // the film is long to unpack: during the opening
}

window.deck = Object.assign(deck, { openGate });
start();
