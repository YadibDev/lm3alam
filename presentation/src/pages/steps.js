import { $, el } from '../engine/dom.js';
import { sound } from '../engine/sound.js';
import { deck } from '../engine/deck.js';

export default {
  id: 'steps', color: 'blue', steps: 4,
  html: () => '<div class="big num"></div><div class="caption"><b></b><span></span></div>',
  setup(t) {
    this.phones = t.steps.map(({ screen, title }, i) => {
      const phone = el('div', 'phone', `<img class="screen" src="${DATA.images[screen]}" alt="Customer screen: ${title}">`);
      const label = el('div', 'label', `${i + 1}. ${title}`);
      label.style.left = 60 + i * 457 + 'px';
      phone.onclick = () => deck.toStep(i);
      this.root.append(phone, label);
      return phone;
    });
  },
  show(step) {
    const together = step === this.phones.length;
    this.phones.forEach((phone, i) => {
      const behind = i - step;
      phone.style.opacity = !together && behind < 0 ? 0 : 1;
      phone.style.zIndex = together ? 1 : 9 - Math.abs(behind);
      phone.style.transform = together
        ? `translate(${73 + i * 457}px,18px) scale(.955)`
        : behind < 0
          ? 'translate(2100px,60px) rotate(16deg)'
          : `translate(${1130 + behind * 170}px,${74 + behind * 22}px) scale(${1 - behind * 0.1}) rotate(${behind * 2.5}deg)`;
    });
    if (together) return;
    const { title, text } = this.texts.steps[step];
    $('.big', this.root).textContent = step + 1;
    $('.caption b', this.root).textContent = title;
    $('.caption span', this.root).textContent = text;
  },
  async play(step, line) {
    this.show(step);
    sound.snap();
    if (step === this.phones.length) return;
    const caption = $('.caption', this.root), big = $('.big', this.root);
    await line.tween(380, (p) => {
      caption.style.opacity = big.style.opacity = p === 1 ? '' : p;
      caption.style.translate = p === 1 ? '' : `${-60 * (1 - p)}px`;
      big.style.translate = p === 1 ? '' : `0 ${-50 * (1 - p)}px`;
    });
  },
};
