// Models of the realistic nature samples: conifers, broadleaf trees and birches (a light core for the distance + leaf cards
// for the near view), palms, saguaros, shrubs, boulders, a rock arch, adobe houses, a log cabin, a rowing boat, the far
// terrain around a landscape. Geometry only, glTF space (metres, Y up). CC0.
import { Geo, cross, norm } from '../toon/glb.mjs';
import { TGeo } from '../toon/models.mjs';
import { clamp, fbm, mix, rng } from '../toon/noise.mjs';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Spruce: rings of drooping needle cards. `cards` scales their number (the far version has few, wide ones). */
export function conifer({ seed = 1, height = 16, radius = 3, tiers = 22, trunk = 0.28, cards = 1 } = {}) {
  const R = rng(seed), bark = new Geo(), leaves = new Geo();
  bark.cylinder([0, -0.5, 0], [0, height, 0], trunk, 0.03, 7, 4, 2, 3);
  const y0 = height * 0.1;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = y0 + (height - 0.5 - y0) * t;
    const rad = radius * Math.pow(1 - t, 1.05) * (0.82 + R() * 0.34) + 0.35, K = Math.max(3, Math.round((4 + 3 * (1 - t)) * cards));
    for (let k = 0; k < K; k++) {
      const a = (k / K) * Math.PI * 2 + i * 0.9 + (R() - 0.5) * 0.5, out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)];
      const p0 = [0, y, 0], p1 = add(add(p0, mul(out, rad)), [0, -rad * (0.25 + R() * 0.22), 0]);
      const w0 = 0.2, w1 = (0.42 + rad * 0.32) / Math.sqrt(cards);
      const n = norm(add(mul(out, 0.78), [0, 0.62, 0])), n0 = norm(add(mul(out, 0.3), [0, 1, 0]));
      leaves.card(sub(p0, mul(side, w0)), sub(p1, mul(side, w1)), add(p1, mul(side, w1)), add(p0, mul(side, w0)), n0, n, n, n0);
      if (k % 2 && cards < 1) continue;
      const tilt = norm(add(mul(side, 0.5), [0, 0.86, 0]));
      leaves.card(sub(p0, mul(tilt, w0)), sub(p1, mul(tilt, w1 * 0.8)), add(p1, mul(tilt, w1 * 0.8)), add(p0, mul(tilt, w0)), n0, n, n, n0);
    }
  }
  for (let k = 0; k < 2; k++) {
    const a = (k * Math.PI) / 2, s = [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], n = [Math.sin(a), 0.6, -Math.cos(a)], b = [0, height - 1.5, 0], t = [0, height + 0.3, 0];
    leaves.card(sub(b, s), add(b, s), add(t, mul(s, 0.2)), sub(t, mul(s, 0.2)), n, n, n, n, [[0, 0], [0, 1], [1, 1], [1, 0]]);
  }
  return { bark, leaves };
}

/**
 * Broadleaf tree → { bark, core, fringe }: trunk + limbs, `core` = few large leaf cards (always drawn: the whole tree from far
 * away), `fringe` = many small ones (near view). Crown normals point outwards from an ellipsoid.
 */
export function broadleaf({ seed = 2, trunkHeight = 5, crown = [4.4, 4, 4.4], crownY = 8.6, trunk = 0.34, clumps = 15, coreCards = 4, cards = 11, clumpRadius = 1.9, size = 1, limbs = 5 } = {}) {
  const R = rng(seed), bark = new Geo(), core = new Geo(), fringe = new Geo(), centre = [0, crownY, 0], ends = [];
  const bend = [(R() - 0.5) * 0.7, 0, (R() - 0.5) * 0.7];
  bark.cylinder([0, -0.5, 0], [0, 0.5, 0], trunk * 1.45, trunk, 9, 1, 2, 3);
  bark.cylinder([0, 0.5, 0], add(bend, [0, trunkHeight, 0]), trunk, trunk * 0.62, 9, 3, 2, 3);
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + R() * 0.6, start = add(mul(bend, 0.9), [0, trunkHeight * (0.72 + R() * 0.25), 0]), tilt = 0.5 + R() * 0.4, len = crown[0] * (0.6 + R() * 0.4);
    const end = add(start, [Math.cos(a) * Math.sin(tilt) * len, Math.cos(tilt) * len, Math.sin(a) * Math.sin(tilt) * len]);
    bark.cylinder(start, end, trunk * 0.46, trunk * 0.12, 5, 2, 1, 3);
    ends.push(end);
  }
  bark.cylinder(add(bend, [0, trunkHeight * 0.97, 0]), [0, crownY + crown[1] * 0.45, 0], trunk * 0.55, 0.05, 6, 2, 1, 3);
  const centres = [...ends, [0, crownY + crown[1] * 0.5, 0]];
  while (centres.length < clumps) {
    const a = R() * Math.PI * 2, u = R() * 2 - 1, rr = Math.cbrt(R()) * 0.86, s = Math.sqrt(1 - u * u);
    centres.push([s * Math.cos(a) * crown[0] * rr, crownY + u * 0.85 * crown[1] * rr, s * Math.sin(a) * crown[2] * rr]);
  }
  const nrm = (q) => norm([(q[0] - centre[0]) / crown[0], (q[1] - centre[1]) / crown[1] + 0.45, (q[2] - centre[2]) / crown[2]]);
  const put = (g, c, spread, half) => {
    const a = R() * Math.PI * 2, u = R() * 2 - 1, s = Math.sqrt(1 - u * u), dir = [s * Math.cos(a), u, s * Math.sin(a)];
    const p = add(c, mul(dir, clumpRadius * spread)), f = norm(add(sub(p, centre), mul(dir, 1.2)));
    const b1 = norm(cross(f, Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b2 = cross(f, b1), r = R() * Math.PI;
    const s1 = mul(add(mul(b1, Math.cos(r)), mul(b2, Math.sin(r))), half), s2 = mul(add(mul(b1, -Math.sin(r)), mul(b2, Math.cos(r))), half);
    const A = sub(sub(p, s1), s2), B = sub(add(p, s1), s2), C = add(add(p, s1), s2), D = add(sub(p, s1), s2);
    g.card(A, B, C, D, nrm(A), nrm(B), nrm(C), nrm(D));
  };
  for (const c of centres) {
    for (let k = 0; k < coreCards; k++) put(core, c, 0.15 + R() * 0.35, (1.55 + R() * 0.5) * size);
    for (let k = 0; k < cards; k++) put(fringe, c, 0.5 + R() * 0.55, (0.8 + R() * 0.45) * size);
  }
  return { bark, core, fringe };
}

/** Clump of upright crossed cards leaning outwards (shrubs, reeds, ferns): w x h metres. */
export function clump(w, h, n = 4, { lean = 0.15, up = 0.8 } = {}) {
  const g = new Geo();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI + 0.3, x = [Math.cos(a), 0, Math.sin(a)], o = [-Math.sin(a) * lean * h, 0, Math.cos(a) * lean * h], b = mul(x, w / 2), off = mul(o, 0.2);
    const n0 = norm([o[0], up, o[2]]);
    g.card(sub(off, b), add(off, b), add(add(o, b), [0, h, 0]), add(sub(o, b), [0, h, 0]), n0, n0, n0, n0, [[0.01, 0.99], [0.99, 0.99], [0.99, 0.01], [0.01, 0.01]]);
  }
  return g;
}
/** Cards lying on the ground (fallen leaves). */
export function groundCards(w) {
  const g = new Geo(), up = [0, 1, 0];
  for (const [x, z, s, a, y] of [[0, 0, 1, 0.4, 0.02], [w * 0.5, w * 0.3, 0.8, 1.7, 0.035]]) {
    const u = [Math.cos(a) * w * 0.5 * s, 0.02, Math.sin(a) * w * 0.5 * s], v = [-Math.sin(a) * w * 0.5 * s, -0.01, Math.cos(a) * w * 0.5 * s], c = [x, y, z];
    g.card(sub(add(c, v), u), add(add(c, v), u), add(sub(c, v), u), sub(sub(c, v), u), up, up, up, up);
  }
  return g;
}

/** Date palm: a curved trunk of leaf scars and a crown of arching feather fronds (the oldest hang dry). */
export function palm({ seed = 5, height = 9, lean = 1.4, fronds = 22, length = 3.6 } = {}) {
  const r = rng(seed), trunk = new Geo(), leaves = new Geo(), dry = new Geo(), pt = (t) => [lean * t * t, height * t - 0.4 * (1 - t), Math.sin(t * 2 + seed) * 0.25 * t];
  for (let k = 0; k < 8; k++) trunk.cylinder(pt((k - 0.06) / 8), pt((k + 1) / 8), mix(0.27, 0.19, k / 8) + (k ? 0 : 0.1), mix(0.27, 0.19, (k + 1) / 8), 9, 1, 2, 1.6);
  const top = pt(1);
  trunk.cylinder(top, add(top, [0.03, 0.7, 0]), 0.2, 0.08, 8, 1, 2, 1.6);
  for (let f = 0; f < fronds; f++) {
    const q = f / fronds, bDry = q > 0.8, az = f * 2.4 + r() * 0.3, dir = [Math.cos(az), 0, Math.sin(az)], side = [-Math.sin(az), 0, Math.cos(az)];
    const L = length * (0.85 + r() * 0.3) * (bDry ? 0.75 : 1), el = mix(1.25, -0.25, q) - (bDry ? 0.7 : 0), g = bDry ? dry : leaves, row = [], S = 7, W = 0.62 * (bDry ? 0.7 : 1);
    let c = add(top, [0, 0.45 - q * 0.35, 0]), e = el;
    for (let s = 0; s <= S; s++) {
      const u = s / S, d = add(mul(dir, Math.cos(e)), [0, Math.sin(e), 0]), n = norm(add(mul(dir, -Math.sin(e)), [0, Math.cos(e) + 0.35, 0])), w = mul(side, W), sag = mul(n, -0.3 * W);
      row.push([g.vert(add(sub(c, w), sag), n, [0, 1 - u]), g.vert(c, n, [0.5, 1 - u]), g.vert(add(add(c, w), sag), n, [1, 1 - u])]);
      c = add(c, mul(d, L / S));
      e -= (bDry ? 0.1 : 0.2) + u * 0.12;
    }
    for (let s = 0; s < S; s++) for (let k = 0; k < 2; k++) { const [a, b, x, y] = [row[s][k], row[s][k + 1], row[s + 1][k], row[s + 1][k + 1]]; g.indices.push(a, b, x, b, y, x, a, x, b, b, x, y); }
  }
  return { trunk, leaves, dry };
}

/** Saguaro: ribbed column with curved arms. */
export function saguaro({ seed = 3, height = 5.5, arms = 3 } = {}) {
  const R = rng(seed), g = new Geo();
  const limb = (pts, r) => {
    const N = 16, base = g.positions.length / 3;
    let len = 0;
    pts.forEach((p, i) => {
      const d = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])), x = norm(cross(d, [0.01, 0.1, 1])), z = cross(x, d), end = i / (pts.length - 1), k = r * Math.sqrt(clamp(1 - Math.pow(Math.max(0, end - 0.82) / 0.18, 2.4))) + 0.01;
      if (i) len += Math.hypot(...sub(p, pts[i - 1]));
      for (let s = 0; s <= N; s++) { const a = (s / N) * Math.PI * 2, n = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))); g.vert(add(p, mul(n, k)), norm(add(n, mul(d, Math.max(0, end - 0.8) * 5))), [s / N, len / 1.2]); }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < N; s++) { const a = base + i * (N + 1) + s, b = a + N + 1; g.indices.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  limb(Array.from({ length: 14 }, (_, i) => [Math.sin(i * 0.3 + seed) * 0.05, -0.3 + (i / 13) * (height + 0.3), 0]), 0.27);
  for (let k = 0; k < arms; k++) {
    const a = k * 2.3 + R(), y = height * (0.35 + R() * 0.25), o = 0.6 + R() * 0.25, up = height * (0.22 + R() * 0.25), d = [Math.cos(a), 0, Math.sin(a)], pts = [];
    for (let i = 0; i <= 5; i++) { const t = (i / 5) * (Math.PI / 2); pts.push(add(mul(d, 0.15 + Math.sin(t) * o), [0, y + (1 - Math.cos(t)) * 0.45, 0])); }
    for (let i = 1; i <= 8; i++) pts.push(add(mul(d, 0.15 + o), [0, y + 0.45 + (i / 8) * up, 0]));
    limb(pts, 0.18);
  }
  return g;
}

/** Weathered boulder of about 1 m radius: a sphere cut by planes, then roughened. */
export function boulder(seed = 1, { tall = 0.75, W = 22, H = 14 } = {}) {
  const R = rng(seed), g = new Geo(), planes = [], pos = [];
  for (let k = 0; k < 13; k++) planes.push([norm([R() * 2 - 1, R() * 1.6 - 0.6, R() * 2 - 1]), 0.7 + R() * 0.24]);
  for (let j = 0; j <= H; j++)
    for (let i = 0; i < W; i++) {
      const th = (j / H) * Math.PI, ph = (i / W) * Math.PI * 2, d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      let r = 1;
      for (const [n, o] of planes) { const q = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (q > 0) r = Math.min(r, o / q); }
      r *= 0.93 + 0.16 * fbm(d[0] * 3 + 9, d[2] * 3 + d[1] * 2.3 + 5, { seed, octaves: 4 });
      pos.push([d[0] * r, d[1] * r * tall, d[2] * r]);
    }
  return lathe(g, pos, W, H);
}
/** Smooth-shaded closed grid of (H + 1) rings x W points. */
function lathe(g, pos, W, H, uv = (p) => [p[0] + p[2], p[1]]) {
  const at = (j, i) => pos[clamp(j, 0, H) * W + ((i % W) + W) % W], base = g.positions.length / 3;
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= W; i++) {
      const p = at(j, i);
      let n = cross(sub(at(j, i + 1), at(j, i - 1)), sub(at(j + 1, i), at(j - 1, i)));
      if (Math.hypot(...n) < 1e-6) n = [0, j ? -1 : 1, 0];
      g.vert(p, n, uv(p, i / W, j / H));
    }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = base + j * (W + 1) + i, b = a + W + 1; g.indices.push(a, a + 1, b, a + 1, b + 1, b); }
  return g;
}

/** A natural arch spanning about 46 m along x, 30 m high: a thick, eroded tube bent over the ground. */
export function arch(seed = 7) {
  const g = new Geo(), N = 40, S = 20, rings = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = Math.PI * t, c = [-Math.cos(a) * 19, Math.sin(a) * 23 - 3, Math.sin(a * 2) * 1.5], d = norm([Math.sin(a) * 19, Math.cos(a) * 23, 0]), x = [0, 0, 1], y = cross(x, d);
    const foot = Math.pow(Math.abs(Math.cos(a)), 2.2);
    for (let s = 0; s < S; s++) {
      const b = (-s / S) * Math.PI * 2, q = add(mul(x, Math.cos(b)), mul(y, Math.sin(b))), p0 = add(c, mul(q, 4));
      const n = fbm(p0[0] / 9 + p0[2] / 7 + 20, p0[1] / 6 + 20, { seed, octaves: 4 }), bed = fbm(3, p0[1] / 2.2, { seed: seed + 1, octaves: 2 });
      rings.push(add(c, mul(q, mix(3.1, 9.5, foot) * (0.62 + n * 0.75) * (0.86 + bed * 0.28))));
    }
  }
  // (the ring turns backwards: the arch runs away from it, so the faces look outwards)
  return lathe(g, rings, S, N, (p) => [p[0] / 4, p[1] / 4]);
}

/** Adobe house, w x d x h metres, door on +z: walls with a parapet, roof beams, door, windows. */
export function adobeHouse(w, d, h, { upper = false } = {}) {
  const walls = new TGeo(), wood = new TGeo(), dark = new TGeo();
  const block = (x, z, y0, W, D, H) => {
    walls.aabb([x - W / 2, y0, z - D / 2], [W, H, D], 2.5);
    for (const [px, pz, pw, pd] of [[x, z - D / 2 + 0.15, W, 0.3], [x, z + D / 2 - 0.15, W, 0.3], [x - W / 2 + 0.15, z, 0.3, D], [x + W / 2 - 0.15, z, 0.3, D]]) walls.aabb([px - pw / 2, y0 + H - 0.01, pz - pd / 2], [pw, 0.45, pd], 2.5);
    for (let b = -W / 2 + 0.6; b < W / 2 - 0.3; b += 0.9) wood.cylinder([x + b, y0 + H - 0.35, z - D / 2 - 0.45], [x + b, y0 + H - 0.35, z + D / 2 + 0.45], 0.085, 0.085, 7, 1, 1, 2);
  };
  block(0, 0, -1.5, w, d, h + 1.5);
  if (upper) block(-w * 0.18, -d * 0.12, h, w * 0.55, d * 0.6, h * 0.8);
  dark.aabb([w * 0.1, 0, d / 2 - 0.02], [1.05, 2.1, 0.05]);
  wood.aabb([w * 0.1 - 0.12, 2.1, d / 2 - 0.05], [1.3, 0.16, 0.2]);
  for (const x of [-w * 0.28, w * 0.36]) { dark.aabb([x - 0.4, 1.15, d / 2 - 0.02], [0.8, 0.8, 0.05]); wood.aabb([x - 0.5, 1.95, d / 2 - 0.05], [1, 0.12, 0.18]); wood.aabb([x - 0.03, 1.15, d / 2], [0.06, 0.8, 0.06]); }
  // ladder to the roof
  for (const x of [-0.25, 0.25]) wood.beam([-w * 0.05 + x, 0, d / 2 + 0.9], [-w * 0.05 + x, h + 0.9, d / 2 + 0.06], 0.07, 0.07);
  for (let y = 0.35; y < h + 0.6; y += 0.36) { const z = d / 2 + 0.9 - (0.84 * y) / (h + 0.9); wood.beam([-w * 0.05 - 0.3, y, z], [-w * 0.05 + 0.3, y, z], 0.05, 0.05); }
  return { walls, wood, dark };
}

/** Log cabin, 8.4 x 6.4 m, door on +z: log walls, shingle roof, stone chimney and footing, warm windows, porch. */
export function cabin() {
  const logs = new TGeo(), roof = new TGeo(), wood = new TGeo(), stone = new TGeo(), glass = new TGeo();
  const W = 8.4, D = 6.4, r = 0.15, step = 0.27, rows = 10, F = 0.55, top = F + rows * step, ridge = 2.9;
  stone.aabb([-W / 2 - 0.1, -1.4, -D / 2 - 0.1], [W + 0.2, 1.4 + F - 0.12, D + 0.2], 2);
  const door = [1.5, 1.05, 2.1], wins = [[-2.1, 1.3], [3.25, 0.8]], run = (a, b) => logs.cylinder(a, b, r, r, 8, 1, 1, 3);
  for (let k = 0; k < rows; k++) {
    const y = F + k * step, ext = 0.38;
    for (const z of [-D / 2, D / 2]) {
      let spans = [[-W / 2 - ext, W / 2 + ext]];
      if (z > 0)
        for (const [cx, w, y0, y1] of [[door[0], door[1], 0, door[2]], ...wins.map(([x, w]) => [x, w, 0.95, 2.05])])
          if (y - F + r > y0 && y - F < y1) spans = spans.flatMap(([a, b]) => (cx - w / 2 > a && cx + w / 2 < b ? [[a, cx - w / 2], [cx + w / 2, b]] : [[a, b]]));
      for (const [a, b] of spans) run([a, y, z], [b, y, z]);
    }
    for (const x of [-W / 2, W / 2]) run([x, y + step / 2, -D / 2 - ext], [x, y + step / 2, D / 2 + ext]);
  }
  for (const z of [-D / 2 + 0.02, D / 2 - 0.02]) wood.aabb([-W / 2, F, z - 0.02], [W, rows * step, 0.04], 1.4);
  for (const x of [-W / 2, W / 2]) for (let k = 0; k < 10; k++) { const y = top + k * step * 0.97 + step / 2, half = (D / 2) * (1 - (y - top) / ridge); if (half > 0.15) run([x, y, -half], [x, y, half]); }
  const ox = W / 2 + 0.75, ov = 1.05, sl = ridge / (D / 2);
  for (const s of [1, -1]) {
    const rid = [0, top + ridge + 0.14, 0], eave = [0, top + 0.14 - ov * sl, s * (D / 2 + ov)], n = norm([0, D / 2, s * ridge]);
    for (let k = 0; k < 14; k++) { // rows of shingles, each a little above the next
      const a = lerp3(rid, eave, k / 14), b = lerp3(rid, eave, (k + 1.12) / 14);
      roof.box(add(lerp3(a, b, 0.5), mul(n, 0.07)), [ox, 0, 0], add(mul(sub(b, a), 0.5), mul(n, 0.025)), mul(n, 0.028), 1.4);
    }
    for (let x = -ox + 0.2; x <= ox; x += 1.22) wood.beam(add([x, 0, 0], add(rid, mul(n, -0.07))), add([x, 0, 0], add(eave, mul(n, -0.07))), 0.1, 0.14, n);
  }
  roof.aabb([-ox, top + ridge + 0.16, -0.14], [ox * 2, 0.1, 0.28], 1.4);
  stone.aabb([-2.6, top + 0.6, -1.5], [0.9, 3.3, 0.9], 1.4);
  stone.aabb([-2.7, top + 3.9, -1.6], [1.1, 0.18, 1.1], 1.4);
  const z = D / 2;
  for (let k = 0; k < 5; k++) wood.aabb([door[0] - door[1] / 2 + k * 0.21, F - 0.1, z - 0.03], [0.2, door[2] + 0.02, 0.07], 1.2);
  const win = (c, w, ax, n) => {
    const y0 = F + 0.98, h = 1.06, f = add(c, mul(n, 0.07));
    glass.box(add(c, [0, y0 + h / 2, 0]), mul(ax, w / 2), [0, h / 2, 0], mul(n, 0.03), 1);
    for (const s of [-1, 1]) wood.box(add(add(f, mul(ax, s * (w / 2 + 0.05))), [0, y0 + h / 2, 0]), mul(ax, 0.07), [0, h / 2 + 0.1, 0], mul(n, 0.08));
    for (const yy of [y0 - 0.05, y0 + h + 0.05]) wood.box(add(f, [0, yy, 0]), mul(ax, w / 2 + 0.17), [0, 0.07, 0], mul(n, 0.1));
    wood.box(add(f, [0, y0 + h / 2, 0]), mul(ax, 0.025), [0, h / 2, 0], mul(n, 0.03));
    wood.box(add(f, [0, y0 + h / 2, 0]), mul(ax, w / 2), [0, 0.025, 0], mul(n, 0.03));
  };
  for (const [x, w] of wins) win([x, 0, z], w, [1, 0, 0], [0, 0, 1]);
  win([W / 2 + 0.1, 0, 0.4], 1.2, [0, 0, -1], [1, 0, 0]);
  win([-W / 2 - 0.1, 0, -0.2], 1.2, [0, 0, 1], [-1, 0, 0]);
  wood.aabb([door[0] - 1.6, F - 0.22, z + 0.12], [3.2, 0.12, 1.6], 1.2);
  stone.aabb([door[0] - 1.5, -1, z + 0.2], [3, 1 + F - 0.24, 1.4], 1.2);
  stone.aabb([door[0] - 0.7, -0.8, z + 1.7], [1.4, 1, 0.5], 1.2);
  const R = rng(7);
  for (let row = 0; row < 5; row++) for (let k = 0; k < 9 - (row % 2); k++) { const x = -W / 2 - 1, zz = -2 + k * 0.27 + (row % 2) * 0.13, y = 0.15 + row * 0.23, q = 0.11 + R() * 0.025; logs.cylinder([x - 0.4 - R() * 0.05, y, zz], [x + 0.35, y, zz], q, q, 7, 1, 1, 3); wood.box([x - 0.43, y, zz], [0.02, 0, 0], [0, q * 0.68, 0], [0, 0, q * 0.68], 0.5); }
  return { logs, roof, wood, stone, glass };
}

/** Rowing boat, 4 m along z, its waterline at y = 0. */
export function boat() {
  const g = new TGeo(), N = 12, hull = (t, k, inset) => { const w = 0.72 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 1.02 - 0.06), 2.6)), 0.7) * (0.55 + 0.45 * k) - inset, y = -0.22 + k * (0.55 + 0.22 * t * t) + inset * 0.5; return [Math.max(0.015, w), y, t * 2]; };
  for (const [inset, flip] of [[0, false], [0.05, true]])
    for (const s of [1, -1])
      for (let i = 0; i < N; i++)
        for (let k = 0; k < 3; k++) {
          const P = (a, b) => { const [w, y, z] = hull((a / N) * 2 - 1, b / 3, inset); return [w * s, y, z]; };
          const q = [P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)];
          let n = norm(cross(sub(q[1], q[0]), sub(q[3], q[0])));
          const want = flip ? -s : s, uv = [[i / 3, k / 3], [(i + 1) / 3, k / 3], [(i + 1) / 3, (k + 1) / 3], [i / 3, (k + 1) / 3]];
          if (n[0] * want < 0) { n = mul(n, -1); g.card(q[3], q[2], q[1], q[0], n, n, n, n, [uv[3], uv[2], uv[1], uv[0]], false); } else g.card(...q, n, n, n, n, uv, false);
        }
  g.aabb([-0.4, -0.17, -1.7], [0.8, 0.03, 3.4]);
  for (const z of [-1.0, 0.1, 1.15]) g.aabb([-0.62, 0.14, z], [1.24, 0.04, 0.26]);
  for (const s of [1, -1]) g.beam([s * 0.3, 0.22, -0.9], [s * 0.42, 0.3, 1.5], 0.05, 0.05);
  return g;
}

/** Signpost with two boards pointing along ±x. */
export function signpost() {
  const g = new TGeo();
  g.cylinder([0, -0.5, 0], [0, 2.5, 0], 0.08, 0.07, 8, 1, 1, 2);
  g.beam([-0.15, 2.15, 0.1], [1.25, 2.2, 0.1], 0.05, 0.28);
  g.beam([-1.0, 1.75, 0.1], [0.15, 1.72, 0.1], 0.05, 0.24);
  return g;
}

/** Falling leaves: `n` leaf quads in a box of `size` metres; uv1 = (height in the box 0..1, random): the material makes them fall and turn. */
export function leafRain(n, size, h, seed = 5) {
  const g = new TGeo(), R = rng(seed);
  for (let k = 0; k < n; k++) {
    const f = R(), c = [(R() - 0.5) * size, f * h, (R() - 0.5) * size], a = R() * 6.3, s = 0.05 + R() * 0.04, e = (R() - 0.5) * 1.6, x = mul([Math.cos(a), e * 0.3, Math.sin(a)], s), z = mul([-Math.sin(a), e, Math.cos(a)], s), up = [0, 1, 0];
    g.u2 = [f, R()];
    g.card(sub(sub(c, x), z), sub(add(c, x), z), add(add(c, x), z), add(sub(c, x), z), up, up, up, up);
  }
  return g;
}

/** Water surface: cells of `cell` metres where `depth(x, z)` > −`pad`; uv1.x = depth in metres / 10. */
export function waterSheet(half, cell, depth, pad = 1.5) {
  const g = new TGeo(), up = [0, 1, 0], n = Math.round((half * 2) / cell), id = new Map();
  const V = (i, j) => { const k = j * (n + 1) + i; if (id.has(k)) return id.get(k); const x = -half + i * cell, z = -half + j * cell; g.u2 = [clamp(depth(x, z) / 10, 0, 1), 0]; const v = g.vert([x, 0, z], up, [x / 10, z / 10]); id.set(k, v); return v; };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -half + i * cell, z = -half + j * cell;
      if (Math.max(depth(x, z), depth(x + cell, z), depth(x, z + cell), depth(x + cell, z + cell)) < -pad) continue;
      const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), d = V(i + 1, j + 1);
      g.indices.push(a, c, b, b, c, d);
    }
  return g;
}

/**
 * The terrain around the landscape: a ring from `inner` to `half` metres on the same height field, in four pieces (culled
 * separately). Its border row meets the landscape; one more row dives below it.
 */
export function farRange(height, half, inner, cell) {
  const n = Math.round((half * 2) / cell), m = inner - cell * 1.01, Geos = [];
  for (const [ax, az] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const g = new Geo(), id = new Map();
    const V = (i, j) => {
      const k = j * (n + 1) + i;
      if (id.has(k)) return id.get(k);
      const x = -half + i * cell, z = -half + j * cell, under = inner - Math.max(Math.abs(x), Math.abs(z));
      const v = g.vert([x, height(x, z) - (under > 0.01 ? Math.min(30, under * 1.2) : 0), z], [height(x - cell, z) - height(x + cell, z), 2 * cell, height(x, z - cell) - height(x, z + cell)], [x / 100, z / 100]);
      id.set(k, v);
      return v;
    };
    for (let j = (az * n) / 2; j < ((az + 1) * n) / 2; j++)
      for (let i = (ax * n) / 2; i < ((ax + 1) * n) / 2; i++) {
        const x = -half + i * cell, z = -half + j * cell;
        if (x >= -m && x + cell <= m && z >= -m && z + cell <= m) continue;
        const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), d = V(i + 1, j + 1);
        g.indices.push(a, c, b, b, c, d);
      }
    Geos.push(g);
  }
  return Geos;
}
