/* All the sounds are made here: there is no sound file. */
let context = null, volume = null, on = true;

export function wakeSound() {
  if (context) return void context.resume();
  try {
    context = new AudioContext();
    volume = context.createGain();
    volume.gain.value = 0.5;
    volume.connect(context.destination);
  } catch {
    context = null;
  }
}
export function toggleSound() {
  on = !on;
  return on;
}

function tone(from, to, ms, loud = 0.2, type = 'sine', later = 0) {
  if (!context || !on) return;
  const wave = context.createOscillator(), gain = context.createGain();
  const start = context.currentTime + later, stop = start + ms / 1000;
  wave.type = type;
  wave.frequency.setValueAtTime(from, start);
  wave.frequency.exponentialRampToValueAtTime(Math.max(20, to), stop);
  gain.gain.setValueAtTime(loud, start);
  gain.gain.exponentialRampToValueAtTime(0.0008, stop);
  wave.connect(gain).connect(volume);
  wave.start(start);
  wave.stop(stop);
}

function noise(ms, from, to, loud = 0.2, narrow = 1.5) {
  if (!context || !on) return;
  const size = Math.floor((context.sampleRate * ms) / 1000);
  const buffer = context.createBuffer(1, size, context.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  const start = context.currentTime, stop = start + ms / 1000;
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.Q.value = narrow;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, stop);
  gain.gain.setValueAtTime(loud, start);
  gain.gain.exponentialRampToValueAtTime(0.001, stop);
  source.connect(filter).connect(gain).connect(volume);
  source.start();
}

export const sound = {
  tick: () => tone(1900, 900, 22, 0.07, 'square'),
  clack: () => { noise(60, 3000, 900, 0.5, 0.8); tone(170, 60, 110, 0.4); },
  pull: (ms) => noise(ms, 700, 3200, 0.16, 2),
  rewind: (ms) => noise(ms, 3000, 600, 0.16, 2),
  drip: () => { tone(500, 1500, 70, 0.22); tone(900, 2300, 60, 0.08, 'sine', 0.06); },
  splash: () => { noise(260, 900, 250, 0.3, 0.8); tone(220, 70, 180, 0.25); },
  drain: () => noise(900, 1400, 160, 0.3, 1),
  boom: () => { tone(120, 34, 300, 0.7); noise(110, 500, 120, 0.4, 0.7); },
  thud: () => tone(110, 40, 160, 0.4),
  yes: () => { tone(620, 620, 130, 0.13); tone(930, 930, 260, 0.13, 'sine', 0.11); },
  no: () => tone(200, 130, 240, 0.18, 'sawtooth'),
  pop: () => tone(420, 760, 80, 0.12),
  snap: () => { noise(40, 1800, 700, 0.4, 0.8); tone(260, 120, 80, 0.3); },
  talk: () => tone(240 + Math.random() * 130, 200, 36, 0.05, 'triangle'),
};
