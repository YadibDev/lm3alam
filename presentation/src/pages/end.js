import { $, el } from '../engine/dom.js';
import { deck } from '../engine/deck.js';
import { mascot } from '../engine/mascot.js';

export default {
  id: 'end', color: 'ink', steps: 0,
  html: (t) => `<h1>${t.title}</h1><p>${t.text}</p><div class="more"><span>${t.more}</span></div><small>${t.hint}</small>`,
  setup() { // one button for each extra page, with its number: "9 then Enter" does the same
    const first = deck.pages.length;
    CONTENT.extra.forEach((id, i) => {
      const button = el('button', '', `<b class="num">${first + i + 1}</b>${CONTENT.pages[id].tab}`);
      button.onclick = () => { button.blur(); deck.jump(first + i); };
      $('.more', this.root).append(button);
    });
  },
  enter() { mascot.put(this.root, { x: 640, y: 40, w: 1280, h: 920, scale: 8.4, side: -1, shift: 31, open: 0 }); },
  show() { mascot.mood('idle'); },
  async play(step, line) {
    mascot.mood('speaking');
    await line.wait(1700);
    mascot.mood('idle');
  },
};
