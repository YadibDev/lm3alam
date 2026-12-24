import { $, $$, lerp, INK, TAPE } from '../engine/dom.js';
import { ease } from '../engine/clock.js';
import { H, W, at, surface } from '../engine/stage.js';
import { deck } from '../engine/deck.js';
import { sound } from '../engine/sound.js';

const RED = '#FF5A4D', GREEN = '#7FE0B0', BOX_X = [730, 1160, 1590], GO_Y = 420, BACK_Y = 560;
const NET = { left: 500, top: 226, right: 1830, bottom: 750 };
const ICONS = [
  '<path d="M13 4h3a2 2 0 0 1 2 2v14M2 20h3M13 20h9M10 12v.01M13 4.6v16a1 1 0 0 1-1.2 1L5 20V5.6a2 2 0 0 1 1.5-2l4-1A2 2 0 0 1 13 4.600z"/>',
  '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01M6 18h.01"/>',
  '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0"/>',
];

export default {
  id: 'doors', color: 'ink', steps: 2,
  html: (t) => `<h2>${t.title}</h2>
    <button class="person" style="top:226px"><img class="face" data-image="mohamed" alt="">${t.customer}<span></span></button>
    <div class="person" style="top:560px"><img class="face" data-image="said" alt="">${t.worker}<span></span></div>
    <div class="network"><span>${t.network}</span></div>
    ${t.boxes.map(([name, what], i) => `<div class="box ${i ? '' : 'door'}" style="left:${570 + i * 430}px"><svg viewBox="0 0 24 24" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS[i]}</svg><b>${name}</b><span>${what}</span></div>`).join('')}
    <canvas aria-hidden="true"></canvas><div class="say"></div><div class="outside">${t.outside}</div>`,
  setup() {
    this.g = surface($('canvas', this.root), W, H);
    this.boxes = $$('.box', this.root);
    this.people = $$('.person', this.root);
    this.network = $('.network', this.root);
    this.balls = [];
    this.sparks = [];
    this.people[0].onclick = () => { if (deck.busy) return; if (deck.step < 1) deck.markStep(1); deck.act((line) => this.follow(line)); };
    this.root.addEventListener('pointerdown', (event) => {
      const { x, y } = at(event);
      const inside = x > NET.left && x < NET.right && y > NET.top && y < NET.bottom;
      if (deck.busy || deck.step < 2 || inside || event.target.closest('.person')) return;
      const wall = [Math.min(NET.right, Math.max(NET.left, x)), Math.min(NET.bottom, Math.max(NET.top, y))];
      deck.act((line) => { this.say(this.texts.safe); return this.shot(line, [x, y], wall); });
    });
  },
  say(text) { $('.say', this.root).textContent = text; },
  person(i, text, lit) { $('span', this.people[i]).textContent = text; this.people[i].classList.toggle('lit', lit); },
  clean() {
    this.balls = [];
    this.network.classList.remove('hit');
    this.boxes.forEach((box) => { box.style.transform = ''; });
    this.person(0, '', false);
    this.person(1, '', false);
  },
  show(step) {
    const t = this.texts;
    this.clean();
    this.say([t.rest, t.back, t.safe][step]);
    if (step === 1) { this.person(0, t.sends, true); this.person(1, t.gets, true); }
  },
  play(step, line) {
    if (step === 0) return this.show(0);
    return step === 1 ? this.follow(line) : this.attack(line);
  },
  async fly(line, points, color, ms, arrived) {
    const ball = { color, x: points[0][0], y: points[0][1], trail: [] };
    this.balls.push(ball);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      await line.tween(ms, (p) => { ball.x = lerp(a[0], b[0], p); ball.y = lerp(a[1], b[1], p); });
      arrived?.(i);
    }
    this.balls = this.balls.filter((other) => other !== ball);
  },
  bump(line, i) {
    sound.pop();
    line.tween(260, (p) => { this.boxes[i].style.transform = p === 1 ? '' : `translate(${6 * Math.sin(p * 3.14)}px,${7 * Math.sin(p * 3.14)}px)`; }, ease.none);
  },
  async follow(line) {
    const t = this.texts;
    this.clean();
    this.person(0, t.sends, true);
    this.say(t.go);
    await this.fly(line, [[340, 376], ...BOX_X.map((x) => [x, GO_Y])], TAPE, 620, (i) => this.bump(line, i - 1));
    this.say(t.back);
    await this.fly(line, [...BOX_X.map((x) => [x, BACK_Y]).reverse(), [340, 710]], GREEN, 520, (i) => i < 3 && this.bump(line, 2 - i));
    this.person(1, t.gets, true);
    sound.yes();
  },
  async shot(line, from, wall) {
    await this.fly(line, [from, wall], RED, 330);
    for (let i = 0; i < 26; i++) {
      const way = Math.random() * 6.3, speed = 150 + Math.random() * 500;
      this.sparks.push({ x: wall[0], y: wall[1], vx: Math.cos(way) * speed, vy: Math.sin(way) * speed, life: 1 });
    }
    this.network.classList.add('hit');
    line.wait(260).then(() => this.network.classList.remove('hit'));
    sound.no();
    this.fly(line, [wall, [lerp(wall[0], from[0], 1.3), lerp(wall[1], from[1], 1.3)]], RED, 300);
    await line.wait(320);
  },
  async attack(line) {
    this.clean();
    this.say(this.texts.attack);
    for (const [from, wall] of [[[1890, 60], [1700, 226]], [[1900, 900], [1830, 640]], [[1250, 800], [1200, 750]], [[1300, 40], [1400, 226]]]) await this.shot(line, from, wall);
    await line.wait(500);
    this.say(this.texts.safe);
  },
  frame(dt) {
    const { g } = this;
    g.clearRect(0, 0, W, H);
    g.lineCap = 'round';
    g.lineWidth = 6;
    for (const [color, y, phoneY] of [['rgba(255,255,255,.75)', GO_Y, 376], ['rgba(127,224,176,.75)', BACK_Y, 710]]) {
      g.strokeStyle = color;
      for (const [a, b] of [[340, 570], [890, 1000], [1320, 1430]]) { g.beginPath(); g.moveTo(a + 8, a === 340 ? phoneY : y); g.lineTo(b - 8, y); g.stroke(); }
    }
    const dot = (x, y, size) => { g.beginPath(); g.arc(x, y, size, 0, 7); g.fill(); };
    for (const ball of this.balls) {
      ball.trail.push([ball.x, ball.y]);
      if (ball.trail.length > 16) ball.trail.shift();
      g.fillStyle = ball.color;
      ball.trail.forEach(([x, y], i) => { g.globalAlpha = i / 22; dot(x, y, 5 + i); });
      g.globalAlpha = 1;
      dot(ball.x, ball.y, 21);
      g.lineWidth = 5;
      g.strokeStyle = INK;
      g.stroke();
    }
    g.fillStyle = '#FF8A7F';
    for (const spark of this.sparks) {
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.life -= dt * 2;
      g.globalAlpha = Math.max(0, spark.life);
      g.fillRect(spark.x - 5, spark.y - 5, 10, 10);
    }
    g.globalAlpha = 1;
    this.sparks = this.sparks.filter((spark) => spark.life > 0);
  },
};
