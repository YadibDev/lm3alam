/* Bouch3ayb in 3D: one single model that moves from page to page. Without 3D, a flat picture takes its place. */
import { el } from './dom.js';
import { report } from './safe.js';

const canvas = el('canvas');
canvas.id = 'b3';
let model = null, picture = null, tried = false, place = null, hidden = false;

function showPicture() {
  const { host, x, y, w, h, scale, shift = 0 } = place;
  picture ??= Object.assign(el('img', 'flat'), { src: DATA.images.mascot, alt: 'Bouch3ayb' });
  Object.assign(picture.style, {
    left: x + w / 2 + shift * scale - h * 0.36 + 'px', top: y + h * 0.12 + 'px', width: h * 0.72 + 'px', height: h * 0.76 + 'px',
  });
  host.append(picture);
}

/* If the graphics card gives up, the flat picture is shown until the 3D comes back. */
canvas.addEventListener('webglcontextlost', () => { hidden = true; canvas.style.visibility = 'hidden'; if (place) showPicture(); });
canvas.addEventListener('webglcontextrestored', () => { hidden = false; canvas.style.visibility = ''; picture?.remove(); });

export const mascot = {
  get is3d() { return Boolean(model) && !hidden; },
  put(host, spot) {
    place = { host, ...spot };
    const { x, y, w, h, scale, side = 1, shift = 0, open = 0, mood = 'idle' } = spot;
    if (!model && !tried) {
      tried = true;
      try { model = window.createBouch3ayb?.(canvas, { width: w, height: h, scale, label: '' }) ?? null; } catch (error) { report('mascot', error); }
    }
    if (model) {
      canvas.style.left = x + 'px';
      canvas.style.top = y + 'px';
      host.append(canvas);
      model.size(w, h, scale);
      model.setSide(side);
      Object.assign(model, { shift, open, state: mood, visible: true });
    }
    if (!model || hidden) showPicture(); else picture?.remove();
  },
  mood(state) { if (model) model.state = state; },
  open(amount) { if (model) model.open = amount; },
  hide() { if (model) model.visible = false; },
};
