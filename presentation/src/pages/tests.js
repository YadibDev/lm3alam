import { $, $$, clamp, el, lerp, BLUE, INK, TAPE } from '../engine/dom.js';
import { calm, ease } from '../engine/clock.js';
import { at, surface } from '../engine/stage.js';
import { sound } from '../engine/sound.js';

const COLORS = [BLUE, INK, TAPE], WIDE = 1700, TALL = 640, BLOCKS = 6;
const comma = (n) => Math.round(n).toLocaleString('en-US');

export default {
  id: 'tests', color: 'light', steps: 2,
  html: (t) => `<h2><span class="count">0</span> ${t.title}</h2><canvas role="img" aria-label="One square for each test"></canvas>
    <div class="groups">${t.groups.map((group, i) => `<span data-group="${i}"><i style="background:${COLORS[i]}"></i>${DATA.tests.filter(([kind]) => kind === i).length} ${group}</span>`).join('')}</div>
    <div class="name"></div><div class="weight num"><span></span><small>${t.unit}</small></div><div class="weight-text"></div>`,
  setup() {
    this.all = DATA.tests;
    this.canvas = $('canvas', this.root);
    this.lit = this.gather = 0;
    this.over = this.group = -1;
    this.g = surface(this.canvas, WIDE, TALL, () => this.draw());
    this.blocks = Array.from({ length: BLOCKS }, (_, i) => {
      const block = el('div', 'block');
      block.style.top = 672 - i * 94 + 'px';
      this.root.append(block);
      return block;
    });
    this.canvas.onpointermove = (event) => {
      const point = at(event), x = point.x - 110, y = point.y - 226;
      const found = this.all.findIndex((_, i) => { const [a, b] = this.spot(i); return x >= a - 3 && x < a + 34 && y >= b - 3 && y < b + 28; });
      if (found === this.over || this.lit < this.all.length) return;
      this.over = found;
      if (found >= 0) this.tell(found);
      this.draw();
    };
    for (const group of $$('[data-group]', this.root)) {
      group.onpointerenter = () => { this.group = Number(group.dataset.group); this.draw(); };
      group.onpointerleave = () => { this.group = -1; this.draw(); };
    }
  },
  /* On the first step the squares fill the page; then they gather on the left to make room. */
  spot(i) {
    const wide = [(i % 44) * 38.6, Math.floor(i / 44) * 44], close = [(i % 30) * 38.6, Math.floor(i / 30) * 32.4];
    return [lerp(wide[0], close[0], this.gather), lerp(wide[1], close[1], this.gather)];
  },
  draw() {
    const { g } = this;
    if (!g) return;
    g.clearRect(0, 0, WIDE, TALL);
    this.all.forEach(([kind], i) => {
      const [x, y] = this.spot(i), grow = i === this.over ? 4 : 0;
      g.globalAlpha = this.group >= 0 && this.group !== kind ? 0.15 : 1;
      g.fillStyle = i < this.lit ? COLORS[kind] : '#D3DCE7';
      g.beginPath();
      g.roundRect(x - grow, y - grow, 30 + grow * 2, 25 + grow * 2, 6);
      g.fill();
    });
    g.globalAlpha = 1;
  },
  tell(i) { $('.name', this.root).textContent = '✓ ' + this.all[i][1]; },
  light(n) {
    if (n === this.lit && n) return;
    this.lit = n;
    $('.count', this.root).textContent = n;
    if (n) this.tell(n - 1);
    this.draw();
  },
  weight(value, text) { $('.weight span', this.root).textContent = comma(value); $('.weight-text', this.root).textContent = text; },
  enter() { this.over = this.group = -1; },
  show(step) {
    const t = this.texts;
    this.gather = step ? 1 : 0;
    this.light(this.all.length);
    this.draw();
    this.blocks.forEach((block, i) => { block.style.transform = ''; block.style.opacity = step === 1 || (step === 2 && i === 0) ? 1 : 0; });
    this.weight(step === 2 ? t.light : t.heavy, step === 2 ? t.after : t.before);
  },
  async play(step, line) {
    const t = this.texts;
    if (step === 0) {
      this.show(0);
      this.light(0);
      if (calm) return this.light(this.all.length);
      this.draw();
      await line.wait(500);
      let heard = 0;
      await line.tween(4200, (p) => { this.light(Math.floor(p * this.all.length)); if (p - heard > 0.013) { heard = p; sound.tick(); } }, ease.none);
      sound.yes();
    }
    if (step === 1) {
      this.blocks.forEach((block) => { block.style.opacity = 0; });
      this.weight(t.heavy, t.before);
      await line.tween(700, (p) => { this.gather = p; this.draw(); });
      await Promise.all(this.blocks.map(async (block, i) => {
        await line.wait(i * 95);
        await line.tween(330, (p) => { block.style.opacity = 1; block.style.transform = `translateY(${-800 * (1 - p)}px)`; }, ease.in);
        sound.thud();
      }));
      sound.boom();
    }
    if (step === 2) {
      sound.boom();
      $('.weight-text', this.root).textContent = t.after;
      line.tween(900, (p) => { $('.weight span', this.root).textContent = comma(lerp(t.heavy, t.light, p)); }, ease.out);
      await Promise.all(this.blocks.slice(1).reverse().map(async (block, i) => {
        const side = i % 2 ? 1 : -1;
        await line.wait(i * 70);
        await line.tween(850, (p) => { block.style.transform = `translate(${side * p * 900}px,${-500 * p + 1500 * p * p}px) rotate(${side * p * 160}deg)`; block.style.opacity = p < 1 ? 1 : 0; }, ease.none);
      }));
    }
  },
};
