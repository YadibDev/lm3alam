/*
  Plays the film with the processor (WebCodecs), so that the graphics card stays free for the 3D.
  When the browser cannot, a normal video player takes over. paint(picture) receives each picture.
*/
import { clamp } from './dom.js';

function bytes(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const raw = atob(text), out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/* Fallback: a hidden <video>, painted at each frame. */
function videoFilm(paint) {
  const video = document.createElement('video');
  Object.assign(video, { muted: true, playsInline: true, preload: 'auto' });
  video.src = URL.createObjectURL(new Blob([bytes(DATA.filmVideo)], { type: 'video/mp4' }));
  return {
    get time() { return video.currentTime; }, set time(t) { video.currentTime = t; },
    get playing() { return !video.paused; },
    play: () => void video.play().catch(() => {}), pause: () => video.pause(),
    tick: () => { if (video.readyState > 1) paint(video); }, close: () => video.pause(),
  };
}

function codecFilm(paint, onFail) {
  const FPS = 25, data = bytes(DATA.film), frames = [];
  for (let p = 0; p < data.length;) {
    const size = data[p] + data[p + 1] * 256 + data[p + 2] * 65536;
    frames.push(data.subarray(p + 12, p + 12 + size));
    p += 12 + size;
  }
  const isKey = (i) => (frames[i][0] & 12) === 0, last = frames.length - 1;
  const numberOf = (picture) => Math.round((picture.timestamp * FPS) / 1e6);
  let decoder = null, fed = 0, ready = [], shown = -1, moved = true, time = 0, playing = false, before = 0, closed = false;

  function restart() {
    if (decoder && decoder.state !== 'closed') decoder.close();
    ready.forEach((picture) => picture.close());
    ready = [];
    const mine = (decoder = new VideoDecoder({
      output: (picture) => (mine === decoder && !closed ? ready.push(picture) : picture.close()),
      error: (error) => { if (mine === decoder && !closed) { console.warn('film', error); onFail(film); } },
    }));
    decoder.configure({ codec: 'vp09.00.40.08', codedWidth: 1080, codedHeight: 1170, hardwareAcceleration: 'prefer-software', optimizeForLatency: true });
  }

  const film = {
    get time() { return time; },
    set time(t) { time = clamp(t, 0, last / FPS); moved = true; },
    get playing() { return playing; },
    play() { if (time >= last / FPS) film.time = 0; playing = true; before = 0; },
    pause() { playing = false; },
    tick() {
      if (closed) return;
      const now = performance.now();
      if (playing) time += before ? Math.min(1, (now - before) / 1000) : 0;
      before = now;
      if (time >= last / FPS) { time = last / FPS; playing = false; }
      const want = Math.floor(time * FPS + 0.001);
      if (moved || want > fed + 15) { // a jump, or a slow computer: start again from the nearest key picture
        moved = false;
        let key = want;
        while (key > 0 && !isKey(key)) key--;
        if (!decoder || key > fed || want < shown || shown < 0) { restart(); fed = key; shown = -1; }
      }
      while (fed <= Math.min(last, want + 6) && decoder.state === 'configured' && decoder.decodeQueueSize < 30) {
        decoder.decode(new EncodedVideoChunk({ type: isKey(fed) ? 'key' : 'delta', timestamp: (fed * 1e6) / FPS, data: frames[fed] }));
        if (++fed > last) decoder.flush().catch(() => {});
      }
      let best = null;
      ready = ready.filter((picture) => {
        if (numberOf(picture) > want) return true;
        best?.close();
        best = picture;
        return false;
      });
      if (best) { shown = numberOf(best); paint(best); best.close(); }
    },
    close() { closed = true; playing = false; ready.forEach((picture) => picture.close()); ready = []; if (decoder?.state !== 'closed') decoder?.close(); },
  };
  return film;
}

export function createFilm(paint) {
  let film;
  const fail = (old) => {
    if (film !== old) return;
    const { time, playing } = old;
    old.close();
    film = videoFilm(paint);
    film.time = time;
    if (playing) film.play();
  };
  film = window.VideoDecoder ? codecFilm(paint, fail) : videoFilm(paint);
  return {
    get time() { return film.time; }, set time(t) { film.time = t; }, get playing() { return film.playing; },
    play: () => film.play(), pause: () => film.pause(), tick: () => film.tick(),
  };
}
