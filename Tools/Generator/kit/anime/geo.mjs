// Geometry for the anime-medieval model set of The Frostbound Crown: bevelled boxes, lathed solids (towers, turret roofs,
// barrels, crystals), sloped slabs, arches and inverted-hull outlines. glTF space: metres, Y up, the front faces +Z.
import { TGeo } from '../toon/models.mjs';

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => mul(a, 1 / (len(a) || 1));
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const D2R = Math.PI / 180;

/** A frame: three unit axes. */
export const IDENTITY = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
/** Turned about Y by `deg` (positive = +Z towards +X). */
export function yawFrame(deg) {
  const a = deg * D2R, c = Math.cos(a), s = Math.sin(a);
  return { x: [c, 0, -s], y: [0, 1, 0], z: [s, 0, c] };
}
/** A frame turned about Y by `yaw`, then tilted about its own X by `pitch` (positive = its +Z goes down). */
export function slopeFrame(yaw, pitch) {
  const f = yawFrame(yaw), p = pitch * D2R, c = Math.cos(p), s = Math.sin(p);
  return { x: f.x, y: add(mul(f.y, c), mul(f.z, s)), z: add(mul(f.z, c), mul(f.y, -s)) };
}
const toWorld = (F, c, p) => add(c, add(add(mul(F.x, p[0]), mul(F.y, p[1])), mul(F.z, p[2])));

export class AGeo extends TGeo {
  /** Convex polygon (fan), wound to face `n`; `uv(p)` gives each point's uv. */
  poly(pts, n, uv) {
    if (dot(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), n) < 0) pts = [...pts].reverse();
    const base = this.positions.length / 3;
    for (const p of pts) this.vert(p, n, uv(p));
    for (let i = 1; i + 1 < pts.length; i++) this.indices.push(base, base + i, base + i + 1);
  }
  /**
   * Box with chamfered edges: centre `c`, half sizes `h`, chamfer `b`, frame `F` (default: axis aligned). UVs: planar in
   * metres by each face's main axis (local), so roof slabs get v down their slope.
   */
  bevelBox(c, h, b = 0.06, F = IDENTITY, uvScale = 1) {
    b = Math.min(b, h[0] * 0.49, h[1] * 0.49, h[2] * 0.49);
    const a = [h[0] - b, h[1] - b, h[2] - b];
    const Q = (s, k) => {
      const p = [s[0] * a[0], s[1] * a[1], s[2] * a[2]];
      p[k] += s[k] * b;
      return p;
    };
    const uvOf = (n) => (p) => {
      const ax = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2;
      const [u, v] = ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]];
      return [u / uvScale, v / uvScale];
    };
    const emit = (local, nLocal) => {
      const n = unit(add(add(mul(F.x, nLocal[0]), mul(F.y, nLocal[1])), mul(F.z, nLocal[2])));
      const uvf = uvOf(nLocal);
      const uvs = local.map(uvf);
      const pts = local.map((p) => toWorld(F, c, p));
      let order = [0, 1, 2, 3].slice(0, pts.length);
      if (dot(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), n) < 0) order = order.reverse();
      const base = this.positions.length / 3;
      for (const i of order) this.vert(pts[i], n, uvs[i]);
      for (let i = 1; i + 1 < pts.length; i++) this.indices.push(base, base + i, base + i + 1);
    };
    const S = [-1, 1];
    // faces
    for (let k = 0; k < 3; k++)
      for (const sk of S) {
        const l = (k + 1) % 3, m = (k + 2) % 3;
        const pts = [];
        for (const [sl, sm] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const s = [0, 0, 0];
          s[k] = sk;
          s[l] = sl;
          s[m] = sm;
          pts.push(Q(s, k));
        }
        const n = [0, 0, 0];
        n[k] = sk;
        emit(pts, n);
      }
    if (b <= 0) return this;
    // edge strips
    for (let k = 0; k < 3; k++) {
      const l = (k + 1) % 3, m = (k + 2) % 3;
      for (const sk of S)
        for (const sl of S) {
          const s0 = [0, 0, 0], s1 = [0, 0, 0];
          s0[k] = s1[k] = sk;
          s0[l] = s1[l] = sl;
          s0[m] = -1;
          s1[m] = 1;
          const n = [0, 0, 0];
          n[k] = sk;
          n[l] = sl;
          emit([Q(s0, k), Q(s1, k), Q(s1, l), Q(s0, l)], unit(n));
        }
    }
    // corners
    for (const sx of S) for (const sy of S) for (const sz of S) emit([Q([sx, sy, sz], 0), Q([sx, sy, sz], 1), Q([sx, sy, sz], 2)], unit([sx, sy, sz]));
    return this;
  }
  /** Axis-aligned bevelled box from a min corner and a size. */
  block(min, size, b = 0.06, uvScale = 1) {
    return this.bevelBox(add(min, mul(size, 0.5)), mul(size, 0.5), b, IDENTITY, uvScale);
  }
  /** Bevelled beam between two points (`w` wide, `t` thick, `up` = roughly the thickness axis). */
  bar(p0, p1, w, t, b = 0.02, up = [0, 1, 0]) {
    const d = unit(sub(p1, p0));
    let x = cross(up, d);
    if (len(x) < 1e-4) x = cross([1, 0, 0], d);
    x = unit(x);
    const y = cross(d, x);
    return this.bevelBox(lerp3(p0, p1, 0.5), [w / 2, t / 2, len(sub(p1, p0)) / 2], b, { x, y, z: d });
  }
  /**
   * A solid of revolution around a vertical axis through `c`: `profile` = [[radius, height], ...] from the bottom up.
   * `flat` = faceted (a normal per face: crystals, stone towers with few sides); `capTop` / `capBottom` close the ends.
   * uv: u around in metres (/ uvScale), v = height.
   */
  lathe(c, profile, { sides = 16, phase = 0, flat = false, capTop = false, capBottom = false, uvScale = 1, sx = 1, sz = 1 } = {}) {
    // profile entries may carry a centre offset [r, y, dx, dz] (bent roofs)
    const ring = (r, y, i, P = null) => {
      const a = ((i + phase) / sides) * Math.PI * 2;
      return [c[0] + Math.cos(a) * r * sx + (P?.[2] ?? 0), c[1] + y, c[2] + Math.sin(a) * r * sz + (P?.[3] ?? 0)];
    };
    const circ = (r) => (2 * Math.PI * r) / uvScale;
    if (flat) {
      for (let j = 0; j + 1 < profile.length; j++) {
        const [r0, y0] = profile[j], [r1, y1] = profile[j + 1];
        for (let i = 0; i < sides; i++) {
          const p = [ring(r0, y0, i, profile[j]), ring(r0, y0, i + 1, profile[j]), ring(r1, y1, i + 1, profile[j + 1]), ring(r1, y1, i, profile[j + 1])];
          const mid = (i + 0.5 + phase) / sides * Math.PI * 2;
          const slope = Math.atan2(r0 - r1, y1 - y0);
          const n = unit([Math.cos(mid) * Math.cos(slope) / sx, Math.sin(slope), Math.sin(mid) * Math.cos(slope) / sz]);
          const pts = r1 < 1e-4 ? [p[0], p[1], p[2]] : r0 < 1e-4 ? [p[0], p[2], p[3]] : p;
          this.poly(pts, n, (q) => [Math.atan2(q[2] - c[2], q[0] - c[0]) * (Math.max(r0, r1) / uvScale), (q[1] - c[1]) / uvScale]);
        }
      }
    } else {
      const base = this.positions.length / 3;
      let v = 0;
      for (let j = 0; j < profile.length; j++) {
        const [r, y] = profile[j];
        const prev = profile[Math.max(0, j - 1)], next = profile[Math.min(profile.length - 1, j + 1)];
        const dr = next[0] - prev[0], dy = next[1] - prev[1];
        const slope = Math.atan2(-dr, dy);
        if (j > 0) v += Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]) / uvScale;
        for (let i = 0; i <= sides; i++) {
          const a = ((i + phase) / sides) * Math.PI * 2;
          this.vert(ring(r, y, i, profile[j]), unit([Math.cos(a) * Math.cos(slope) / sx, Math.sin(slope), Math.sin(a) * Math.cos(slope) / sz]), [(i / sides) * circ(Math.max(r, 0.05)), v]);
        }
      }
      for (let j = 0; j + 1 < profile.length; j++)
        for (let i = 0; i < sides; i++) {
          const a = base + j * (sides + 1) + i, b = a + sides + 1;
          this.indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
    }
    const cap = (r, y, up, P) => {
      if (r < 1e-4) return;
      const pts = [];
      for (let i = 0; i < sides; i++) pts.push(ring(r, y, i, P));
      this.poly(pts, [0, up ? 1 : -1, 0], (q) => [(q[0] - c[0]) / uvScale, (q[2] - c[2]) / uvScale]);
    };
    if (capTop) cap(profile[profile.length - 1][0], profile[profile.length - 1][1], true, profile[profile.length - 1]);
    if (capBottom) cap(profile[0][0], profile[0][1], false, profile[0]);
    return this;
  }
  /**
   * A gable roof over a footprint W (x) × D (z) centred at `c` (eaves height): two bevelled slabs meeting at the ridge (along x),
   * `pitch` in degrees, overhang `o`, thickness `t`. Returns the ridge height above the eaves.
   */
  gable(c, W, D, pitch = 50, o = 0.45, t = 0.22, yaw = 0) {
    const p = pitch * D2R, run = D / 2 + o, slope = run / Math.cos(p), rise = (D / 2) * Math.tan(p);
    const F0 = yawFrame(yaw);
    for (const side of [1, -1]) {
      const F = slopeFrame(yaw + (side < 0 ? 180 : 0), pitch);
      // the slab's centre: halfway down the slope from the ridge, lifted by half the thickness
      const ridge = add(c, mul(F0.y, rise));
      const mid = add(add(ridge, mul(F.z, slope / 2 - 0.02)), mul(F.y, t / 2));
      this.bevelBox(mid, [W / 2 + o, t / 2, slope / 2], Math.min(0.08, t * 0.4), F);
    }
    return rise;
  }
  /** A semicircular (or pointed, `point` > 0) arch band in the XY plane at depth z0..z1: inner radius r, thickness th, `n` voussoirs. */
  arch(c, r, th, z0, z1, n = 9, point = 0, F = IDENTITY) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI;
      const at = (a, rr) => {
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr * (1 + point);
        return [x, y];
      };
      const [x0, y0] = at(a0, r), [x1, y1] = at(a1, r), [X0, Y0] = at(a0, r + th), [X1, Y1] = at(a1, r + th);
      const pts = [[x0, y0], [x1, y1], [X1, Y1], [X0, Y0]];
      const L = (q, z) => toWorld(F, c, [q[0], q[1], z]);
      const front = pts.map((q) => L(q, z1)), back = pts.map((q) => L(q, z0));
      const fz = unit(F.z);
      this.poly(front, fz, (q) => [q[0], q[1]]);
      this.poly(back, mul(fz, -1), (q) => [q[0], q[1]]);
      // inner (intrados) and outer faces
      const mid = (a0 + a1) / 2;
      const nIn = unit(toWorld(F, [0, 0, 0], [-Math.cos(mid), -Math.sin(mid), 0])), nOut = mul(nIn, -1);
      this.poly([L(pts[0], z0), L(pts[1], z0), L(pts[1], z1), L(pts[0], z1)], nIn, (q) => [q[0] + q[2], q[1]]);
      this.poly([L(pts[3], z0), L(pts[2], z0), L(pts[2], z1), L(pts[3], z1)], nOut, (q) => [q[0] + q[2], q[1]]);
    }
    return this;
  }
  /** A sphere-ish blob (fruit, bushes in pots, lamp glass). */
  ball(c, r, rings = 6, sides = 10, sy = 1) {
    const prof = [];
    for (let j = 0; j <= rings; j++) {
      const t = (j / rings) * Math.PI;
      prof.push([Math.sin(t) * r, (-Math.cos(t) * r) * sy]);
    }
    return this.lathe(c, prof, { sides });
  }
  /** Appends another geometry, moved by `T(p)` (positions) and `R(n)` (normals). */
  merge(g, T = (p) => p, R = (n) => n) {
    const base = this.positions.length / 3;
    for (let i = 0; i < g.positions.length; i += 3) {
      const p = T([g.positions[i], g.positions[i + 1], g.positions[i + 2]]);
      const n = R([g.normals[i], g.normals[i + 1], g.normals[i + 2]]);
      this.u2 = g.uvs2 ? [g.uvs2[(i / 3) * 2], g.uvs2[(i / 3) * 2 + 1]] : [0, 0];
      this.vert(p, n, [g.uvs[(i / 3) * 2], g.uvs[(i / 3) * 2 + 1]]);
    }
    for (const i of g.indices) this.indices.push(base + i);
    return this;
  }
}

/** Moves / turns a geometry: yaw in degrees, then translation. */
export function placed(g, at = [0, 0, 0], yaw = 0, scale = 1) {
  const F = yawFrame(yaw);
  return new AGeo().merge(
    g,
    (p) => add(at, toWorld(F, [0, 0, 0], mul(p, scale))),
    (n) => toWorld(F, [0, 0, 0], n),
  );
}

/**
 * Inverted hull: every vertex of the parts pushed out along the average normal of all vertices at its position, triangles
 * reversed — drawn with a one-sided dark unlit material it shows only around the silhouette and creases (anime ink lines).
 */
export function outline(parts, w = 0.035) {
  const key = (x, y, z) => `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`;
  const acc = new Map();
  for (const g of parts)
    for (let i = 0; i < g.positions.length; i += 3) {
      const k = key(g.positions[i], g.positions[i + 1], g.positions[i + 2]);
      const a = acc.get(k) ?? [0, 0, 0];
      a[0] += g.normals[i];
      a[1] += g.normals[i + 1];
      a[2] += g.normals[i + 2];
      acc.set(k, a);
    }
  const out = new AGeo();
  for (const g of parts) {
    const base = out.positions.length / 3;
    for (let i = 0; i < g.positions.length; i += 3) {
      const p = [g.positions[i], g.positions[i + 1], g.positions[i + 2]];
      const n = unit(acc.get(key(...p)));
      // corners: push further so the hull stays closed around sharp edges
      const k = 1 / Math.max(0.5, dot(n, unit([g.normals[i], g.normals[i + 1], g.normals[i + 2]])));
      out.vert(add(p, mul(n, w * Math.min(k, 1.6))), n, [0, 0]);
    }
    for (let i = 0; i < g.indices.length; i += 3) out.indices.push(base + g.indices[i], base + g.indices[i + 2], base + g.indices[i + 1]);
  }
  return out;
}
