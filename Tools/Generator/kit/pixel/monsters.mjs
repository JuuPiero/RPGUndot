// Monsters and bosses of "The Frostbound Crown" in the heroes' pixel style (chibi.mjs layers: hue-shifted ramps, per-layer
// outlines, cast shadows, rim / spec). Every creature faces right and is drawn in its own cell (ground line near the bottom).
// Animations: idle (4), walk (4), attack (5: wind-up, lunge, strike with a smear, recover x 2), cast (4), hurt (2), down (1).
import { Figure, ramp, ScaledFigure } from './chibi.mjs';

const RIM = { rim: true };
const BIG = { rim: true, band: [2, 2], vol: true };
const METAL = { rim: true, spec: true };
const flat = (c) => ramp(c, { flat: true });
const S = Math.sin, C = Math.cos;

// ---------------------------------------------------------------------------------------------------------------- shared parts
const flatCache = new Map();
/** Sets a pixel of an unshaded colour (an [r, g, b] array) on a layer of its own (eyes, mouths, blush). */
function put(L, x, y, c) {
  const key = c.join(',');
  if (!flatCache.has(key)) flatCache.set(key, ramp(c, { flat: true }));
  L.set(x, y, flatCache.get(key));
}
/** A cute-menacing eye: dark outline, coloured iris (gradient), pupil slit or dot, highlight. */
function eye(L, x, y, r, col, o = {}) {
  const E = ramp(col);
  if (o.closed) {
    for (let i = -r; i <= r; i++) put(L, x + i, y + (Math.abs(i) === r ? 0 : 1), E.o);
    return;
  }
  for (let j = -r; j <= r; j++)
    for (let i = -r; i <= r; i++) {
      if (i * i + j * j > r * r + 0.5) continue;
      const t = (j + r) / (2 * r + 0.001);
      put(L, x + i, y + j, t < 0.3 ? E.o : t < 0.6 ? E.b : E.l);
    }
  if (o.slit) for (let j = -r + 1; j <= r - 1; j++) put(L, x, y + j, [20, 10, 24]);
  else if (r >= 2) put(L, x, y, [20, 10, 24]);
  put(L, x - Math.max(1, r - 1), y - Math.max(1, r - 1), [255, 255, 255]);
  if (o.angry) for (let i = -r - 1; i <= r; i++) put(L, x + i, y - r - 1 + Math.round((i + r) * 0.4), E.o);
}
/** A glowing eye (spirits, undead): a bright core in a coloured halo. */
function glowEye(F, x, y, r, col) {
  const L = F.layer(40, { noOutline: true, cast: false });
  L.ellipse(x, y, r + 0.8, r * 0.8 + 0.6, flat(col));
  L.ellipse(x, y, Math.max(0.8, r * 0.45), Math.max(0.8, r * 0.4), flat('#ffffff'));
}
/** A claw / slash smear in front of the creature. */
function slash(F, cx, cy, r, col = '#ffffff') {
  const L = F.layer(45, { noOutline: true, cast: false });
  const A = flat(col), B = flat('#ffe2a0');
  for (let k = 0; k < 3; k++)
    for (let t = 0; t <= 1; t += 0.04) {
      const a = -1.1 + t * 2.0;
      const x = cx + S(a) * (r - k * 3), y = cy - C(a) * (r - k * 3) + k * 2;
      L.set(x, y, t > 0.2 && t < 0.85 ? A : B);
      if (t > 0.35 && t < 0.7) L.set(x - 1, y, A);
    }
}
/** Sparkles / magic motes. */
function motes(F, cx, cy, n, col) {
  if (!n) return;
  const L = F.layer(44, { noOutline: true, cast: false });
  const A = flat(col), W = flat('#ffffff');
  L.ellipse(cx, cy, 1.5 + n * 0.8, 1.5 + n * 0.8, A);
  L.ellipse(cx, cy, 0.8 + n * 0.4, 0.8 + n * 0.4, W);
  const pts = [[-7, -5], [6, -8], [9, 3], [-6, 6], [1, -11], [11, -3], [-10, 0]];
  for (let i = 0; i < Math.min(pts.length, n * 2); i++) {
    const [dx, dy] = pts[i];
    L.set(cx + dx, cy + dy, W);
    for (const [ax, ay] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) L.set(cx + dx + ax, cy + dy + ay, A);
  }
}
/** Four legs of a quadruped under a body from x0 to x1 at hip height y; phase animates the stride. */
function quadLegs(F, x0, x1, y, ground, R, ph, o = {}) {
  const w = o.w ?? 2.6;
  const legsAt = [
    [x1 - 3, -1, 1],
    [x0 + 3, -1, -1],
    [x1 - 1, 1, -1],
    [x0 + 5, 1, 1],
  ];
  for (const [x, z, s] of legsAt) {
    const L = F.layer(z * 10);
    const sw = S(ph) * 3 * s;
    const knee = [x + sw * 0.5 + (o.bend ?? 1), (y + ground) / 2 + 1];
    const foot = [x + sw, ground - 1.5];
    L.capsule(x, y, knee[0], knee[1], w + 0.6, w, z < 0 ? o.far ?? R : R);
    L.capsule(knee[0], knee[1], foot[0], foot[1], w, w * 0.85, z < 0 ? o.far ?? R : R);
    L.ellipse(foot[0] + 1, foot[1] + 0.4, w + 0.8, 1.6, o.paw ?? (z < 0 ? o.far ?? R : R));
  }
}
/** Tapered spikes / thorns along a curve (backs of boars, wolves, crowns). */
function spikes(L, pts, len, R, lean = 0.4) {
  for (const [x, y, a] of pts) {
    const dx = S(a + lean) * len, dy = -C(a + lean) * len;
    L.poly([[x - C(a) * 1.8, y - S(a) * 1.8], [x + dx, y + dy], [x + C(a) * 1.8, y + S(a) * 1.8]], R);
  }
}

// ---------------------------------------------------------------------------------------------------------------- animations
const idle = () => [0, 1, 2, 3].map((i) => ({ i, t: i / 4, bob: [0, -1, -1, 0][i], sq: [0, 0.05, 0, -0.05][i], ph: (i / 4) * 2 * Math.PI }));
const walk = () => [0, 1, 2, 3].map((i) => ({ i, t: i / 4, bob: [0, -2, 0, -2][i], sq: [0.06, -0.04, 0.06, -0.04][i], ph: (i / 4) * 2 * Math.PI, walk: true }));
const attack = () => [
  { i: 0, x: -3, sq: 0.1, lean: -2, open: 0.3, ph: 0.5 },
  { i: 1, x: -5, sq: 0.14, lean: -3, open: 0.5, ph: 1, bob: 1 },
  { i: 2, x: 9, sq: -0.12, lean: 3, open: 1, ph: 2.6, strike: true, bob: -2 },
  { i: 3, x: 10, sq: -0.04, lean: 2, open: 0.8, ph: 3.2, strike: 'after' },
  { i: 4, x: 4, sq: 0.03, lean: 0, open: 0.2, ph: 4 },
];
const cast = () => [1, 2, 3, 4].map((g, i) => ({ i, glow: g, bob: -[0, 1, 2, 1][i], sq: [0.04, -0.04, -0.07, 0][i], open: i === 2 ? 1 : 0.4, cast: true, ph: i }));
const hurt = () => [
  { i: 0, x: -5, hurt: true, sq: 0.1, lean: -2, flash: true },
  { i: 1, x: -2, hurt: true, sq: 0.04 },
];
const down = () => [{ i: 0, down: true, sq: 0.35, x: -2 }];
export const MONSTER_ANIMS = [
  { name: 'idle', fps: 5, loop: true, make: idle },
  { name: 'walk', fps: 8, loop: true, make: walk },
  { name: 'attack', fps: 12, loop: false, make: attack },
  { name: 'cast', fps: 8, loop: false, make: cast },
  { name: 'hurt', fps: 8, loop: false, make: hurt },
  { name: 'down', fps: 1, loop: false, make: down },
];

/** Renders one frame of a monster design: a cell of `size` px, drawn at `k` around the 80 x 80 design space. */
export function drawMonster(D, p) {
  const size = D.size ?? 80, k = size / 80;
  const F = k === 1 ? new Figure(80, 80) : new ScaledFigure(size, size, k, 0, 0);
  // squash & stretch around the ground line, and a lean / step offset
  const q = { bob: 0, sq: 0, x: 0, lean: 0, open: 0, ph: 0, glow: 0, t: 0, ...p };
  q.gy = 76 + (q.down ? 1 : 0);
  q.sy = 1 - q.sq; // vertical scale
  q.sx = 1 + q.sq * 0.8;
  D.draw(F, q);
  return F.render();
}

// ---------------------------------------------------------------------------------------------------------------- creatures
const Y = (q, y) => q.gy - (q.gy - y) * q.sy + q.bob; // a y on the body, squashed toward the ground
const X = (q, x) => 40 + (x - 40) * q.sx + q.x;

export const BrineSlime = {
  id: 'brine_slime',
  name: 'Brine Slime',
  M: { gel: ramp('#3ec8c0', { rim: true, band: [3, 3], deep: 0.5 }), core: ramp('#ffb05a', RIM), foam: ramp('#effcff', { shade: 0.86 }) },
  draw(F, q) {
    const { M } = this;
    const L = F.layer(0);
    const h = q.down ? 9 : 22;
    L.ellipse(X(q, 40), Y(q, 76 - h / 2 - 1), 17 * q.sx, (h / 2 + 1) * q.sy, M.gel);
    if (!q.down) L.poly([[X(q, 34), Y(q, 58)], [X(q, 44) + q.lean, Y(q, 46)], [X(q, 46), Y(q, 58)]], M.gel);
    // the starfish core seen through the gel
    const cr = F.layer(0.5, { noOutline: true, cast: false });
    const cx = X(q, 36), cy = Y(q, 68);
    for (let a = 0; a < 5; a++) cr.capsule(cx, cy, cx + S(a * 1.257 + q.t * 2) * 3.4, cy - C(a * 1.257 + q.t * 2) * 3.4, 1.2, 0.6, M.core);
    // foam bubbles + a wet highlight
    const fx = F.layer(1, { noOutline: true, cast: false });
    fx.ellipse(X(q, 31), Y(q, 59), 3, 1.6, M.foam);
    fx.set(X(q, 48), Y(q, 62), M.foam);
    fx.set(X(q, 50), Y(q, 66), M.foam);
    const e = F.layer(2, { noOutline: true });
    if (q.down) eye(e, X(q, 44), Y(q, 70), 2, '#20304a', { closed: true }), eye(e, X(q, 51), Y(q, 70), 2, '#20304a', { closed: true });
    else {
      eye(e, X(q, 44) + q.lean, Y(q, 63), 2, '#1a2a4a', { closed: q.hurt });
      eye(e, X(q, 51) + q.lean, Y(q, 63), 2, '#1a2a4a', { closed: q.hurt });
      const m = F.layer(2.5, { noOutline: true, cast: false });
      if (q.open > 0.4) m.ellipse(X(q, 48) + q.lean, Y(q, 69), 2.4, 1 + q.open, flat('#1a3040'));
      else m.rect(X(q, 47) + q.lean, Y(q, 68), 3, 1, flat('#1a3040'));
    }
    if (q.strike === true) slash(F, X(q, 56), Y(q, 62), 10, '#bff8ff');
  },
};

export const ReefCrab = {
  id: 'reef_crab',
  name: 'Reef Crab',
  M: { shell: ramp('#e0583a', BIG), under: ramp('#f4c890', RIM), claw: ramp('#f06a42', METAL), barn: ramp('#e8e0cc', RIM), weed: ramp('#5aa04a', RIM) },
  draw(F, q) {
    const { M } = this;
    const by = Y(q, 64);
    // legs
    for (const [dx, z] of [[-10, -10], [-4, -10], [4, 10], [10, 10]]) {
      const L = F.layer(z);
      const s = S(q.ph + dx) * 2;
      L.stroke([[X(q, 40 + dx), by + 3], [X(q, 40 + dx * 1.6) + s, by + 6], [X(q, 40 + dx * 1.8) + s, q.gy - 1]], 2, z < 0 ? M.under : M.shell);
    }
    const B = F.layer(0);
    B.ellipse(X(q, 40), by, 16 * q.sx, 9 * q.sy, M.shell);
    B.ellipse(X(q, 40), by + 5, 13 * q.sx, 3, M.under);
    const d = F.layer(0.5, { cast: false });
    d.ellipse(X(q, 33), by - 5, 2.6, 2, M.barn);
    d.ellipse(X(q, 37), by - 7, 1.8, 1.4, M.barn);
    d.stroke([[X(q, 45), by - 7], [X(q, 47), by - 12], [X(q, 45), by - 15]], 1.2, M.weed);
    // eye stalks
    const e = F.layer(1);
    for (const ex of [44, 49]) {
      e.stroke([[X(q, ex), by - 6], [X(q, ex + 1) + q.lean, by - 13]], 1.6, M.shell);
      e.ellipse(X(q, ex + 1) + q.lean, by - 14, 2.2, 2.2, M.under);
    }
    const ee = F.layer(1.5, { noOutline: true });
    for (const ex of [44, 49]) eye(ee, X(q, ex + 1) + q.lean, by - 14, 1, '#141020', { closed: q.hurt || q.down });
    // claws: the near one opens on the strike
    for (const [z, cx, cy, big] of [[-5, 52, by - 2, 0.8], [5, 55, by + 1, 1]]) {
      const L = F.layer(z);
      const ax = X(q, cx) + q.lean * 2 + (q.strike === true ? 6 : 0);
      L.capsule(X(q, 48), by + 1, ax - 3, cy - 2, 2.4, 2.4, M.shell);
      L.ellipse(ax, cy - 4, 5 * big, 4 * big, M.claw);
      L.clear((x, y) => x > ax && Math.abs(y - (cy - 4)) < (q.open > 0.5 ? 1.6 : 0.6) * big && Math.hypot(x - ax, y - cy + 4) < 6);
    }
    if (q.strike === true) slash(F, X(q, 64), by - 2, 9);
  },
};

function hound(F, q, M, o = {}) {
  const by = Y(q, o.y ?? 56);
  const x0 = X(q, 24), x1 = X(q, 50);
  quadLegs(F, x0, x1, by + 4, q.gy, M.fur, q.ph + (q.walk ? 0 : 0), { far: M.furDark, w: o.leg ?? 2.6, paw: M.furDark });
  const B = F.layer(0);
  // tail
  const tl = F.layer(-12);
  tl.stroke([[x0 + 1, by - 2], [x0 - 7, by - 7 - S(q.ph) * 2], [x0 - 12, by - 6 - S(q.ph) * 3]], 3, M.fur);
  B.ellipse(X(q, 37), by, 15 * q.sx, 8 * q.sy, M.fur);
  B.ellipse(X(q, 48), by - 3, 8, 8, M.fur); // chest
  if (o.mane) spikes(F.layer(1), [[X(q, 30), by - 7, -0.5], [X(q, 36), by - 8, -0.3], [X(q, 42), by - 8, -0.1], [X(q, 47), by - 9, 0.1]], o.maneLen ?? 6, o.mane, -0.6);
  // head
  const hx = X(q, 55) + q.lean, hy = by - 8 + (q.down ? 6 : 0);
  const H = F.layer(3);
  H.ellipse(hx, hy, 7.6, 6.6, M.fur);
  H.poly([[hx + 3, hy - 1], [hx + 13, hy + 1 + q.open], [hx + 12, hy + 4 + q.open * 2], [hx + 3, hy + 5]], M.fur); // snout
  H.poly([[hx - 4, hy - 4], [hx - 2, hy - 13], [hx + 2, hy - 5]], M.fur); // ear
  if (q.open > 0.3) {
    const J = F.layer(2.8);
    J.poly([[hx + 2, hy + 4], [hx + 11, hy + 5 + q.open * 3], [hx + 9, hy + 7 + q.open * 3], [hx + 2, hy + 7]], M.furDark);
    const T = F.layer(3.5, { noOutline: true, cast: false });
    for (let i = 0; i < 3; i++) T.set(hx + 6 + i * 2, hy + 4 + q.open * 0.6, flat('#ffffff'));
  }
  F.layer(3.6, { noOutline: true, cast: false }).ellipse(hx + 12.5, hy + 1.4 + q.open, 1.2, 1, flat('#1a1420'));
  if (o.glow) glowEye(F, hx + 3, hy - 0.5, 1.4, o.glow);
  else eye(F.layer(3.7, { noOutline: true }), hx + 3, hy - 1, 1, o.eye ?? '#e8c030', { closed: q.hurt || q.down });
  if (q.strike === true) slash(F, hx + 14, hy + 2, 10);
  return { hx, hy, by };
}

export const MoorHound = {
  id: 'moor_hound',
  name: 'Moor Hound',
  M: { fur: ramp('#5a4a6e', BIG), furDark: ramp('#3a2e4a', RIM), mane: ramp('#8a3a5a', RIM) },
  draw(F, q) {
    hound(F, q, this.M, { mane: this.M.mane, glow: '#ffd040' });
  },
};

export const FrostWolf = {
  id: 'frost_wolf',
  name: 'Frost Wolf',
  M: { fur: ramp('#dce8f6', { rim: true, band: [3, 3], shade: 0.82, deep: 0.62, vol: true }), furDark: ramp('#9ab0d0', RIM), ice: ramp('#7ad8ff', METAL) },
  draw(F, q) {
    const { by } = hound(F, q, this.M, { mane: this.M.ice, maneLen: 7, eye: '#3ac0ff' });
    if (q.cast) motes(F, X(q, 58), by - 20, q.glow, '#a8f0ff');
  },
};

export const ThornbackBoar = {
  id: 'thornback_boar',
  name: 'Thornback Boar',
  size: 88,
  M: { hide: ramp('#8a5a3a', BIG), dark: ramp('#5a3a2a', RIM), thorn: ramp('#5a8a3a', RIM), tusk: ramp('#f4ecd8', METAL), rose: ramp('#e04a6a', RIM) },
  draw(F, q) {
    const { M } = this;
    const by = Y(q, 58);
    quadLegs(F, X(q, 24), X(q, 48), by + 5, q.gy, M.hide, q.ph, { far: M.dark, w: 3, paw: M.dark });
    const B = F.layer(0);
    B.ellipse(X(q, 36), by, 17 * q.sx, 11 * q.sy, M.hide);
    const sp = F.layer(-2);
    spikes(sp, [24, 29, 34, 39, 44].map((x, i) => [X(q, x), by - 9 - S(i) * 1.5, -0.6 + i * 0.25]), 7, M.thorn, -0.3);
    const vine = F.layer(1, { cast: false });
    vine.stroke([[X(q, 22), by - 6], [X(q, 30), by - 9], [X(q, 38), by - 10], [X(q, 46), by - 8]], 1.4, M.thorn);
    vine.ellipse(X(q, 34), by - 10, 1.8, 1.6, M.rose);
    const hx = X(q, 52) + q.lean * 1.5, hy = by + 1 + (q.down ? 5 : 0);
    const H = F.layer(3);
    H.ellipse(hx, hy, 8, 7.4, M.hide);
    H.poly([[hx + 3, hy - 2], [hx + 12, hy + 1], [hx + 12, hy + 5], [hx + 3, hy + 5]], M.hide);
    H.ellipse(hx + 12, hy + 3, 2, 2.6, M.dark);
    H.poly([[hx - 5, hy - 5], [hx - 6, hy - 12], [hx - 1, hy - 6]], M.dark);
    const T = F.layer(4);
    T.poly([[hx + 7, hy + 4], [hx + 9, hy + 3], [hx + 13, hy - 3 - q.open], [hx + 10, hy + 6]], M.tusk);
    eye(F.layer(4.5, { noOutline: true }), hx + 4, hy - 2, 1, '#ff5a2a', { closed: q.hurt || q.down, angry: true });
    if (q.strike === true) slash(F, hx + 15, hy, 11, '#fff0c0');
  },
};

export const BogWisp = {
  id: 'bog_wisp',
  name: 'Bog Wisp',
  M: { fire: ramp('#5af0b0', { flat: false, rim: true, band: [2, 2], deep: 0.5 }), core: flat('#f4fff0'), lamp: ramp('#c8a040', METAL) },
  draw(F, q) {
    const { M } = this;
    const fy = 50 + S(q.t * 2 * Math.PI) * 2 + q.bob + (q.down ? 18 : 0);
    const fx = X(q, 40) + q.lean;
    const L = F.layer(0);
    // a flame body: a teardrop with flickering tongues and a trailing wisp
    L.ellipse(fx, fy, 10 * q.sx, 10 * q.sy, M.fire);
    L.poly([[fx - 9, fy - 2], [fx - 3 + S(q.t * 6) * 2, fy - 22], [fx + 2, fy - 8], [fx + 5 + C(q.t * 6) * 2, fy - 18], [fx + 9, fy - 2]], M.fire);
    L.stroke([[fx - 6, fy + 6], [fx - 14, fy + 12 + S(q.t * 6) * 2], [fx - 20, fy + 10]], 3, M.fire);
    const c = F.layer(1, { noOutline: true, cast: false });
    c.ellipse(fx + 1, fy + 2, 5, 5, M.core);
    const e = F.layer(2, { noOutline: true });
    eye(e, fx - 1, fy, 1, '#0a3a2a', { closed: q.hurt || q.down });
    eye(e, fx + 4, fy, 1, '#0a3a2a', { closed: q.hurt || q.down });
    if (q.open > 0.4) put(e, fx + 1.5, fy + 4, [10, 58, 42]);
    if (q.glow) motes(F, fx + 14, fy - 6, q.glow, '#7affc0');
    if (q.strike === true) motes(F, fx + 18, fy, 3, '#7affc0');
  },
};

export const GloomBat = {
  id: 'gloom_bat',
  name: 'Gloom Bat',
  M: { body: ramp('#4a3a6e', BIG), wing: ramp('#6a4a8e', RIM), membrane: ramp('#8a5aa8', { rim: true, deep: 0.6 }), fang: flat('#ffffff') },
  draw(F, q) {
    const { M } = this;
    const flap = q.down ? 0.2 : S(q.ph * 2 + q.t * 6.28);
    const cy = 44 + q.bob * 2 + (q.down ? 26 : 0) + flap * 2, cx = X(q, 40) + q.lean;
    for (const [z, s] of [[-10, -1], [10, 1]]) {
      const W = F.layer(z);
      const tipY = cy - 14 * flap * s * 0.6 - 6, tipX = cx + s * 22;
      W.poly([[cx, cy - 3], [tipX - s * 4, tipY - 6], [tipX, tipY], [tipX - s * 2, cy + 6], [tipX - s * 8, cy + 3], [cx + s * 10, cy + 8], [cx, cy + 4]], z < 0 ? M.wing : M.membrane);
      W.stroke([[cx, cy - 2], [tipX - s * 4, tipY - 6], [tipX, tipY]], 1.2, M.wing);
    }
    const B = F.layer(0);
    B.ellipse(cx, cy + 1, 8, 8, M.body);
    B.poly([[cx - 6, cy - 5], [cx - 4, cy - 15], [cx - 1, cy - 6]], M.body);
    B.poly([[cx + 1, cy - 6], [cx + 5, cy - 15], [cx + 6, cy - 4]], M.body);
    const e = F.layer(1, { noOutline: true });
    eye(e, cx - 2, cy - 1, 1, '#ff3a5a', { closed: q.hurt || q.down });
    eye(e, cx + 3, cy - 1, 1, '#ff3a5a', { closed: q.hurt || q.down });
    e.set(cx - 1, cy + 4, M.fang);
    e.set(cx + 2, cy + 4, M.fang);
    if (q.open > 0.5) e.rect(cx - 1, cy + 3, 4, 1, flat('#2a0a1a'));
    if (q.strike === true) slash(F, cx + 12, cy + 2, 8);
  },
};

export const Shroomling = {
  id: 'shroomling',
  name: 'Shroomling',
  M: { cap: ramp('#d8423a', BIG), spot: ramp('#fff4e4', { shade: 0.9 }), stem: ramp('#f2e2c8', { rim: true, shade: 0.84 }), gill: ramp('#c8a080', RIM) },
  draw(F, q) {
    const { M } = this;
    const L = F.layer(-5);
    const st = Math.sin(q.ph) * 2;
    if (!q.down) {
      L.capsule(X(q, 37), Y(q, 70), X(q, 35) - st, q.gy - 2, 2, 2, M.stem);
      L.capsule(X(q, 44), Y(q, 70), X(q, 46) + st, q.gy - 2, 2, 2, M.stem);
    }
    const B = F.layer(0);
    B.ellipse(X(q, 40), Y(q, 66), 9 * q.sx, 9 * q.sy, M.stem);
    const capY = Y(q, 54) + (q.down ? 4 : 0);
    const Cp = F.layer(2);
    Cp.ellipse(X(q, 40) + q.lean, capY, 17 * q.sx, 11 * q.sy, M.cap);
    Cp.clear((x, y) => y > capY + 3);
    const g = F.layer(1.5);
    g.ellipse(X(q, 40) + q.lean, capY + 3, 15 * q.sx, 2.4, M.gill);
    const sp = F.layer(2.5, { cast: false });
    for (const [dx, dy, r] of [[-8, -3, 2.6], [1, -7, 2.2], [8, -2, 2.4], [-2, -1, 1.4]]) sp.ellipse(X(q, 40 + dx) + q.lean, capY + dy, r, r * 0.8, M.spot);
    const e = F.layer(3, { noOutline: true });
    eye(e, X(q, 41), Y(q, 66), 1, '#3a2a1a', { closed: q.hurt || q.down || q.t === 0.75 });
    eye(e, X(q, 46), Y(q, 66), 1, '#3a2a1a', { closed: q.hurt || q.down || q.t === 0.75 });
    put(e, X(q, 39), Y(q, 69), [240, 150, 150]);
    if (q.glow) motes(F, X(q, 52), capY - 6, q.glow, '#f0e080');
    if (q.strike) motes(F, X(q, 54), Y(q, 62), q.strike === true ? 3 : 2, '#d8f090');
  },
};

export const IceWraith = {
  id: 'ice_wraith',
  name: 'Ice Wraith',
  M: { robe: ramp('#6a8ad0', BIG), inner: ramp('#1a2040', RIM), ice: ramp('#bff0ff', METAL), claw: ramp('#dff6ff', METAL) },
  draw(F, q) {
    const { M } = this;
    const fy = 34 + S(q.t * 6.28) * 2 + q.bob + (q.down ? 20 : 0), fx = X(q, 38) + q.lean;
    const R = F.layer(0);
    // a hooded robe tapering into ragged tails
    R.poly([[fx - 9, fy - 6], [fx + 9, fy - 6], [fx + 13, fy + 14], [fx + 10, fy + 30], [fx + 5, fy + 24], [fx + 1, fy + 34], [fx - 3, fy + 25], [fx - 9, fy + 31], [fx - 13, fy + 14]], M.robe);
    R.ellipse(fx, fy - 6, 10, 10, M.robe);
    const hood = F.layer(1, { cast: false });
    hood.ellipse(fx + 2, fy - 4, 6.4, 6.4, M.inner);
    glowEye(F, fx + 1, fy - 4, 1, '#7af0ff');
    glowEye(F, fx + 5, fy - 4, 1, '#7af0ff');
    // crown of ice shards
    const cr = F.layer(2);
    spikes(cr, [[fx - 6, fy - 13, -0.6], [fx - 2, fy - 15, -0.2], [fx + 3, fy - 15, 0.2], [fx + 7, fy - 13, 0.6]], 6, M.ice, 0);
    // a clawed hand reaching
    const A = F.layer(3);
    const reach = q.strike === true ? 12 : q.cast ? 4 : 0;
    A.capsule(fx + 4, fy + 6, fx + 12 + reach, fy + 10 - reach * 0.4, 2.8, 2.4, M.robe);
    for (let i = -1; i <= 1; i++) A.stroke([[fx + 13 + reach, fy + 10 - reach * 0.4 + i * 1.6], [fx + 18 + reach, fy + 9 - reach * 0.4 + i * 2.6]], 1.2, M.claw);
    if (q.glow) motes(F, fx + 22, fy + 4, q.glow, '#a8f0ff');
    if (q.strike === true) slash(F, fx + 24, fy + 8, 10, '#dff8ff');
  },
};

export const SnowTroll = {
  id: 'snow_troll',
  name: 'Snow Troll',
  size: 112,
  M: { fur: ramp('#e8eef8', { rim: true, band: [3, 3], shade: 0.8, deep: 0.6, vol: true }), skin: ramp('#7a8ab8', BIG), horn: ramp('#d8c8a8', METAL), club: ramp('#7a5a3a', RIM), ice: ramp('#a8e8ff', METAL) },
  draw(F, q) {
    const { M } = this;
    const by = Y(q, 50);
    const L = F.layer(-10);
    L.capsule(X(q, 34), by + 14, X(q, 32) - S(q.ph) * 2, q.gy - 3, 5, 4.4, M.skin);
    L.ellipse(X(q, 33) - S(q.ph) * 2, q.gy - 2, 6, 2.4, M.skin);
    const N = F.layer(10);
    N.capsule(X(q, 46), by + 14, X(q, 48) + S(q.ph) * 2, q.gy - 3, 5, 4.4, M.skin);
    N.ellipse(X(q, 49) + S(q.ph) * 2, q.gy - 2, 6, 2.4, M.skin);
    const B = F.layer(0);
    B.ellipse(X(q, 40), by + 2, 19 * q.sx, 18 * q.sy, M.fur);
    B.ellipse(X(q, 45), by + 6, 10, 10, M.skin); // belly
    const hx = X(q, 49) + q.lean, hy = by - 16 + (q.down ? 14 : 0);
    const H = F.layer(3);
    H.ellipse(hx, hy, 9, 8, M.skin);
    H.ellipse(hx - 2, hy - 5, 10, 5, M.fur);
    H.poly([[hx + 1, hy + 2], [hx + 9, hy + 3 + q.open * 2], [hx + 3, hy + 7 + q.open * 3]], M.skin);
    const hn = F.layer(2.5);
    hn.poly([[hx - 7, hy - 6], [hx - 13, hy - 14], [hx - 4, hy - 9]], M.horn);
    hn.poly([[hx + 3, hy - 7], [hx + 6, hy - 16], [hx + 7, hy - 6]], M.horn);
    eye(F.layer(3.5, { noOutline: true }), hx + 3, hy - 1, 1, '#ffb020', { closed: q.hurt || q.down, angry: true });
    const T = F.layer(3.6, { noOutline: true, cast: false });
    T.set(hx + 6, hy + 4 + q.open, flat('#ffffff'));
    T.set(hx + 4, hy + 4 + q.open, flat('#ffffff'));
    // arm + club with ice studs; raised on the wind-up, slammed down on the strike
    const ang = q.strike === true ? 2.2 : q.strike === 'after' ? 2.6 : q.x < 0 ? -0.6 : 1.2;
    const sx = X(q, 52), sy = by - 6;
    const ex = sx + S(ang) * 10, ey = sy - C(ang) * 10;
    const A = F.layer(12);
    A.capsule(sx, sy, ex, ey, 4.4, 4, M.skin);
    const cx = ex + S(ang) * 18, cy = ey - C(ang) * 18;
    const club = F.layer(q.x < 0 ? -12 : 13);
    club.capsule(ex, ey, cx, cy, 2.4, 5.6, M.club);
    for (const t of [0.6, 0.8, 0.95]) club.ellipse(ex + (cx - ex) * t + 2, ey + (cy - ey) * t - 2, 1.4, 1.4, M.ice);
    if (q.strike === true) slash(F, cx + 4, cy - 4, 14, '#e8f8ff');
  },
};

export const FrostImp = {
  id: 'frost_imp',
  name: 'Frost Imp',
  M: { skin: ramp('#4aa0e0', BIG), belly: ramp('#bfe8ff', RIM), horn: ramp('#f0fbff', METAL), wing: ramp('#2a5a9a', RIM), fork: ramp('#c8d8f0', METAL) },
  draw(F, q) {
    const { M } = this;
    const cy = 52 + q.bob * 2 + S(q.t * 6.28) * 2 + (q.down ? 16 : 0), cx = X(q, 40) + q.lean;
    const flap = S(q.t * 12.56);
    const W = F.layer(-10);
    W.poly([[cx - 2, cy - 6], [cx - 16, cy - 16 - flap * 4], [cx - 12, cy - 6], [cx - 15, cy + 1], [cx - 3, cy]], M.wing);
    const tl = F.layer(-8);
    tl.stroke([[cx - 4, cy + 7], [cx - 12, cy + 12], [cx - 16, cy + 8]], 1.4, M.skin);
    tl.poly([[cx - 18, cy + 8], [cx - 15, cy + 5], [cx - 14, cy + 9]], M.skin);
    const B = F.layer(0);
    B.ellipse(cx, cy + 4, 6.4, 7, M.skin);
    B.ellipse(cx + 1.5, cy + 5, 3.6, 4.6, M.belly);
    B.capsule(cx - 2, cy + 10, cx - 3, cy + 16, 1.8, 1.6, M.skin);
    B.capsule(cx + 2, cy + 10, cx + 3, cy + 16, 1.8, 1.6, M.skin);
    const H = F.layer(2);
    H.ellipse(cx + 1, cy - 6, 7.6, 6.8, M.skin);
    H.poly([[cx + 6, cy - 7], [cx + 13, cy - 9], [cx + 7, cy - 4]], M.skin); // ear
    const hn = F.layer(2.5);
    hn.poly([[cx - 4, cy - 11], [cx - 7, cy - 20], [cx - 1, cy - 12]], M.horn);
    hn.poly([[cx + 2, cy - 12], [cx + 3, cy - 21], [cx + 6, cy - 11]], M.horn);
    const e = F.layer(3, { noOutline: true });
    eye(e, cx + 1, cy - 6, 1, '#ffe040', { closed: q.hurt || q.down, angry: true });
    eye(e, cx + 5, cy - 6, 1, '#ffe040', { closed: q.hurt || q.down, angry: true });
    e.rect(cx + 2, cy - 2, 3, 1, flat('#1a2a4a'));
    e.set(cx + 4, cy - 1, flat('#ffffff'));
    // trident
    const A = F.layer(4);
    const a = q.strike === true ? 1.5 : q.strike === 'after' ? 1.6 : 0.4;
    const hx = cx + 7, hy = cy + 3;
    const tx = hx + S(a) * 14, ty = hy - C(a) * 14;
    A.stroke([[hx - S(a) * 6, hy + C(a) * 6], [tx, ty]], 1.4, M.fork);
    const px = -C(a), py = -S(a);
    for (const s of [-1, 0, 1]) A.stroke([[tx + px * s * 2.4, ty + py * s * 2.4], [tx + px * s * 2.4 + S(a) * 4, ty + py * s * 2.4 - C(a) * 4]], 1.1, M.fork);
    A.ellipse(hx, hy, 2, 2, M.skin);
    if (q.glow) motes(F, tx + 3, ty - 3, q.glow, '#a8f0ff');
    if (q.strike === true) slash(F, tx + 4, ty, 8, '#dff8ff');
  },
};

export const Gargoyle = {
  id: 'gargoyle',
  name: 'Gargoyle',
  size: 96,
  M: { stone: ramp('#8a8aa0', { rim: true, band: [2, 2], vol: true }), dark: ramp('#5a5a70', RIM), moss: ramp('#6a9a5a', RIM), wing: ramp('#6e6e88', RIM) },
  draw(F, q) {
    const { M } = this;
    const by = Y(q, 54) + (q.down ? 8 : 0);
    const cx = X(q, 40) + q.lean;
    const flap = q.cast || q.strike ? S(q.ph * 2) : 0.2;
    const W = F.layer(-12);
    W.poly([[cx - 4, by - 10], [cx - 26, by - 26 - flap * 6], [cx - 20, by - 10], [cx - 28, by - 4], [cx - 16, by - 2], [cx - 20, by + 6], [cx - 4, by]], M.wing);
    W.stroke([[cx - 4, by - 10], [cx - 26, by - 26 - flap * 6]], 1.4, M.dark);
    const L = F.layer(-6);
    L.capsule(cx - 6, by + 8, cx - 8, q.gy - 3, 3.4, 3, M.dark);
    const B = F.layer(0);
    B.ellipse(cx, by, 11 * q.sx, 12 * q.sy, M.stone);
    B.capsule(cx + 4, by + 8, cx + 5, q.gy - 3, 3.6, 3.2, M.stone);
    B.ellipse(cx + 7, q.gy - 2, 4.6, 2, M.stone);
    const ms = F.layer(0.5, { cast: false });
    ms.ellipse(cx - 6, by - 7, 3, 1.6, M.moss);
    ms.ellipse(cx + 2, by + 9, 2, 1.2, M.moss);
    const hx = cx + 8, hy = by - 13;
    const H = F.layer(3);
    H.ellipse(hx, hy, 7, 6.4, M.stone);
    H.poly([[hx + 3, hy], [hx + 11, hy + 2 + q.open], [hx + 4, hy + 5]], M.stone);
    const hn = F.layer(2.5);
    hn.poly([[hx - 4, hy - 4], [hx - 11, hy - 12], [hx - 6, hy - 1]], M.dark);
    hn.poly([[hx + 1, hy - 5], [hx + 1, hy - 14], [hx + 4, hy - 5]], M.dark);
    glowEye(F, hx + 3, hy - 1.5, 1, '#ff8a2a');
    const A = F.layer(4);
    const reach = q.strike === true ? 9 : 0;
    A.capsule(cx + 6, by - 4, cx + 13 + reach, by + 3 - reach * 0.3, 3, 2.6, M.stone);
    for (let i = -1; i <= 1; i++) A.stroke([[cx + 14 + reach, by + 3 - reach * 0.3 + i * 1.6], [cx + 18 + reach, by + 4 - reach * 0.3 + i * 2.4]], 1.2, M.dark);
    if (q.glow) motes(F, hx + 14, hy - 4, q.glow, '#ffb060');
    if (q.strike === true) slash(F, cx + 24, by + 2, 11);
  },
};

export const BarrowWight = {
  id: 'barrow_wight',
  name: 'Barrow Wight',
  M: { bone: ramp('#e8e0c8', { rim: true, shade: 0.84 }), armor: ramp('#5a6a6a', METAL), rust: ramp('#9a5a3a', RIM), cloth: ramp('#3a3a5a', RIM), blade: ramp('#b8c0b0', METAL) },
  draw(F, q) {
    const { M } = this;
    const by = Y(q, 48) + (q.down ? 14 : 0);
    const cx = X(q, 38) + q.lean;
    const cape = F.layer(-20);
    cape.poly([[cx - 6, by - 10], [cx + 4, by - 10], [cx - 4, by + 20], [cx - 10, by + 24], [cx - 12, by + 18], [cx - 16, by + 22]], M.cloth);
    const L = F.layer(-10);
    L.stroke([[cx - 2, by + 12], [cx - 4, by + 20], [cx - 4, q.gy - 2]], 2, M.bone);
    L.stroke([[cx + 3, by + 12], [cx + 5, by + 20], [cx + 6, q.gy - 2]], 2, M.bone);
    L.rect(cx + 4, q.gy - 3, 5, 2, M.bone);
    L.rect(cx - 6, q.gy - 3, 5, 2, M.bone);
    const B = F.layer(0);
    B.poly([[cx - 7, by - 10], [cx + 7, by - 10], [cx + 6, by + 4], [cx + 7, by + 13], [cx - 7, by + 13], [cx - 6, by + 4]], M.armor);
    const rs = F.layer(0.5, { cast: false });
    rs.ellipse(cx - 3, by - 3, 2, 1.4, M.rust);
    rs.ellipse(cx + 4, by + 8, 1.6, 1.2, M.rust);
    const H = F.layer(3);
    H.ellipse(cx + 1, by - 17, 7, 7, M.bone);
    H.rect(cx - 1, by - 12, 6, 4, M.bone);
    const hm = F.layer(3.5);
    hm.ellipse(cx + 1, by - 20, 7.8, 5, M.armor);
    hm.clear((x, y) => y > by - 18.5);
    F.layer(3.7, { noOutline: true, cast: false }).ellipse(cx + 3, by - 16, 3.4, 2.4, flat('#141420'));
    glowEye(F, cx + 2, by - 16, 0.8, '#6af0ff');
    glowEye(F, cx + 5, by - 16, 0.8, '#6af0ff');
    // rusty sword
    const a = q.strike === true ? 1.9 : q.strike === 'after' ? 2.4 : q.x < 0 ? -0.5 : 0.6;
    const hx = cx + 8, hy = by + 2;
    const A = F.layer(6);
    A.capsule(cx + 5, by - 8, hx, hy, 2, 2, M.bone);
    const tx = hx + S(a) * 20, ty = hy - C(a) * 20;
    A.stroke([[hx, hy], [tx, ty]], 2.4, M.blade);
    A.stroke([[hx - C(a) * 3, hy - S(a) * 3], [hx + C(a) * 3, hy + S(a) * 3]], 1.4, M.rust);
    if (q.glow) motes(F, cx + 16, by - 20, q.glow, '#6af0ff');
    if (q.strike === true) slash(F, cx + 16, by, 14, '#c8fff8');
  },
};

/** Grimtusk, warlord of the moors: a huge boar-headed brute in scavenged plate with a cleaver. */
export const Grimtusk = {
  id: 'grimtusk',
  name: 'Grimtusk',
  size: 128,
  boss: true,
  M: { hide: ramp('#7a4a3a', BIG), dark: ramp('#4a2a24', RIM), plate: ramp('#7a7a8e', METAL), gold: ramp('#e8b040', METAL), tusk: ramp('#f6eed8', METAL), cleaver: ramp('#c8ccd8', METAL), cloth: ramp('#8a2a2a', RIM), fur: ramp('#5a4a3a', RIM) },
  draw(F, q) {
    const { M } = this;
    const by = Y(q, 44) + (q.down ? 10 : 0);
    const cx = X(q, 38) + q.lean;
    // legs + loincloth
    const L = F.layer(-10);
    L.capsule(cx - 6, by + 18, cx - 9 - S(q.ph) * 2, q.gy - 4, 5, 4.4, M.hide);
    L.rect(cx - 15 - S(q.ph) * 2, q.gy - 5, 10, 4, M.dark);
    const N = F.layer(8);
    N.capsule(cx + 6, by + 18, cx + 9 + S(q.ph) * 2, q.gy - 4, 5, 4.4, M.hide);
    N.rect(cx + 5 + S(q.ph) * 2, q.gy - 5, 10, 4, M.dark);
    const B = F.layer(0);
    B.ellipse(cx, by + 4, 17 * q.sx, 18 * q.sy, M.hide);
    const lc = F.layer(1);
    lc.poly([[cx - 8, by + 16], [cx + 8, by + 16], [cx + 6, by + 28], [cx - 6, by + 28]], M.cloth);
    const P = F.layer(2);
    P.poly([[cx - 13, by - 8], [cx + 13, by - 8], [cx + 14, by + 6], [cx + 9, by + 14], [cx - 9, by + 14], [cx - 14, by + 6]], M.plate);
    P.rect(cx - 12, by + 12, 24, 3, M.dark);
    P.rect(cx - 2, by + 12, 4, 3, M.gold);
    const fur = F.layer(5);
    for (let i = -3; i <= 3; i++) fur.ellipse(cx + i * 4, by - 9 + Math.abs(i) * 0.6, 3.4, 3, M.fur);
    // head
    const hx = cx + 6, hy = by - 20 + (q.down ? 8 : 0);
    const H = F.layer(6);
    H.ellipse(hx, hy, 11, 10, M.hide);
    H.poly([[hx + 4, hy - 2], [hx + 17, hy + 1 + q.open], [hx + 17, hy + 7 + q.open * 2], [hx + 4, hy + 8]], M.hide);
    H.ellipse(hx + 17, hy + 4 + q.open, 2.4, 3, M.dark);
    H.poly([[hx - 7, hy - 6], [hx - 10, hy - 17], [hx - 2, hy - 8]], M.dark);
    const tk = F.layer(7);
    tk.poly([[hx + 10, hy + 7], [hx + 13, hy + 6], [hx + 18, hy - 4 - q.open], [hx + 14, hy + 9]], M.tusk);
    tk.poly([[hx + 4, hy + 7], [hx + 6, hy + 6], [hx + 9, hy - 1], [hx + 7, hy + 9]], M.tusk);
    const hm = F.layer(6.5);
    hm.ellipse(hx - 2, hy - 7, 9, 4.4, M.plate);
    hm.clear((x, y) => y > hy - 5);
    eye(F.layer(8, { noOutline: true }), hx + 6, hy - 2, 1, '#ff3a1a', { closed: q.hurt || q.down, angry: true });
    // pauldron + cleaver arm
    const ang = q.strike === true ? 2.1 : q.strike === 'after' ? 2.6 : q.x < 0 ? -0.9 : q.cast ? -0.3 : 1.1;
    const sx = cx + 10, sy = by - 6;
    const ex = sx + S(ang) * 12, ey = sy - C(ang) * 12;
    const A = F.layer(10);
    A.capsule(sx, sy, ex, ey, 5, 4.4, M.hide);
    A.ellipse(sx, sy - 2, 7, 5, M.plate);
    A.ellipse(sx, sy + 2, 7, 1.4, M.gold);
    const tx = ex + S(ang) * 24, ty = ey - C(ang) * 24;
    const cl = F.layer(q.x < 0 ? -12 : 11);
    cl.stroke([[ex - S(ang) * 3, ey + C(ang) * 3], [ex + S(ang) * 6, ey - C(ang) * 6]], 2.4, M.dark);
    const px = C(ang), py = S(ang);
    cl.poly([[ex + S(ang) * 6, ey - C(ang) * 6], [tx, ty], [tx + px * 8, ty + py * 8], [ex + S(ang) * 8 + px * 7, ey - C(ang) * 8 + py * 7]], M.cleaver);
    if (q.glow) motes(F, hx + 4, hy - 18, q.glow, '#ff8a3a');
    if (q.strike === true) slash(F, tx + 6, ty + 4, 18, '#fff0d0');
  },
};

/** Malachar's last form: the Frostbound Wraith — a giant spectral king of ice above a swirl of snow. */
export const FrostboundWraith = {
  id: 'frostbound_wraith',
  name: 'Malachar, the Frostbound',
  size: 128,
  boss: true,
  M: { robe: ramp('#3a3a8a', BIG), robe2: ramp('#6a4aa8', RIM), ice: ramp('#bff4ff', METAL), crown: ramp('#8ad8ff', METAL), gem: ramp('#ff3048', METAL), inner: ramp('#0e0c22', RIM), claw: ramp('#dff6ff', METAL) },
  draw(F, q) {
    const { M } = this;
    const fy = 30 + S(q.t * 6.28) * 2 + q.bob + (q.down ? 18 : 0), fx = X(q, 38) + q.lean;
    const back = F.layer(-10);
    back.poly([[fx - 14, fy - 4], [fx - 34, fy + 10], [fx - 28, fy + 26], [fx - 18, fy + 20], [fx - 20, fy + 40], [fx - 8, fy + 30]], M.robe2);
    const R = F.layer(0);
    R.poly([[fx - 12, fy - 6], [fx + 12, fy - 6], [fx + 18, fy + 18], [fx + 14, fy + 40], [fx + 8, fy + 32], [fx + 2, fy + 44], [fx - 4, fy + 32], [fx - 12, fy + 42], [fx - 18, fy + 18]], M.robe);
    R.ellipse(fx, fy - 8, 13, 12, M.robe);
    const tr = F.layer(0.5, { cast: false, noOutline: true });
    tr.stroke([[fx - 17, fy + 18], [fx, fy + 22], [fx + 17, fy + 18]], 1, flat('#9ae0ff'));
    tr.stroke([[fx, fy - 2], [fx + 2, fy + 40]], 1, flat('#9ae0ff'));
    const hood = F.layer(1, { cast: false });
    hood.ellipse(fx + 3, fy - 6, 8, 8, M.inner);
    glowEye(F, fx + 1, fy - 6, 1.4, '#ff3048');
    glowEye(F, fx + 7, fy - 6, 1.4, '#ff3048');
    const cr = F.layer(2);
    cr.rect(fx - 8, fy - 19, 18, 3, M.crown);
    spikes(cr, [[fx - 7, fy - 19, -0.5], [fx - 2, fy - 20, -0.15], [fx + 3, fy - 20, 0.15], [fx + 8, fy - 19, 0.5]], 9, M.crown, 0);
    cr.paint(fx + 1, fy - 18, ['b', M.gem]);
    // ice shards orbiting
    const orb = F.layer(-4);
    for (let i = 0; i < 4; i++) {
      const a = q.t * 6.28 + i * 1.57;
      const ox = fx + C(a) * 24, oy = fy + 12 + S(a) * 6;
      orb.poly([[ox - 2, oy], [ox, oy - 6], [ox + 2, oy], [ox, oy + 3]], M.ice);
    }
    const A = F.layer(3);
    const reach = q.strike === true ? 14 : q.cast ? 6 : 0;
    A.capsule(fx + 6, fy + 6, fx + 16 + reach, fy + 12 - reach * 0.4, 4, 3.4, M.robe2);
    for (let i = -1; i <= 1; i++) A.stroke([[fx + 18 + reach, fy + 12 - reach * 0.4 + i * 2], [fx + 25 + reach, fy + 11 - reach * 0.4 + i * 3.4]], 1.6, M.claw);
    if (q.glow) motes(F, fx + 30, fy + 4, q.glow + 1, '#a8f0ff');
    if (q.strike === true) slash(F, fx + 32, fy + 10, 16, '#dff8ff');
  },
};

export const MONSTERS = [BrineSlime, ReefCrab, MoorHound, ThornbackBoar, BogWisp, GloomBat, Shroomling, FrostWolf, IceWraith, SnowTroll, FrostImp, Gargoyle, BarrowWight, Grimtusk, FrostboundWraith];
