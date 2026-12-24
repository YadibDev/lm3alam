import { $, el, INK, TAPE } from '../engine/dom.js';
import { Timeline, ease } from '../engine/clock.js';
import { deck } from '../engine/deck.js';
import { drag } from '../engine/stage.js';
import { sound } from '../engine/sound.js';

const WIDE = 600, TALL = 330, KNOB = 44;

/* One side of a puzzle piece: flat, with a knob (1) or with a hole (-1). */
function side(x, y, dx, dy, long, kind) {
  const end = `L${x + dx * long} ${y + dy * long}`;
  if (!kind) return end;
  const middle = long / 2, neck = KNOB * 0.62;
  return `L${x + dx * (middle - neck)} ${y + dy * (middle - neck)}A${KNOB} ${KNOB} 0 1 ${kind > 0 ? 1 : 0} ${x + dx * (middle + neck)} ${y + dy * (middle + neck)}${end}`;
}
const piece = ([top, right, bottom, left]) =>
  `M0 0${side(0, 0, 1, 0, WIDE, top)}${side(WIDE, 0, 0, 1, TALL, right)}${side(WIDE, TALL, -1, 0, WIDE, bottom)}${side(0, TALL, 0, -1, TALL, left)}Z`;
const SHAPES = [[0, 1, 1, 0], [0, 0, -1, -1], [-1, 1, 0, 0], [1, 0, 0, -1]].map(piece);
const FILLS = ['#fff', TAPE, TAPE, '#fff'], COMES_FROM = [[-1000, -500, -70], [1200, -500, 60], [-1000, 700, 80], [1200, 600, -60]];

export default {
  id: 'team', color: 'blue', steps: 4,
  html: (t) => `<h2>${t.title}</h2><svg class="holes" width="1200" height="660"><g fill="none" stroke="#8FA9EA" stroke-width="5" stroke-dasharray="16 14">${SHAPES.map((shape, i) => `<path transform="translate(${(i % 2) * WIDE} ${(i >> 1) * TALL})" d="${shape}"/>`).join('')}</g></svg>`,
  setup() {
    this.pieces = CONTENT.team.slice(0, 4).map((person, i) => {
      const node = el('div', `piece${i % 2 ? ' right' : ''}${i > 1 ? ' low' : ''}`, `<svg><path data-drag transform="translate(80 80)" d="${SHAPES[i]}" fill="${FILLS[i]}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/></svg><div><b></b></div>`);
      $('b', node).textContent = person.name;
      person.parts.forEach((part) => $('div', node).append(Object.assign(el('span'), { textContent: part })));
      node.style.left = 280 + (i % 2) * WIDE + 'px';
      node.style.top = 166 + (i >> 1) * TALL + 'px';
      this.root.append(node);
      let from = null, home = new Timeline();
      drag($('path', node), {
        start: (point) => { if (deck.step < 4) return false; home.cancel(); from = point; node.style.zIndex = 5; },
        move: (point) => { node.style.transform = `translate(${point.x - from.x}px,${point.y - from.y}px) rotate(${(point.x - from.x) / 60}deg)`; },
        end: (point) => {
          home = new Timeline();
          home.tween(420, (p) => { node.style.transform = p === 1 ? '' : `translate(${(point.x - from.x) * (1 - p)}px,${(point.y - from.y) * (1 - p)}px)`; }).then(() => { node.style.zIndex = ''; sound.snap(); });
        },
      });
      return node;
    });
  },
  show(step) { this.pieces.forEach((node, i) => { node.style.opacity = i < step ? 1 : 0; node.style.transform = ''; }); },
  async play(step, line) {
    if (step === 0) return this.show(0);
    const node = this.pieces[step - 1], [x, y, turn] = COMES_FROM[step - 1];
    sound.pull(500);
    await line.tween(720, (p) => {
      node.style.opacity = 1;
      node.style.transform = p === 1 ? '' : `translate(${x * (1 - p)}px,${y * (1 - p)}px) rotate(${turn * (1 - p)}deg) scale(${1.25 - 0.25 * p})`;
    }, ease.out);
    sound.snap();
    if (step < 4) return;
    sound.yes();
    await line.tween(520, (p) => this.pieces.forEach((one) => { one.style.transform = p === 1 ? '' : `translateY(${-34 * Math.sin(p * Math.PI)}px)`; }), ease.none);
  },
};
