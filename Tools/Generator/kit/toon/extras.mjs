// More geometry of the toon samples: low-poly distant trees, rocks, windmill, pier, lantern post, grass clumps, sky cards.
import { cross, norm } from './glb.mjs';
import { TGeo } from './models.mjs';
import { fbm, rng } from './noise.mjs';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/**
 * The opaque part of a tree: a short trunk and one squashed low-poly ball per clump (smooth normals away from the clump
 * centre). Seen from far away it is the whole tree; near the camera the fringe cards (crown with `bBlobs` = false) cover it.
 */
export function treeCore(clumps, { trunkH, trunkR, rings = 5, sides = 7, scale = 0.96 }) {
  const bark = new TGeo(), leaves = new TGeo();
  bark.cylinder([0, -0.5, 0], [0, 1, 0], trunkR * 1.5, trunkR, 7, 1, 2, 2);
  bark.cylinder([0, 1, 0], [0, trunkH + 0.6, 0], trunkR, trunkR * 0.7, 7, 1, 2, 2);
  let yMin = Infinity, yMax = -Infinity;
  for (const c of clumps) { yMin = Math.min(yMin, c.c[1] - c.r); yMax = Math.max(yMax, c.c[1] + c.r); }
  clumps.forEach(({ c, r }, n) => {
    const rnd = ((n * 73 + 19) % 97) / 97, base = leaves.positions.length / 3;
    for (let j = 0; j <= rings; j++)
      for (let i = 0; i <= sides; i++) {
        const th = (j / rings) * Math.PI, ph = ((i + (j % 2) * 0.5) / sides) * Math.PI * 2;
        const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const k = r * scale * (0.92 + fbm(d[0] * 1.5 + c[0], d[2] * 1.5 + d[1] + c[2], { seed: 5, octaves: 2 }) * 0.16);
        const p = add(c, [d[0] * k, d[1] * k * 0.86, d[2] * k]);
        leaves.u2 = [(p[1] - yMin) / (yMax - yMin), rnd];
        leaves.vert(p, d, [0.52 + (i / sides) * 0.46, 0.03 + (j / rings) * 0.94]);
      }
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < sides; i++) {
        const a = base + j * (sides + 1) + i, b = a + sides + 1;
        if (j > 0) leaves.indices.push(a, a + 1, b);
        if (j < rings - 1) leaves.indices.push(a + 1, b + 1, b);
      }
  });
  return { bark, leaves };
}

/** A faceted boulder of about 1 m radius (flat shading, chiselled by random planes). */
export function rock(seed = 1, { planes = 11, tall = 0.75 } = {}) {
  const R = rng(seed), g = new TGeo();
  const P = [];
  for (let k = 0; k < planes; k++) P.push([norm([R() * 2 - 1, R() * 1.5 - 0.55, R() * 2 - 1]), 0.72 + R() * 0.2]);
  const W = 14, H = 9, pts = [];
  for (let j = 0; j <= H; j++)
    for (let i = 0; i < W; i++) {
      const th = (j / H) * Math.PI, ph = (i / W) * Math.PI * 2;
      const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      let r = 1;
      for (const [n, o] of P) { const q = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (q > 0) r = Math.min(r, o / q); }
      pts.push([d[0] * r, d[1] * r * tall, d[2] * r]);
    }
  const at = (j, i) => pts[j * W + (i % W)];
  const face = (a, b, c) => {
    const x = cross(sub(b, a), sub(c, a));
    if (Math.hypot(...x) < 1e-5) return;
    g.tri(a, b, c, norm(x), [a, b, c].map((p) => [p[0] + p[2], p[1]]));
  };
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      face(at(j, i), at(j, i + 1), at(j + 1, i));
      face(at(j, i + 1), at(j + 1, i + 1), at(j + 1, i));
    }
  return g;
}

/** Ring of `n` flat sides between two heights (windmill tower, roofs): faceted normals. */
function frustum(g, n, y0, r0, y1, r1, uvScale = 1.2) {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
    const A = p(a1, r0, y0), B = p(a0, r0, y0), C = p(a0, r1, y1), D = p(a1, r1, y1);
    const N = norm(cross(sub(B, A), sub(D, A)));
    const w0 = (r0 * Math.PI) / n / uvScale, w1 = (r1 * Math.PI) / n / uvScale, h = Math.hypot(y1 - y0, r1 - r0) / uvScale;
    if (r1 < 1e-3) g.tri(A, B, C, N, [[-w0, 0], [w0, 0], [0, h]]);
    else g.card(A, B, C, D, N, N, N, N, [[-w0, 0], [w0, 0], [w1, h], [-w1, h]], false);
  }
}

/** Windmill (13 m): walls, stone base, roof, trim, wood, glass — without the sails. Door and sails face +z. */
export function windmill() {
  const walls = new TGeo(), stone = new TGeo(), roof = new TGeo(), trim = new TGeo(), wood = new TGeo(), glass = new TGeo();
  frustum(stone, 10, -1.2, 3.75, 1.3, 3.5);
  frustum(walls, 10, 1.3, 3.35, 9.6, 2.25, 1.5);
  frustum(trim, 10, 9.6, 2.5, 9.95, 2.5);
  frustum(trim, 10, 1.25, 3.62, 1.5, 3.55);
  frustum(roof, 10, 9.95, 2.95, 13, 0.001);
  frustum(roof, 10, 9.9, 2.2, 9.95, 2.95);
  wood.aabb([-0.6, 0, 3.0], [1.2, 2.4, 0.5]);
  trim.aabb([-0.75, 0, 3.1], [0.15, 2.5, 0.5]);
  trim.aabb([0.6, 0, 3.1], [0.15, 2.5, 0.5]);
  trim.aabb([-0.75, 2.4, 3.1], [1.5, 0.16, 0.5]);
  stone.aabb([-0.9, -0.3, 3.4], [1.8, 0.35, 0.9]);
  for (const [y, z] of [[5, 2.83], [7.4, 2.5]]) {
    glass.aabb([-0.4, y, z - 0.1], [0.8, 0.95, 0.2]);
    trim.aabb([-0.52, y - 0.12, z - 0.1], [1.04, 0.12, 0.3]);
    trim.aabb([-0.52, y + 0.95, z - 0.1], [1.04, 0.12, 0.3]);
    trim.aabb([-0.52, y, z - 0.1], [0.12, 0.95, 0.3]);
    trim.aabb([0.4, y, z - 0.1], [0.12, 0.95, 0.3]);
  }
  // the axle of the sails
  wood.aabb([-0.2, 9.1, 1.6], [0.4, 0.4, 1.9]);
  return { walls, stone, roof, trim, wood, glass };
}
/** The four sails around the origin in the xy plane (turn about z). */
export function windmillSails() {
  const wood = new TGeo(), cloth = new TGeo();
  wood.aabb([-0.32, -0.32, -0.15], [0.64, 0.64, 0.5]);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const p = (x, y, z) => [x * c - y * s, x * s + y * c, z];
    wood.beam(p(0, 0, 0.05), p(0, 6.4, 0.05), 0.16, 0.16, [0, 0, 1]);
    for (let y = 1.4; y <= 6.2; y += 0.8) wood.beam(p(-0.1, y, 0.05), p(1.35, y, 0.05), 0.07, 0.07, [0, 0, 1]);
    wood.beam(p(1.35, 1.3, 0.05), p(1.35, 6.3, 0.05), 0.08, 0.08, [0, 0, 1]);
    const n = [0, 0, 1];
    const A = p(0.06, 1.4, 0), B = p(1.32, 1.4, 0), C = p(1.32, 6.2, 0), D = p(0.06, 6.2, 0);
    cloth.card(A, B, C, D, n, n, n, n, [[0, 0], [1, 0], [1, 4], [0, 4]], true);
  }
  return { wood, cloth };
}

/** A wooden pier along +z (length x 2.6 m), deck at y = 0, posts down to -5 m. */
export function pier(length = 18) {
  const g = new TGeo(), R = rng(5);
  for (let z = 0; z < length; z += 0.42) g.aabb([-1.3 - R() * 0.08, -0.06 + R() * 0.02, z], [2.6 + R() * 0.16, 0.09, 0.36], 0.8);
  for (const x of [-1.0, 1.0]) g.aabb([x - 0.1, -0.28, 0], [0.2, 0.22, length]);
  for (let z = 1; z <= length; z += 4.2)
    for (const x of [-1.35, 1.35]) g.cylinder([x, -5, z], [x, 0.75, z], 0.13, 0.12, 8, 1, 1, 1);
  return g;
}

/** A lantern post (2.6 m): wood, and the glowing lantern as its own geometry. */
export function lanternPost() {
  const wood = new TGeo(), lamp = new TGeo();
  wood.aabb([-0.07, -0.3, -0.07], [0.14, 3.0, 0.14]);
  wood.beam([0, 2.45, 0], [0.62, 2.45, 0], 0.09, 0.09);
  wood.beam([0, 2.0, 0], [0.4, 2.43, 0], 0.06, 0.06);
  frustum(lamp, 8, 1.85, 0.12, 2.0, 0.2);
  frustum(lamp, 8, 2.0, 0.2, 2.2, 0.2);
  frustum(lamp, 8, 2.2, 0.2, 2.35, 0.08);
  for (let i = 0; i < lamp.positions.length; i += 3) lamp.positions[i] += 0.6;
  return { wood, lamp };
}

/** A grass clump: `cards` crossed cards, w x h metres; the normals point up so the clump is lit like the ground. */
export function grassClump(w, h, cards = 3) {
  const g = new TGeo(), up = [0, 1, 0];
  for (let k = 0; k < cards; k++) {
    const a = (k / cards) * Math.PI, x = (Math.cos(a) * w) / 2, z = (Math.sin(a) * w) / 2;
    // image row 0 = the tips: v = 1 is the root
    g.card([-x, -0.04, -z], [x, -0.04, z], [x, h, z], [-x, h, -z], up, up, up, up, [[0.01, 0.99], [0.99, 0.99], [0.99, 0.01], [0.01, 0.01]], true);
  }
  return g;
}

/** Cloud cards around the origin: `list` = { az (rad), dist, y, w, h, cell } over a 2 x 4 atlas, facing the centre. */
export function skyCards(list) {
  const g = new TGeo();
  for (const { az, dist, y, w, h, cell, flip } of list) {
    const c = [Math.cos(az) * dist, y, Math.sin(az) * dist];
    const n = norm([-c[0], 0, -c[2]]);
    const t = cross([0, 1, 0], n);
    const p = (u, v) => add(c, [t[0] * u * w * 0.5, v * h, t[2] * u * w * 0.5]);
    let u0 = (cell % 2) * 0.5 + 0.002, u1 = u0 + 0.496;
    if (flip) [u0, u1] = [u1, u0];
    const v0 = Math.floor(cell / 2) * 0.25 + 0.002, v1 = v0 + 0.246;
    g.card(p(-1, 0), p(1, 0), p(1, 1), p(-1, 1), n, n, n, n, [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], true);
  }
  return g;
}

/** A sky dome: rings from below the horizon to the zenith, radius in metres (drawn two-sided). */
export function dome(radius, rings = 10, sides = 32) {
  const g = new TGeo();
  const P = (i, k) => {
    const e = -0.12 + (i / rings) * (Math.PI / 2 + 0.12), a = (k / sides) * Math.PI * 2;
    return [Math.cos(e) * Math.cos(a) * radius, Math.sin(e) * radius, Math.cos(e) * Math.sin(a) * radius];
  };
  const down = [0, -1, 0];
  for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) g.card(P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k), down, down, down, down, undefined, false);
  return g;
}

/** A flat grid (water surface): size in metres, `n` x `n` quads, uv in 0..1. */
export function grid(size, n = 1) {
  const g = new TGeo(), up = [0, 1, 0], s = size / n;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -size / 2 + i * s, z = -size / 2 + j * s;
      g.card([x, 0, z + s], [x + s, 0, z + s], [x + s, 0, z], [x, 0, z], up, up, up, up, undefined, false);
    }
  return g;
}
