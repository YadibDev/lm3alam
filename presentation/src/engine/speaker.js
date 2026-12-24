/* The speaker window: notes of the page, time, and what comes next. It also drives the talk. */
import { deck } from './deck.js';
import { onKey } from './controls.js';
import { remember, recall } from './memory.js';

let texts = null, limit = 0, page = null, began = recall('began', 0);

const STYLE = `*{box-sizing:border-box}body{margin:0;background:#0F1B3D;color:#fff;font:22px/1.5 Arial,sans-serif;display:grid;grid-template-rows:auto auto 1fr auto;height:100vh}
header,footer{display:flex;gap:28px;align-items:center;padding:16px 28px;background:#081330}header b{font-size:46px;font-variant-numeric:tabular-nums}
#state{padding:4px 14px;border-radius:8px;font-weight:700;background:#0B6B44}#state.late{background:#B3261E}h1{font-size:28px;margin:0}
#bar{height:8px;background:#26376b}#bar i{display:block;height:8px;width:0;background:#FFC21A}
#notes{padding:18px 28px;overflow:auto}#notes p{margin:0 0 14px;padding:8px 14px;border-radius:10px;opacity:.72}#notes p.now{background:#FFC21A;color:#0F1B3D;opacity:1;font-weight:700}
button{font:700 20px Arial;padding:12px 22px;border:0;border-radius:10px;background:#1E46B8;color:#fff;cursor:pointer}#after{margin-left:auto;color:#A9B5C6}`;

const isOpen = () => page && !page.closed && page.document.getElementById('notes');
const part = (id) => page.document.getElementById(id);
const startOf = (n) => deck.pages.slice(0, Math.min(n, deck.talkPages)).reduce((sum, { seconds }) => sum + seconds, 0);

export function startTalkClock() {
  began ||= Date.now();
  remember('began', began);
}

export function openSpeaker() {
  page = window.open('', 'maalem-notes', 'width=1000,height=720');
  if (!page) return alert(texts.blocked);
  const doc = page.document;
  doc.open();
  doc.write(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>${texts.window}</title><style>${STYLE}</style>
<header><b id="clock">0:00</b><span id="state"></span><h1 id="title"></h1></header><div id="bar"><i></i></div><main id="notes"></main>
<footer><button id="back">${texts.back}</button><button id="next">${texts.next}</button><button id="zero">${texts.zero}</button><span id="after"></span></footer></html>`);
  doc.close();
  doc.addEventListener('keydown', onKey);
  const press = (key) => () => onKey(new KeyboardEvent('keydown', { key }));
  part('back').onclick = press('ArrowLeft');
  part('next').onclick = press('ArrowRight');
  part('zero').onclick = () => {
    began = Date.now() - startOf(deck.page) * 1000; // the clock starts again as if we were on time here
    remember('began', began);
    showClock();
  };
  showNotes(deck.page, deck.step);
  showClock();
}

function showNotes(n, step) {
  if (!isOpen() || n < 0) return;
  const { title, notes } = deck.pages[n], after = n < deck.talkPages ? deck.pages[n + 1] : n > deck.talkPages && deck.pages[deck.talkPages];
  part('title').textContent = (n < deck.talkPages ? `${n + 1}/${deck.talkPages}. ` : '') + title;
  part('after').textContent = after ? `${texts.after} ${after.title}` : '';
  let count = 0;
  part('notes').replaceChildren(...notes.map((text) => {
    const line = page.document.createElement('p'), isStep = text.startsWith('[→]');
    if (isStep) count++;
    line.textContent = text;
    if (count === step && (isStep || step === 0)) line.className = 'now';
    return line;
  }));
  page.document.querySelector('.now')?.scrollIntoView({ block: 'nearest' });
}

const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function showClock() {
  if (!isOpen()) return;
  const seconds = began ? Math.floor((Date.now() - began) / 1000) : 0, n = Math.max(0, deck.page);
  const start = startOf(n), planned = deck.pages[n].seconds, late = seconds - start - planned;
  part('clock').textContent = minutes(seconds) + (limit ? ` / ${minutes(limit)}` : '');
  const state = part('state'), questions = n >= deck.talkPages;
  state.textContent = questions ? texts.questions : late > 0 ? texts.late(late) : seconds < start - 15 ? texts.early(start - seconds) : texts.onTime;
  state.className = !questions && late > 0 ? 'late' : '';
  page.document.querySelector('#bar i').style.width = (planned && !questions ? Math.min(100, Math.max(0, ((seconds - start) / planned) * 100)) : 0) + '%';
}

export function setupSpeaker(speakerTexts, talkLimit) {
  texts = speakerTexts;
  limit = talkLimit;
  deck.onChange(showNotes);
  setInterval(showClock, 500);
}
