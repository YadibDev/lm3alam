import { $ } from '../engine/dom.js';
import { ease } from '../engine/clock.js';
import { deck } from '../engine/deck.js';
import { sound } from '../engine/sound.js';

const camera = $('#camera');

export default {
  id: 'arabic', color: 'light', steps: 1,
  html: () => `<h2></h2><div class="laptop"><img alt=""></div><div class="phone"><img class="screen" alt=""></div><div class="words"><b></b><small dir="ltr" lang="en"></small></div>`,
  turn(arabic) {
    const { root, texts: t } = this, code = arabic ? 'ar' : 'fr';
    deck.mirrored = arabic;
    camera.classList.toggle('mirrored', arabic);
    root.dir = arabic ? 'rtl' : 'ltr';
    root.lang = arabic ? 'ar' : 'en';
    $('h2', root).textContent = arabic ? t.titleArabic : t.title;
    $('.words b', root).textContent = arabic ? t.textArabic : t.text;
    $('.words small', root).textContent = arabic ? t.textArabicEnglish : '';
    $('.laptop img', root).src = DATA.images[code + '-way-desk'];
    $('.laptop img', root).alt = t.alts[0];
    $('.phone img', root).src = DATA.images[code + '-offers'];
    $('.phone img', root).alt = t.alts[1];
  },
  show(step) { this.turn(step === 1); },
  async play(step, line) {
    if (step === 0) return this.turn(false);
    sound.pull(600);
    await line.tween(430, (p) => { camera.style.transform = `rotateY(${90 * p}deg) scale(${1 - 0.12 * p})`; }, ease.in);
    this.turn(true);
    await line.tween(620, (p) => { camera.style.transform = p === 1 ? '' : `rotateY(${-90 * (1 - p)}deg) scale(${0.88 + 0.12 * p})`; }, ease.out);
    sound.clack();
  },
  leave() { camera.style.transform = ''; },
  exit() { deck.mirrored = false; camera.classList.remove('mirrored'); },
};
