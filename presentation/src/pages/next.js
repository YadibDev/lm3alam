import { $$ } from '../engine/dom.js';
import { ease } from '../engine/clock.js';
import { mascot } from '../engine/mascot.js';
import { sound } from '../engine/sound.js';

const LONG = [900, 1010, 1120];

export default {
  id: 'next', color: 'yellow', steps: 0,
  html: (t) => `<h2>${t.title}</h2>${t.items.map(([title, text], i) => `<div class="blade" style="top:${236 + i * 240}px"><div><b>${title}</b><span>${text}</span></div><u class="hook"></u></div>`).join('')}`,
  setup() { this.blades = $$('.blade', this.root); },
  enter() { mascot.put(this.root, { x: 1100, y: 150, w: 820, h: 860, scale: 7.8, shift: 5, open: 0 }); },
  show() { this.blades.forEach((blade, i) => { blade.style.width = LONG[i] + 'px'; }); },
  async play(step, line) {
    this.blades.forEach((blade) => { blade.style.width = 0; });
    await line.wait(1000);
    await Promise.all(this.blades.map(async (blade, i) => {
      await line.wait(i * 420);
      sound.pull(420);
      await line.tween(480, (p) => { blade.style.width = LONG[i] * p + 'px'; }, ease.out);
      sound.clack();
    }));
  },
};
