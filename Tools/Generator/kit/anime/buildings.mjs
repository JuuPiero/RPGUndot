// Buildings of the anime-medieval set (The Frostbound Crown): chunky bevelled forms, steep coloured roofs, conical turret
// roofs, half-timbered upper storeys with flower boxes, a chapel with a spire and a rose window, a lighthouse, castle parts.
// Each model returns { slot: AGeo } — slots are material keys of AnimeProps.ts (roofRed, plaster, timber, glass...).
// Origin = centre of the footprint on the ground, the front (door) faces +Z. Foundations reach 1.2 m below 0 for slopes.
import { AGeo, IDENTITY, add, lerp3, mul, unit, yawFrame } from './geo.mjs';
import { rng } from '../toon/noise.mjs';

/** Collects parts by slot. */
export class Parts {
  constructor() {
    this.map = new Map();
  }
  get(slot) {
    let g = this.map.get(slot);
    if (!g) this.map.set(slot, (g = new AGeo()));
    return g;
  }
  out() {
    return Object.fromEntries([...this.map].filter(([, g]) => g.indices.length));
  }
}

/** Flared conical roof (a witch-hat bell) of radius R and height H at `c`; optional bent tip. */
export function cone(g, c, R, H, { sides = 14, flare = 0.14, bend = [0, 0], tipBall = null } = {}) {
  const prof = [];
  const N = 9;
  for (let j = 0; j <= N; j++) {
    const t = j / N;
    // bell: a little skirt that flares out, then a concave rise to the tip
    const r = R * (1 + flare * Math.pow(1 - t, 6)) * Math.pow(1 - t, 1.35);
    const b = t * t;
    prof.push([Math.max(r, 0), H * t, bend[0] * b, bend[1] * b]);
  }
  g.lathe(c, prof, { sides, capBottom: true, uvScale: 1 });
  return add(c, [bend[0], H, bend[1]]);
}

/** Gold finial: a ball and a spike. */
export function finial(g, top, s = 1) {
  g.ball(add(top, [0, 0.14 * s, 0]), 0.16 * s, 5, 8);
  g.lathe(add(top, [0, 0.26 * s, 0]), [[0.07 * s, 0], [0.04 * s, 0.35 * s], [0, 0.75 * s]], { sides: 6 });
}

/** A window on a wall: frame (trim), glass, muntins, open shutters, a flower box (optional). n = outward axis (+-x / +-z). */
export function window(P, c, n, { w = 0.9, h = 1.15, shutter = 'shutterBlue', flowers = false, arched = false, glass = 'glass' } = {}) {
  const side = n[0] !== 0 ? [0, 0, 1] : [1, 0, 0];
  const F = { x: side, y: [0, 1, 0], z: n };
  const at = (x, y, z) => add(c, add(add(mul(side, x), [0, y, 0]), mul(n, z)));
  const trim = P.get('trim');
  // frame: four bevelled bars
  trim.bevelBox(at(0, h / 2 + 0.06, 0.06), [w / 2 + 0.1, 0.07, 0.07], 0.025, F);
  trim.bevelBox(at(0, -h / 2 - 0.06, 0.08), [w / 2 + 0.16, 0.08, 0.1], 0.03, F);
  trim.bevelBox(at(-w / 2 - 0.04, 0, 0.06), [0.07, h / 2 + 0.1, 0.07], 0.025, F);
  trim.bevelBox(at(w / 2 + 0.04, 0, 0.06), [0.07, h / 2 + 0.1, 0.07], 0.025, F);
  trim.bevelBox(at(0, 0, 0.03), [0.03, h / 2, 0.03], 0.01, F);
  trim.bevelBox(at(0, h * 0.08, 0.03), [w / 2, 0.03, 0.03], 0.01, F);
  P.get(glass).bevelBox(at(0, 0, -0.02), [w / 2, h / 2, 0.02], 0, F);
  if (arched) {
    const a = P.get('trim');
    a.arch(at(0, h / 2 + 0.06, 0), w / 2, 0.13, -0.02, 0.12, 7, 0, F);
    const gl = P.get(glass);
    gl.arch(at(0, h / 2, 0), 0.001, w / 2, -0.04, -0.0, 7, 0, F);
  }
  if (shutter) {
    for (const s of [-1, 1]) {
      // shutters swung open, slightly angled away from the wall
      const hinge = at(s * (w / 2 + 0.12), 0, 0.1);
      const dir = unit(add(mul(side, s), mul(n, 0.35)));
      const ctr = add(hinge, mul(dir, w * 0.27));
      const Fs = { x: dir, y: [0, 1, 0], z: unit([dir[2] * -s, 0, dir[0] * s]) };
      P.get(shutter).bevelBox(ctr, [w * 0.27, h / 2 + 0.04, 0.035], 0.015, { x: Fs.x, y: Fs.y, z: n });
    }
  }
  if (flowers) {
    const box = at(0, -h / 2 - 0.28, 0.24);
    P.get('wood').bevelBox(box, [w / 2 + 0.12, 0.14, 0.16], 0.03, F);
    const R = rng(Math.round((c[0] * 13 + c[2] * 7 + c[1]) * 100) | 0);
    for (let k = 0; k < 7; k++) {
      const p = add(box, add(mul(side, (k / 6 - 0.5) * w), [0, 0.16 + R() * 0.06, (R() - 0.5) * 0.12]));
      P.get('leaf').ball(p, 0.13 + R() * 0.04, 4, 7);
      P.get(R() < 0.5 ? 'flowerRed' : R() < 0.5 ? 'flowerPink' : 'flowerYellow').ball(add(p, [(R() - 0.5) * 0.1, 0.1, 0.08]), 0.07, 3, 6);
    }
  }
}

/** Half-timbering over one wall rectangle: posts, a rail, braces. `n` = outward axis, wall plane at `c` (centre). */
function timbering(P, c, n, W, H, { studs = 1.25, braces = true, rail = true } = {}) {
  const side = n[0] !== 0 ? [0, 0, 1] : [1, 0, 0];
  const g = P.get('timber');
  const at = (x, y) => add(c, add(mul(side, x), [0, y, 0]));
  const out = mul(n, 0.05);
  const bw = 0.17;
  // sill and plate
  g.bar(add(at(-W / 2, -H / 2 + 0.08), out), add(at(W / 2, -H / 2 + 0.08), out), bw, 0.12, 0.03, n);
  g.bar(add(at(-W / 2, H / 2 - 0.08), out), add(at(W / 2, H / 2 - 0.08), out), bw, 0.12, 0.03, n);
  const k = Math.max(2, Math.round(W / studs));
  for (let i = 0; i <= k; i++) {
    const x = -W / 2 + 0.08 + ((W - 0.16) * i) / k;
    g.bar(add(at(x, -H / 2 + 0.1), out), add(at(x, H / 2 - 0.1), out), bw, 0.1, 0.03, n);
  }
  if (rail) g.bar(add(at(-W / 2, -H * 0.12), out), add(at(W / 2, -H * 0.12), out), bw * 0.8, 0.09, 0.025, n);
  if (braces)
    for (const s of [-1, 1]) {
      const x0 = s * (W / 2 - 0.1), x1 = s * (W / 2 - 0.1 - Math.min(1.3, W * 0.25));
      g.bar(add(at(x0, -H / 2 + 0.15), out), add(at(x1, H / 2 - 0.15), out), bw * 0.85, 0.09, 0.025, n);
    }
}

/** A door with an arched head, iron bands and a stone surround. */
function door(P, c, n, { w = 1.15, h = 2.1, color = 'wood' } = {}) {
  const side = n[0] !== 0 ? [0, 0, 1] : [1, 0, 0];
  const F = { x: side, y: [0, 1, 0], z: n };
  const at = (x, y, z) => add(c, add(add(mul(side, x), [0, y, 0]), mul(n, z)));
  P.get(color).bevelBox(at(0, h / 2 - w / 4, 0.0), [w / 2, h / 2 - w / 4, 0.06], 0.02, F);
  P.get(color).arch(at(0, h - w / 2, 0), 0.001, w / 2, -0.06, 0.06, 6, 0, F);
  P.get('iron').bevelBox(at(0, h * 0.25, 0.07), [w / 2 - 0.05, 0.035, 0.02], 0.01, F);
  P.get('iron').bevelBox(at(0, h * 0.6, 0.07), [w / 2 - 0.05, 0.035, 0.02], 0.01, F);
  P.get('gold').ball(at(w * 0.3, h * 0.45, 0.1), 0.05, 3, 6);
  P.get('stone').arch(at(0, h - w / 2, 0), w / 2, 0.16, -0.05, 0.12, 7, 0, F);
  for (const s of [-1, 1]) P.get('stone').bevelBox(at(s * (w / 2 + 0.08), (h - w / 2) / 2, 0.04), [0.09, (h - w / 2) / 2, 0.09], 0.03, F);
  // step
  P.get('stone').bevelBox(at(0, 0.06, 0.35), [w / 2 + 0.25, 0.12, 0.3], 0.04, F);
}

/** Corner turret: a round plaster tower on corbels with a flared conical roof. */
function turret(P, c, r, y0, h, roof, roofH) {
  P.get('stone').lathe(add(c, [0, y0 - 0.9, 0]), [[0.15, 0], [r * 0.6, 0.35], [r, 0.9]], { sides: 12, capBottom: true });
  P.get('plaster').lathe(add(c, [0, y0, 0]), [[r, 0], [r, h]], { sides: 12 });
  P.get('timber').lathe(add(c, [0, y0 + h - 0.1, 0]), [[r + 0.05, 0], [r + 0.05, 0.18]], { sides: 12 });
  const top = cone(P.get(roof), add(c, [0, y0 + h, 0]), r + 0.35, roofH, { sides: 12 });
  finial(P.get('gold'), top, 0.8);
  // two little windows
  for (const a of [0.6, 2.2]) {
    const n = [Math.cos(a), 0, Math.sin(a)];
    const wc = add(c, [n[0] * (r + 0.01), y0 + h * 0.5, n[2] * (r + 0.01)]);
    P.get('glass').bevelBox(wc, [0.22, 0.38, 0.22], 0.05, { x: unit([-n[2], 0, n[0]]), y: [0, 1, 0], z: n });
    P.get('trim').bevelBox(add(wc, [0, -0.42, 0]), [0.3, 0.05, 0.3], 0.02, { x: unit([-n[2], 0, n[0]]), y: [0, 1, 0], z: n });
  }
}

/**
 * A half-timbered townhouse: stone base, plaster ground floor, a jettied timbered upper floor (or two), a steep gable roof
 * (ridge along X), chimney, dormer, flower boxes; `turret` = a corner turret with a conical roof.
 */
export function townhouse({ W = 6, D = 5, floors = 2, roof = 'roofRed', shutter = 'shutterBlue', seed = 1, turretAt = 0, dormer = true, flowers = true, pitch = 54, chimney = true, doorX = 0 } = {}) {
  const P = new Parts();
  const R = rng(seed);
  const base = 0.55, H1 = 2.7, H2 = 2.45, J = 0.32;
  P.get('stone').block([-W / 2 - 0.12, -1.2, -D / 2 - 0.12], [W + 0.24, 1.2 + base, D + 0.24], 0.1);
  P.get('plaster').block([-W / 2, base, -D / 2], [W, H1, D], 0.05);
  let y = base + H1, w = W, d = D;
  // corner quoins on the ground floor
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 4; k++) P.get('stone').block([sx * W / 2 - 0.2 - (sx > 0 ? 0 : -0.0) - (k % 2) * 0.12 * sx, base + 0.1 + k * 0.62, sz * D / 2 - 0.2], [0.4, 0.5, 0.4], 0.06);
  // ground floor: door, windows
  door(P, [doorX, base, D / 2], [0, 0, 1]);
  for (const x of [-W / 2 + 1.1, W / 2 - 1.1]) if (Math.abs(x - doorX) > 1.4) window(P, [x, base + 1.45, D / 2], [0, 0, 1], { shutter, flowers: flowers && R() < 0.7 });
  window(P, [0, base + 1.45, -D / 2], [0, 0, -1], { shutter });
  for (const s of [-1, 1]) window(P, [s * W / 2, base + 1.45, 0], [s, 0, 0], { shutter, w: 0.8 });
  for (let f = 1; f < floors + 0; f++) {
    // jetty: the upper floor overhangs, joist ends show under it
    w += 2 * J;
    d += 2 * J;
    for (let k = 0; k <= Math.round(w / 0.7); k++) {
      const x = -w / 2 + 0.15 + ((w - 0.3) * k) / Math.round(w / 0.7);
      P.get('timber').block([x - 0.08, y - 0.18, d / 2 - J - 0.05], [0.16, 0.18, J + 0.05], 0.03);
      P.get('timber').block([x - 0.08, y - 0.18, -d / 2], [0.16, 0.18, J + 0.05], 0.03);
    }
    P.get('plaster').block([-w / 2, y, -d / 2], [w, H2, d], 0.05);
    timbering(P, [0, y + H2 / 2, d / 2], [0, 0, 1], w, H2);
    timbering(P, [0, y + H2 / 2, -d / 2], [0, 0, -1], w, H2);
    timbering(P, [w / 2, y + H2 / 2, 0], [1, 0, 0], d, H2, { braces: false });
    timbering(P, [-w / 2, y + H2 / 2, 0], [-1, 0, 0], d, H2, { braces: false });
    const nw = Math.max(1, Math.round((w - 1.4) / 2.2));
    for (let k = 0; k < nw; k++) {
      const x = nw === 1 ? 0 : -w / 2 + 1.3 + ((w - 2.6) * k) / (nw - 1);
      window(P, [x, y + H2 * 0.52, d / 2], [0, 0, 1], { shutter, flowers: flowers && R() < 0.8, h: 1.0 });
      window(P, [x, y + H2 * 0.52, -d / 2], [0, 0, -1], { shutter, h: 1.0 });
    }
    y += H2;
  }
  // gable ends: plaster triangles with a king post
  const rise = P.get(roof).gable([0, y, 0], w, d, pitch, 0.5, 0.24);
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    P.get('plaster').poly([[x, y, -d / 2], [x, y, d / 2], [x, y + rise, 0]], [s, 0, 0], (p) => [p[2], p[1]]);
    P.get('timber').bar([x + s * 0.05, y, 0], [x + s * 0.05, y + rise - 0.2, 0], 0.16, 0.1, 0.03, [s, 0, 0]);
    P.get('timber').bar([x + s * 0.05, y + 0.1, -d / 2 + 0.2], [x + s * 0.05, y + rise * 0.6, -d * 0.12], 0.14, 0.1, 0.03, [s, 0, 0]);
    P.get('timber').bar([x + s * 0.05, y + 0.1, d / 2 - 0.2], [x + s * 0.05, y + rise * 0.6, d * 0.12], 0.14, 0.1, 0.03, [s, 0, 0]);
    window(P, [x, y + rise * 0.35, 0], [s, 0, 0], { shutter: null, w: 0.55, h: 0.7 });
  }
  // ridge cap
  P.get('trim').bar([-w / 2 - 0.55, y + rise + 0.2, 0], [w / 2 + 0.55, y + rise + 0.2, 0], 0.22, 0.18, 0.05);
  if (chimney) {
    const cx = w / 2 - 1.1;
    P.get('stone').block([cx - 0.4, y + rise * 0.4, -d * 0.18 - 0.4], [0.8, rise * 0.75, 0.8], 0.06);
    P.get('darkstone').block([cx - 0.5, y + rise * 1.12, -d * 0.18 - 0.5], [1.0, 0.18, 1.0], 0.05);
  }
  if (dormer) {
    // a dormer on the front slope: a small plaster box with its own gable and a window
    const dz = d * 0.2, dy = y + rise * 0.48;
    P.get('plaster').block([-0.75, dy - 0.9, dz - 0.4], [1.5, 1.7, d / 2 - dz + 0.4], 0.04);
    const rr = P.get(roof).gable([0, dy + 0.8, d / 2 - (d / 2 - dz) / 2], 1.5, 1.6, 55, 0.18, 0.14, 90);
    void rr;
    window(P, [0, dy, d / 2 + 0.01 - 0.0], [0, 0, 1], { shutter: null, w: 0.6, h: 0.75 });
  }
  if (turretAt) {
    const tx = (turretAt * w) / 2, tz = d / 2;
    turret(P, [tx, 0, tz], 1.05, base + H1 + 0.2, y - base - H1 + rise * 0.45, roof, 3.6);
  }
  return P.out();
}

/** The inn: a wide three-floor townhouse with a balcony, a corner turret and a hanging sign. */
export function inn() {
  const P = townhouse({ W: 9, D: 6.5, floors: 3, roof: 'roofTeal', shutter: 'shutterRed', seed: 5, turretAt: 1, pitch: 50 });
  const Q = new Parts();
  for (const [k, g] of Object.entries(P)) Q.get(k).merge(g);
  // balcony on the second floor
  const y = 0.55 + 2.7 + 0.05, d = 6.5 + 0.64;
  Q.get('wood').block([-2.6, y - 0.12, d / 2], [5.2, 0.16, 0.95], 0.04);
  for (let k = 0; k <= 10; k++) Q.get('wood').block([-2.55 + k * 0.51, y, d / 2 + 0.8], [0.07, 0.85, 0.07], 0.02);
  Q.get('wood').block([-2.65, y + 0.82, d / 2 + 0.78], [5.3, 0.1, 0.14], 0.03);
  for (const s of [-1, 1]) Q.get('timber').bar([s * 2.4, y - 0.1, d / 2 + 0.85], [s * 2.4, y - 1.2, d / 2 - 0.05], 0.14, 0.12, 0.03);
  // hanging sign: an iron arm and a board with a gilded gull
  const sx = -3.6, sy = 3.0;
  Q.get('iron').bar([sx, sy, 6.5 / 2], [sx, sy, 6.5 / 2 + 1.3], 0.07, 0.07, 0.01);
  Q.get('iron').bar([sx, sy - 0.6, 6.5 / 2], [sx, sy, 6.5 / 2 + 0.9], 0.05, 0.05, 0.01);
  Q.get('wood').bevelBox([sx, sy - 0.55, 6.5 / 2 + 0.85], [0.06, 0.42, 0.42], 0.04);
  Q.get('gold').bevelBox([sx, sy - 0.55, 6.5 / 2 + 0.85], [0.08, 0.16, 0.26], 0.05);
  return Q.out();
}

/** The chapel of Saltmarsh: stone nave (ridge along Z), buttresses, lancet windows, a rose window, a bell tower with a spire. */
export function chapel() {
  const P = new Parts();
  const W = 6.4, L = 11, H = 5.2;
  P.get('stone').block([-W / 2 - 0.2, -1.2, -L / 2 - 0.2], [W + 0.4, 1.6, L + 0.4], 0.1);
  P.get('stone').block([-W / 2, 0.4, -L / 2], [W, H, L], 0.06);
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const z = -L / 2 + 1.4 + k * ((L - 2.8) / 3);
      P.get('stone').block([s * W / 2 - (s > 0 ? 0 : 0.6), 0.2, z - 0.3], [0.6, H * 0.8, 0.6], 0.08);
      P.get('stone').bar([s * (W / 2 + 0.3), H * 0.8 + 0.2, z], [s * (W / 2 - 0.1), H + 0.3, z], 0.55, 0.4, 0.06, [0, 0, 1]);
      if (k < 3) window(P, [s * W / 2, 2.8, z + (L - 2.8) / 6], [s, 0, 0], { shutter: null, w: 0.7, h: 2.0, arched: true, glass: 'stained' });
    }
  const rise = P.get('roofSlate').gable([0, H + 0.4, 0], L, W, 56, 0.45, 0.26, 90);
  for (const s of [-1, 1]) P.get('stone').poly([[-W / 2, H + 0.4, (s * L) / 2], [W / 2, H + 0.4, (s * L) / 2], [0, H + 0.4 + rise, (s * L) / 2]], [0, 0, s], (p) => [p[0], p[1]]);
  P.get('trim').bar([0, H + 0.6 + rise, -L / 2 - 0.5], [0, H + 0.6 + rise, L / 2 + 0.5], 0.2, 0.18, 0.05, [1, 0, 0]);
  // front: arched door, rose window
  const front = L / 2;
  P.get('stone').block([-1.4, 0.2, front - 0.1], [2.8, 3.6, 0.5], 0.08);
  door(P, [0, 0.4, front + 0.4], [0, 0, 1], { w: 1.5, h: 2.7 });
  const rc = [0, H + 0.4 + rise * 0.28, front + 0.06];
  // the rose disc faces +Z: built as a lathe in XY by rotating a ring of wedges
  const rose = P.get('stained');
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 1) / 16) * Math.PI * 2;
    rose.poly([rc, add(rc, [Math.cos(a0) * 0.95, Math.sin(a0) * 0.95, 0]), add(rc, [Math.cos(a1) * 0.95, Math.sin(a1) * 0.95, 0])], [0, 0, 1], (p) => [p[0], p[1]]);
  }
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 1) / 16) * Math.PI * 2;
    P.get('trim').bar(add(rc, [Math.cos(a0) * 1.04, Math.sin(a0) * 1.04, 0.04]), add(rc, [Math.cos(a1) * 1.04, Math.sin(a1) * 1.04, 0.04]), 0.16, 0.12, 0.03, [0, 0, 1]);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    P.get('trim').bar(add(rc, [Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0.05]), add(rc, [-Math.cos(a) * 0.98, -Math.sin(a) * 0.98, 0.05]), 0.06, 0.06, 0.015, [0, 0, 1]);
  }
  // bell tower at the back, a square spire
  const tz = -L / 2 - 1.2, TW = 3.2, TH = 11;
  P.get('stone').block([-TW / 2, -1.2, tz - TW / 2], [TW, TH + 1.2, TW], 0.08);
  P.get('stone').block([-TW / 2 - 0.15, TH - 0.2, tz - TW / 2 - 0.15], [TW + 0.3, 0.35, TW + 0.3], 0.06);
  for (const n of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]]) {
    const c = [n[0] * (TW / 2 + 0.01), TH - 2.2, tz + n[2] * (TW / 2 + 0.01)];
    window(P, c, n, { shutter: null, w: 0.9, h: 1.5, arched: true, glass: 'dark' });
  }
  const top = cone(P.get('roofSlate'), [0, TH + 0.15, tz], TW * 0.82, 7.5, { sides: 4, flare: 0.08 });
  finial(P.get('gold'), top, 1.2);
  return P.out();
}

/** The Saltmarsh lighthouse: a tapered white tower with red bands, a gallery, a glowing lantern room and a red cone roof. */
export function lighthouse() {
  const P = new Parts();
  const H = 15;
  P.get('stone').lathe([0, -1.2, 0], [[3.2, 0], [3.2, 1.8], [2.6, 1.9]], { sides: 16, capTop: true });
  const r = (y) => 2.3 - (y / H) * 0.8;
  const bands = [[0.6, 3], [3, 5.5], [5.5, 8], [8, 10.5], [10.5, H]];
  bands.forEach(([a, b], i) => P.get(i % 2 ? 'plasterRed' : 'plaster').lathe([0, 0, 0], [[r(a), a], [r(b), b]], { sides: 16 }));
  P.get('stone').lathe([0, H, 0], [[r(H), 0], [r(H) + 0.7, 0.35], [r(H) + 0.7, 0.55], [0.01, 0.56]], { sides: 16 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, rr = r(H) + 0.6;
    P.get('iron').bar([Math.cos(a) * rr, H + 0.55, Math.sin(a) * rr], [Math.cos(a) * rr, H + 1.45, Math.sin(a) * rr], 0.05, 0.05, 0.01);
  }
  P.get('iron').lathe([0, H + 1.4, 0], [[r(H) + 0.62, 0], [r(H) + 0.62, 0.08]], { sides: 16 });
  P.get('beacon').lathe([0, H + 0.55, 0], [[1.05, 0], [1.05, 1.7]], { sides: 8, flat: true });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    P.get('iron').bar([Math.cos(a) * 1.07, H + 0.55, Math.sin(a) * 1.07], [Math.cos(a) * 1.07, H + 2.25, Math.sin(a) * 1.07], 0.07, 0.07, 0.01);
  }
  const top = cone(P.get('roofRed'), [0, H + 2.25, 0], 1.5, 2.6, { sides: 12 });
  finial(P.get('gold'), top, 0.9);
  door(P, [0, 0.6, r(0.6) - 0.05], [0, 0, 1], { w: 1.0, h: 2.0 });
  for (const y of [5, 9, 12.5]) window(P, [0, y, r(y) + 0.02], [0, 0, 1], { shutter: null, w: 0.5, h: 0.8, arched: true });
  return P.out();
}

/** The fountain of the town square: a round basin, a pillar with a bowl, a floating crystal (separate mesh). */
export function fountain() {
  const P = new Parts();
  P.get('stone').lathe([0, -0.6, 0], [[0.01, 0], [3.6, 0], [3.6, 1.15], [3.85, 1.2], [3.85, 1.42], [3.25, 1.42], [3.25, 1.1]], { sides: 24 });
  P.get('pool').lathe([0, 0.92, 0], [[3.26, 0], [0.01, 0]], { sides: 24 });
  P.get('stone').lathe([0, 0.8, 0], [[0.55, 0], [0.42, 0.4], [0.42, 1.6], [0.7, 1.9], [1.5, 2.2], [1.6, 2.45], [1.3, 2.45], [0.6, 2.25]], { sides: 18 });
  P.get('pool').lathe([0, 3.15, 0], [[1.31, 0], [0.01, 0]], { sides: 18 });
  return P.out();
}

/** A crystal cluster: faceted prisms leaning out (`count`, size `s`). */
export function crystals(seed = 3, count = 5, s = 1) {
  const P = new Parts();
  const R = rng(seed);
  for (let k = 0; k < count; k++) {
    const h = (k === 0 ? 1.6 : 0.6 + R() * 0.8) * s, r = h * (0.16 + R() * 0.05);
    const g = new AGeo().lathe([0, 0, 0], [[r * 0.7, -0.2], [r, h * 0.12], [r * 0.95, h * 0.72], [0, h]], { sides: 6, flat: true, capBottom: true, phase: R() });
    const a = R() * Math.PI * 2, tilt = k === 0 ? 0.05 : 0.35 + R() * 0.35;
    const ax = [Math.cos(a), 0, Math.sin(a)];
    const up = unit([ax[0] * Math.sin(tilt), Math.cos(tilt), ax[2] * Math.sin(tilt)]);
    const side = unit([-ax[2], 0, ax[0]]);
    // side × up: a right-handed frame (a mirrored one would turn the faces inside out)
    const fwd = unit([side[1] * up[2] - side[2] * up[1], side[2] * up[0] - side[0] * up[2], side[0] * up[1] - side[1] * up[0]]);
    const at = k === 0 ? [0, 0, 0] : [ax[0] * r * 1.4, 0, ax[2] * r * 1.4];
    const T = (p) => add(at, add(add(mul(side, p[0]), mul(up, p[1])), mul(fwd, p[2])));
    P.get('crystal').merge(g, T, (n) => add(add(mul(side, n[0]), mul(up, n[1])), mul(fwd, n[2])));
  }
  P.get('stone').lathe([0, -0.3, 0], [[0.9 * s, 0], [0.7 * s, 0.35], [0.01, 0.42]], { sides: 7, flat: true });
  return P.out();
}

/** A single floating crystal (save points, the fountain): a double pyramid. */
export function floatingCrystal(s = 1) {
  const P = new Parts();
  P.get('crystal').lathe([0, 0, 0], [[0, -0.55 * s], [0.32 * s, 0], [0.26 * s, 0.25 * s], [0, 0.95 * s]], { sides: 6, flat: true });
  return P.out();
}

/** A wayside shrine (save point): stone steps, four pillars, a blue cone roof; the crystal floats inside (separate actor). */
export function shrine() {
  const P = new Parts();
  P.get('stone').lathe([0, -1, 0], [[2.2, 0], [2.2, 1.2], [1.8, 1.2], [1.8, 1.45], [0.01, 1.45]], { sides: 8, flat: true, phase: 0.5 });
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI * 2;
    const c = [Math.cos(a) * 1.35, 0.45, Math.sin(a) * 1.35];
    P.get('stoneLight').lathe(c, [[0.24, 0], [0.18, 0.2], [0.16, 2.6], [0.26, 2.8], [0.26, 2.95]], { sides: 8 });
  }
  P.get('stoneLight').lathe([0, 3.35, 0], [[1.95, 0], [1.95, 0.25], [1.7, 0.3]], { sides: 8, flat: true, phase: 0.5, capBottom: true });
  const top = cone(P.get('roofBlue'), [0, 3.6, 0], 2.15, 2.6, { sides: 8 });
  finial(P.get('gold'), top, 0.8);
  return P.out();
}

/** An arched stone bridge across X (span `L`, deck width `w`): voussoir arch, spandrel walls, parapets, a gentle hump. */
export function bridge(L = 14, w = 3.6) {
  const P = new Parts();
  const r = L * 0.36, rise = 1.0;
  const hump = (x) => 2.6 + rise * Math.cos((x / (L / 2 + 2)) * Math.PI * 0.5);
  const F = IDENTITY;
  P.get('stone').arch([0, -0.4, 0], r, 0.75, -w / 2, w / 2, 11, -0.35, F);
  const N = 14;
  for (let i = 0; i < N; i++) {
    const x0 = -L / 2 - 2 + ((L + 4) * i) / N, x1 = -L / 2 - 2 + ((L + 4) * (i + 1)) / N, xm = (x0 + x1) / 2;
    const archY = Math.abs(xm) < r + 0.7 ? -0.4 + Math.sqrt(Math.max(0, (r + 0.7) ** 2 - xm * xm)) * 0.65 : -1.5;
    const top = hump(xm);
    P.get('stoneLight').block([x0, archY, -w / 2], [x1 - x0 + 0.01, top - archY, w], 0.03);
    // parapets
    for (const s of [-1, 1]) {
      P.get('stone').block([x0, top, s > 0 ? w / 2 - 0.35 : -w / 2], [x1 - x0 + 0.01, 0.75, 0.35], 0.05);
      P.get('stoneLight').block([x0 - 0.02, top + 0.75, s > 0 ? w / 2 - 0.4 : -w / 2 - 0.05], [x1 - x0 + 0.05, 0.14, 0.45], 0.04);
    }
    P.get('cobble').block([x0, top - 0.05, -w / 2 + 0.35], [x1 - x0 + 0.01, 0.1, w - 0.7], 0.0);
  }
  for (const s of [-1, 1]) for (const z of [-1, 1]) P.get('stone').block([s * (L / 2 + 2) - 0.45, -0.5, z * (w / 2) - 0.45], [0.9, hump(s * (L / 2 + 2)) + 1.6, 0.9], 0.08);
  return P.out();
}

// ---- castle ------------------------------------------------------------------------------------------------------------------

function merlons(g, x0, x1, y, z, depth, step = 1.1) {
  const n = Math.max(1, Math.round((x1 - x0) / step));
  for (let i = 0; i < n; i++) if (i % 2 === 0) g.block([x0 + ((x1 - x0) * i) / n, y, z], [(x1 - x0) / n, 0.9, depth], 0.06);
}

/** A curtain wall section along X (length L): battered base, walkway, crenellations on both sides. */
export function curtainWall(L = 12, H = 7.5, T = 2.6) {
  const P = new Parts();
  P.get('darkstone').block([-L / 2, -2, -T / 2 - 0.4], [L, 3, T + 0.8], 0.15);
  P.get('stone').block([-L / 2, 0.8, -T / 2], [L, H - 0.8, T], 0.08);
  P.get('stoneLight').block([-L / 2, H - 0.3, -T / 2 - 0.2], [L, 0.35, T + 0.4], 0.06);
  merlons(P.get('stone'), -L / 2, L / 2, H + 0.05, T / 2 - 0.25, 0.45);
  merlons(P.get('stone'), -L / 2, L / 2, H + 0.05, -T / 2 - 0.2, 0.45);
  for (let k = 0; k < 3; k++) P.get('dark').block([-L / 2 + L * (0.2 + k * 0.3) - 0.12, H * 0.55, T / 2 - 0.02], [0.24, 1.1, 0.05], 0.02);
  return P.out();
}

/** A round castle tower with corbels and a tall conical roof (`roof` slot). */
export function castleTower(H = 12, r = 3.2, roof = 'roofDark', banner = true) {
  const P = new Parts();
  P.get('darkstone').lathe([0, -2, 0], [[r + 0.8, 0], [r + 0.5, 2.4], [r, 2.8]], { sides: 14 });
  P.get('stone').lathe([0, 0.8, 0], [[r, 0], [r, H - 0.8]], { sides: 14, uvScale: 1 });
  P.get('stoneLight').lathe([0, H - 0.2, 0], [[r, 0], [r + 0.55, 0.6], [r + 0.55, 1.0], [r * 0.5, 1.02]], { sides: 14 });
  const top = cone(P.get(roof), [0, H + 0.95, 0], r + 0.75, r * 2.6, { sides: 14 });
  finial(P.get('gold'), top, 1.1);
  for (const [a, y] of [[0.4, H * 0.35], [2.6, H * 0.55], [4.4, H * 0.7], [1.6, H * 0.8]]) {
    const n = [Math.cos(a), 0, Math.sin(a)];
    P.get('glass').bevelBox([n[0] * (r + 0.02), y, n[2] * (r + 0.02)], [0.18, 0.55, 0.18], 0.04, { x: unit([-n[2], 0, n[0]]), y: [0, 1, 0], z: n });
  }
  if (banner) P.get('iron').bar([0, top[1] + 0.9, 0], [0, top[1] + 3.2, 0], 0.07, 0.07, 0.01);
  return P.out();
}

/** The gatehouse: two square towers with cone roofs, a pointed gate arch with a portcullis, a walkway between. Gate along Z. */
export function gatehouse(roof = 'roofDark') {
  const P = new Parts();
  const W = 12, T = 6, H = 9;
  for (const s of [-1, 1]) {
    const cx = s * 3.9;
    P.get('darkstone').block([cx - 2.3, -2, -T / 2 - 0.3], [4.6, 3, T + 0.6], 0.12);
    P.get('stone').block([cx - 2.1, 0.8, -T / 2], [4.2, H + 2.5, T], 0.08);
    P.get('stoneLight').block([cx - 2.35, H + 3.1, -T / 2 - 0.25], [4.7, 0.4, T + 0.5], 0.06);
    const top = cone(P.get(roof), [cx, H + 3.5, 0], 3.3, 6.5, { sides: 4, flare: 0.1 });
    finial(P.get('gold'), top, 1.1);
    for (const z of [-1, 1]) window(P, [cx, H * 0.75, z * (T / 2 + 0.01)], [0, 0, z], { shutter: null, w: 0.5, h: 1.2, arched: true });
  }
  P.get('stone').block([-1.8, 5.2, -T / 2], [3.6, H - 5.2 + 1.2, T], 0.06);
  merlons(P.get('stone'), -1.8, 1.8, H + 1.2, T / 2 - 0.4, 0.4, 0.9);
  merlons(P.get('stone'), -1.8, 1.8, H + 1.2, -T / 2, 0.4, 0.9);
  for (const z of [-1, 1]) P.get('stoneLight').arch([0, 3.4, 0], 1.85, 0.5, z > 0 ? T / 2 - 0.4 : -T / 2, z > 0 ? T / 2 + 0.05 : -T / 2 + 0.4, 9, 0.15);
  P.get('stone').arch([0, 3.4, 0], 1.85, 0.05, -T / 2 + 0.4, T / 2 - 0.4, 9, 0.15);
  for (let k = -3; k <= 3; k++) P.get('iron').block([k * 0.5 - 0.05, 3.0, T / 2 - 0.9], [0.1, 2.4, 0.1], 0.02);
  for (let k = 0; k < 3; k++) P.get('iron').block([-1.8, 3.4 + k * 0.7, T / 2 - 0.92], [3.6, 0.09, 0.14], 0.02);
  return P.out();
}

/** The donjon of Ravenhold: a tall square keep, four corbelled corner turrets, a steep hip roof, a high spire tower. */
export function donjon() {
  const P = new Parts();
  const W = 14, H = 19;
  P.get('darkstone').block([-W / 2 - 0.8, -2, -W / 2 - 0.8], [W + 1.6, 3.4, W + 1.6], 0.2);
  P.get('stone').block([-W / 2, 1, -W / 2], [W, H - 1, W], 0.1);
  P.get('stoneLight').block([-W / 2 - 0.4, H - 0.2, -W / 2 - 0.4], [W + 0.8, 0.5, W + 0.8], 0.08);
  for (const z of [-1, 1]) for (const x of [-3.5, 0, 3.5]) for (const y of [7, 12.5]) window(P, [x, y, z * (W / 2 + 0.01)], [0, 0, z], { shutter: null, w: 0.8, h: 1.8, arched: true });
  door(P, [0, 1, W / 2 + 0.05], [0, 0, 1], { w: 2.2, h: 3.6, color: 'woodDark' });
  P.get('roofDark').gable([0, H + 0.3, 0], W - 3, W - 2, 52, 0.4, 0.3);
  for (const s of [-1, 1]) P.get('stone').poly([[s * (W - 3) / 2, H + 0.3, -(W - 2) / 2], [s * (W - 3) / 2, H + 0.3, (W - 2) / 2], [s * (W - 3) / 2, H + 0.3 + ((W - 2) / 2) * Math.tan((52 * Math.PI) / 180), 0]], [s, 0, 0], (p) => [p[2], p[1]]);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const c = [sx * (W / 2 - 0.2), 0, sz * (W / 2 - 0.2)];
      P.get('stone').lathe(add(c, [0, H - 3.2, 0]), [[0.3, 0], [1.4, 1.2], [1.8, 2.2]], { sides: 12, capBottom: true });
      P.get('stone').lathe(add(c, [0, H - 1.0, 0]), [[1.8, 0], [1.8, 4.2]], { sides: 12 });
      const top = cone(P.get('roofDark'), add(c, [0, H + 3.2, 0]), 2.3, 5.6, { sides: 12 });
      finial(P.get('gold'), top, 1);
    }
  // the high spire tower at the back
  const c = [3, 0, -W / 2 - 1.5];
  P.get('stone').lathe(c, [[3, -2], [2.7, 30]], { sides: 14 });
  P.get('stoneLight').lathe(add(c, [0, 29.8, 0]), [[2.7, 0], [3.3, 0.7], [3.3, 1.1], [0.01, 1.12]], { sides: 14 });
  const top = cone(P.get('roofDark'), add(c, [0, 30.9, 0]), 3.5, 11, { sides: 14 });
  finial(P.get('gold'), top, 1.6);
  window(P, add(c, [0, 26, 2.75]), [0, 0, 1], { shutter: null, w: 0.8, h: 1.6, arched: true, glass: 'stained' });
  return P.out();
}

// ---- countryside ----------------------------------------------------------------------------------------------------------

/** The windmill: a tapered stone tower, a red cone cap (the sails are a separate mesh at [0, 9.2, 2.3]). */
export function windmill() {
  const P = new Parts();
  P.get('stone').lathe([0, -1.2, 0], [[3.4, 0], [3.2, 1.4], [2.4, 9.0]], { sides: 12 });
  P.get('plaster').lathe([0, 1.6, 0], [[3.02, 0], [2.95, 0.4]], { sides: 12 });
  const top = cone(P.get('roofRed'), [0, 7.8, 0], 2.95, 3.4, { sides: 12, flare: 0.18 });
  finial(P.get('gold'), top, 0.8);
  P.get('timber').bar([0, 9.2, 0.5], [0, 9.2, 2.4], 0.32, 0.32, 0.05, [0, 1, 0]);
  door(P, [0, 0.2, 3.1], [0, 0, 1], { w: 1.1, h: 2.0 });
  for (const y of [3.6, 5.8]) window(P, [0, y, 3.24 - (y - 1.4) * 0.105], [0, 0, 1], { shutter: 'shutterRed', w: 0.6, h: 0.8 });
  return P.out();
}

/** Windmill sails around the local Z axis (hub at the origin). */
export function windmillSails() {
  const P = new Parts();
  P.get('timber').ball([0, 0, 0.1], 0.45, 4, 8);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.3;
    const d = [Math.cos(a), Math.sin(a), 0], s = [-Math.sin(a), Math.cos(a), 0];
    P.get('timber').bar([0, 0, 0.15], mul(d, 6.6), 0.22, 0.16, 0.03, [0, 0, 1]);
    for (let j = 0; j <= 6; j++) P.get('timber').bar(add(mul(d, 1.1 + j * 0.88), mul(s, 0.05)), add(add(mul(d, 1.1 + j * 0.88), mul(s, 1.35)), [0, 0, 0.0]), 0.06, 0.06, 0.01, [0, 0, 1]);
    const q = [add(mul(d, 1.1), mul(s, 0.1)), add(mul(d, 6.4), mul(s, 0.1)), add(add(mul(d, 6.4), mul(s, 1.3)), [0, 0, -0.02]), add(add(mul(d, 1.1), mul(s, 1.3)), [0, 0, -0.02])];
    P.get('sailcloth').card(q[0], q[1], q[2], q[3], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], true);
  }
  return P.out();
}

/** A red barn: wooden walls, a gable roof, a hay loft door. */
export function barn() {
  const P = new Parts();
  const W = 9, D = 6.5, H = 4;
  P.get('stone').block([-W / 2 - 0.1, -1.2, -D / 2 - 0.1], [W + 0.2, 1.5, D + 0.2], 0.08);
  P.get('woodRed').block([-W / 2, 0.3, -D / 2], [W, H, D], 0.05, 0.6);
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) P.get('trimWhite').block([x - 0.1, 0.3, D / 2 - 0.05], [0.2, H, 0.15], 0.03);
  const rise = P.get('roofThatch').gable([0, H + 0.3, 0], W, D, 50, 0.55, 0.32);
  for (const s of [-1, 1]) P.get('woodRed').poly([[s * W / 2, H + 0.3, -D / 2], [s * W / 2, H + 0.3, D / 2], [s * W / 2, H + 0.3 + rise, 0]], [s, 0, 0], (p) => [p[2], p[1]]);
  P.get('woodDark').block([-1.5, 0.3, D / 2], [3, 2.8, 0.12], 0.04);
  P.get('trimWhite').bar([-1.4, 0.45, D / 2 + 0.12], [1.4, 2.95, D / 2 + 0.12], 0.14, 0.06, 0.02, [0, 0, 1]);
  P.get('trimWhite').bar([1.4, 0.45, D / 2 + 0.12], [-1.4, 2.95, D / 2 + 0.12], 0.14, 0.06, 0.02, [0, 0, 1]);
  return P.out();
}

/** The witch's hut in Ravenwood: a bulging round hut, a crooked purple hat roof, a round door, a glowing round window. */
export function witchHut() {
  const P = new Parts();
  P.get('stone').lathe([0, -1, 0], [[3.1, 0], [3.0, 1.3]], { sides: 12, flat: true, capTop: true });
  P.get('woodDark').lathe([0, 0.3, 0], [[2.6, 0], [2.85, 1.2], [2.7, 2.6], [2.5, 3.0]], { sides: 12 });
  const top = cone(P.get('roofPurple'), [0, 3.0, 0], 3.3, 6.5, { sides: 12, flare: 0.25, bend: [1.6, -0.8] });
  P.get('gold').ball(add(top, [0, 0.05, 0]), 0.22, 4, 8);
  door(P, [0, 0.3, 2.75], [0, 0, 1], { w: 1.2, h: 2.0, color: 'woodPurple' });
  const wc = [1.9, 2.0, 1.95];
  P.get('witchglass').ball(wc, 0.38, 4, 10, 1);
  P.get('trim').lathe(add(wc, [0, -0.45, 0]), [[0.45, 0], [0.45, 0.08]], { sides: 10 });
  // a chimney pipe and a cauldron outside
  P.get('iron').lathe([-1.7, 3.0, -1.2], [[0.25, 0], [0.25, 3.2], [0.4, 3.4], [0.4, 3.6]], { sides: 8 });
  P.get('iron').lathe([2.6, 0.1, 3.2], [[0.3, 0], [0.75, 0.35], [0.8, 0.8], [0.7, 0.9]], { sides: 12, capBottom: true });
  P.get('witchglass').lathe([2.6, 0.85, 3.2], [[0.7, 0], [0.01, 0]], { sides: 12 });
  return P.out();
}

/** The Frostspine lodge: walls of stacked logs, a steep roof with a snow cap, a stone chimney, glowing windows. */
export function lodge() {
  const P = new Parts();
  const W = 9, D = 7, H = 3.2;
  P.get('stone').block([-W / 2 - 0.2, -1.2, -D / 2 - 0.2], [W + 0.4, 1.6, D + 0.4], 0.1);
  for (let k = 0; k < 9; k++) {
    const y = 0.55 + k * 0.36, o = k % 2 ? 0.25 : 0;
    for (const s of [-1, 1]) {
      P.get('logs').cylinder([-W / 2 - 0.35 - o, y, (s * D) / 2], [W / 2 + 0.35 + o, y, (s * D) / 2], 0.2, 0.2, 8, 1, 1, 1);
      P.get('logs').cylinder([(s * W) / 2, y + 0.18, -D / 2 - 0.35 + o], [(s * W) / 2, y + 0.18, D / 2 + 0.35 - o], 0.2, 0.2, 8, 1, 1, 1);
    }
  }
  P.get('woodDark').block([-W / 2 + 0.1, 0.4, -D / 2 + 0.1], [W - 0.2, H + 0.2, D - 0.2], 0.02);
  const rise = P.get('roofSlate').gable([0, H + 0.7, 0], W, D, 50, 0.7, 0.3);
  P.get('snow').gable([0, H + 0.98, 0], W + 0.3, D - 0.1, 50, 0.6, 0.2);
  for (const s of [-1, 1]) P.get('woodDark').poly([[s * W / 2, H + 0.7, -D / 2], [s * W / 2, H + 0.7, D / 2], [s * W / 2, H + 0.7 + rise, 0]], [s, 0, 0], (p) => [p[2], p[1]]);
  P.get('stone').block([W / 2 - 1.6, 0, -D / 2 - 0.6], [1.3, H + rise + 1.4, 1.3], 0.08);
  P.get('snow').block([W / 2 - 1.7, H + rise + 1.35, -D / 2 - 0.7], [1.5, 0.2, 1.5], 0.08);
  door(P, [0, 0.4, D / 2 + 0.22], [0, 0, 1], { w: 1.3, h: 2.2 });
  for (const x of [-2.6, 2.6]) window(P, [x, 1.9, D / 2 + 0.22], [0, 0, 1], { shutter: 'shutterRed', w: 1.0, h: 1.0 });
  return P.out();
}

/** A broken arch of a ruined chapel (Ravenwood): two pillars, a cracked pointed arch, moss. */
export function ruinArch(seed = 1) {
  const P = new Parts();
  const R = rng(seed);
  for (const s of [-1, 1]) {
    const h = s < 0 ? 5.5 : 3 + R() * 1.5;
    P.get('stoneLight').lathe([s * 2.4, -0.6, 0], [[0.75, 0], [0.6, 0.6], [0.55, h]], { sides: 8, flat: true, capTop: true });
    P.get('moss').ball([s * 2.4, h - 0.5, 0], 0.62, 3, 8, 0.6);
  }
  const g = new AGeo().arch([0, 5.4, 0], 1.85, 0.6, -0.5, 0.5, 9, 0.35);
  // keep only the left half of the arch (the right one fell)
  const keep = new AGeo();
  for (let i = 0; i < g.indices.length; i += 3) {
    const v = g.indices.slice(i, i + 3);
    if (v.every((k) => g.positions[k * 3] < 0.6)) {
      const base = keep.positions.length / 3;
      for (const k of v) keep.vert([g.positions[k * 3], g.positions[k * 3 + 1], g.positions[k * 3 + 2]], [g.normals[k * 3], g.normals[k * 3 + 1], g.normals[k * 3 + 2]], [g.uvs[k * 2], g.uvs[k * 2 + 1]]);
      keep.indices.push(base, base + 1, base + 2);
    }
  }
  P.get('stoneLight').merge(keep);
  for (let k = 0; k < 4; k++) P.get('stoneLight').bevelBox([1.5 + R() * 2.5, 0.2, (R() - 0.5) * 3], [0.45, 0.3, 0.3], 0.08, yawFrame(R() * 90));
  return P.out();
}

/** A standing stone with glowing runes on its face (Brackenmoor). */
export function monolith(seed = 1, H = 4.2) {
  const P = new Parts();
  const R = rng(seed);
  const g = P.get('stoneLight');
  g.bevelBox([0, H / 2 - 0.8, 0], [0.7 + R() * 0.2, H / 2 + 0.8, 0.45], 0.18);
  g.bevelBox([0.08, H + 0.1, 0], [0.55, 0.25, 0.38], 0.15);
  for (let k = 0; k < 5; k++) P.get('rune').bevelBox([(R() - 0.5) * 0.5, 0.6 + k * 0.62, 0.47], [0.1 + R() * 0.12, 0.06, 0.04], 0.01);
  return P.out();
}
