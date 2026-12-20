// Procedural textures of the Snow Mountain sample: snow / rock ground layers, snow-laden spruce branches, logs, lake ice, mist.
import { Img } from '../toon/image.mjs';
import { normalMap } from './helpers.mjs';
import { fbm, ridged, vnoise, rng, clamp, mix, smooth } from '../toon/noise.mjs';

const S = 512, P = 8;
const field = (fn, w = S, h = S) => {
  const a = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = fn((x / w) * P, (y / h) * P, x, y);
  return a;
};

/** Desaturates an image towards its luminance (`keep` = how much of its hue stays), times a tint. */
export function recolor(img, tint, keep = 0) {
  const d = img.d;
  for (let i = 0; i < d.length; i += 4) {
    const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    for (let c = 0; c < 3; c++) d[i + c] = mix(l, d[i + c], keep) * tint[c];
  }
  return img;
}

/** Fresh powder: soft dimples, fine grain. */
export function freshSnow() {
  const img = new Img(S, S);
  const h = field((u, v, x, y) => fbm(u * 0.75, v * 0.75, { seed: 3, period: P * 0.75, octaves: 4 }) * 1.6 + vnoise(u * 24, v * 24, 5, P * 24) * 0.02 + vnoise(x / 2, y / 2, 6, S / 2) * 0.012);
  for (let i = 0; i < S * S; i++) {
    const t = clamp((h[i] - 0.5) / 0.75);
    img.set(i % S, (i / S) | 0, mix(0.83, 0.95, t), mix(0.875, 0.955, t), mix(0.94, 0.975, t));
  }
  return { albedo: img, normal: normalMap(h, S, S, 7) };
}

/** Wind-packed snow: sastrugi ridges along the wind. */
export function windSnow() {
  const img = new Img(S, S);
  const h = field((u, v) => streaks(u, v) + vnoise(u * 20, v * 20, 17, P * 20) * 0.02);
  for (let i = 0; i < S * S; i++) {
    const t = clamp(h[i]);
    img.set(i % S, (i / S) | 0, mix(0.78, 0.94, t), mix(0.83, 0.945, t), mix(0.91, 0.97, t));
  }
  return { albedo: img, normal: normalMap(h, S, S, 5) };
}
/** Tileable streaks: a warped wave along v. */
const streaks = (u, v) => {
  const warp = fbm(u, v, { seed: 21, period: P, octaves: 4 }) * 9;
  const f = v * Math.PI * 2 * (6 / P) + warp, a = Math.sin(f + 0.7 * Math.sin(f)), b = Math.sin(v * Math.PI * 2 * (14 / P) + warp * 1.9 + 1);
  return 0.5 + 0.2 * a + 0.14 * b * fbm(u * 2, v * 2, { seed: 23, period: P * 2 });
};

const alpine = (u, v) => {
  const slab = ridged(u * 1, v * 1, { seed: 31, period: P, octaves: 6 });
  const strata = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 + fbm(u, v, { seed: 33, period: P, octaves: 4 }) * 14);
  const grain = fbm(u * 8, v * 8, { seed: 35, period: P * 8, octaves: 3 });
  return { h: slab * 0.7 + strata * 0.08 + grain * 0.25, slab, strata, grain };
};
/** Dark alpine rock: slabs, strata, cracks; `snow` 0..1 fills the ledges. */
export function alpineRock(snow = 0) {
  const img = new Img(S, S), hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * P, v = (y / S) * P, a = alpine(u, v);
      const g = mix(0.16, 0.42, a.grain * 0.65 + a.strata * 0.12) * mix(0.5, 1.2, a.slab);
      const warm = fbm(u, v, { seed: 37, period: P });
      let c = [g * mix(0.74, 0.88, warm), g * mix(0.9, 0.94, warm), g * mix(1.16, 1.04, warm)];
      let h = a.h;
      if (snow) {
        const s = smooth(0.52, 0.6, fbm(u * 1.5, v * 1.5, { seed: 39, period: P * 1.5, octaves: 5 }) + (snow - 0.5) * 0.35 - (a.slab - 0.5) * 0.12);
        c = [mix(c[0], 0.88, s), mix(c[1], 0.91, s), mix(c[2], 0.96, s)];
        h = mix(h, 0.95, s * 0.8);
      }
      img.set(x, y, c[0], c[1], c[2]);
      hgt[y * S + x] = h;
    }
  return { albedo: img, normal: normalMap(hgt, S, S, 5) };
}

/** A trodden snow path: overlapping boot prints. */
export function trodden() {
  const img = new Img(S, S), h = field((u, v) => 0.6 + fbm(u * 2, v * 2, { seed: 51, period: P * 2, octaves: 4 }) * 0.35);
  const R = rng(53);
  for (let k = 0; k < 150; k++) {
    const cx = R() * S, cy = R() * S, a = (R() - 0.5) * 0.9 + (R() < 0.5 ? 0 : Math.PI), L = 25, W = 10;
    for (let y = -34; y <= 34; y++)
      for (let x = -34; x <= 34; x++) {
        const p = x * Math.sin(a) + y * Math.cos(a), q = x * Math.cos(a) - y * Math.sin(a);
        const w = W * (p > 0 ? 1 : 0.8) * (Math.abs(p) < 4 ? 0.85 : 1);
        const d = Math.hypot(p / L, q / w);
        if (d > 1.35) continue;
        const i = ((Math.round(cy + y) + S) % S) * S + ((Math.round(cx + x) + S) % S);
        const tread = d < 0.9 && Math.sin(p * 1.1) > 0.35 ? 0.07 : 0;
        h[i] = d < 1 ? mix(h[i], 0.28 + tread, smooth(1, 0.82, d)) : h[i] + 0.1 * smooth(1.35, 1, d);
      }
  }
  for (let i = 0; i < S * S; i++) {
    const t = clamp(h[i]);
    img.set(i % S, (i / S) | 0, mix(0.6, 0.9, t), mix(0.67, 0.92, t), mix(0.78, 0.96, t));
  }
  return { albedo: img, normal: normalMap(h, S, S, 4) };
}

/**
 * Snow-laden spruce branches, u along the twig. Top half of the image: seen from above (snow pads, needle tips at the
 * rim); bottom half: from the side (needles hanging under a snow crest at the image's lower edge).
 */
export function snowyBranches() {
  const W = 512, H = 512, img = new Img(W, H), R = rng(61);
  const needle = (x, y, a, l, dark) => {
    const r = 0.09 + R() * 0.07, g = (0.19 + R() * 0.12) * dark, b = 0.14 + R() * 0.06;
    for (let q = 0; q <= 1; q += 0.1) img.disc(x + Math.cos(a) * l * q, y + Math.sin(a) * l * q, 1.25, r * dark, g, b * dark, 0.95);
  };
  const pad = (x, y, rx, ry) => {
    // a snow pad: shaded lower rim, bright middle
    for (let k = 0; k < 10; k++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * 0.6;
      img.disc(x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d + 2, Math.min(rx, ry) * (0.35 + R() * 0.35), 0.72, 0.79, 0.9, 1);
    }
    for (let k = 0; k < 9; k++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * 0.5;
      const t = 0.9 + R() * 0.07;
      img.disc(x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d - 1, Math.min(rx, ry) * (0.25 + R() * 0.3), t, t * 1.01, Math.min(1, t * 1.04), 0.95);
    }
  };
  // from above
  const cy = H * 0.25;
  const twigs = [];
  for (let b = 0; b < 15; b++) {
    const x0 = W * (0.04 + (b / 15) * 0.86), dir = b % 2 ? 1 : -1, len = H * (0.21 * (1 - b / 19) + 0.03) * (0.8 + R() * 0.35);
    twigs.push([x0, dir, len]);
    for (let t = 0; t <= 1; t += 0.015) for (let k = 0; k < 5; k++) needle(x0 + t * len * 0.75, cy + dir * t * len, (R() - 0.5) * 2.6 + dir * 0.8, 9 + R() * 8, 1);
  }
  for (let t = 0; t <= 1; t += 0.004) for (let k = 0; k < 3; k++) needle(W * (0.02 + t * 0.93), cy, R() * 6.283, 11 + R() * 8, 1);
  for (const [x0, dir, len] of twigs) for (let t = 0.1; t < 0.9; t += 0.17) if (R() < 0.6) pad(x0 + t * len * 0.75, cy + dir * t * len, 11 * (1.1 - t * 0.5), 7 * (1.1 - t * 0.5));
  for (let x = 0.03; x < 0.93; x += 0.035) pad(W * x, cy + (R() - 0.5) * 6, 14, 6);
  // from the side: crest at the bottom edge of the image (the card's +tilt side), needles hanging away from it
  const sy = H * 0.8;
  for (let t = 0; t <= 1; t += 0.0035) {
    const x = W * (0.02 + t * 0.95), l = 66 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.72)) * (0.6 + R() * 0.5);
    for (let q = 0; q < 1; q += 0.16) needle(x + q * 8, sy - q * l, -Math.PI / 2 + (R() - 0.5) * 1.8, 8 + R() * 9, 0.85);
  }
  for (let x = 0.03; x < 0.95; x += 0.03) pad(W * x, sy + 10 + (R() - 0.5) * 8, 18 * (1.15 - x * 0.5), 10 * (1.15 - x * 0.5));
  return img;
}

/** Dry grass stalks sticking out of the snow. */
export function dryGrass() {
  const W = 256, img = new Img(W, W), R = rng(71);
  for (let k = 0; k < 26; k++) {
    const x0 = W * (0.15 + R() * 0.7), H = W * (0.4 + R() * 0.55), lean = (R() - 0.5) * W * 0.6, c = 0.7 + R() * 0.5;
    for (let t = 0; t <= 1; t += 0.004) img.disc(x0 + lean * t * t, W - 1 - H * t, 1.5 * (1 - t) + 0.5, 0.78 * c, 0.72 * c, 0.56 * c);
    if (R() < 0.5) for (let t = 0.8; t <= 1; t += 0.02) img.disc(x0 + lean * t * t + (R() - 0.5) * 7, W - 1 - H * t, 2.1, 0.84 * c, 0.78 * c, 0.62 * c);
  }
  return img;
}

/** Weathered logs / boards: grain along u. */
export function logWood() {
  const W = 512, H = 256, img = new Img(W, H), hgt = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = (x / W) * 4, v = (y / H) * 8;
      const grain = tileGrain(u, v);
      const crack = smooth(0.8, 0.93, tileGrain(u, v + 3, 91));
      const t = mix(0.2, 0.43, grain) * (1 - crack * 0.6);
      img.set(x, y, t * 0.98, t * 0.82, t * 0.68);
      hgt[y * W + x] = grain * 0.6 - crack * 0.7;
    }
  return { albedo: img, normal: normalMap(hgt, W, H, 3) };
}
const tileGrain = (u, v, seed = 85) => {
  // periodic in u (4) and v (8): anisotropic value noise octaves
  let s = 0, n = 0;
  for (const [fu, fv, a] of [[0.5, 2, 0.35], [1, 5, 0.35], [3, 11, 0.3]]) {
    s += aniso(u * fu, v * fv, seed + fv, 4 * fu, 8 * fv) * a;
    n += a;
  }
  return s / n;
};
const aniso = (x, y, seed, px, py) => {
  const xi = Math.floor(x), yi = Math.floor(y), f = (t) => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi);
  const H = (a, b) => vnoise(((a % px) + px) % px, ((b % py) + py) % py, seed);
  return mix(mix(H(xi, yi), H(xi + 1, yi), u), mix(H(xi, yi + 1), H(xi + 1, yi + 1), u), v);
};

/** Lake ice: R = long fracture lines, G = snow drifted over it, B = milky patches / bubbles. Tileable. */
export function iceMasks() {
  const N = 1024, img = new Img(N, N), R = rng(101);
  // a few generations of wandering cracks that branch
  const line = new Float32Array(N * N);
  const stamp = (x, y, r, v) => {
    for (let yy = Math.floor(y - r - 1); yy <= y + r + 1; yy++)
      for (let xx = Math.floor(x - r - 1); xx <= x + r + 1; xx++) {
        const c = clamp(r + 0.6 - Math.hypot(xx - x, yy - y)) * v, i = (((yy % N) + N) % N) * N + (((xx % N) + N) % N);
        if (c > line[i]) line[i] = c;
      }
  };
  const crack = (x, y, a, len, r, v, depth) => {
        for (let s = 0; s < len; s++) {
      if (R() < 0.022) a += (R() - 0.5) * 0.55; // straight runs between kinks
      x += Math.cos(a);
      y += Math.sin(a);
      stamp(x, y, r * (1 - (s / len) * 0.7), v);
      if (depth > 0 && R() < 0.006) crack(x, y, a + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.8), len * (0.2 + R() * 0.3), r * 0.6, v * 0.8, depth - 1);
    }
  };
  for (let k = 0; k < 17; k++) crack(R() * N, R() * N, R() * 6.283, 500 + R() * 700, 0.5 + R() * R() * 1.2, 0.5 + R() * 0.5, 3);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = (x / N) * 8, v = (y / N) * 8;
      const drift = fbm(u, v, { seed: 103, period: 8, octaves: 5 });
      const milk = fbm(u * 2, v * 2, { seed: 105, period: 16, octaves: 5 });
      img.set(x, y, clamp(line[y * N + x]), clamp((drift - 0.2) / 0.6), clamp((milk - 0.2) / 0.6));
    }
  return img;
}

/** Soft cloud puff (alpha), 4 variants in a row. */
export function mist() {
  const N = 256, img = new Img(N * 4, N);
  for (let k = 0; k < 4; k++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x / N) * 2 - 1, v = (y / N) * 2 - 1;
        const n = fbm((x / N) * 4 + k * 9, (y / N) * 5 + k * 5, { seed: 111, octaves: 6 });
        const d = Math.hypot(u, v * 1.15);
        const a = smooth(0.12, 0.62, (1 - d) * 0.9 + (n - 0.5) * 1.1) * smooth(1, 0.7, Math.max(Math.abs(u), Math.abs(v)));
        const l = mix(0.8, 1, clamp(0.5 - v * 0.6 + (n - 0.5)));
        img.set(x + k * N, y, l, l, l, a);
      }
  return img;
}
