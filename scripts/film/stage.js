// Draws the film at any moment: render(t) depends only on t, so frames can be made in any order.
import timing from './timing.json' with { type: 'json' };

const APP = '/node_modules/.cache/film/app';
const FPS = timing.fps;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const out = (k) => 1 - (1 - clamp(k)) ** 4;
const inOut = (k) => ((k = clamp(k)), k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2);
const back = (k) => ((k = clamp(k)), 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);

const el = (parent, tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
};

/* ---------- words ---------- */

/** Lines of words that rise and sharpen one after another. "ember:SIM" colours a word. */
function type(scene, lines, { at, top, left, size, cls = '', gap = 0.07, end }) {
  const box = el(scene, 'div', `type ${left === undefined ? 'centre' : ''} ${cls}`);
  box.style.top = `${top}px`;
  if (left !== undefined) box.style.left = `${left}px`;
  if (size) box.style.fontSize = `${size}px`;
  const words = [];
  for (const line of lines) {
    const row = el(box, 'div');
    line.split(' ').forEach((word, i) => {
      const [, tone, text] = /^(?:(ember|ice|mint):)?(.*)$/.exec(word);
      if (i) row.append(' ');
      words.push(el(row, 'span', tone, text));
    });
  }
  return (t) => {
    const leave = end ? clamp((t - end + 0.16) / 0.16) : 0;
    words.forEach((w, i) => {
      const k = out((t - at - i * gap) / 0.55);
      w.style.opacity = clamp(k * 1.4) * (1 - leave);
      w.style.transform = `translateY(${(1 - k) * 0.32}em)`;
      const blur = (1 - k) * 22 + leave * 14;
      w.style.filter = blur > 0.2 ? `blur(${blur}px)` : 'none';
    });
  };
}

/* ---------- the app window ---------- */

const waiting = [];
function show(img, clip, frame) {
  const src = `${APP}/${clip}/${String(frame).padStart(4, '0')}.jpg`;
  if (img.dataset.src === src) return;
  img.dataset.src = src;
  img.src = src;
  waiting.push(img.decode());
}

/**
 * keys: [time, { fx, fy, x, y, z, rx, ry, rz }]. The point (fx, fy) of the app sits at (x, y) from
 * the middle of the screen, magnified z times. Between keys the camera eases; it also drifts.
 */
function win(scene, { keys, frame, cursor, clicks = [] }) {
  const box = el(scene, 'div', 'win');
  const bar = el(box, 'div', 'bar');
  for (let i = 0; i < 3; i++) el(bar, 'i');
  el(bar, 'b', '', 'domino-six-phi.vercel.app');
  const img = el(box, 'img');
  let arrow, ring;
  if (cursor) {
    ring = el(box, 'div', 'ring');
    arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('class', 'cursor');
    arrow.setAttribute('viewBox', '0 0 26 26');
    arrow.innerHTML = '<path d="M2 1.5 L2 21 L7.2 16.4 L10.6 24 L14.2 22.4 L10.9 15 L17.8 14.6 Z" fill="#101114" stroke="#ece7dc" stroke-width="1.8" stroke-linejoin="round"/>';
    box.append(arrow);
  }
  const base = { fx: 720, fy: 450, x: 0, y: 0, z: 1, rx: 0, ry: 0, rz: 0 };
  const cam = (t) => {
    let a = keys[0], b = keys[0];
    for (const key of keys) if (key[0] <= t) (a = key), (b = key); else { b = key; break; }
    const k = a === b ? 0 : (b[2] ?? inOut)((t - a[0]) / (b[0] - a[0]));
    const from = { ...base, ...a[1] }, to = { ...base, ...b[1] };
    return Object.fromEntries(Object.keys(base).map((n) => [n, n === 'z' ? from.z * (to.z / from.z) ** k : mix(from[n], to[n], k)]));
  };
  return (t) => {
    const c = cam(t), c0 = cam(t - 1 / FPS);
    const [clip, f] = frame(t);
    show(img, clip, f);
    box.style.transform = `translate3d(${960 + c.x}px, ${540 + c.y}px, 0) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg) scale(${c.z}) translate(${-c.fx}px, ${-c.fy - 44}px)`;
    // A fast move smears like a real camera: half a frame of travel, in the window's own pixels.
    const vx = Math.abs((c.fx - c0.fx) + (c0.x - c.x) / c.z) * 0.3, vy = Math.abs((c.fy - c0.fy) + (c0.y - c.y) / c.z) * 0.3;
    const smear = Math.hypot(vx, vy) > 1.2;
    if (smear) document.getElementById('whipBlur').setAttribute('stdDeviation', `${vx.toFixed(2)} ${vy.toFixed(2)}`);
    box.style.filter = smear ? 'url(#whip)' : 'none';
    if (!cursor) return;
    let a = cursor[0], b = cursor[0];
    for (const key of cursor) if (key[0] <= t) (a = key), (b = key); else { b = key; break; }
    const k = a === b ? 0 : inOut((t - a[0]) / (b[0] - a[0]));
    const x = mix(a[1], b[1], k), y = mix(a[2], b[2], k) + 44;
    const press = clicks.reduce((m, at) => Math.max(m, 1 - Math.abs(t - at) / 0.09), 0);
    arrow.style.transform = `translate(${x}px, ${y}px) scale(${1 - 0.16 * clamp(press)})`;
    const last = clicks.filter((at) => at <= t).at(-1);
    const r = last === undefined ? 1 : clamp((t - last) / 0.4);
    ring.style.opacity = (1 - r) * 0.9;
    ring.style.transform = `translate(${x - 30}px, ${y - 30}px) scale(${0.2 + out(r)})`;
  };
}

/* ---------- the opening row of dominoes ---------- */

const W = 92, H = 400, GAP = 330, LEFT = 216, FLOOR = 880;
const NAMES = ['SIM card', 'Old Yahoo mail', 'Gmail', 'Domain registrar'];
const BEAT = 0.5, START = timing.clacks[0] - BEAT;
const HIT = Math.asin((GAP - W) / H);

/** How far tile i can lean before its top corner would go through the tile in front. */
function lean(i, next) {
  const [s, c] = [Math.sin(next), Math.cos(next)];
  let lo = 0, hi = Math.PI / 2;
  for (let n = 0; n < 30; n++) {
    const a = (lo + hi) / 2;
    const dx = H * Math.sin(a) - GAP, dy = H * Math.cos(a);
    if (dx * c - dy * s + W > 0) hi = a; else lo = a;
  }
  return lo;
}

function angles(t) {
  const tilt = NAMES.map((_, i) => {
    const k = (t - START - i * BEAT) / BEAT;
    if (k <= 0) return 0;
    if (i < NAMES.length - 1) return Math.min(HIT, HIT * k ** 2.1);
    // The last one has nothing to lean on, so it goes flat and bounces a little.
    const flat = Math.PI / 2;
    return k < 1 ? flat * k ** 2.4 : flat - 0.07 * Math.abs(Math.sin((k - 1) * 6)) * Math.exp(-(k - 1) * 3.2);
  });
  for (let i = NAMES.length - 2; i >= 0; i--) if (t > START + (i + 1) * BEAT) tilt[i] = Math.max(tilt[i], lean(i, tilt[i + 1]));
  return tilt;
}

function dominoes(scene) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'row');
  svg.setAttribute('viewBox', '0 0 1920 1080');
  scene.append(svg);
  const add = (parent, tag, attrs) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    parent.append(node);
    return node;
  };
  const world = add(svg, 'g', {});
  add(world, 'path', { d: `M-400 ${FLOOR + 3}H2400`, stroke: 'var(--line)', 'stroke-width': 3 });
  const tiles = NAMES.map((name, i) => {
    const x = LEFT + i * GAP;
    const g = add(world, 'g', {});
    const face = add(g, 'rect', { x, y: FLOOR - H, width: W, height: H, rx: 14, 'stroke-width': 4 });
    const line = add(g, 'path', { d: `M${x + 16} ${FLOOR - H / 2}H${x + W - 16}`, 'stroke-width': 4 });
    const label = add(world, 'text', { x: x + W / 2, y: FLOOR + 66, 'text-anchor': 'middle', 'font-size': 36, 'font-weight': 500, 'letter-spacing': '-0.7' });
    label.textContent = name;
    return { g, face, line, label, px: x + W };
  });
  return (t) => {
    const tilt = angles(t);
    tiles.forEach((tile, i) => {
      const hitAt = START + i * BEAT;
      const on = i === 0 ? clamp((t - 0.9) / 0.3) : clamp((t - hitAt) / 0.12);
      const rise = out((t - 0.1 - i * 0.07) / 0.6);
      tile.g.setAttribute('transform', `translate(0 ${(1 - rise) * 60}) rotate(${(tilt[i] * 180) / Math.PI} ${tile.px} ${FLOOR})`);
      tile.g.setAttribute('opacity', rise);
      tile.face.setAttribute('style', `fill: color-mix(in srgb, var(--ember) ${on * 100}%, var(--panel)); stroke: color-mix(in srgb, var(--ember) ${on * 100}%, var(--rim))`);
      tile.line.setAttribute('style', `stroke: color-mix(in srgb, var(--ink) ${on * 100}%, var(--rim))`);
      tile.label.setAttribute('style', `fill: color-mix(in srgb, var(--bone) ${on * 100}%, var(--ash))`);
      tile.label.setAttribute('opacity', rise);
    });
    // Each knock gives the picture a tiny shove.
    const shove = timing.clacks.reduce((m, at) => m + (t >= at ? Math.exp(-(t - at) * 16) * Math.sin((t - at) * 70) * 5 : 0), 0);
    world.setAttribute('transform', `translate(${shove + 200 * (1 - inOut((t - 1.6) / 2.2))} ${shove * 0.4})`);
  };
}

/* ---------- the logo ---------- */

function mark(scene, { top, size, at }) {
  const box = el(scene, 'div', 'centre');
  Object.assign(box.style, { position: 'absolute', top: `${top}px`, height: `${size}px` });
  box.innerHTML = `<svg width="${(size * 30) / 22}" height="${size}" viewBox="0 0 30 22" style="overflow:visible"><g fill="none" stroke="currentColor" stroke-width="1.8"><rect x="1.5" y="2.5" width="5" height="17" rx="1.3"/><rect x="10" y="2.5" width="5" height="17" rx="1.3"/></g><rect x="17.5" y="2.5" width="5" height="17" rx="1.3" fill="currentColor"/></svg>`;
  const [one, two, three] = box.querySelectorAll('rect');
  return (t) => {
    const k = out((t - at) / 0.5);
    box.style.opacity = k;
    box.style.transform = `scale(${mix(0.85, 1, k)})`;
    one.setAttribute('transform', '');
    two.setAttribute('transform', `rotate(${12 * back((t - at - 0.5) / 0.45)} 15 19.5)`);
    three.setAttribute('transform', `rotate(${30 * back((t - at - 0.62) / 0.5)} 22.5 19.5)`);
  };
}

/* ---------- scenes ---------- */

const RING = { fx: 675, fy: 425 };
/** The app standing to the right of a headline, with the ring in full view. */
const SIDE = { fx: 0, fy: 425, x: -95, z: 0.86, rx: 4, rz: 0.8 };
const scenes = [];
const scene = (from, to, look, ...parts) => {
  const box = el(document.body, 'section', `scene ${look}`);
  scenes.push({ from, to, box, draw: parts.map((make) => make(box)) });
};
const words = (lines, options) => (s) => type(s, lines, options);
const app = (options) => (s) => win(s, options);

scene(0, 4, '', dominoes,
  words(['One stolen SIM'], { at: 0.25, top: 96, size: 150 }),
  words(['could tip over the ember:rest.'], { at: 1.95, top: 250, size: 150, gap: 0.09 }));

scene(4, 8, 'bone',
  app({
    frame: () => ['still', 0],
    keys: [[4, { fy: 450, z: 0.5, y: 10 }], [4.35, { fy: 450, z: 0.62, y: 0 }, out], [5.1, { fy: 0, y: -122, z: 1.02, rx: 17 }], [8, { fy: 0, y: -132, z: 1.07, rx: 12 }, (k) => k]],
  }),
  words(['Domino'], { at: 4.75, top: 56, size: 178, end: 8 }),
  words(['See what could fall. See what could lock you out.'], { at: 5.4, top: 262, cls: 'small', gap: 0.05, end: 8 }));

scene(8, 10, '', words(['Say someone gets', 'ember:your ember:SIM.'], { at: 8, top: 366, end: 10 }));

scene(10, 14, '', app({
  frame: (t) => ['sim', clamp(Math.floor(36 + (t - 12) * FPS + 1e-6), 0, 149)],
  keys: [[10, { fx: 250, fy: 235, z: 2.35, rx: 10, ry: 18, rz: -1.5 }], [11.72, { fx: 215, fy: 232, z: 2.6, rx: 7, ry: 12, rz: -1 }, (k) => k], [12.12, { ...RING, z: 1.42, rx: 8, ry: -4 }], [14, { ...RING, z: 1.52, rx: 4, ry: 3 }, (k) => k]],
  cursor: [[10.2, 420, 420], [11.35, 170, 226], [12.0, 170, 226], [12.6, 330, 960]],
  clicks: [11.7],
}));

scene(14, 16, '',
  app({ frame: () => ['sim', 149], keys: [[14, { ...SIDE, ry: -19 }], [16, { ...SIDE, x: -85, z: 0.9, ry: -12 }, (k) => k]] }),
  words(['ember:9 of 15', 'could fall.'], { at: 14, top: 350, left: 110, size: 160, end: 16 }),
  words(['Sample data'], { at: 14.35, top: 714, left: 118, cls: 'note', size: 26, end: 16 }));

scene(16, 18, 'bone', words(['Now lose', 'your phone.'], { at: 16, top: 366, end: 18 }));

scene(18, 22, '', app({
  frame: (t) => ['phone', clamp(Math.floor(96 + (t - 20) * FPS + 1e-6), 0, 229)],
  keys: [[18, { fx: 250, fy: 215, z: 2.35, rx: 10, ry: 18, rz: -1.5 }], [19.72, { fx: 215, fy: 222, z: 2.6, rx: 7, ry: 12, rz: -1 }, (k) => k], [20.12, { ...RING, z: 1.42, rx: 8, ry: 4 }], [22, { ...RING, z: 1.52, rx: 4, ry: -3 }, (k) => k]],
  cursor: [[18.05, 380, 330], [18.55, 210, 104], [18.85, 210, 104], [19.35, 170, 286], [20, 170, 286], [20.6, 330, 960]],
  clicks: [18.7, 19.7],
}));

scene(22, 26, '',
  app({ frame: () => ['phone', 229], keys: [[22, { ...SIDE, ry: -19 }], [22.95, { ...SIDE, x: -90, z: 0.875, ry: -16 }, (k) => k], [23.5, { fx: 1246, fy: 340, x: 0, y: 20, z: 4, rx: 5, ry: -9, rz: 1 }], [26, { fx: 1250, fy: 342, x: 0, y: 20, z: 4.25, rx: 2, ry: -3, rz: 0.4 }, (k) => k]] }),
  words(['ice:All ice:15', 'could lock', 'you out.'], { at: 22, top: 270, left: 110, size: 160, end: 23.2 }),
  words(['Sample data'], { at: 22.3, top: 794, left: 118, cls: 'note', size: 26, end: 23.2 }));

scene(26, 28, '', words(['mint:Three mint:fixes.', 'Each one tested.'], { at: 26, top: 366, gap: 0.1, end: 28 }));

scene(28, 30, 'bone', app({
  frame: () => ['cards', 0],
  keys: [[28, { fx: 700, fy: 330, z: 1.2, rx: 16, ry: 9, rz: -1.5 }], [28.85, { fx: 700, fy: 335, z: 1.23, rx: 14, ry: 7, rz: -1.2 }, (k) => k], [29.45, { fx: 410, fy: 385, z: 2.05, rx: 8, ry: 6, rz: -0.8 }], [30, { fx: 405, fy: 387, z: 2.12, rx: 7, ry: 5, rz: -0.7 }, (k) => k]],
  cursor: [[28.5, 700, 640], [29.5, 280, 530], [30, 280, 530]],
  clicks: [29.75],
}));

scene(30, 32, '',
  app({ frame: (t) => ['fixed', clamp(Math.floor(19 + (t - 30.5) * FPS + 1e-6), 2, 159)], keys: [[30, { ...SIDE, ry: -19 }], [32, { ...SIDE, x: -85, z: 0.9, ry: -12 }, (k) => k]] }),
  words(['From 15', 'down to mint:7.'], { at: 30.4, top: 350, left: 110, size: 160, end: 32 }),
  words(['Sample data, after one fix'], { at: 30.9, top: 714, left: 118, cls: 'note', size: 26, end: 32 }));

scene(32, 34, '',
  app({ frame: () => ['rejected', 0], keys: [[32, { fx: 720, fy: 372, y: 200, z: 1.24, rx: 14, ry: 3 }], [32.4, { fx: 720, fy: 372, y: 200, z: 1.26, rx: 13, ry: 3 }, (k) => k], [32.95, { fx: 975, fy: 368, y: 190, z: 1.98, rx: 7, ry: -3 }], [34, { fx: 980, fy: 368, y: 190, z: 2.06, rx: 4, ry: -1 }, (k) => k]] }),
  (s) => { const shade = el(s, 'div'); Object.assign(shade.style, { position: 'absolute', inset: '0 0 auto', height: '372px', background: 'var(--ink)', borderBottom: '2px solid var(--line)' }); return () => {}; },
  words(['It rejects fixes', 'that could lock you out.'], { at: 32, top: 66, size: 124, gap: 0.05, end: 34 }));

[['No sign-up.', 34], ['No ads.', 34.5], ['No tracking.', 35], ['Works offline.', 35.5]].forEach(([line, at]) =>
  scene(at, at + 0.5, '', words([line], { at: at - 0.08, top: 452, gap: 0.03 })));

scene(36, 38, '', words(['Everything stays', 'on your device.'], { at: 36, top: 366, end: 38 }));

scene(38, 99, 'bone',
  (s) => mark(s, { top: 214, size: 190, at: 38 }),
  words(['Domino'], { at: 38.3, top: 430, size: 210 }),
  words(['See what could fall. Then fix it.'], { at: 38.9, top: 680, cls: 'small', gap: 0.05 }),
  words(['Free and open source'], { at: 39.5, top: 850, cls: 'small', size: 38 }),
  words(['domino-six-phi.vercel.app'], { at: 39.7, top: 908, cls: 'small', size: 46 }));

window.render = async (t) => {
  for (const s of scenes) {
    const on = t >= s.from - 1e-6 && t < s.to - 1e-6;
    s.box.style.display = on ? 'block' : 'none';
    if (on) s.draw.forEach((d) => d(t));
  }
  await Promise.all(waiting.splice(0));
};
await Promise.all([document.fonts.load('600 100px "Instrument Sans Variable"'), document.fonts.load('500 20px "Martian Mono Variable"')]);
window.ready = true;
