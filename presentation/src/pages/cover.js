import { $, $$, el } from '../engine/dom.js';
import { ease } from '../engine/clock.js';
import { mascot } from '../engine/mascot.js';
import { mouse, W } from '../engine/stage.js';
import { addQr } from '../engine/qr.js';
import { sound } from '../engine/sound.js';

export default {
  id: 'cover', color: 'yellow', steps: 0,
  html: (t) => `<svg class="logo" viewBox="4 10 172 44"><use href="#logo"/></svg>
    <h1>${t.title.map((line) => `<span class="line"><span>${line}</span></span>`).join('')}</h1><p>${t.text}</p>`,
  setup(t) {
    this.qr = addQr(this.root);
    this.qr.prepend(el('span', '', t.scan));
    this.lines = $$('.line span', this.root);
    this.lean = 0;
  },
  enter() { mascot.put(this.root, { x: 700, y: -65, w: 1220, h: 750, scale: 6.4, side: -1, shift: 45, open: 0 }); },
  show() {
    mascot.open(0.22);
    this.lines.forEach((line) => { line.style.transform = ''; });
    $('p', this.root).style.opacity = 1;
    this.qr.style.scale = '';
  },
  async play(step, line) {
    this.lines.forEach((one) => { one.style.transform = 'translateY(115%)'; });
    $('p', this.root).style.opacity = 0;
    this.qr.style.scale = 0;
    const moves = this.lines.map(async (one, i) => {
      await line.wait(150 + i * 130);
      await line.tween(650, (p) => { one.style.transform = p === 1 ? '' : `translateY(${115 * (1 - p)}%)`; }, ease.out);
    });
    await line.wait(700);
    mascot.open(0.22);
    sound.pull(300);
    line.tween(500, (p) => { $('p', this.root).style.opacity = p; });
    await Promise.all(moves);
    sound.pop();
    await line.tween(380, (p) => { this.qr.style.scale = p === 1 ? '' : p; }, ease.out);
  },
  frame(dt) { // the title moves a little with the mouse, the other way
    this.lean += ((mouse.x / W - 0.5) * -22 - this.lean) * Math.min(1, dt * 5);
    $('h1', this.root).style.translate = `${this.lean.toFixed(1)}px`;
  },
};
