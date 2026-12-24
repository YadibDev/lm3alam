/* After a reload (F5) the talk comes back to the same page, and the clock goes on. Only in this browser tab. */
const NAME = 'maalem-talk';

function read() {
  try { return JSON.parse(sessionStorage.getItem(NAME)) || {}; } catch { return {}; }
}
export const recall = (key, other) => read()[key] ?? other;
export function remember(key, value) {
  try { sessionStorage.setItem(NAME, JSON.stringify({ ...read(), [key]: value })); } catch { /* private mode: no memory, no problem */ }
}
