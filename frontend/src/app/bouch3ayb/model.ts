// Bouch3ayb in 3D: a real tape measure with a face.
// Loaded only in the browser, after the page (see model3d.ts), because Three.js is big.
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type Mood = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface ModelOptions {
  width: number;
  height: number;
  scale: number;
  label?: string;
}

export interface Model {
  state: Mood;
  /** How far the tape is out, 0 to 1. */
  open: number;
  swing: number;
  visible: boolean;
  shift: number;
  /** Fewer frames per second when idle; 0 means the normal speed. */
  calmFps: number;
  size(width: number, height: number, scale: number): void;
  setSide(side: 1 | -1): void;
  setLabel(text: string): void;
  tick(now: number): void;
  dispose(): void;
}

const NAVY = 0x0f1b3d,
  BLUE = 0x1e46b8,
  YELLOW = 0xffc21a;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const all = new Set<Model>();
// No graphics card: simpler light and materials, so the page stays quick. Add ?3d=full to the address to force full quality.
const lite =
  !/[?&]3d=full/.test(location.search) &&
  (() => {
    const gl = document
      .createElement('canvas')
      .getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info'),
      name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  })();
let mouse: { x: number; y: number } | null = null,
  mouseAt = 0;
addEventListener(
  'pointermove',
  (e) => {
    mouse = { x: e.clientX, y: e.clientY };
    mouseAt = performance.now();
  },
  { passive: true },
);

function caseShape(g = 0) {
  // g grows the outline
  const s = new T.Shape(),
    x = 35 + g,
    b = -39 - g,
    t = 40 + g,
    r = 7;
  s.moveTo(-x + r, b);
  s.lineTo(x - r, b);
  s.quadraticCurveTo(x, b, x, b + r);
  s.lineTo(x, 5);
  s.bezierCurveTo(x, 26, 20 + g * 0.6, t, 0, t);
  s.bezierCurveTo(-20 - g * 0.6, t, -x, 26, -x, 5);
  s.lineTo(-x, b + r);
  s.quadraticCurveTo(-x, b, -x + r, b);
  return s;
}
function extrude(shape: T.Shape, depth: number, bevel: number, seg = 6) {
  const g = new T.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: seg,
    curveSegments: 40,
  });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return g;
}
function moustache() {
  const s = new T.Shape(),
    P = (x: number, y: number): [number, number] => [x - 45, 48 - y];
  s.moveTo(...P(45, 47.5));
  [
    [41.5, 43.5, 35.5, 43.5, 32, 47],
    [29.5, 49.5, 26.5, 50.8, 23, 49.5],
    [24.5, 56, 31, 59, 37, 57.3],
    [40.5, 56.3, 43, 54.3, 45, 52],
    [47, 54.3, 49.5, 56.3, 53, 57.3],
    [59, 59, 65.5, 56, 67, 49.5],
    [63.5, 50.8, 60.5, 49.5, 58, 47],
    [54.5, 43.5, 48.5, 43.5, 45, 47.5],
  ].forEach((c) => s.bezierCurveTo(...P(c[0], c[1]), ...P(c[2], c[3]), ...P(c[4], c[5])));
  return s;
}
function tapeTexture(length: number, height: number, side: number, label: string) {
  const k = 8,
    c = document.createElement('canvas');
  c.width = length * k;
  c.height = height * k;
  const g = c.getContext('2d')!;
  g.scale(k, k);
  g.fillStyle = '#FFC21A';
  g.fillRect(0, 0, length, height);
  g.fillStyle = '#0F1B3D';
  const step = label ? 4 : 5;
  for (let i = 0; i * step < length; i++) {
    const x = side > 0 ? length - i * step : i * step,
      big = i % 5 === 0;
    g.fillRect(x - 0.45, 0, 0.9, big ? height * 0.36 : height * 0.22);
    if (!label && big && i) {
      g.font = `700 ${height * 0.52}px "Barlow Condensed","Readex Pro",sans-serif`;
      g.textAlign = 'center';
      g.fillStyle = i % 10 ? '#0F1B3D' : '#C4261D';
      g.fillText(String(i / 5), x, height * 0.88);
      g.fillStyle = '#0F1B3D';
    }
  }
  if (label) {
    g.font = '700 13px "Readex Pro",sans-serif';
    g.textAlign = 'center';
    g.fillText(label, length / 2 - side * 2, height * 0.84);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function bladeGeometry(height: number, side: number) {
  // curved like a steel tape; starts at x=0
  const g = new T.PlaneGeometry(1, height, 1, 12),
    p = g.attributes['position'];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / (height / 2);
    p.setZ(i, -2.6 * y * y);
  }
  g.translate(side * 0.5, 0, 0);
  g.computeVertexNormals();
  return g;
}

const LENGTH = 118;

export function createModel(
  canvas: HTMLCanvasElement,
  { width, height, scale, label = '' }: ModelOptions,
): Model | null {
  const length = LENGTH;
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(20, 1, 10, 3000);
  if (lite) scene.add(new T.HemisphereLight(0xffffff, 0xa0acc4, 2.6));
  else {
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.42;
    pm.dispose();
  }
  const key = new T.DirectionalLight(0xffffff, 2);
  key.position.set(-70, 130, 160);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  key.shadow.radius = 4;
  key.shadow.bias = -0.002;
  Object.assign(key.shadow.camera, {
    left: -70,
    right: 70,
    top: 70,
    bottom: -70,
    near: 20,
    far: 400,
  });
  scene.add(key);

  const M = (
    color: number,
    roughness: number,
    o: T.MeshPhysicalMaterialParameters = {},
  ): T.MeshPhongMaterial | T.MeshPhysicalMaterial =>
    lite
      ? new T.MeshPhongMaterial({
          color,
          map: o.map || null,
          side: o.side || T.FrontSide,
          shininess: (1 - roughness) * 90,
          specular: new T.Color().setScalar((1 - roughness) * 0.35),
        })
      : new T.MeshPhysicalMaterial({ color, roughness, ...o });
  const mat = {
    blue: M(BLUE, 0.38, { clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    rubber: M(0x141b30, 0.82),
    yellow: M(0xffb90a, 0.5, { clearcoat: 0.25, clearcoatRoughness: 0.3 }),
    hair: M(NAVY, 0.5, { clearcoat: 0.3 }),
    steel: M(0xd5dae2, 0.24, { metalness: 1 }),
    white: M(0xffffff, 0.18, { clearcoat: 1 }),
    pupil: M(0x0a1228, 0.12, { clearcoat: 1 }),
    shine: new T.MeshBasicMaterial({ color: 0xffffff }),
  };
  const body = new T.Group();
  scene.add(body);
  const add = (
    geo: T.BufferGeometry,
    m: T.Material,
    parent: T.Object3D = body,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };

  add(extrude(caseShape(), 40, 5), mat.blue);
  add(extrude(caseShape(2), 20, 2.5), mat.rubber); // rubber grip around the edge
  const disc = new T.Shape();
  disc.absarc(0, 0, 28, 0, Math.PI * 2);
  add(extrude(disc, 7, 2.4), mat.yellow, body, 0, 5, 20);
  add(new T.TorusGeometry(28.4, 1.1, 12, 72), mat.steel, body, 0, 5, 20.4);
  [
    [-28, -32],
    [28, -32],
  ].forEach(([x, y]) => {
    // screws
    const s = add(new T.CylinderGeometry(2.6, 2.6, 1.6, 24), mat.steel, body, x, y, 20.3);
    s.rotation.x = Math.PI / 2;
    const slot = add(new T.BoxGeometry(3.6, 0.7, 0.5), mat.rubber, body, x, y, 21.1);
    slot.rotation.z = 0.6;
  });

  // Face
  const eyes = [-10.5, 10.5].map((x) => {
    const socket = new T.Group();
    socket.position.set(x, 11.5, 22.6);
    body.add(socket);
    add(new T.SphereGeometry(6.6, 32, 24), mat.white, socket).scale.z = 0.55;
    const pupil = new T.Group();
    socket.add(pupil);
    const p = add(new T.SphereGeometry(3.9, 28, 20), mat.pupil, pupil);
    p.scale.z = 0.42;
    p.castShadow = false;
    const h = new T.Mesh(new T.SphereGeometry(1.15, 12, 10), mat.shine);
    h.position.set(-1.3, 1.6, 1.5);
    pupil.add(h);
    const brow = add(new T.CapsuleGeometry(1.15, 7, 6, 14), mat.hair, body, x, 21.6, 23.6);
    brow.rotation.z = Math.PI / 2;
    return { socket, pupil, brow, sx: Math.sign(x) };
  });
  const mo = add(extrude(moustache(), 6, 1.5, 5), mat.hair, body, 0, 4, 25.5);

  // Tape, one for each side
  const H = 19,
    sides = [1, -1].map((side) => {
      const g = new T.Group();
      g.position.set(side * 33, -26, 6);
      body.add(g);
      add(new T.BoxGeometry(9, 25, 15), mat.rubber, g, 0, 0, 0);
      const tex = tapeTexture(length, H, side, label);
      const steel = M(0xffffff, 0.48, {
        map: tex,
        clearcoat: 0.3,
        clearcoatRoughness: 0.25,
        side: T.DoubleSide,
      });
      const blade = add(bladeGeometry(H, side), steel, g, side * 4, 0, 2);
      const hook = new T.Group();
      g.add(hook);
      add(new T.BoxGeometry(7, H - 3, 1), mat.steel, hook, -side * 2.5, 0, 2.6);
      add(new T.BoxGeometry(1.6, H + 5, 9), mat.steel, hook, side * 1.4, -1.5, -0.8);
      [-4, 4].forEach((y) => {
        const r = add(new T.SphereGeometry(1.2, 14, 10), mat.steel, hook, -side * 3, y, 3.2);
        r.scale.z = 0.6;
      });
      const lock = add(new T.CapsuleGeometry(4, 8, 8, 20), mat.yellow, body, side * 27, 27.5, 0);
      lock.rotation.z = side * 0.82; // brake button
      return { side, g, blade, hook, tex, steel, lock };
    });

  let side: 1 | -1 = 1;
  let W = 0,
    HH = 0,
    ext = 0,
    swing = 0,
    yaw = 0,
    pitch = 0,
    blinkAt = performance.now() + 1500,
    twice = false,
    glance = { x: 0, y: 0 },
    glanceAt = 0,
    look = { x: 0, y: 0 },
    last = 0,
    shown = false,
    cost = 0;
  const size = (w: number, h: number, s: number) => {
    W = w;
    HH = h;
    renderer.setPixelRatio(Math.min(lite ? 1.5 : 2, devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    camera.aspect = w / h;
    camera.position.set(0, 0, h / s / 2 / Math.tan(T.MathUtils.degToRad(10)) + 20);
    camera.updateProjectionMatrix();
    shown = false;
  };
  const setSide = (s: 1 | -1) => {
    side = s;
    sides.forEach((b) => {
      b.g.visible = b.lock.visible = b.side === s;
    });
    shown = false;
  };
  const redrawTape = () =>
    sides.forEach((b) => {
      const t = tapeTexture(length, H, b.side, label);
      b.steel.map = t;
      b.tex.dispose();
      b.tex = t;
      shown = false;
    });

  const tick = (now: number) => {
    if (!me.visible || !W || (calm.matches && shown && me.open === ext)) return;
    const busy =
      me.state !== 'idle' || Math.abs(me.open - ext) > 0.003 || Math.abs(me.swing - swing) > 0.01;
    // Idle: 30 fps. Slow computer: fewer frames, so the page stays quick.
    if (
      now - last <
      Math.max(busy ? 0 : 30, me.calmFps && !busy ? 1000 / me.calmFps : 0, Math.min(250, cost * 3))
    )
      return;
    const dt = Math.min(0.12, (now - last) / 1000),
      still = calm.matches,
      ease = (r: number) => (still ? 1 : 1 - Math.exp(-r * dt));
    last = now;
    const s = me.state,
      t = now / 1000;

    // Where to look: the mouse if it moved, otherwise little glances around
    let tx, ty;
    if (s === 'thinking') {
      tx = Math.sin(t * 2.2) * 0.8;
      ty = 0.75;
    } else if (s === 'listening' || s === 'speaking') {
      tx = Math.sin(t * 0.9) * 0.18;
      ty = Math.sin(t * 0.7) * 0.1;
    } else if (mouse && now - mouseAt < 3500) {
      const r = canvas.getBoundingClientRect(),
        dx = mouse.x - r.x - r.width / 2,
        dy = r.y + r.height / 2 - mouse.y,
        d = Math.hypot(dx, dy) || 1,
        m = Math.min(1, d / 120);
      tx = (dx / d) * m;
      ty = (dy / d) * m;
    } else {
      if (now > glanceAt) {
        glance =
          Math.random() < 0.4
            ? { x: 0, y: 0 }
            : { x: Math.random() * 1.8 - 0.9, y: Math.random() * 1.2 - 0.6 };
        glanceAt = now + 900 + Math.random() * 1900;
      }
      tx = glance.x;
      ty = glance.y;
    }
    if (still) tx = ty = 0;
    look.x += (tx - look.x) * ease(14);
    look.y += (ty - look.y) * ease(14);

    // Blink
    let lid = 1;
    if (!still && now > blinkAt) {
      const p = (now - blinkAt) / 170;
      if (p >= 1) {
        twice = !twice && Math.random() < 0.25;
        blinkAt = now + (twice ? 90 : 1800 + Math.random() * 3200);
      } else lid = Math.max(0.07, Math.abs(1 - 2 * p));
    }
    const wide = s === 'listening' ? 1.14 : 1;
    eyes.forEach((e) => {
      e.socket.scale.set(wide, wide * lid, 1);
      const x = look.x * 2.7,
        y = look.y * 2.5;
      e.pupil.position.set(x, y, 3.3 * Math.sqrt(Math.max(0.2, 1 - (x * x + y * y) / 46)));
      const up = s === 'listening' ? 2.4 : s === 'thinking' ? (e.sx > 0 ? 2.8 : -0.4) : 0;
      e.brow.position.y += (21.6 + up + look.y * 0.7 - e.brow.position.y) * ease(10);
      e.brow.rotation.z = Math.PI / 2 - e.sx * (s === 'thinking' ? -0.12 : 0.14);
    });

    // Moustache talks
    const talk =
      s === 'speaking' && !still ? Math.abs(Math.sin(t * 11) * 0.6 + Math.sin(t * 17.3) * 0.4) : 0;
    mo.scale.set(1 - talk * 0.07, 1 + talk * 0.3, 1);
    mo.position.y = 4 - talk * 1.6;
    mo.rotation.z = s === 'thinking' && !still ? Math.sin(t * 5) * 0.06 : 0;

    // Tape
    let goal = me.open;
    if (!still && s === 'speaking') goal = 0.4 + talk * 0.4;
    else if (!still && s === 'listening') goal = 0.3 + Math.sin(t * 2.4) * 0.08;
    else if (!still && s === 'thinking') goal = 0.45 + Math.sin(t * 5) * 0.35;
    ext += (goal - ext) * ease(goal > ext ? 9 : 14);
    if (Math.abs(goal - ext) < 0.002) ext = goal;
    const L = Math.max(0.03, ext) * length;
    sides.forEach((b) => {
      b.blade.scale.x = L;
      b.hook.position.x = b.side * (4 + L);
      const k = L / length;
      b.steel.map!.repeat.x = k;
      b.steel.map!.offset.x = b.side > 0 ? 1 - k : 0;
    });

    // Body stays in place; it only turns its head a little
    swing += (me.swing - swing) * ease(10);
    me.swing *= Math.exp(-8 * dt);
    yaw += (-side * 0.3 + look.x * 0.13 - yaw) * ease(6);
    pitch += (0.13 - look.y * 0.07 - pitch) * ease(6);
    body.rotation.set(
      pitch,
      yaw,
      swing + (s === 'listening' && !still ? Math.sin(t * 1.6) * 0.05 : 0),
    );
    body.position.x = me.shift;
    const began = performance.now();
    renderer.render(scene, camera);
    if (cost > 6 || !shown) renderer.getContext().finish();
    cost += (Math.min(200, performance.now() - began) - cost) * 0.3;
    shown = true;
  };
  canvas.addEventListener('webglcontextrestored', () => {
    shown = false;
  });

  const me: Model = {
    state: 'idle',
    open: 0,
    swing: 0,
    visible: true,
    shift: 0,
    calmFps: 0,
    size,
    setSide,
    setLabel(text) {
      if (text === label) return;
      label = text;
      redrawTape();
    },
    tick,
    dispose() {
      all.delete(me);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  size(width, height, scale);
  setSide(1);
  all.add(me);
  document.fonts
    .load('700 13px "Readex Pro"')
    .then(() => document.fonts.load('700 13px "Barlow Condensed"'))
    .then(redrawTape, () => {});
  return me;
}

(function loop(now: number) {
  all.forEach((m) => m.tick(now));
  requestAnimationFrame(loop);
})(0);
