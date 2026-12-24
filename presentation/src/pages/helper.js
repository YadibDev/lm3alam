import { $, el } from '../engine/dom.js';
import { ease } from '../engine/clock.js';
import { createHelper } from '../engine/bouch3ayb.js';
import { deck } from '../engine/deck.js';
import { mascot } from '../engine/mascot.js';
import { sound } from '../engine/sound.js';

export default {
  id: 'helper', color: 'yellow', steps: 3,
  html: (t) => `<h2>${t.title}</h2><div class="chat" aria-live="polite"></div><div class="why"></div>
    <form class="ask"><input type="text" maxlength="120" autocomplete="off" spellcheck="false" dir="auto" aria-label="${t.ask.label}" placeholder="${t.ask.placeholder}"><button>${t.ask.send}</button></form>
    <div class="ideas"></div>`,
  setup(t) {
    this.brain = createHelper(DATA.helper);
    this.chat = $('.chat', this.root);
    this.why = $('.why', this.root);
    this.input = $('input', this.root);
    const send = (question) => deck.act((line) => this.live(line, question));
    $('form', this.root).onsubmit = (event) => {
      event.preventDefault();
      const question = this.input.value.trim();
      if (question) send(question);
      this.input.value = '';
    };
    this.input.onkeydown = (event) => { if (event.key === 'Escape') this.input.blur(); };
    for (const idea of t.ask.ideas) {
      const button = Object.assign(el('button'), { textContent: idea, dir: 'auto', type: 'button' });
      button.onclick = () => { send(idea); button.blur(); };
      $('.ideas', this.root).append(button);
    }
    this.keys = { a: () => this.input.focus({ preventScroll: true }) };
  },
  enter() {
    mascot.put(this.root, { x: 0, y: 180, w: 880, h: 840, scale: 8, side: -1, shift: 3, open: 0.22 });
    this.input.value = '';
  },
  exit() { this.input.blur(); },

  clear() {
    this.chat.className = 'chat';
    this.chat.replaceChildren();
    mascot.mood('idle');
  },
  bubble(text, { mine = false, english = '' } = {}) {
    const node = el('div', 'bubble' + (mine ? ' mine' : ''), '<span dir="auto"></span>');
    node.firstChild.textContent = text;
    if (english) node.append(Object.assign(el('small'), { textContent: english }));
    this.chat.append(node);
    if (this.chat.scrollHeight > this.chat.clientHeight) this.chat.classList.add('small');
    return node;
  },
  explain(text, { number = '', note = '' } = {}) {
    this.why.innerHTML = '';
    if (number) this.why.append(Object.assign(el('b', 'num'), { textContent: number }));
    const box = Object.assign(el('div'), { textContent: text });
    if (note) box.append(Object.assign(el('small'), { textContent: note }));
    this.why.append(box);
  },
  /* The answer appears letter by letter; its English meaning comes at the end. */
  async type(line, text, english) {
    mascot.mood('speaking');
    const node = this.bubble(text);
    const box = node.firstChild;
    await line.tween(Math.min(2600, text.length * 13), (p) => {
      const letters = Math.ceil(text.length * p);
      if (letters !== node.letters && letters % 6 === 0) sound.talk();
      node.letters = letters;
      box.textContent = text.slice(0, letters) || '…';
    }, ease.none);
    if (english) node.append(Object.assign(el('small', 'in'), { textContent: english }));
    if (this.chat.scrollHeight > this.chat.clientHeight) this.chat.classList.add('small');
    mascot.mood('idle');
    return node;
  },
  answerOf(id, lang) { return [this.brain.fact(id).answers[lang], this.texts.english[id]]; },

  show(step) {
    const t = this.texts;
    this.clear();
    if (step === 0) { this.bubble(t.hello.text, { english: t.hello.english }); return this.explain(t.helloWhy); }
    const [question, asked, id, lang] = [
      [t.darija, t.darijaEnglish, t.darijaFact, 'da'],
      [t.madeUp.question, t.madeUp.questionEnglish, t.madeUp.fact, 'fr'],
      [t.gas.question, t.gas.questionEnglish, t.gas.fact, 'fr'],
    ][step - 1];
    const [text, english] = this.answerOf(id, lang);
    this.bubble(question, { mine: true, english: asked });
    this.bubble(text, { english });
    if (step === 1) this.explain(t.darijaWhy, { number: '19' });
    if (step === 2) this.explain(t.madeUp.instead);
    if (step === 3) this.explain(t.gas.why, { number: '15' });
  },
  play(step, line) {
    if (step === 0) return this.show(0);
    this.clear();
    return [this.darija, this.madeUp, this.gas][step - 1].call(this, line);
  },
  async darija(line) {
    const t = this.texts;
    this.bubble(t.darija, { mine: true, english: t.darijaEnglish });
    sound.pop();
    this.explain(t.darijaWhy, { number: '19' });
    mascot.mood('thinking');
    await line.wait(1100);
    await this.type(line, ...this.answerOf(t.darijaFact, 'da'));
  },
  async madeUp(line) {
    const t = this.texts.madeUp;
    this.bubble(t.question, { mine: true, english: t.questionEnglish });
    sound.pop();
    this.explain(t.ask, { note: t.played });
    mascot.mood('thinking');
    await line.wait(900);
    const node = await this.type(line, t.before + t.number + t.after, t.english);
    const number = Object.assign(el('mark'), { textContent: t.number });
    node.firstChild.replaceChildren(t.before, number, t.after);
    await line.wait(500);
    const scan = el('i', 'scan');
    node.append(scan);
    sound.pull(500);
    await line.tween(620, (p) => { scan.style.top = p * 100 + '%'; });
    scan.remove();
    number.classList.add('bad');
    sound.no();
    this.explain(t.caught);
    mascot.mood('listening');
    await line.wait(1700);
    sound.pull(300);
    await line.tween(600, (p) => { node.style.transform = `translate(${700 * p}px,${-260 * p}px) rotate(${24 * p}deg)`; node.style.opacity = 1 - p; }, ease.in);
    node.remove();
    await this.type(line, ...this.answerOf(t.fact, 'fr'));
    sound.yes();
    this.explain(t.instead);
  },
  async gas(line) {
    const t = this.texts.gas, [text, english] = this.answerOf(t.fact, 'fr');
    this.bubble(t.question, { mine: true, english: t.questionEnglish });
    this.bubble(text, { english });
    this.explain(t.why, { number: '15' });
    sound.pop();
    mascot.mood('speaking');
    await line.wait(1600);
    mascot.mood('idle');
  },

  /* A real question typed during the talk. */
  async live(line, question) {
    const t = this.texts.ask;
    this.clear();
    this.bubble(question, { mine: true });
    sound.pop();
    this.explain(t.offline);
    mascot.mood('thinking');
    const reply = this.brain.answer(question);
    await line.wait(700);
    if (reply.kind === 'found') this.scores(reply.best, t.found);
    else this.explain(t[reply.kind], { note: t.offline });
    await this.type(line, reply.text, this.texts.english[reply.id]);
    if (reply.kind === 'none') sound.no(); else sound.yes();
  },
  scores(best, title) {
    const top = best[0].score;
    this.why.innerHTML = '';
    const box = Object.assign(el('div', 'scores'), { textContent: title });
    for (const { fact, score } of best) {
      const row = el('div', 'score', '<i></i><span></span><b class="num"></b>');
      $('span', row).textContent = fact.title;
      $('b', row).textContent = score.toFixed(1);
      $('i', row).style.width = (score / top) * 100 + '%';
      box.append(row);
    }
    this.why.append(box);
  },
};
