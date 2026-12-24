import { $, $$, el } from '../engine/dom.js';
import { ease } from '../engine/clock.js';
import { deck } from '../engine/deck.js';
import { sound } from '../engine/sound.js';

/* Between the two phones, in the stage. */
const FROM = 545, TO = 1375;

export default {
  id: 'phones', color: 'ink', steps: 6,
  html: (t) => {
    const person = ([name, job], face, side) => `<div class="person ${side}"><img class="face" data-image="${face}" alt=""><span><b>${name}</b>${job}</span></div>`;
    return `<div class="phone left"></div><div class="phone right"></div>
    <h2>${t.title}</h2><div class="middle"><div class="count num"></div><img class="done" data-image="mascot" alt=""><h3></h3></div>
    <div class="wire tapebg"><b></b><u class="hook"></u></div>
    ${person(t.customer, 'mohamed', 'left')}${person(t.worker, 'said', 'right')}`;
  },
  setup(t) {
    this.wire = $('.wire', this.root);
    this.phones = $$('.phone', this.root).map((phone, i) => {
      const who = i ? 'worker' : 'customer';
      const screens = t.moments.map((_, n) => {
        const image = Object.assign(el('img', 'screen'), { src: DATA.images[`${who}-${n}`], alt: '' });
        phone.append(image);
        return image;
      });
      const touch = el('i', 'touch');
      phone.append(touch);
      phone.onclick = () => deck.next();
      return { phone, screens, touch };
    });
  },
  screen(side, step) { this.phones[side].screens.forEach((image, n) => { image.style.opacity = n === step ? 1 : 0; }); },
  /* width: 0 to 1, how much of the way the tape has done. from: the side that sends. */
  pull(from, width) {
    this.wire.hidden = !width;
    this.wire.classList.toggle('mirrored', from === 1);
    this.wire.style.width = (TO - FROM) * width + 'px';
    this.wire.style.left = (from ? TO - (TO - FROM) * width : FROM) + 'px';
    $('b', this.wire).style.opacity = width === 1 ? 1 : 0;
  },
  say(step) {
    const { text, side } = this.texts.moments[step], last = step === this.steps;
    this.root.dataset.side = side;
    $('h3', this.root).textContent = text;
    $('.count', this.root).textContent = step + 1;
    $('.count', this.root).hidden = last;
    $('.done', this.root).hidden = !last;
  },
  show(step) {
    const { sends, from } = this.texts.moments[step];
    for (const side of [0, 1]) {
      this.screen(side, step);
      this.phones[side].touch.style.opacity = 0;
      this.phones[side].phone.style.transform = '';
    }
    $('b', this.wire).textContent = sends ?? '';
    this.pull(from === 'worker' ? 1 : 0, sends ? 1 : 0);
    this.say(step);
  },
  /* One of them taps, the tape carries the news, the other phone changes. */
  async play(step, line) {
    this.show(Math.max(0, step - 1));
    if (step === 0) return;
    const { sends, from, tap: [x, y] } = this.texts.moments[step], sender = from === 'worker' ? 1 : 0, other = 1 - sender;
    const { touch } = this.phones[sender], { phone } = this.phones[other];
    this.pull(sender, 0);
    Object.assign(touch.style, { left: (x / 540) * 100 + '%', top: (y / 1170) * 100 + '%' });
    sound.pop();
    await line.tween(420, (p) => { touch.style.opacity = Math.sin(p * Math.PI); touch.style.scale = 1.7 - p * 0.8; }, ease.out);
    this.screen(sender, step);
    $('b', this.wire).textContent = sends;
    sound.pull(420);
    await line.tween(480, (p) => this.pull(sender, p), ease.in);
    this.screen(other, step);
    this.say(step);
    if (step === this.steps) sound.yes(); else sound.clack();
    const way = sender ? -1 : 1;
    await line.tween(420, (p) => { phone.style.transform = p === 1 ? '' : `translateX(${way * 26 * Math.sin(p * Math.PI)}px) rotate(${way * 1.6 * Math.sin(p * Math.PI)}deg)`; }, ease.none);
  },
};
