// Mountain shaping for generated terrains: stream-power erosion with uplift (Braun & Willett's implicit solver:
// rivers cut valleys, ridges stand between them), slopes limited to an angle of repose, and droplet erosion for the
// fine gullies. Deterministic; heights in metres, grids row-major along z.
import { rng, clamp, hash2 } from '../toon/noise.mjs';

const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
const DIST = DX.map((x, k) => Math.hypot(x, DY[k]));

/**
 * Evolves `h` (n x n cells of `cell` metres) by `steps` time steps: uplift `U` (m per step), erosion K * A^m, slopes at
 * most `talus` (tangent per cell). Cells with `base[i] >= 0` are outlets held at that height.
 */
export function streamPower(h, n, cell, { U, K, m = 0.45, talus, base, steps }) {
  const N = n * n;
  const rec = new Int32Array(N), dist = new Float32Array(N), count = new Int32Array(N + 1), donors = new Int32Array(N);
  const order = new Int32Array(N), area = new Float64Array(N), stack = new Int32Array(N);
  for (let s = 0; s < steps; s++) {
    for (let y = 0, i = 0; y < n; y++)
      for (let x = 0; x < n; x++, i++) {
        // (the random factor hides the grid's eight directions)
        let best = 0, r = i, d = 1;
        if (base[i] < 0)
          for (let k = 0; k < 8; k++) {
            const xx = x + DX[k], yy = y + DY[k];
            if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
            const j = yy * n + xx, sl = ((h[i] - h[j]) / DIST[k]) * (0.75 + 0.5 * hash2(i, k, 77));
            if (sl > best) {
              best = sl;
              r = j;
              d = DIST[k];
            }
          }
        rec[i] = r;
        dist[i] = d * cell;
      }
    // donors of each cell (counting sort), then an order where every cell comes after its receiver
    count.fill(0);
    for (let i = 0; i < N; i++) count[rec[i] + 1]++;
    for (let i = 0; i < N; i++) count[i + 1] += count[i];
    const at = count.slice();
    for (let i = 0; i < N; i++) donors[at[rec[i]]++] = i;
    let no = 0;
    for (let i = 0; i < N; i++) {
      if (rec[i] !== i) continue;
      let sp = 0;
      stack[sp++] = i;
      while (sp) {
        const c = stack[--sp];
        order[no++] = c;
        for (let k = count[c]; k < count[c + 1]; k++) if (donors[k] !== c) stack[sp++] = donors[k];
      }
    }
    area.fill(cell * cell);
    for (let k = N - 1; k >= 0; k--) {
      const i = order[k];
      if (rec[i] !== i) area[rec[i]] += area[i];
    }
    for (let k = 0; k < N; k++) {
      const i = order[k];
      if (base[i] >= 0) {
        h[i] = base[i];
        continue;
      }
      const r = rec[i];
      if (r === i) {
        h[i] += U[i];
        continue;
      }
      const F = (K * Math.pow(area[i], m)) / dist[i];
      h[i] = Math.min((h[i] + U[i] + F * h[r]) / (1 + F), h[r] + talus[i] * dist[i]);
    }
  }
  return h;
}

/** Bicubic (Catmull-Rom) sample of a grid at fractional cell coordinates. */
export function sampleCubic(h, n, fx, fy) {
  fx = clamp(fx, 0, n - 1);
  fy = clamp(fy, 0, n - 1);
  const xi = Math.min(n - 2, Math.floor(fx)), yi = Math.min(n - 2, Math.floor(fy)), tx = fx - xi, ty = fy - yi;
  const c = (a, b, d, e, t) => b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)));
  const at = (x, y) => h[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))];
  const row = (y) => c(at(xi - 1, y), at(xi, y), at(xi + 1, y), at(xi + 2, y), tx);
  return c(row(yi - 1), row(yi), row(yi + 1), row(yi + 2), ty);
}

export function resample(h, n, n2) {
  const out = new Float32Array(n2 * n2);
  for (let y = 0; y < n2; y++) for (let x = 0; x < n2; x++) out[y * n2 + x] = sampleCubic(h, n, (x / (n2 - 1)) * (n - 1), (y / (n2 - 1)) * (n - 1));
  return out;
}

/** Droplet erosion (1 m cells): fine gullies and fans. `flow` (optional) accumulates where water ran. */
export function droplets(h, n, { count, seed = 1, radius = 3, inertia = 0.06, capacity = 3.5, erode = 0.28, deposit = 0.25, evaporate = 0.018, steps = 60, flow = null }) {
  const R = rng(seed);
  const brush = [];
  let bw = 0;
  for (let y = -radius; y <= radius; y++)
    for (let x = -radius; x <= radius; x++) {
      const w = radius - Math.hypot(x, y);
      if (w > 0) {
        brush.push([x, y, w]);
        bw += w;
      }
    }
  for (let d = 0; d < count; d++) {
    let x = radius + 1 + R() * (n - 2 * radius - 3), y = radius + 1 + R() * (n - 2 * radius - 3);
    let dx = 0, dy = 0, sp = 1, water = 1, sed = 0;
    for (let s = 0; s < steps; s++) {
      const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, i = yi * n + xi;
      const a = h[i], b = h[i + 1], c = h[i + n], e = h[i + n + 1];
      const gx = (b - a) * (1 - v) + (e - c) * v, gy = (c - a) * (1 - u) + (e - b) * u;
      const h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
      dx = dx * inertia - gx * (1 - inertia);
      dy = dy * inertia - gy * (1 - inertia);
      const l = Math.hypot(dx, dy);
      if (l < 1e-6) break;
      dx /= l;
      dy /= l;
      x += dx;
      y += dy;
      if (x < radius + 1 || y < radius + 1 || x >= n - radius - 2 || y >= n - radius - 2) break;
      const xj = Math.floor(x), yj = Math.floor(y), p = x - xj, q = y - yj, j = yj * n + xj;
      const h1 = h[j] * (1 - p) * (1 - q) + h[j + 1] * p * (1 - q) + h[j + n] * (1 - p) * q + h[j + n + 1] * p * q;
      const dh = h1 - h0;
      const cap = Math.max(-dh, 0.01) * sp * water * capacity;
      if (flow) flow[i] += water;
      if (sed > cap || dh > 0) {
        const put = dh > 0 ? Math.min(dh, sed) : (sed - cap) * deposit;
        sed -= put;
        h[i] += put * (1 - u) * (1 - v);
        h[i + 1] += put * u * (1 - v);
        h[i + n] += put * (1 - u) * v;
        h[i + n + 1] += put * u * v;
      } else {
        const take = Math.min((cap - sed) * erode, -dh);
        for (const [bx, by, w] of brush) h[i + by * n + bx] -= (take * w) / bw;
        sed += take;
      }
      sp = Math.sqrt(Math.max(0, sp * sp - dh * 0.4));
      water *= 1 - evaporate;
    }
  }
}
