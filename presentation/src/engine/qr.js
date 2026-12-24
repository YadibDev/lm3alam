/* The QR code of the website: a small card on some pages; key Q or a click shows it very big. */
import { $, el } from './dom.js';

const card = (address) => `<img src="${DATA.images.qr}" alt="QR code: ${address}"><b>${address}</b>`;
const address = () => CONTENT.site.replace(/^https?:\/\/|\/$/g, '');
const big = $('#qr');

export const toggleQr = () => big.classList.toggle('on');
export const closeQr = () => big.classList.remove('on');

export function addQr(root) {
  const node = el('button', 'qr', card(address()));
  node.onclick = () => { node.blur(); toggleQr(); };
  root.append(node);
  return node;
}
export function setupQr() {
  big.innerHTML = card(address());
  big.onclick = closeQr;
}
