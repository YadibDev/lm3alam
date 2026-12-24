/*
  One clock for everything that moves.
  A Timeline is one sequence of moves. It can be cancelled (it stops there, the rest never runs)
  or finished (everything jumps to its end): no page has to check if it is still on screen.
*/
import { clamp } from './dom.js';
import { report } from './safe.js';

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const ease = {
  both: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t * t,
  none: (t) => t,
};

let now = 0;
const moves = new Set();

export class Timeline {
  dead = false;
  fast = calm;

  /* Calls draw(0..1) for `ms`. Resolves at the end; never resolves when cancelled. */
  tween(ms, draw, curve = ease.both) {
    if (this.dead) return new Promise(() => {});
    if (this.fast) {
      draw(1);
      return Promise.resolve();
    }
    return new Promise((done) => moves.add({ line: this, start: now, ms, draw, curve, done }));
  }

  wait(ms) {
    return this.tween(ms, () => {}, ease.none);
  }

  cancel() {
    this.dead = true;
    for (const move of [...moves]) if (move.line === this) moves.delete(move);
  }

  finish() {
    this.fast = true;
    for (const move of [...moves]) if (move.line === this) end(move);
  }
}

function step(move, part) {
  try {
    move.draw(move.curve(part));
  } catch (error) {
    report('move', error);
    part = 1;
  }
  return part;
}

function end(move) {
  if (!moves.delete(move)) return;
  step(move, 1);
  move.done();
}

const listeners = [];
export const everyFrame = (listener) => listeners.push(listener);

let last = 0;
function tick(time, longest) {
  const dt = clamp((time - last) / 1000, 0, longest);
  last = time;
  now += dt * 1000;
  for (const move of [...moves]) {
    if (!moves.has(move)) continue;
    const part = clamp((now - move.start) / move.ms, 0, 1);
    if (part === 1) end(move);
    else if (step(move, part) === 1) end(move);
  }
  for (const listener of listeners) listener(Math.min(dt, 0.04), now / 1000);
}

export function startClock() {
  last = performance.now();
  const frame = (time) => {
    tick(time, 0.1);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // A window that is fully covered (by the speaker notes, for example) gets no frames: this keeps it going.
  setInterval(() => {
    const time = performance.now();
    if (time - last > 400) tick(time, 1.2);
  }, 250);
}
