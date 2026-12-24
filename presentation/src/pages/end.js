import { mascot } from '../engine/mascot.js';

export default {
  id: 'end', color: 'ink', steps: 0,
  html: (t) => `<h1>${t.title}</h1><p>${t.text}</p><small>${t.hint}</small>`,
  enter() { mascot.put(this.root, { x: 640, y: 40, w: 1280, h: 920, scale: 8.4, side: -1, shift: 31, open: 0 }); },
  show() { mascot.mood('idle'); },
  async play(step, line) {
    mascot.mood('speaking');
    await line.wait(1700);
    mascot.mood('idle');
  },
};
