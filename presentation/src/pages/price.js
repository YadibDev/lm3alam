import { $, $$, clamp, el, BLUE, GROUND, INK, TAPE } from '../engine/dom.js';
import { calm } from '../engine/clock.js';
import { W, drag, surface } from '../engine/stage.js';
import { sound } from '../engine/sound.js';

const TALL = 190, PER_DH = 9, MIN = 20, MAX = 400, USUAL = [100, 200], START = 150;
const round = (price) => Math.round(price / 10) * 10;

export default {
  id: 'price', color: 'light', steps: 1,
  html: (t) => `<h2>${t.title}</h2><div class="value num"><span>0</span><small>DH</small></div><div class="verdict"></div>
    <canvas data-drag tabindex="0" role="slider" aria-label="${t.slider}" aria-valuemin="${MIN}" aria-valuemax="${MAX}"></canvas>`,
  keys: {},
  setup(t) {
    this.ruler = $('canvas', this.root);
    this.value = $('.value span', this.root);
    this.price = this.goal = 0;
    this.shown = -1;
    this.g = surface(this.ruler, W, TALL, () => this.draw());
    this.offers = t.offers.map((offer, i) => {
      const node = el('div', 'offer', `<img class="face" src="${DATA.images[offer.face]}" alt=""><b>${offer.name}</b><span></span><i class="num"></i>`);
      node.style.left = 110 + i * 580 + 'px';
      node.style.transitionDelay = i * 0.12 + 's';
      this.root.append(node);
      return { ...offer, node };
    });
    let from = null;
    drag(this.ruler, {
      start: (point) => { from = { x: point.x, price: this.goal }; this.held = true; },
      move: (point) => { this.goal = this.price = clamp(from.price - (point.x - from.x) / PER_DH, MIN, MAX); },
      end: () => { this.held = false; this.goal = round(this.goal); },
    });
    const change = (by) => () => { this.goal = clamp(round(this.goal) + by, MIN, MAX); };
    this.keys = { ArrowUp: change(10), ArrowDown: change(-10) };
  },
  enter(step, back) {
    this.held = false;
    this.goal = back ? this.goal || START : 0;
    this.price = this.goal;
    this.shown = -1;
  },
  show() { this.goal = Math.max(this.goal, START); },
  async play(step, line) {
    if (step === 0) { await line.wait(500); this.goal = START; }
    if (step === 1) { this.goal = this.held ? this.goal : Math.max(this.goal, START); sound.pop(); }
  },
  frame(dt) {
    const speed = this.held ? 40 : 4.5;
    this.price = Math.abs(this.goal - this.price) < 0.05 || calm ? this.goal : this.price + (this.goal - this.price) * (1 - Math.exp(-speed * dt));
    this.draw();
    const price = Math.round(this.price / 5) * 5;
    if (price !== this.shown) this.write(price);
  },
  write(price) {
    const { texts } = this;
    if (this.shown >= 0 && price % 10 === 0) sound.tick();
    this.shown = price;
    this.value.textContent = price;
    this.ruler.setAttribute('aria-valuenow', price);
    $('.verdict', this.root).textContent = price < USUAL[0] ? texts.below : price > USUAL[1] ? texts.above : texts.inside;
    for (const offer of this.offers) {
      const agrees = !offer.visit && price >= offer.price;
      $('span', offer.node).textContent = agrees ? texts.accepts : offer.text;
      $('.num', offer.node).textContent = (agrees ? price : offer.price) + ' DH';
      offer.node.classList.toggle('agrees', agrees);
    }
  },
  draw() {
    const { g, price } = this, half = W / 2, x = (dirhams) => half + (dirhams - price) * PER_DH;
    if (!g) return;
    g.fillStyle = TAPE;
    g.fillRect(0, 0, W, TALL);
    g.fillStyle = INK;
    g.textAlign = 'center';
    g.font = '700 62px "Barlow Condensed"';
    for (let d = Math.max(0, Math.floor((price - 112) / 5) * 5); d < price + 112; d += 5) {
      const big = d % 50 === 0;
      g.fillRect(x(d) - (big ? 4 : 2.5), 0, big ? 8 : 5, big ? 66 : d % 10 ? 26 : 42);
      if (big) g.fillText(d, x(d), 128);
    }
    if (price < 112) { g.fillStyle = GROUND; g.fillRect(0, 0, x(0) - 4, TALL); }
    g.fillStyle = BLUE;
    g.fillRect(x(USUAL[0]), 162, (USUAL[1] - USUAL[0]) * PER_DH, 28);
    g.beginPath();
    g.moveTo(half - 30, 0);
    g.lineTo(half + 30, 0);
    g.lineTo(half, 46);
    g.fill();
  },
};
