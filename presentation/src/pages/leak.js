import { $, $$, clamp, el, lerp } from '../engine/dom.js';
import { ease } from '../engine/clock.js';
import { H, W, at, surface } from '../engine/stage.js';
import { sound } from '../engine/sound.js';

const POINTS = 161, LEVELS = [70, 210, 330, 450], TAP_X = 1736, DROP_EVERY = [1.1, 0.7, 0.4, 0.24], PORTRAIT_X = 295;

/* The surface of the water: a row of small springs. */
class Water {
  height = new Float32Array(POINTS);
  speed = new Float32Array(POINTS);
  level = 0;
  still() { this.height.fill(0); this.speed.fill(0); }
  index(x) { return clamp(Math.round((x / W) * (POINTS - 1)), 0, POINTS - 1); }
  top(x) { return H - this.level - this.height[this.index(x)]; }
  hit(x, force) {
    const i = this.index(x);
    for (let j = -3; j <= 3; j++) if (i + j >= 0 && i + j < POINTS) this.speed[i + j] += force * (1 - Math.abs(j) / 4);
  }
  move(dt) {
    const { height: h, speed: v } = this, part = dt / 3;
    for (let turn = 0; turn < 3; turn++) {
      for (let i = 0; i < POINTS; i++) {
        const left = h[i ? i - 1 : 1], right = h[i < POINTS - 1 ? i + 1 : POINTS - 2];
        v[i] += ((left + right - 2 * h[i]) * 900 - h[i] * 9 - v[i] * 0.9) * part;
      }
      for (let i = 0; i < POINTS; i++) h[i] = clamp(h[i] + v[i] * part, -260, 260);
    }
  }
  path(g) {
    g.beginPath();
    g.moveTo(0, H - this.level - this.height[0]);
    for (let i = 1; i < POINTS; i++) g.lineTo((i / (POINTS - 1)) * W, H - this.level - this.height[i]);
  }
}

export default {
  id: 'leak', color: 'ink', steps: 3,
  html: (t) => `<h2>${t.title}</h2>
    <svg class="pipe" viewBox="0 0 330 330"><path d="M330 92H196a50 50 0 0 0-50 50v70" fill="none" stroke="#7d8ba3" stroke-width="66"/><path d="M330 76H196a66 66 0 0 0-60 40" fill="none" stroke="#c9d3e0" stroke-width="10" stroke-linecap="round"/><rect x="98" y="196" width="96" height="40" rx="9" fill="#A9B5C6"/><rect x="98" y="196" width="96" height="12" rx="6" fill="#e4eaf2"/><rect x="236" y="48" width="38" height="88" rx="9" fill="#A9B5C6"/></svg>
    <img class="portrait face" data-image="mohamed" alt="Mohamed, the customer"><canvas aria-hidden="true"></canvas>`,
  setup(t) {
    this.water = new Water();
    this.g = surface($('canvas', this.root), W, H);
    this.cards = t.questions.map(([question, detail], i) => {
      const node = el('div', 'question', `<b>${question}</b><span>${detail}</span>`);
      this.root.insertBefore(node, $('canvas', this.root));
      return { node, x: 700 + i * 410, y: -200, fall: 0, turn: 0, on: false, wet: false };
    });
    this.root.addEventListener('pointermove', (event) => {
      const point = at(event);
      if (Math.abs(point.y - this.water.top(point.x)) < 90) this.water.hit(point.x, clamp(event.movementY * 9, -160, 160) + clamp(event.movementX * 3, -60, 60));
    });
    this.root.addEventListener('pointerdown', (event) => {
      const point = at(event);
      if (point.y < this.water.top(point.x) - 40) return;
      this.water.hit(point.x, -900);
      this.bubbles.push(...this.newBubbles(point.x, point.y, 9));
      sound.splash();
    });
  },
  newBubbles: (x, y, count) => Array.from({ length: count }, () => ({ x: x + Math.random() * 60 - 30, y: y + Math.random() * 90, size: 3 + Math.random() * 7 })),
  enter(step, back) {
    this.water.still();
    this.water.level = back ? LEVELS[step] : 0;
    Object.assign(this, { drops: [], bubbles: [], nextDrop: 0, drained: false, step });
    this.cards.forEach((card) => { card.on = false; });
  },
  show(step) { this.set(step, false); },
  play(step) { this.set(step, true); },
  set(step, falling) {
    this.step = step;
    this.cards.forEach((card, i) => {
      const on = i < step;
      if (on && !card.on) Object.assign(card, { wet: !falling, y: falling ? -110 : H - LEVELS[step] - 52, fall: 0 });
      card.on = on;
      card.node.style.visibility = on ? 'visible' : 'hidden';
    });
  },
  async leave(line) { // the water goes down the drain
    this.drained = true;
    const from = this.water.level;
    sound.drain();
    await line.tween(850, (p) => { this.water.level = lerp(from, -60, p); }, ease.in);
  },
  frame(dt, time) {
    const { water, g } = this;
    if (!this.drained) water.level += (LEVELS[this.step] - water.level) * (1 - Math.exp(-1.1 * dt));
    if (!this.drained && time > this.nextDrop) {
      this.nextDrop = time + DROP_EVERY[this.step];
      this.drops.push({ y: 236, fall: 0 });
    }
    for (const drop of this.drops) {
      drop.fall += 2600 * dt;
      drop.y += drop.fall * dt;
      if (drop.y > water.top(TAP_X)) {
        water.hit(TAP_X, -230);
        if (this.step < 2) sound.drip();
        this.bubbles.push(...this.newBubbles(TAP_X, water.top(TAP_X) + 60, 3));
        drop.y = Infinity;
      }
    }
    this.drops = this.drops.filter((drop) => drop.y < H);
    water.move(dt);
    const slope = (x) => Math.atan2(water.top(x + 150) - water.top(x - 150), 300);
    for (const card of this.cards) if (card.on) {
      const goal = water.top(card.x) - 52;
      card.fall += (card.y < goal ? 2600 : -(card.y - goal) * 60 - card.fall * 5) * dt;
      card.y += card.fall * dt;
      if (!card.wet && card.y > goal) { card.wet = true; water.hit(card.x, -900); sound.splash(); }
      card.turn += (slope(card.x) * 1.2 + Math.sin(time * 1.3 + card.x) * 0.025 - card.turn) * Math.min(1, dt * 5);
      card.node.style.transform = `translate(${card.x + Math.sin(time * 0.7 + card.x) * 9}px,${card.y}px) rotate(${card.turn}rad)`;
    }
    // Mohamed floats too, when the water is high enough
    const y = Math.min(720, water.top(PORTRAIT_X) - 40);
    $('.portrait', this.root).style.transform = `translate(${PORTRAIT_X - 165}px,${y - 165 + Math.sin(time * 1.1) * 5}px) rotate(${slope(PORTRAIT_X) * 0.6 + Math.sin(time * 0.9) * 0.02}rad)`;
    this.draw(g, time, dt);
  },
  draw(g, time, dt) {
    const { water } = this;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#7FB0FF';
    for (const drop of this.drops) { g.beginPath(); g.ellipse(TAP_X, drop.y, 9, 12 + drop.fall / 160, 0, 0, 7); g.fill(); }
    const color = g.createLinearGradient(0, H - water.level, 0, H);
    color.addColorStop(0, 'rgba(64,128,255,.62)');
    color.addColorStop(1, 'rgba(30,70,184,.94)');
    water.path(g);
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.fillStyle = color;
    g.fill();
    water.path(g);
    g.strokeStyle = '#A9CBFF';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = 'rgba(200,222,255,.6)';
    g.lineWidth = 2.5;
    for (const bubble of this.bubbles) {
      bubble.y -= (40 + bubble.size * 8) * dt;
      g.beginPath();
      g.arc(bubble.x + Math.sin(time * 4 + bubble.size) * 3, bubble.y, bubble.size, 0, 7);
      g.stroke();
    }
    this.bubbles = this.bubbles.filter((bubble) => bubble.y > water.top(bubble.x) + 6).slice(-80);
  },
};
