/*
  The pages and how to go from one to another.

  A page is an object:
    id, color, steps         its name, its background, how many times it answers to "next" before leaving
    html(texts)              what is in it
    setup(texts)             once, at the start
    enter(step, back)        each time it comes on screen
    show(step)               puts the page in the state of this step, with no movement
    play(step, line)         the movement that leads to this step (it must end in the state of show(step))
    leave(line)              a movement before going to the next page; exit() cleans after it is gone
    frame(dt, time)          each picture
  "root" is its element.

  Rule: whatever happens (an error, a fast finger, a slow computer), settle() puts everything in a clean state.
*/
import { $, $$, el, lerp } from './dom.js';
import { Timeline, calm, ease, everyFrame } from './clock.js';
import { errors, guard, report } from './safe.js';
import { sound } from './sound.js';
import { mascot } from './mascot.js';
import { W } from './stage.js';

const camera = $('#camera'), pull = $('#pull'), tape = $('#tape'), length = $('#length'), number = $('#number');
const pages = [], watchers = [], seenPages = new Set();
let page = -1, step = 0, moving = null, queued = null, line = new Timeline(), tapeLine = new Timeline(), opened = false;

export const deck = {
  pages, errors,
  get page() { return page; },
  get step() { return step; },
  get busy() { return Boolean(moving); },
  get opened() { return opened; },
  get talkPages() { return pages.findIndex(({ id }) => id === 'end'); }, // the page "Questions" ends the talk; the extra pages are after it
  mirrored: false,
  onChange: (watcher) => watchers.push(watcher),
  open() { opened = true; if (page === 0) setStep(0, true); moveTape(page); tell(); },
  next, back, jump,
  /* A click inside a page starts its own movement. */
  act(action) { restart(); guard(pages[page].id, () => action(line)); },
  toStep(n) { if (!moving && n !== step) setStep(n, false); },
  markStep(n) { step = n; mark(); tell(); },
};

export function addPage(definition, texts) {
  const root = el('section', `page ${definition.color}`);
  root.id = definition.id;
  $('#pages').append(root);
  const entry = Object.assign(definition, { root, texts, title: texts.tab, seconds: texts.seconds, notes: texts.notes, steps: texts.presses ?? definition.steps });
  pages.push(entry);
  guard(entry.id, () => { root.innerHTML = entry.html(texts); });
  $$('img[data-image]', root).forEach((image) => { image.src = DATA.images[image.dataset.image]; });
  guard(entry.id, () => entry.setup?.(texts));
}

/* ---------- inside one page ---------- */
function restart() {
  line.cancel();
  line = new Timeline();
}
function mark() {
  for (let i = 1; i <= 5; i++) pages[page].root.classList.toggle('step' + i, step >= i);
}
function tell(nextPage = page, nextStep = step) {
  for (const watcher of watchers) guard('watcher', () => watcher(nextPage, nextStep));
}
function setStep(n, forward) {
  const current = pages[page];
  restart();
  if (forward && n > 0) guard(current.id, () => current.show?.(n - 1));
  step = n;
  mark();
  if (forward && current.play) guard(current.id, () => current.play(n, line));
  else guard(current.id, () => current.show?.(n));
  tell();
}
/* Page n becomes the current one; the old one is still visible under it. */
function present(n, toStep, isBack) {
  restart();
  page = n;
  step = toStep;
  const current = pages[n];
  seenPages.add(current);
  current.root.classList.add('on');
  document.body.style.background = getComputedStyle(current.root).backgroundColor;
  guard(current.id, () => current.enter?.(toStep, isBack));
  mark();
  if (!isBack && toStep === 0 && opened && current.play) guard(current.id, () => current.play(0, line));
  else guard(current.id, () => current.show?.(toStep));
}
export function firstPage(n, toStep) {
  present(n, toStep, toStep > 0);
  if (n) { opened = true; moveTape(n); }
}

let broken = {};
everyFrame((dt, time) => {
  const current = pages[page];
  if (!current?.frame || broken[current.id] > 3) return;
  try { current.frame(dt, time); } catch (error) {
    broken[current.id] = (broken[current.id] || 0) + 1; // after a few errors this page stops moving, the talk goes on
    report(current.id, error);
  }
});

/* ---------- the tape at the bottom: where we are ---------- */
const tapeWidth = (n) => (n >= deck.talkPages ? W : ((n + 1) / deck.talkPages) * W);
function moveTape(n, instantly = false) {
  tapeLine.cancel();
  tapeLine = new Timeline();
  const from = parseFloat(length.style.width) || 0, to = tapeWidth(n);
  number.textContent = n >= deck.talkPages ? '' : n + 1;
  tape.classList.toggle('names', n === deck.talkPages);
  if (instantly) length.style.width = to + 'px';
  else tapeLine.tween(600, (p) => { length.style.width = lerp(from, to, p) + 'px'; });
}

/* ---------- from page to page ---------- */
const place = (node, x) => { node.style.transform = `translateX(${x}px)`; };

async function pullForward(run, from, n, toStep) {
  const way = deck.mirrored ? -1 : 1, next = pages[n].root;
  pull.classList.toggle('mirrored', way < 0);
  pull.style.width = '0px';
  pull.hidden = false;
  sound.pull(300);
  await run.tween(300, (p) => { pull.style.width = W * p + 'px'; }, ease.in);
  sound.clack();
  next.style.zIndex = 5;
  place(next, W * way);
  present(n, toStep, toStep > 0);
  if (way > 0) moveTape(n);
  sound.rewind(520);
  await run.tween(620, (p) => {
    pull.style.width = W * (1 - p) + 'px';
    place(next, W * (1 - p) * way);
    place(from.root, -W * 0.3 * p * way);
  });
}

async function pushBack(run, from, n, toStep) {
  const way = deck.mirrored ? -1 : 1;
  pull.classList.toggle('mirrored', way < 0);
  pull.style.width = '0px';
  pull.hidden = false;
  from.root.style.zIndex = 5;
  present(n, toStep, true);
  moveTape(n);
  sound.pull(420);
  await run.tween(480, (p) => { pull.style.width = W * p + 'px'; place(from.root, W * p * way); });
  sound.rewind(200);
  await run.tween(240, (p) => { pull.style.width = W * (1 - p) + 'px'; });
}

/* The last trick: the tape goes back in, and all the pages go by again. */
async function rewindAll(run, n) {
  sound.rewind(1500);
  mascot.hide();
  for (const one of pages) if (!seenPages.has(one)) guard(one.id, () => one.show?.(0)); // a page that was skipped is still empty
  const from = parseFloat(length.style.width) || W, seen = pages.slice(0, deck.talkPages).reverse();
  const tapeBack = run.tween(1500, (p) => { length.style.width = from * (1 - p) + 'px'; }, ease.in);
  for (const [i, { root }] of seen.entries()) {
    root.classList.add('on');
    root.style.zIndex = 4 + i;
    await run.tween(190 - i * 9, (p) => place(root, -W * (1 - p)), ease.none);
    if (i) seen[i - 1].root.classList.remove('on');
    sound.tick();
  }
  await tapeBack;
  present(n, 0, false);
  moveTape(n);
  sound.boom();
  sound.clack();
}

/* Everything back in order, whatever happened before. */
function settle(n, toStep, from) {
  if (page !== n) present(n, toStep, true);
  for (const { root } of pages) {
    root.classList.toggle('on', root === pages[n].root);
    root.style.transform = root.style.zIndex = '';
  }
  camera.style.transform = '';
  pull.hidden = true;
  if (from !== pages[n]) guard(from.id, () => from.exit?.());
}

async function go(n, { toStep = 0, isBack = false } = {}) {
  if (moving || n < 0 || n >= pages.length || n === page) return;
  const run = (moving = new Timeline()), from = pages[page];
  tell(n, toStep);
  const change = (async () => {
    if (!isBack) await guard(from.id, () => from.leave?.(run));
    if (n === deck.talkPages && page === n - 1 && !calm) await rewindAll(run, n);
    else await (isBack ? pushBack : pullForward)(run, from, n, toStep);
  })();
  // Never blocked: after 7 seconds the page changes, even if a movement is stuck.
  const tooLong = new Promise((done) => setTimeout(done, 7000, 'late'));
  const result = await guard('change of page', () => Promise.race([change, tooLong]));
  if (result === 'late') report('change of page', 'took more than 7 seconds');
  run.cancel();
  guard('settle', () => settle(n, toStep, from));
  moving = null;
  tell();
  const action = queued;
  queued = null;
  action?.();
}

/* A key during a change of page: finish the change now, then do it. */
function hurry(action) {
  queued = action;
  moving.finish();
}
function next() {
  if (moving) return hurry(next);
  if (step < pages[page].steps) setStep(step + 1, true);
  else if (page > deck.talkPages) go(deck.talkPages, { isBack: true }); // an extra page goes back to the questions
  else if (page < deck.talkPages) go(page + 1);
}
function back() {
  if (moving) return hurry(back);
  if (step > 0) setStep(step - 1, false);
  else if (page > deck.talkPages) go(deck.talkPages, { isBack: true });
  else if (page > 0) go(page - 1, { toStep: pages[page - 1].steps, isBack: true });
}
function jump(n) {
  if (moving) return hurry(() => jump(n));
  go(n, { isBack: n < page });
}
