export const $ = (query, root = document) => root.querySelector(query);
export const $$ = (query, root = document) => [...root.querySelectorAll(query)];

export function el(tag, className = '', html = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.innerHTML = html;
  return node;
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const lerp = (from, to, part) => from + (to - from) * part;

export const INK = '#0F1B3D', BLUE = '#1E46B8', TAPE = '#FFC21A', GROUND = '#EDF1F5';
