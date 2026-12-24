/* The opening: the tape comes out of the logo and becomes the first page. */
import { $, $$, clamp, lerp } from './dom.js';
import { Timeline, ease } from './clock.js';
import { drag } from './stage.js';
import { sound, wakeSound } from './sound.js';
import { deck } from './deck.js';

const gate = $('#gate'), blade = $('.blade', gate), title = $('p', gate), REST = 190;
let opening = false, line = new Timeline();

const close = () => { gate.hidden = true; gate.remove(); };
export const skipGate = close;

export async function openGate() {
  if (opening || deck.opened) return;
  opening = true;
  wakeSound();
  line.cancel();
  line = new Timeline();
  $$('p,small', gate).forEach((text) => { text.style.opacity = 0; });
  const from = blade.offsetWidth;
  sound.pull(420);
  setTimeout(() => line.finish(), 2500); // never stuck here
  await line.tween(420, (p) => { blade.style.width = lerp(from, 1640, p) + 'px'; }, ease.in);
  sound.clack();
  await line.tween(520, (p) => {
    Object.assign(blade.style, {
      left: lerp(330, 0, p) + 'px', top: lerp(586, 0, p) + 'px', width: lerp(1640, 1990, p) + 'px', height: lerp(84, 1080, p) + 'px',
      backgroundSize: `150px ${lerp(46, 0, p)}px,30px ${lerp(26, 0, p)}px`,
    });
  });
  close();
  deck.open();
}

export function setupGate(texts) {
  title.textContent = texts.title;
  $('small', gate).textContent = texts.keys;
  let from = 0, heard = 0;
  drag(gate, {
    start(point) { wakeSound(); from = point.x; $('.hook', blade).style.animation = 'none'; },
    move(point) {
      if (opening) return;
      const width = Math.max(REST, REST + point.x - from);
      blade.style.width = width + 'px';
      title.style.opacity = 1 - clamp((width - REST) / 200, 0, 1);
      if (Math.abs(width - heard) > 30) { heard = width; sound.tick(); }
      if (width > 900) openGate();
    },
    end() {
      if (opening) return;
      const width = blade.offsetWidth;
      if (width < REST + 20) return openGate(); // a simple click
      line.tween(300, (p) => { blade.style.width = lerp(width, REST, p) + 'px'; title.style.opacity = p; }).then(sound.clack);
    },
  });
}
