/* The stage is always 1920 x 1080 and is scaled to the window. */
import { $, clamp } from './dom.js';

export const W = 1920, H = 1080;
export const mouse = { x: W / 2, y: H / 2 };
let scale = 1, sharp = 1;
const canvases = [];

export function fitStage() {
  scale = Math.min(innerWidth / W, innerHeight / H) || 1;
  $('#stage').style.transform = `scale(${scale}) translate(-50%,-50%)`;
  sharp = clamp(scale * (devicePixelRatio || 1), 0.5, 1.5);
  canvases.forEach(resize);
}

function resize({ node, w, h, redraw }) {
  node.width = w * sharp;
  node.height = h * sharp;
  node.getContext('2d').setTransform(sharp, 0, 0, sharp, 0, 0);
  redraw?.();
}

/* Gives a drawing surface in stage units; redraw() is called again when the window changes. */
export function surface(node, w, h, redraw) {
  const entry = { node, w, h, redraw };
  canvases.push(entry);
  resize({ ...entry, redraw: null });
  return node.getContext('2d');
}
export const redrawAll = () => canvases.forEach((entry) => entry.redraw?.());

/* Mouse position in stage units. */
export function at(event) {
  const box = $('#stage').getBoundingClientRect();
  return { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale };
}
addEventListener('pointermove', (event) => Object.assign(mouse, at(event)), { passive: true });

/* A drag with the mouse or a finger: start(point), move(point), end(). */
export function drag(node, { start, move, end }) {
  let on = false;
  node.addEventListener('pointerdown', (event) => {
    if (start?.(at(event), event) === false) return;
    on = true;
    try { node.setPointerCapture(event.pointerId); } catch { /* the finger is already gone */ }
  });
  node.addEventListener('pointermove', (event) => on && move?.(at(event), event));
  for (const name of ['pointerup', 'pointercancel']) {
    node.addEventListener(name, (event) => { if (on) { on = false; end?.(at(event), event); } });
  }
}
