// Models of the Snow Mountain sample: snow-laden spruces, boulders, a log cabin with a deep snow roof, fences, lanterns,
// a snowman, the frozen lake, mist cards and the far range. Geometry only (materials are the sample's own).
import { Geo, cross, norm } from '../toon/glb.mjs';
import { rng, fbm, mix, smooth, clamp } from '../toon/noise.mjs';
import { TGeo } from '../toon/models.mjs';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Spruce with snow on its branches: rings of drooping cards (image top half = seen from above, bottom half = from the side). */
export function snowSpruce({ seed = 1, height = 15, radius = 3, tiers = 16, trunk = 0.26 } = {}) {
  const R = rng(seed), bark = new Geo(), leaves = new Geo();
  bark.cylinder([0, -0.4, 0], [0, height, 0], trunk, 0.03, 8, 5, 2, 3);
  const TOP = [[0, 0.01], [1, 0.01], [1, 0.49], [0, 0.49]], SIDE = [[0, 0.51], [1, 0.51], [1, 0.99], [0, 0.99]];
  const y0 = height * 0.09;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = y0 + (height - 0.6 - y0) * t;
    const rad = radius * Math.pow(1 - t, 0.95) * (0.82 + R() * 0.32) + 0.4;
    const K = Math.round(4 + 3 * (1 - t));
    for (let k = 0; k < K; k++) {
      const a = (k / K) * Math.PI * 2 + i * 0.95 + (R() - 0.5) * 0.5;
      const out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)];
      const p0 = [0, y, 0], droop = rad * (0.34 + R() * 0.2); // the snow weighs the branches down
      const p1 = add(add(p0, mul(out, rad)), [0, -droop, 0]);
      const w0 = 0.25, w1 = 0.42 + rad * 0.33;
      const n = norm(add(mul(out, 0.8), [0, 0.6, 0])), n0 = norm(add(mul(out, 0.3), [0, 1, 0]));
      leaves.card(sub(p0, mul(side, w0)), sub(p1, mul(side, w1)), add(p1, mul(side, w1)), add(p0, mul(side, w0)), n0, n, n, n0, TOP);
      const tilt = norm(add(mul(side, 0.35), [0, 0.93, 0]));
      const h1 = w1 * 0.62;
      leaves.card(sub(p0, mul(tilt, 0.3)), sub(p1, mul(tilt, h1 * 1.2)), add(p1, mul(tilt, h1 * 0.5)), add(p0, mul(tilt, 0.25)), n0, n, n, n0, SIDE);
    }
  }
  for (let k = 0; k < 2; k++) {
    const a = k * Math.PI * 0.5, s = [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], n = [Math.sin(a), 0.8, -Math.cos(a)];
    const b = [0, height - 1.5, 0], t = [0, height + 0.35, 0];
    leaves.card(sub(b, s), add(b, s), add(t, mul(s, 0.15)), sub(t, mul(s, 0.15)), n, n, n, n, [[0, 0.03], [0, 0.47], [1, 0.47], [1, 0.03]]);
  }
  return { bark, leaves };
}

/** A bare birch-like dead tree / snag: trunk and a few limbs. */
export function snag(seed = 5) {
  const R = rng(seed), g = new Geo();
  g.cylinder([0, -0.3, 0], [0.3, 7.5, 0.1], 0.2, 0.03, 8, 6, 2, 3);
  for (let k = 0; k < 14; k++) {
    const y = 1.8 + (k / 14) * 5, a = k * 2.4 + R(), l = (1.9 - k * 0.1) * (0.7 + R() * 0.5);
    const p = [0.04 * y, y, 0.013 * y], q = add(p, [Math.cos(a) * l, l * (0.45 + R() * 0.4), Math.sin(a) * l]);
    g.cylinder(p, q, 0.055, 0.012, 5, 2, 1, 2);
    const m = lerp3(p, q, 0.55), b = a + (R() < 0.5 ? 0.8 : -0.8);
    g.cylinder(m, add(m, [Math.cos(b) * l * 0.45, l * 0.35, Math.sin(b) * l * 0.45]), 0.025, 0.007, 4, 1, 1, 2);
  }
  return g;
}

/**
 * A pillow of snow over a flat rectangle: `at(u, v)` gives the surface point (u, v in 0..1), thickness along `up`,
 * rounded borders, its sides closed down to the surface.
 */
export function snowPillow(g, at, up, thick, { nu = 20, nv = 10, seed = 1, round = 0.12, lumps = 0.35, flip = false } = {}) {
  const P = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, e = Math.min(u, 1 - u, v, 1 - v);
      const t = thick * Math.sqrt(clamp(1 - (1 - clamp(e / round)) ** 2)) * (1 - lumps / 2 + lumps * fbm(u * 5 + seed * 3, v * 3, { seed, octaves: 3 }));
      P.push(add(at(u, v), mul(up, t - 0.02)));
    }
  const A = (i, j) => P[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)];
  const base = g.positions.length / 3;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      let n = norm(cross(sub(A(i, j + 1), A(i, j - 1)), sub(A(i + 1, j), A(i - 1, j))));
      if (n[0] * up[0] + n[1] * up[1] + n[2] * up[2] < 0) n = mul(n, -1);
      const p = A(i, j);
      g.vert(p, n, [(p[0] + p[2] * 0.3) / 2.5, (p[2] + p[1]) / 2.5]);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + nu + 1;
      if (flip) g.indices.push(a, a + 1, b, a + 1, b + 1, b);
      else g.indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
}

/** A lathe-ish ball squashed on the ground (snowman parts, heaps). */
export function ball(g, c, r, sq = 1, seed = 1, rough = 0.06, W = 22, H = 14) {
  const base = g.positions.length / 3;
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= W; i++) {
      const th = (j / H) * Math.PI, ph = ((i % W) / W) * Math.PI * 2;
      const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      const k = r * (1 - rough + 2 * rough * fbm(d[0] * 2 + 4, d[1] * 2 + d[2] * 2.3 + 7, { seed, octaves: 3 }));
      g.vert(add(c, [d[0] * k, d[1] * k * sq, d[2] * k]), norm([d[0], d[1] / sq, d[2]]), [(i / W) * 3, (j / H) * 1.5]);
    }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const a = base + j * (W + 1) + i, b = a + W + 1;
      g.indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
}

/** Log cabin, 8.4 x 6.4 m, door on +z; origin = centre on the ground. */
export function cabin() {
  const logs = new TGeo(), wood = new TGeo(), stone = new TGeo(), snow = new TGeo(), glass = new TGeo(), dark = new TGeo();
  const W = 8.4, D = 6.4, r = 0.15, step = 0.27, rows = 10, F = 0.55, top = F + rows * step, ridge = 2.9;
  stone.aabb([-W / 2 - 0.1, -1.2, -D / 2 - 0.1], [W + 0.2, 1.2 + F - 0.12, D + 0.2], 2);
  const door = [1.5, 1.05, 2.1], wins = [[-2.1, 1.3], [3.25, 0.8]]; // openings of the front wall: [x, width]
  const run = (p0, p1) => logs.cylinder(p0, p1, r, r, 9, 1, 1, 3);
  for (let k = 0; k < rows; k++) {
    const y = F + k * step, yb = y + step / 2, ext = 0.38;
    for (const z of [-D / 2, D / 2]) {
      // the front wall has a door and two windows
      let spans = [[-W / 2 - ext, W / 2 + ext]];
      if (z > 0)
        for (const [cx, w, y0, y1] of [[door[0], door[1], 0, door[2]], ...wins.map(([x, w]) => [x, w, 0.95, 2.05])])
          if (y - F + r > y0 && y - F < y1) spans = spans.flatMap(([a, b]) => (cx - w / 2 > a && cx + w / 2 < b ? [[a, cx - w / 2], [cx + w / 2, b]] : [[a, b]]));
      for (const [a, b] of spans) run([a, y, z], [b, y, z]);
    }
    for (const x of [-W / 2, W / 2]) run([x, yb, -D / 2 - ext], [x, yb, D / 2 + ext]);
  }
  for (const z of [-D / 2, D / 2]) dark.aabb([-W / 2, F, z - 0.02], [W, rows * step, 0.04]);
  // gables of shrinking logs
  for (const x of [-W / 2, W / 2])
    for (let k = 0; k < 10; k++) {
      const y = top + k * step * 0.97 + step / 2, half = (D / 2) * (1 - (y - top) / ridge);
      if (half > 0.15) run([x, y, -half], [x, y, half]);
    }
  // roof boards, rafters, snow
  const ox = W / 2 + 0.75, ov = 1.05, sl = ridge / (D / 2);
  for (const s of [1, -1]) {
    const rid = [0, top + ridge + 0.14, 0], eave = [0, top + 0.14 - ov * sl, s * (D / 2 + ov)];
    const along = mul(sub(eave, rid), 0.5), n = norm([0, D / 2, s * ridge]);
    wood.box(add(lerp3(rid, eave, 0.5), mul(n, 0.05)), [ox, 0, 0], along, mul(n, 0.05), 1.4);
    for (let x = -ox + 0.2; x <= ox; x += 1.22) wood.beam(add([x, 0, 0], add(rid, mul(n, -0.07))), add([x, 0, 0], add(eave, mul(n, -0.07))), 0.1, 0.14, n);
    snowPillow(snow, (u, v) => add(add(lerp3(rid, eave, -0.03 + v * 1.08), [(u * 2 - 1) * (ox + 0.1), 0, 0]), mul(n, 0.08)), norm([0, 1, s * 0.25]), 0.62, { nu: 30, nv: 14, seed: 5 + s, round: 0.1, flip: s < 0 });
    // icicles under the eave
    const R = rng(31 + s);
    for (let x = -ox + 0.1; x < ox; x += 0.12 + R() * 0.3) {
      const l = 0.12 + R() * R() * 0.6;
      glass.u2 = [1, 0];
      glass.cylinder([x, eave[1] + 0.02, eave[2] + s * 0.03], [x, eave[1] - l, eave[2] + s * 0.03], 0.028, 0.003, 5, 1);
    }
  }
  // chimney
  stone.aabb([-2.6, top + 0.6, -1.5], [0.9, 3.3, 0.9], 1.4);
  stone.aabb([-2.7, top + 3.9, -1.6], [1.1, 0.18, 1.1], 1.4);
  snowPillow(snow, (u, v) => [-2.7 + u * 1.1, top + 4.08, -1.6 + v * 1.1], [0, 1, 0], 0.22, { nu: 8, nv: 8, seed: 9, round: 0.3 });
  // door, windows
  const z = D / 2 + 0.05;
  for (let k = 0; k < 5; k++) wood.aabb([door[0] - door[1] / 2 + k * 0.21, F - 0.1, z - 0.08], [0.2, door[2] + 0.02, 0.07], 1.2);
  const frame = (cx, y0, y1, w, zz, d) => {
    wood.aabb([cx - w / 2 - 0.12, y0 - 0.1, zz - 0.1], [0.13, y1 - y0 + 0.22, d], 1.2);
    wood.aabb([cx + w / 2, y0 - 0.1, zz - 0.1], [0.13, y1 - y0 + 0.22, d], 1.2);
    wood.aabb([cx - w / 2 - 0.2, y1, zz - 0.1], [w + 0.4, 0.14, d], 1.2);
  };
  frame(door[0], F, F + door[2], door[1], z + 0.02, 0.24);
  const win = (c, w, ax, n) => {
    const y0 = F + 0.98, h = 1.06;
    glass.u2 = [0, 0];
    glass.box(add(c, [0, y0 + h / 2, 0]), mul(ax, w / 2), [0, h / 2, 0], mul(n, 0.015), 1);
    const f = add(c, mul(n, 0.07));
    for (const s of [-1, 1]) wood.box(add(add(f, mul(ax, s * (w / 2 + 0.05))), [0, y0 + h / 2, 0]), mul(ax, 0.07), [0, h / 2 + 0.1, 0], mul(n, 0.08));
    for (const yy of [y0 - 0.05, y0 + h + 0.05]) wood.box(add(f, [0, yy, 0]), mul(ax, w / 2 + 0.17), [0, 0.07, 0], mul(n, 0.1));
    wood.box(add(f, [0, y0 + h / 2, 0]), mul(ax, 0.025), [0, h / 2, 0], mul(n, 0.03));
    wood.box(add(f, [0, y0 + h * 0.52, 0]), mul(ax, w / 2), [0, 0.025, 0], mul(n, 0.03));
    const b = add(c, mul(n, 0.12));
    snowPillow(snow, (u, v) => add(add(b, mul(ax, (u - 0.5) * (w + 0.3))), add(mul(n, (v - 0.5) * 0.24), [0, y0 + 0.01, 0])), [0, 1, 0], 0.12, { nu: 10, nv: 5, seed: 3, round: 0.35 });
  };
  for (const [x, w] of wins) win([x, 0, D / 2], w, [1, 0, 0], [0, 0, 1]);
  win([W / 2 + 0.1, 0, 0.4], 1.2, [0, 0, -1], [1, 0, 0]);
  win([-W / 2 - 0.1, 0, -0.2], 1.2, [0, 0, 1], [-1, 0, 0]);
  // porch step, firewood under the left eave
  wood.aabb([door[0] - 1.1, 0.12, D / 2 + 0.15], [2.2, 0.14, 1.1], 1.2);
  stone.aabb([door[0] - 1, -0.6, D / 2 + 0.2], [2, 0.72, 1], 1.2);
  const R = rng(7);
  for (let row = 0; row < 5; row++)
    for (let k = 0; k < 9 - (row % 2); k++) {
      const x = -W / 2 - 1.0, zz = -2 + k * 0.27 + (row % 2) * 0.13, y = 0.2 + row * 0.23, rr = 0.11 + R() * 0.025;
      logs.cylinder([x - 0.4 - R() * 0.05, y, zz], [x + 0.35, y, zz], rr, rr, 7, 1, 1, 3);
      wood.box([x - 0.42, y, zz], [0.01, 0, 0], [0, rr * 0.68, 0], [0, 0, rr * 0.68], 0.5);
    }
  snowPillow(snow, (u, v) => [-W / 2 - 1.48 + u * 0.95, 1.22, -2.2 + v * 2.5], [0, 1, 0], 0.26, { nu: 8, nv: 12, seed: 13, round: 0.25 });
  return { logs, wood, stone, snow, glass, dark };
}

/** A fence along ground points, snow on the rails. */
export function fence(points) {
  const wood = new TGeo(), snow = new TGeo();
  points.forEach((p, i) => {
    wood.cylinder([p[0], p[1] - 0.4, p[2]], [p[0], p[1] + 1.15, p[2]], 0.075, 0.065, 7, 1, 1, 2);
    ball(snow, [p[0], p[1] + 1.16, p[2]], 0.12, 0.75, i, 0.08, 10, 6);
    if (!i) return;
    const q = points[i - 1];
    for (const h of [0.45, 0.88]) {
      const a = [q[0], q[1] + h, q[2]], b = [p[0], p[1] + h, p[2]];
      wood.cylinder(a, b, 0.045, 0.045, 6, 1, 1, 2);
      const d = norm(sub(b, a)), side = norm(cross(d, [0, 1, 0]));
      snowPillow(snow, (u, v) => add(add(lerp3(a, b, u), mul(side, (v - 0.5) * 0.11)), [0, 0.035, 0]), [0, 1, 0], 0.075, { nu: 10, nv: 4, seed: i, round: 0.3 });
    }
  });
  return { wood, snow };
}

/** Lantern on a post (lamp at y = 2.05). */
export function lantern() {
  const wood = new TGeo(), glow = new TGeo(), snow = new TGeo();
  wood.cylinder([0, -0.5, 0], [0, 2.5, 0], 0.07, 0.06, 8, 1, 1, 2);
  wood.beam([-0.08, 2.38, 0], [0.55, 2.38, 0], 0.07, 0.07);
  wood.beam([0.02, 2.02, 0], [0.34, 2.34, 0], 0.05, 0.05);
  wood.aabb([0.4, 2.22, -0.1], [0.2, 0.04, 0.2]);
  wood.aabb([0.4, 1.9, -0.1], [0.2, 0.04, 0.2]);
  for (const x of [0.41, 0.57]) for (const z of [-0.09, 0.07]) wood.aabb([x, 1.92, z], [0.02, 0.32, 0.02]);
  glow.aabb([0.425, 1.94, -0.075], [0.15, 0.28, 0.15]);
  snowPillow(snow, (u, v) => [0.37 + u * 0.26, 2.26, -0.13 + v * 0.26], [0, 1, 0], 0.11, { nu: 8, nv: 8, seed: 2, round: 0.4 });
  ball(snow, [0, 2.52, 0], 0.11, 0.7, 3, 0.06, 10, 6);
  return { wood, glow, snow };
}

export function snowman() {
  const snow = new TGeo(), coal = new TGeo(), carrot = new TGeo(), cloth = new TGeo(), wood = new TGeo();
  ball(snow, [0, 0.42, 0], 0.55, 0.92, 1, 0.04);
  ball(snow, [0, 1.15, 0], 0.39, 0.95, 2, 0.04);
  ball(snow, [0, 1.7, 0], 0.27, 1, 3, 0.03);
  for (const x of [-0.09, 0.09]) ball(coal, [x, 1.77, 0.245], 0.032, 1, 4, 0.1, 8, 6);
  for (let k = 0; k < 5; k++) ball(coal, [(k - 2) * 0.055, 1.6 + Math.abs(k - 2) * 0.016, 0.255], 0.018, 1, 5, 0.1, 6, 5);
  for (const y of [1.02, 1.2, 1.36]) ball(coal, [0, y, 0.37 - Math.abs(y - 1.18) * 0.28], 0.032, 1, 6, 0.1, 8, 6);
  carrot.cylinder([0, 1.69, 0.24], [0.02, 1.67, 0.5], 0.035, 0.004, 8, 2);
  cloth.cylinder([0, 1.42, 0], [0, 1.53, 0], 0.27, 0.25, 18, 2);
  cloth.box([0.17, 1.28, 0.28], [0.055, 0, 0.01], [0.02, 0.19, -0.02], [0, 0.01, 0.018]);
  // bucket hat
  cloth.cylinder([0, 1.88, -0.02], [0.02, 2.14, -0.05], 0.2, 0.15, 14, 1);
  cloth.box([0.02, 2.135, -0.05], [0.11, 0, 0], [0, 0.006, 0], [0, 0, 0.11]);
  for (const s of [-1, 1]) {
    const a = [s * 0.34, 1.2, 0], b = [s * 0.9, 1.5, 0.05];
    wood.cylinder(a, b, 0.022, 0.012, 5, 2);
    for (const k of [-0.1, 0.12]) wood.cylinder(lerp3(a, b, 0.8), add(b, [s * 0.02, k, k]), 0.011, 0.006, 4, 1);
  }
  return { snow, coal, carrot, cloth, wood };
}

/** The lake's ice: a grid clipped to where `dist(x, z) < margin`; uv2.x = distance to the shore (m) / 40. */
export function lakeIce(dist, y, [cx, cz], [rx, rz], cell = 4) {
  const g = new TGeo(), id = new Map();
  const V = (x, z) => {
    const k = `${x},${z}`;
    if (!id.has(k)) {
      g.u2 = [clamp(-dist(x, z) / 40), 0];
      id.set(k, g.vert([x, y, z], [0, 1, 0], [x / 8, z / 8]));
    }
    return id.get(k);
  };
  const X0 = Math.floor((cx - rx * 1.6) / cell) * cell, X1 = cx + rx * 1.6, Z0 = Math.floor((cz - rz * 1.6) / cell) * cell, Z1 = cz + rz * 1.6;
  for (let z = Z0; z < Z1; z += cell)
    for (let x = X0; x < X1; x += cell) {
      if (Math.min(dist(x, z), dist(x + cell, z), dist(x, z + cell), dist(x + cell, z + cell)) > 3) continue;
      const a = V(x, z), b = V(x + cell, z), c = V(x, z + cell), d = V(x + cell, z + cell);
      g.indices.push(a, c, b, b, c, d);
    }
  return g;
}

/** Cards facing `to`, one per entry [x, y, z, width, height, variant (0-3), alpha]. uv2.x = alpha. */
export function cards(list, to) {
  const g = new TGeo();
  for (const [x, y, z, w, h, k, a] of list) {
    const n = norm([to[0] - x, 0, to[2] - z]), s = [n[2], 0, -n[0]];
    const p = (i, j) => [x + s[0] * i * w, y + j * h, z + s[2] * i * w];
    g.u2 = [a, (Math.abs(x * 7.3 + z * 3.1) % 10) / 10];
    const u0 = k / 4 + 0.002, u1 = (k + 1) / 4 - 0.002;
    g.card(p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5), n, n, n, n, [[u0, 1], [u1, 1], [u1, 0], [u0, 0]], true);
  }
  return g;
}

/** The range around the terrain: a square ring of the macro height field, slightly sunk where it passes under the terrain's border. */
export function farRange(height, half, inner, cell) {
  const g = new Geo(), n = Math.round((half * 2) / cell) + 1, id = new Int32Array(n * n).fill(-1);
  const V = (i, j) => {
    const k = j * n + i;
    if (id[k] >= 0) return id[k];
    const x = -half + i * cell, z = -half + j * cell;
    const under = inner - Math.max(Math.abs(x), Math.abs(z));
    const y = height(x, z) - (under > 0 ? Math.min(30, under * 1.2) : 0);
    const e = cell;
    const N = norm([height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)]);
    return (id[k] = g.vert([x, y, z], N, [(x + half) / (2 * half), (z + half) / (2 * half)]));
  };
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const x0 = -half + i * cell, z0 = -half + j * cell;
      const m = inner - cell * 1.01;
      if (x0 >= -m && x0 + cell <= m && z0 >= -m && z0 + cell <= m) continue;
      const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), d = V(i + 1, j + 1);
      g.indices.push(a, c, b, b, c, d);
    }
  return g;
}
void smooth;
