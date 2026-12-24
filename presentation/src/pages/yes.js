import { $, lerp } from '../engine/dom.js';
import { ease } from '../engine/clock.js';
import { deck } from '../engine/deck.js';
import { sound } from '../engine/sound.js';

const YES = [323, 853], NO = [323, 902], START = [1140, 325];

export default {
  id: 'yes', color: 'light', steps: 2,
  html: (t) => `<div class="phone"><img class="screen" data-image="fr-final" alt="${t.screen}"></div>
    <button class="hit accept" aria-label="${t.acceptLabel}"></button><button class="hit refuse" aria-label="${t.refuseLabel}"></button>
    <h2>${t.title}</h2><img class="worker face" data-image="said" alt="Said"><button class="start"></button>
    <div class="code"><small>${t.code}</small><pre><span>if pending_price(db, job_id):</span><span class="rule">    raise RuleError("price_waiting")</span></pre></div>
    <div class="result"></div><div class="stamp num"></div><div class="touch"></div><div class="packet"></div>`,
  setup() {
    for (const name of ['start', 'code', 'result', 'stamp', 'touch', 'packet']) this[name] = $('.' + name, this.root);
    const click = (step, action) => () => {
      if (deck.busy) return;
      if (deck.step < step) deck.markStep(step);
      deck.act((line) => action.call(this, line));
    };
    this.start.onclick = click(1, this.cheat);
    $('.accept', this.root).onclick = click(1, this.accept);
    $('.refuse', this.root).onclick = click(1, this.refuse);
  },
  say([title, detail = '']) {
    this.result.replaceChildren(title, Object.assign(document.createElement('small'), { textContent: detail }));
  },
  clean() {
    this.code.classList.remove('no', 'yes');
    this.start.classList.remove('ok', 'down');
    this.start.textContent = this.texts.button;
    for (const node of [this.stamp, this.touch, this.packet]) node.style.opacity = 0;
    $('#camera').style.transform = '';
  },
  mark(text, good) {
    this.stamp.textContent = text;
    this.stamp.classList.toggle('good', good);
    this.stamp.style.cssText = 'opacity:1';
  },
  show(step) {
    const t = this.texts;
    this.clean();
    if (step === 0) return this.say(t.waiting);
    if (step === 1) { this.code.classList.add('no'); this.mark('409', false); return this.say(t.cheated); }
    this.accepted();
    this.mark('200', true);
    this.say(t.accepted);
  },
  play(step, line) {
    if (step === 0) return this.show(0);
    return step === 1 ? this.cheat(line) : this.accept(line);
  },
  accepted() {
    this.code.classList.add('yes');
    this.start.classList.add('ok');
    this.start.textContent = this.texts.started;
  },
  async press(line, [x, y]) {
    Object.assign(this.touch.style, { left: x - 45 + 'px', top: y - 45 + 'px' });
    await line.tween(420, (p) => { this.touch.style.opacity = Math.sin(p * Math.PI); this.touch.style.transform = `scale(${1.7 - p * 0.8})`; }, ease.out);
  },
  async stampDown(line, text, good) {
    this.mark(text, good);
    if (good) sound.yes(); else sound.boom();
    await line.tween(200, (p) => { this.stamp.style.opacity = p; this.stamp.style.transform = `scale(${3.2 - 2.2 * p}) rotate(-9deg)`; }, ease.in);
    if (good) return;
    const camera = $('#camera');
    line.tween(380, (p) => { camera.style.transform = p === 1 ? '' : `translate(${Math.sin(p * 40) * 20 * (1 - p)}px,${Math.cos(p * 34) * 12 * (1 - p)}px)`; }, ease.none);
  },
  async cheat(line) {
    this.clean();
    this.say(this.texts.trying);
    sound.pop();
    this.start.classList.add('down');
    await this.press(line, START);
    this.start.classList.remove('down');
    await line.tween(330, (p) => { Object.assign(this.packet.style, { left: '1123px', top: lerp(384, 440, p) + 'px', opacity: p < 1 ? 1 : 0 }); }, ease.in);
    this.code.classList.add('no');
    await this.stampDown(line, '409', false);
    this.say(this.texts.cheated);
  },
  async accept(line) {
    this.clean();
    this.say(this.texts.accepting);
    await this.press(line, YES);
    this.accepted();
    await this.stampDown(line, '200', true);
    this.say(this.texts.accepted);
  },
  async refuse(line) {
    this.clean();
    this.say(this.texts.refusing);
    await this.press(line, NO);
    sound.no();
    this.start.textContent = this.texts.stopped;
    await this.stampDown(line, '50 DH', false);
    this.say(this.texts.refused);
  },
};
