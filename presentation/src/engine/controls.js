/* Keyboard, touch, the clickable tape at the bottom, the measuring tape of key M, black screen, help. */
import { $, clamp, el, INK, TAPE } from './dom.js';
import { H, W, at, drag, surface } from './stage.js';
import { toggleSound, wakeSound } from './sound.js';
import { deck } from './deck.js';
import { closeQr, toggleQr } from './qr.js';
import { openGate } from './gate.js';
import { openSpeaker } from './speaker.js';

const stage = $('#stage'), help = $('#help'), dark = $('#dark');
let typed = '', typedAt = 0;

function toast(text) {
  const box = $('#toast');
  box.textContent = text;
  box.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove('on'), 1300);
}

const next = () => (deck.opened ? deck.next() : openGate());
const back = () => deck.opened && deck.back();
const jump = (n) => deck.opened && deck.jump(n);
const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}));
const enter = () => {
  const n = Date.now() - typedAt < 3000 ? Number(typed) : 0;
  typed = '';
  if (n >= 1 && n <= deck.pages.length) jump(n - 1);
  else next();
};

const KEYS = {
  ArrowRight: next, PageDown: next, ' ': next, Enter: enter, ArrowLeft: back, PageUp: back, Backspace: back,
  Home: () => jump(0), End: () => jump(deck.talkPages),
  p: openSpeaker, f: fullScreen, h: () => help.classList.add('on'), '?': () => help.classList.add('on'),
  s: () => toast(toggleSound() ? 'Sound on' : 'Sound off'),
  q: toggleQr, m: () => stage.classList.toggle('measure'), b: () => dark.classList.toggle('on'), '.': () => dark.classList.toggle('on'),
  Escape: () => { stage.classList.remove('measure'); dark.classList.remove('on'); closeQr(); },
};

export function onKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const target = event.target;
  // In a text box the letters are for the box. The keys of a presenter remote still work.
  if (target?.tagName === 'INPUT' && key !== 'PageDown' && key !== 'PageUp') return;
  if (target?.tagName === 'BUTTON' && (key === ' ' || key === 'Enter')) return;
  if (help.classList.contains('on')) {
    help.classList.remove('on');
    if (key === 'h' || key === '?' || key === 'Escape') return;
  }
  if (dark.classList.contains('on') && !'b.'.includes(key)) dark.classList.remove('on');
  if (key !== 'q') closeQr();
  wakeSound();
  const own = deck.opened && !deck.busy && deck.pages[deck.page].keys?.[key];
  if (/^\d$/.test(key)) {
    typed = Date.now() - typedAt < 1500 ? typed + key : key;
    typedAt = Date.now();
    return toast(`Page ${typed}, then Enter`);
  }
  const action = own || KEYS[key];
  if (!action) return;
  event.preventDefault();
  if (!event.repeat || own) action(event);
}

export function setupControls(texts) {
  addEventListener('keydown', onKey);

  help.innerHTML = `<h2>${texts.title}</h2><dl>${texts.keys.map(([key, what]) => `<dt>${key}</dt><dd>${what}</dd>`).join('')}</dl>`;
  help.onclick = () => help.classList.remove('on');
  dark.onclick = () => dark.classList.remove('on');

  let from = null; // swipe
  addEventListener('touchstart', (event) => {
    from = deck.opened && !event.target.closest('[data-drag],input') ? event.touches[0].clientX : null;
  }, { passive: true });
  addEventListener('touchend', (event) => {
    if (from === null) return;
    const way = event.changedTouches[0].clientX - from;
    if (Math.abs(way) > 60) (way < 0 ? next : back)();
  });

  const tape = $('#tape'), tip = $('#tip'), names = $('#names');
  for (let i = 0; i < deck.talkPages; i++) names.append(Object.assign(el('span'), { textContent: deck.pages[i].title }));
  const pageAt = (event) => {
    const x = at(event).x;
    return clamp(Math.floor(((deck.mirrored ? W - x : x) / W) * deck.talkPages), 0, deck.talkPages - 1);
  };
  tape.addEventListener('pointermove', (event) => {
    const n = pageAt(event);
    if (deck.page === deck.talkPages) return void (tip.style.opacity = 0);
    tip.textContent = `${n + 1}. ${deck.pages[n].title}`;
    tip.style.left = clamp(at(event).x, 170, W - 170) + 'px';
    tip.style.opacity = 1;
  });
  tape.addEventListener('pointerleave', () => { tip.style.opacity = 0; });
  tape.addEventListener('click', (event) => { tip.style.opacity = 0; jump(pageAt(event)); });

  setupMeasure();
}

/* Key M: the mouse draws a measuring tape, to point at something. */
function setupMeasure() {
  const node = $('#measure'), g = surface(node, W, H);
  let from = null, turn = 0;
  drag(node, {
    start(point) { from = point; turn++; },
    move(point) {
      const long = Math.hypot(point.x - from.x, point.y - from.y);
      g.clearRect(0, 0, W, H);
      g.save();
      g.translate(from.x, from.y);
      g.rotate(Math.atan2(point.y - from.y, point.x - from.x));
      g.fillStyle = TAPE; g.strokeStyle = INK; g.lineWidth = 4;
      g.fillRect(0, 0, long, 46); g.strokeRect(0, 0, long, 46);
      g.fillStyle = INK;
      for (let x = 0, i = 0; x < long; x += 20, i++) g.fillRect(x, 0, 3, i % 5 ? 13 : 24);
      g.fillStyle = '#C9D3E0';
      g.fillRect(long - 4, -8, 14, 62); g.strokeRect(long - 4, -8, 14, 62);
      for (const [color, size] of [[INK, 34], [TAPE, 19]]) { g.fillStyle = color; g.beginPath(); g.arc(0, 23, size, 0, 7); g.fill(); }
      g.restore();
    },
    end() { const mine = ++turn; setTimeout(() => mine === turn && g.clearRect(0, 0, W, H), 1800); },
  });
}
