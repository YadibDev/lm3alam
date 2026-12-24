import { $, $$, clamp, el, lerp } from '../engine/dom.js';
import { createFilm } from '../engine/film.js';
import { W, drag } from '../engine/stage.js';
import { deck } from '../engine/deck.js';

const LONG = 50.6, FLIGHT = 0.7, STAY = 1.5;

export default {
  id: 'film', color: 'ink', steps: 1,
  html: (t) => {
    const person = ([name, job], face, side) => `<div class="person ${side}"><img class="face" data-image="${face}" alt=""><span><b>${name}</b>${job}</span></div>`;
    return `<canvas class="phone left" width="540" height="1170" role="img" aria-label="${t.label}"></canvas><canvas class="phone right" width="540" height="1170" aria-hidden="true"></canvas>
    <div class="middle"><div class="count num"></div><img class="done" data-image="mascot" alt=""><h3></h3></div>
    <div class="wire tapebg"><b></b><u class="hook"></u></div>
    ${person(t.customer, 'mohamed', 'left')}${person(t.worker, 'said', 'right')}
    <div class="poster"><h2>${t.title.join('<br>')}</h2><button aria-label="${t.play}"><svg width="70" height="80" viewBox="0 0 70 80"><path d="M8 6v68l56-34z" fill="#0F1B3D" stroke="#0F1B3D" stroke-width="8" stroke-linejoin="round"/></svg></button></div>
    <div class="bar" data-drag><i class="tapebg"><u class="hook"></u></i></div>`;
  },
  setup(t) {
    const phones = $$('canvas', this.root).map((canvas) => canvas.getContext('2d', { alpha: false }));
    this.open = () => (this.film ??= createFilm((picture) => phones.forEach((g, i) => g.drawImage(picture, i * 540, 0, 540, 1170, 0, 0, 540, 1170))));
    this.tabs = t.beats.map(({ at, tab }) => {
      const node = el('span', '', tab);
      node.style.left = (at / LONG) * W + 'px';
      $('.bar', this.root).append(node);
      return node;
    });
    const seek = (point) => { this.open().time = clamp((point.x / W) * LONG, 0, LONG - 0.1); };
    drag($('.bar', this.root), { start: seek, move: seek });
    for (const canvas of $$('canvas', this.root)) canvas.onclick = () => (this.open().playing ? this.film.pause() : this.film.play());
    $('.poster', this.root).onclick = () => deck.next();
  },
  prepare() { this.open(); },
  enter() { this.beat = -1; this.open().time = 0; },
  show(step) {
    if (step) return void this.open().play();
    this.open().pause();
    this.film.time = 0;
  },
  play(step) { this.show(step); },
  leave() { this.film?.pause(); },
  exit() { this.film?.pause(); },
  frame() {
    const film = this.open(), { beats } = this.texts;
    film.tick();
    const time = film.time;
    $('.bar i', this.root).style.width = (time / LONG) * W + 'px';
    this.tabs.forEach((tab, i) => tab.classList.toggle('past', time > beats[i].at + 1.2));
    const now = beats.findLastIndex(({ at }) => at <= time + 0.01);
    if (now !== this.beat) this.caption(now);
    this.wire(time);
  },
  caption(now) {
    this.beat = now;
    const { side, text } = this.texts.beats[now], last = side === 'both';
    this.root.dataset.side = side;
    const title = $('h3', this.root), count = $('.count', this.root);
    title.textContent = text;
    count.textContent = now + 1;
    count.hidden = last;
    $('.done', this.root).hidden = !last;
    for (const node of [title, count]) node.animate?.([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 350, easing: 'cubic-bezier(.16,1,.3,1)' });
  },
  /* The tape that runs from one phone to the other when something is sent. Only the time of the film decides: it also works backwards. */
  wire(time) {
    const wire = $('.wire', this.root), from = 545, to = 1375;
    const beat = this.texts.beats.find(({ sends, at }) => sends && time > at - FLIGHT && time < at + STAY + 0.35);
    wire.hidden = !beat;
    if (!beat) return;
    const right = beat.side === 'worker', out = clamp((time - beat.at + FLIGHT) / FLIGHT, 0, 1), away = clamp((time - beat.at - STAY) / 0.35, 0, 1);
    const width = lerp(0, to - from, out * (2 - out)) * (1 - away);
    wire.classList.toggle('mirrored', !right);
    wire.style.width = width + 'px';
    const start = right ? lerp(from, to, away) : lerp(to, from, away) - width;
    wire.style.left = start + 'px';
    $('b', wire).textContent = beat.sends;
    $('b', wire).style.opacity = out === 1 && !away ? 1 : 0;
  },
};
