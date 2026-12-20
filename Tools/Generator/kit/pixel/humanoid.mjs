// The chibi humanoid rig of "The Frostbound Crown": ~3.5 heads tall figures (~68 px) in 80 x 80 cells (feet on y = 76). A pose
// (angles of arms / legs, bob, lean, head offset, sway of hair and cloth, face) is turned into a skeleton, and the figure's
// design (a data object: materials + hair + outfit + gear hooks) draws its parts into z-ordered layers of a chibi.Figure.
// Head layers (F.layer(z, { head: true })) are drawn through a 0.86 scale around the head centre, so designs keep one set of
// head coordinates while the proportions stay slender. Views: 'side' (3/4 facing right; left = mirrored by the game),
// 'front' (towards the camera; face.turn shifts the features for a 3/4 portrait), 'back'.
import { Figure, ScaledFigure, ramp } from './chibi.mjs';

export const CELL = 80;
export const GROUND = 76;
export const HEAD_SCALE = 0.86;
export const THIGH = 8.5;
export const SHIN = 8.3;
const D = Math.PI / 180;
export const rad = (d) => d * D;

/** The skeleton of a pose (pixel positions). */
export function skeleton(p) {
  const view = p.view ?? 'side';
  const bob = p.bob ?? 0;
  const crouch = p.crouch ?? 0;
  const hip = [40 + (p.x ?? 0), GROUND - 5.6 - THIGH - SHIN + bob + crouch];
  const sc = [hip[0] + (p.lean ?? 0), hip[1] - 14.5 + crouch * -0.3];
  const neck = [sc[0] + (view === 'side' ? 0.8 : 0), sc[1] - 2];
  const head = [neck[0] + (p.head?.[0] ?? 0), neck[1] - 11.6 + (p.head?.[1] ?? 0)];
  const limb = (o, a1, a2, l1, l2) => {
    const e = [o[0] + Math.sin(a1) * l1, o[1] + Math.cos(a1) * l1];
    const h = [e[0] + Math.sin(a1 + a2) * l2, e[1] + Math.cos(a1 + a2) * l2];
    return [o, e, h];
  };
  const A = p.arms ?? { N: [0, 0], F: [0, 0] };
  const Lg = p.legs ?? { N: [0, 0], F: [0, 0] };
  let sN, sF, hN, hF;
  if (view === 'side') {
    sN = [sc[0] - 1.5, sc[1] + 1];
    sF = [sc[0] + 3, sc[1] + 0.5];
    hN = [hip[0] - 1.5, hip[1]];
    hF = [hip[0] + 2, hip[1] - 0.5];
  } else {
    // front: the near arm / leg is the character's right = screen left (front) / screen right (back)
    const s = view === 'front' ? -1 : 1;
    sN = [sc[0] + 6.5 * s, sc[1] + 1];
    sF = [sc[0] - 6.5 * s, sc[1] + 1];
    hN = [hip[0] + 3 * s, hip[1]];
    hF = [hip[0] - 3 * s, hip[1]];
  }
  const sideA = (a) => (view === 'side' ? a : a * 0.25);
  const armN = limb(sN, sideA(A.N[0]) + (view !== 'side' ? (view === 'front' ? 0.18 : -0.18) * (A.out ?? 1) : 0), sideA(A.N[1]), 7, 6.2);
  const armF = limb(sF, sideA(A.F[0]) - (view !== 'side' ? (view === 'front' ? 0.18 : -0.18) * (A.out ?? 1) : 0), sideA(A.F[1]), 7, 6.2);
  const leg = (o, a, k, lift) => {
    if (view !== 'side') {
      const kn = [o[0], o[1] + THIGH - lift * 0.6];
      return [o, kn, [o[0], o[1] + THIGH + SHIN - lift]];
    }
    return limb(o, a, k, THIGH, SHIN);
  };
  const legN = leg(hN, Lg.N[0], Lg.N[1], Lg.liftN ?? 0);
  const legF = leg(hF, Lg.F[0], Lg.F[1], Lg.liftF ?? 0);
  return { view, bob, hip, sc, neck, head, armN, armF, legN, legF, sway: p.sway ?? 0, flow: p.flow ?? 0, t: p.t ?? 0 };
}

// ---------------------------------------------------------------------------------------------------------------- face / head
/** Face + ears + eyes + brows + mouth of a head centred at hc. `k` = scale (0.86 in sprites, ~2 in portraits). */
export function drawFace(L, hc, k, M, view, face = {}) {
  if (L.k) return drawFace(L.L, [L.X(hc[0]), L.Y(hc[1])], k * L.k, M, view, face);
  const [hx, hy] = hc;
  const small = k < 1.6;
  if (view === 'back') {
    L.ellipse(hx, hy + 0.5 * k, 11.6 * k, 11 * k, M.skin);
    return;
  }
  const t = view === 'front' ? (face.turn ?? 0) * 3.4 * k : 0;
  if (view === 'side') {
    L.ellipse(hx + 0.5 * k, hy + 0.5 * k, 11.6 * k, 11 * k, M.skin);
    L.poly([[hx - 4 * k, hy + 6 * k], [hx + 10 * k, hy + 5 * k], [hx + 6 * k, hy + 11.6 * k], [hx + 1 * k, hy + 11.2 * k]], M.skin);
    L.ellipse(hx - 5 * k, hy + 2.5 * k, 2 * k, 2.8 * k, M.skin);
  } else {
    L.ellipse(hx, hy + 0.5 * k, 11.8 * k, 11 * k, M.skin);
    L.poly([[hx - 8 * k + t * 0.4, hy + 5 * k], [hx + 8 * k + t * 0.4, hy + 5 * k], [hx + 2.5 * k + t * 0.6, hy + 11.6 * k], [hx - 2.5 * k + t * 0.6, hy + 11.6 * k]], M.skin);
  }
  // eyes
  const E = ramp(M.eye);
  const lash = M.lash ?? E.o;
  const ex = (x, y, c) => L.paint(x, y, c);
  const eye = face.eyes ?? 'open';
  const eyes = [];
  const eyeAt = (x0, y0, w, far) => {
    eyes.push([x0, y0, w, far]);
    if (small) eyeSmall(ex, x0, y0, w, far, eye, E, lash, M);
    else eyeBig(ex, x0, y0, w * k * 0.92, 6.4 * k, k, far, eye, E, lash, M);
  };
  const ey = Math.round(hy + (small ? 1 : 0.2) * k);
  if (view === 'side') {
    eyeAt(Math.round(hx + 2 * k), ey, 4, false);
    eyeAt(Math.round(hx + 8.6 * k), ey, 2, true);
  } else {
    eyeAt(Math.round(hx - 6.6 * k + t), ey, 4, false);
    eyeAt(Math.round(hx + 2.6 * k + t), ey, 4, 'mirror');
  }
  // brows (portraits): above the hair, so they are drawn by the figure at the end
  if (!small && L.fig) {
    const B = M.brow ?? M.hair?.o ?? lash;
    const mood = face.brows ?? 'neutral';
    for (const [x0, y0, w, far] of eyes) {
      const ww = (w * k * 0.92) | 0;
      const inner = far === 'mirror' ? 0 : 1; // which end faces the nose (0 = left end)
      const lift = { neutral: 0, happy: -0.7, angry: 0.3, sad: -0.2, shock: -1.8 }[mood] * k;
      const tilt = { neutral: 0.2, happy: 0.3, angry: -2.2, sad: 2.0, shock: 0.4 }[mood] * k;
      for (let u = -0.6 * k; u <= ww + 0.4 * k; u += 0.5) {
        const s = u / ww; // 0 left .. 1 right
        const toward = inner ? s : 1 - s; // 1 at the inner end
        const arch = Math.sin(Math.min(1, Math.max(0, s)) * Math.PI) * 0.6 * k;
        const y = y0 - 1.9 * k + lift - arch - (toward - 0.5) * tilt;
        for (let j = 0; j < Math.max(2, Math.round(0.7 * k * (0.6 + toward * 0.6))); j++) L.fig.over.push([x0 + u, y + j, B]);
      }
    }
  }
  // blush, nose, mouth
  const S = ramp(M.skin.b);
  const blush = M.blush ?? [244, 150, 150];
  const mx = Math.round(view === 'side' ? hx + (small ? 6.2 : 5.4) * k : hx + t * 1.1), my = Math.round(hy + (small ? 9.6 : 8.4) * k);
  if (small) {
    if (face.blush !== false) {
      if (view === 'side') {
        ex(hx + 1, hy + 7, blush);
        ex(hx + 2, hy + 7, blush);
        ex(hx + 9, hy + 7, blush);
      } else {
        ex(hx - 7 + t, hy + 7, blush);
        ex(hx - 6 + t, hy + 7, blush);
        ex(hx + 5 + t, hy + 7, blush);
        ex(hx + 6 + t, hy + 7, blush);
      }
    }
    mouthSmall(ex, mx, my, face.mouth ?? 'smile', S, view);
  } else {
    const hatch = (x0, y0) => {
      for (let n = 0; n < 3; n++) for (let j = 0; j < 1.4 * k; j++) ex(x0 + n * 0.9 * k + j * 0.5, y0 + j, blush);
    };
    if (view === 'side') hatch(hx - 0.5 * k, hy + 5.8 * k), hatch(hx + 8.6 * k, hy + 6 * k);
    else hatch(hx - 8.6 * k + t, hy + 6 * k), hatch(hx + 4.4 * k + t, hy + 6 * k);
    ex(hx + (view === 'side' ? 9.6 * k : 0.6 * k + t * 1.1), hy + 5.6 * k, S.s);
    mouthBig(ex, mx, my, face.mouth ?? 'smile', S, k);
  }
}

function eyeSmall(ex, x0, y0, w, far, eye, E, lash, M) {
  const W = [255, 255, 255];
  const mir = far === 'mirror';
  const X = (i) => (mir ? x0 + w - 1 - i : x0 + i);
  if (eye === 'closed') {
    // a downward arc with a lash flick at the outer corner
    for (let i = 0; i < w; i++) ex(X(i), y0 + (i === 0 || i === w - 1 ? 3 : 4), lash);
    for (let i = 1; i < w - 1; i++) ex(X(i), y0 + 5, E.d);
    if (far !== true) ex(X(-1), y0 + 3, lash), ex(X(-1), y0 + 2, lash);
    return;
  }
  if (eye === 'happy') {
    ex(X(0), y0 + 4, lash);
    for (let i = 1; i < w - 1; i++) ex(X(i), y0 + 3, lash), ex(X(i), y0 + 2, lash);
    ex(X(w - 1), y0 + 4, lash);
    if (w <= 2) ex(X(0), y0 + 3, lash);
    return;
  }
  if (eye === 'hurt') {
    ex(X(1), y0 + 1, lash);
    ex(X(2), y0 + 2, lash);
    ex(X(1), y0 + 5, lash);
    ex(X(0), y0 + 1, lash);
    ex(X(1), y0 + 2, lash);
    ex(X(Math.min(2, w - 1)), y0 + 3, lash);
    ex(X(1), y0 + 4, lash);
    ex(X(0), y0 + 5, lash);
    return;
  }
  const top = eye === 'focus' ? 1 : 0;
  // a thick lash line with a flick at the outer corner
  for (let i = 0; i < w; i++) ex(X(i), y0 + top, lash);
  if (far !== true) ex(X(-1), y0 + top, lash), ex(X(-1), y0 + top - 1, lash);
  else ex(X(w), y0 + top, lash);
  // iris: a gradient from the dark top to the light bottom; a big highlight upper-left, a small one lower-right
  const rows =
    w > 2
      ? [
          [E.o, E.o, E.o, E.o],
          [E.d, W, E.d, E.o],
          [E.s, W, E.s, E.d],
          [E.s, E.b, E.b, E.s],
          [E.b, E.l, W, E.b],
          [null, E.h, E.l, null],
        ]
      : [
          [E.o, E.o],
          [W, E.d],
          [E.s, E.s],
          [E.b, E.b],
          [E.l, E.h],
          [E.h, null],
        ];
  for (let r = top; r < rows.length; r++)
    for (let i = 0; i < w; i++) {
      const c = rows[r][i];
      if (c) ex(X(i), y0 + 1 + r, c);
    }
  void M;
}

function eyeBig(ex, x0, y0, w, h, k, far, eye, E, lash, M) {
  const W = [255, 255, 255];
  const mir = far === 'mirror';
  const X = (u) => (mir ? x0 + w - u : x0 + u);
  if (eye === 'closed' || eye === 'happy') {
    for (let u = -0.6 * k; u < w; u += 0.5) {
      const t = u / w;
      const y = eye === 'happy' ? y0 + h * 0.55 - Math.sin(Math.max(0, t) * Math.PI) * 1.8 * k : y0 + h * 0.62 + Math.sin(Math.max(0, t) * Math.PI) * 0.8 * k;
      for (let j = 0; j < Math.max(1, 0.75 * k); j++) ex(X(u), y + j, lash);
    }
    return;
  }
  const top = eye === 'focus' ? 1.6 * k : eye === 'sad' ? 0.9 * k : 0;
  const cx = w / 2, cy = h / 2 + top / 2, rx = w / 2, ry = (h - top) / 2;
  const wide = eye === 'wide';
  for (let v = 0; v < h; v++)
    for (let u = 0; u < w; u++) {
      const nx = (u + 0.5 - cx) / rx, ny = (v + 0.5 - cy) / ry;
      if (nx * nx + ny * ny > 1 || v < top) continue;
      let c;
      if (wide) {
        // a small iris in the white of the eye
        const ix = (u + 0.5 - cx) / (rx * 0.62), iy = (v + 0.5 - cy * 1.04) / (ry * 0.66);
        c = ix * ix + iy * iy < 1 ? (iy < -0.3 ? E.o : iy < 0.2 ? E.s : E.b) : nx * nx + ny * ny > 0.8 ? [214, 214, 230] : W;
      } else {
        const t = (v - top) / (h - top);
        c = t < 0.2 ? E.o : t < 0.42 ? E.d : t < 0.62 ? E.s : t < 0.8 ? E.b : t < 0.92 ? E.l : E.h;
        if (nx * nx + ny * ny > 0.78) c = t < 0.6 ? E.o : E.d;
        const px = (u + 0.5 - cx) / (rx * 0.4), py = (v + 0.5 - cy * 0.9) / (ry * 0.46);
        if (px * px + py * py < 1) c = E.o;
      }
      ex(X(u), y0 + v, c);
    }
  // two highlights
  const hl = (u, v, r) => {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 0.5) ex(X(u + i), y0 + v + j, W);
  };
  hl(w * 0.3, h * 0.3 + top, Math.max(1, Math.round(0.8 * k)));
  hl(w * 0.66, h * 0.72, Math.max(0, Math.round(0.4 * k)));
  // lash: a thick arc along the top with a flick at the outer corner
  const th = Math.max(1, Math.round(0.85 * k));
  for (let u = -0.8 * k; u < w + 0.3 * k; u += 0.5) {
    const t = (u + 0.5) / w;
    const y = y0 + top - 0.3 * k + (1 - Math.sin(Math.max(0, Math.min(1, t)) * Math.PI)) * 0.9 * k;
    for (let j = 0; j < th; j++) ex(X(u), y + j, lash);
  }
  if (far !== true) for (let j = 0; j < th + 1; j++) ex(X(-0.9 * k - j * 0.5), y0 + top - 0.6 * k - j, lash);
  void M;
}

function mouthSmall(ex, mx, my, m, S, view) {
  const lip = [150, 60, 66];
  const dark = [104, 34, 50];
  if (m === 'smile') {
    ex(mx - 1, my, lip);
    ex(mx, my + 1, lip);
    ex(mx + 1, my, lip);
  } else if (m === 'flat') {
    ex(mx, my + 1, lip);
    ex(mx + 1, my + 1, lip);
  } else if (m === 'frown') {
    ex(mx - 1, my + 1, lip);
    ex(mx, my, lip);
    ex(mx + 1, my + 1, lip);
  } else if (m === 'o') {
    ex(mx, my, dark);
    ex(mx, my + 1, dark);
  } else if (m === 'open' || m === 'shout' || m === 'grin') {
    ex(mx, my, dark);
    ex(mx + 1, my, dark);
    ex(mx, my + 1, [220, 100, 110]);
    ex(mx + 1, my + 1, dark);
    if (m === 'shout') ex(mx, my + 2, dark), ex(mx + 1, my + 2, dark), ex(mx - 1, my + 1, dark);
    if (m === 'grin') ex(mx - 1, my, dark);
  } else if (m === 'grit') {
    ex(mx - 1, my, dark);
    ex(mx, my, [255, 255, 255]);
    ex(mx + 1, my, [255, 255, 255]);
    ex(mx + 2, my, dark);
    ex(mx, my + 1, dark);
    ex(mx + 1, my + 1, dark);
  }
  void S;
  void view;
}
function mouthBig(ex, mx, my, m, S, k) {
  const lip = [128, 46, 56];
  const dark = [96, 30, 46];
  const tongue = [226, 110, 120];
  const th = Math.max(1, Math.round(0.42 * k));
  if (m === 'smile' || m === 'flat' || m === 'frown') {
    const mw = m === 'flat' ? 1.2 * k : 1.8 * k;
    for (let u = -mw; u <= mw; u += 0.5) {
      const t = u / mw;
      const y = my + (m === 'smile' ? (1 - t * t) * 0.8 * k : m === 'frown' ? t * t * 0.9 * k + Math.sin(t * 6) * 0.15 * k : 0.3 * k);
      for (let j = 0; j < th; j++) ex(mx + u, y + j, lip);
    }
    return;
  }
  if (m === 'grin') {
    // a wide open smile: flat top, round bottom
    const rx = 2.6 * k, ry = 2 * k;
    for (let v = 0; v <= ry; v += 0.5)
      for (let u = -rx; u <= rx; u += 0.5) {
        if ((u * u) / (rx * rx) + (v * v) / (ry * ry) > 1) continue;
        ex(mx + u, my + v, v > ry * 0.45 ? tongue : dark);
      }
    return;
  }
  const rx = m === 'grit' ? 2.3 * k : m === 'o' ? 1 * k : 1.4 * k, ry = m === 'shout' ? 1.7 * k : m === 'o' ? 1.3 * k : 1 * k;
  for (let v = -ry; v <= ry; v += 0.5)
    for (let u = -rx; u <= rx; u += 0.5) {
      const e = (u * u) / (rx * rx) + (v * v) / (ry * ry);
      if (e > 1) continue;
      let c = e > 0.6 ? dark : v > ry * 0.2 ? tongue : dark;
      if (m === 'grit') c = e > 0.7 ? dark : Math.abs(v) < 0.25 * k ? dark : [255, 255, 255];
      ex(mx + u, my + ry + v, c);
    }
  void S;
}

// ---------------------------------------------------------------------------------------------------------------- hair helpers
/** A tapered, curved strand from root to tip (width w0 → w1) bending by `bend` (perpendicular offset of the middle). */
export function lock(L, root, tip, w0, w1, bend, R, steps = 8) {
  const [x0, y0] = root, [x1, y1] = tip;
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const P = (t) => [x0 + dx * t + nx * bend * 4 * t * (1 - t), y0 + dy * t + ny * bend * 4 * t * (1 - t)];
  for (let i = 0; i < steps; i++) {
    const a = P(i / steps), b = P((i + 1) / steps);
    L.capsule(a[0], a[1], b[0], b[1], (w0 + (w1 - w0) * (i / steps)) / 2, (w0 + (w1 - w0) * ((i + 1) / steps)) / 2, R);
  }
  // strand lines on wide locks (hair texture)
  if (w0 >= 6 && R.rim)
    for (const off of [-0.22, 0.2]) {
      for (let i = 2; i < steps * 4 - 3; i++) {
        const t = i / (steps * 4);
        const [x, y] = P(t);
        const w = (w0 + (w1 - w0) * t) * off;
        L.paint(x + nx * w, y + ny * w, ['s', R]);
      }
    }
}
/** A pointed lock: a filled triangle-ish shape from a wide root to a sharp tip (bangs, spikes). */
export function spike(L, a, b, tip, bend, R) {
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dx = tip[0] - mid[0], dy = tip[1] - mid[1], len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const pts = [];
  const N = 6;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    pts.push([a[0] + (tip[0] - a[0]) * t + nx * bend * Math.sin(t * Math.PI), a[1] + (tip[1] - a[1]) * t + ny * bend * Math.sin(t * Math.PI)]);
  }
  for (let i = N; i >= 0; i--) {
    const t = i / N;
    pts.push([b[0] + (tip[0] - b[0]) * t + nx * bend * Math.sin(t * Math.PI) * 0.6, b[1] + (tip[1] - b[1]) * t + ny * bend * Math.sin(t * Math.PI) * 0.6]);
  }
  L.poly(pts, R);
}
/** The anime "angel ring" shine on a hair cap: an arc of highlight broken into strands. */
export function shine(L, hc, k, R, view, o = {}) {
  const [hx, hy] = hc;
  const cx = hx + (o.dx ?? (view === 'side' ? -1.5 : 0)) * k, cy = hy + (o.dy ?? -3) * k;
  const rx = (o.rx ?? 9) * k, ry = (o.ry ?? 7.5) * k;
  const a0 = o.a0 ?? (view === 'side' ? 200 : 205), a1 = o.a1 ?? (view === 'side' ? 290 : 335);
  const gaps = o.gaps ?? [0.32, 0.6];
  for (let a = a0; a <= a1; a += 1.2 / k) {
    const t = (a - a0) / (a1 - a0);
    if (gaps.some((g) => Math.abs(t - g) < 0.05)) continue;
    const x = cx + Math.cos(a * D) * rx, y = cy + Math.sin(a * D) * ry;
    const th = Math.max(1, Math.round(k * (1 - Math.abs(t - 0.5)) * 1.4));
    for (let j = 0; j < th; j++) if (L.in(Math.floor(x), Math.floor(y + j))) L.paint(x, y + j, j === 0 ? ['h', R] : ['l', R]);
    if (L.in(Math.floor(x), Math.floor(y + th))) L.paint(x, y + th, ['l', R]);
  }
}

// ---------------------------------------------------------------------------------------------------------------- body helpers
export function limb(L, seg, r0, r1, R, R2 = R, split = 0.5) {
  const [s, e, h] = seg;
  L.capsule(s[0], s[1], e[0], e[1], r0, (r0 + r1) / 2, R);
  L.capsule(e[0], e[1], e[0] + (h[0] - e[0]) * 0.92, e[1] + (h[1] - e[1]) * 0.92, (r0 + r1) / 2, r1, split < 0.5 ? R2 : R2);
}
/** Boot at an ankle: side = pointing right, front / back = a rounded block. */
export function boot(L, ank, view, R, o = {}) {
  const [ax, ay] = ank;
  const h = o.h ?? 5.6;
  if (view === 'side') {
    const toe = o.toe ?? 6.2;
    L.poly([[ax - 2.8, ay - h + 1], [ax + 2.6, ay - h + 1], [ax + 2.8, ay], [ax + toe - 1, ay + 1.6], [ax + toe, ay + 3.4], [ax + toe - 0.4, ay + 5.6], [ax - 3.4, ay + 5.6], [ax - 3.4, ay + 1]], R);
    if (o.sole) L.rect(Math.round(ax - 3.4), Math.round(ay + 4.6), Math.round(toe + 3), 1, o.sole);
    if (o.cuff) L.rect(Math.round(ax - 3), Math.round(ay - h + 1), 6, 2, o.cuff);
  } else {
    L.poly([[ax - 3.2, ay - h + 1], [ax + 3.2, ay - h + 1], [ax + 3.6, ay + 3], [ax + 3.2, ay + 5.6], [ax - 3.2, ay + 5.6], [ax - 3.6, ay + 3]], R);
    if (o.sole) L.rect(Math.round(ax - 3.4), Math.round(ay + 4.6), 7, 1, o.sole);
    if (o.cuff) L.rect(Math.round(ax - 3.2), Math.round(ay - h + 1), 7, 2, o.cuff);
  }
}
/** The torso between the shoulder centre and the hips. */
export function torso(L, sk, R, o = {}) {
  const [sx, sy] = sk.sc, [hx, hy] = sk.hip;
  const w = o.w ?? 6.5, ww = o.waist ?? 5, hw = o.hips ?? 5.6;
  const f = sk.view === 'side' ? 1 : 0;
  L.poly(
    [
      [sx - w, sy - 1],
      [sx + w + f * 0.5, sy - 1],
      [sx + w + f * 1.2, sy + 3],
      [hx + ww + f * 0.6, hy - 3],
      [hx + hw, hy + 1.5],
      [hx - hw, hy + 1.5],
      [hx - ww, hy - 3],
      [sx - w - 0.2, sy + 3],
    ],
    R,
  );
}

/** Draws a whole figure for a design + pose. */
export function drawFigure(design, pose, scale = 1, size = CELL) {
  const sk = skeleton(pose);
  const F = scale === 1 ? new Figure(CELL, CELL) : new ScaledFigure(size, size, scale, 40 - size / (2 * scale), GROUND + 2 - size / scale);
  F.head = { s: 1, c: sk.head };
  design.draw(F, sk, pose);
  return F.render();
}

/** Portrait expressions: eyes, brows and mouth. */
export const EXPRESSIONS = {
  neutral: { eyes: 'open', brows: 'neutral', mouth: 'smile' },
  happy: { eyes: 'happy', brows: 'happy', mouth: 'grin' },
  angry: { eyes: 'focus', brows: 'angry', mouth: 'grit' },
  sad: { eyes: 'sad', brows: 'sad', mouth: 'frown' },
  surprised: { eyes: 'wide', brows: 'shock', mouth: 'o' },
};
/** A portrait: a 3/4 front bust (head + shoulders, turned towards the dialogue box on the right) drawn k times larger. */
export function drawPortrait(design, face, size = 96, k = 2.4) {
  const pose = { view: 'front', arms: { N: [0, 0.1], F: [0, 0.1], out: 0.4 }, legs: { N: [0, 0], F: [0, 0] }, face: { turn: 0.32, ...face }, sway: 0.2, flow: 0, portrait: true };
  const sk = skeleton(pose);
  const [hx, hy] = sk.head;
  const F = new ScaledFigure(size, size, k, hx - 48 / k, hy + 2 - 50 / k);
  F.head = { s: design.headScale ?? HEAD_SCALE, c: sk.head };
  design.draw(F, sk, pose);
  return F.render();
}
