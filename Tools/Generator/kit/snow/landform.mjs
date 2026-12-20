// The landform of the Snow Mountain sample: a 4 x 4 km range around a valley with a frozen lake (world origin = centre,
// metres). The inner 1 x 1 km becomes the Terrain (refined to 1 m), the rest the backdrop mesh — one height field,
// so they meet without a seam.
import { fbm, ridged, clamp, mix, smooth } from '../toon/noise.mjs';
import { streamPower, resample, sampleCubic, droplets } from '../nature/erosion.mjs';

export const DOMAIN = 4096, INNER = 1024, LAKE_Y = 40;
export const LAKE = [-20, 150], LAKE_R = [112, 74];
export const CABIN = [104, 214];
const PEAKS = [
  // x, z, radius, uplift
  [-70, -390, 270, 2.3], [-420, -250, 260, 0.75], [400, -330, 280, 0.9], [-1250, -900, 620, 1.7], [900, -1250, 700, 1.9],
  [-300, -1500, 600, 1.5], [1500, -200, 560, 1.3], [-1500, 300, 560, 1.3], [-700, 620, 330, 0.75], [760, 560, 330, 0.75], [1300, 1200, 600, 1.2], [-1200, 1400, 600, 1.2],
];
/** signed distance-like value of the lake's shore (< 0 = ice) in metres */
export const lakeDist = (x, z) => {
  const dx = (x - LAKE[0]) / LAKE_R[0], dz = (z - LAKE[1]) / LAKE_R[1];
  const wob = (fbm(x / 60 + 9, z / 60 + 4, { seed: 301, octaves: 3 }) - 0.5) * 0.55;
  return (Math.hypot(dx, dz) - 1 + wob) * Math.min(LAKE_R[0], LAKE_R[1]);
};
const valleyX = (z) => 30 * Math.sin(z / 210 + 0.6) + 70 * Math.sin(z / 700);

export function buildLandform({ quick = false, log = () => {} } = {}) {
  const setup = (n) => {
    const cell = DOMAIN / (n - 1), U = new Float32Array(n * n), talus = new Float32Array(n * n), base = new Float32Array(n * n).fill(-1);
    for (let j = 0, i = 0; j < n; j++)
      for (let k = 0; k < n; k++, i++) {
        const x = k * cell - DOMAIN / 2, z = j * cell - DOMAIN / 2;
        const wx = x + (fbm(x / 420, z / 420, { seed: 5 }) - 0.5) * 260, wz = z + (fbm(x / 420 + 31, z / 420, { seed: 7 }) - 0.5) * 260;
        let u = 0.3;
        for (const [px, pz, r, a] of PEAKS) u += a * Math.exp(-((wx - px) ** 2 + (wz - pz) ** 2) / (r * r));
        u *= 0.65 + 0.7 * fbm(x / 160, z / 160, { seed: 11, octaves: 4 });
        // the valley: from the lake south out of the map
        const dv = z > LAKE[1] - 40 ? Math.abs(x - valleyX(z)) : Math.hypot(x - valleyX(LAKE[1]), z - LAKE[1] + 40);
        U[i] = u * smooth(70, 330, dv) + 0.02;
        talus[i] = mix(0.62, 1.15, fbm(x / 240, z / 240, { seed: 13, octaves: 3 })) * (0.85 + 0.3 * ridged(x / 45, z / 45, { seed: 17, octaves: 2 }));
        if (lakeDist(x, z) < 0) base[i] = LAKE_Y;
        else if (z > LAKE[1] + 60 && dv < 22) base[i] = LAKE_Y - 3 - (z - LAKE[1]) * 0.006;
        else if (j === 0 || k === 0 || j === n - 1 || k === n - 1) base[i] = 60;
      }
    return { cell, U, talus, base };
  };
  let n = 257;
  let h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) h[j * n + k] = LAKE_Y + fbm(k / 11, j / 11, { seed: 3 }) * 25;
  const run = (m, steps, K) => {
    if (m !== n) h = resample(h, n, m);
    n = m;
    const s = setup(n);
    for (let i = 0; i < s.U.length; i++) s.U[i] *= 1.6;
    streamPower(h, n, s.cell, { ...s, K, steps });
    log(`erosion ${n}`);
  };
  run(257, 260, 0.03);
  run(513, 90, 0.03);
  if (!quick) run(1025, 50, 0.03);
  return { macro: h, n, cell: DOMAIN / (n - 1) };
}

/**
 * Height of the macro landform at world x, z. The erosion grid drains in eight directions, so long valleys and ridges
 * run dead straight: a domain warp bends them (not around the lake and the cabin, whose places are fixed).
 */
export const macroAt = (lf, x, z) => {
  const k = smooth(170, 430, Math.hypot(x - LAKE[0] - 40, z - LAKE[1] - 20));
  if (k > 0) {
    const a = fbm(x / 330 + 50, z / 330, { seed: 61, octaves: 2 }) - 0.5, b = fbm(x / 330, z / 330 + 50, { seed: 63, octaves: 2 }) - 0.5;
    x += a * 270 * k;
    z += b * 270 * k;
  }
  return sampleCubic(lf.macro, lf.n, (x + DOMAIN / 2) / lf.cell, (z + DOMAIN / 2) / lf.cell);
};

/** The inner kilometre at `res` x `res`: rock detail on the steep parts, gullies, snow fans; equal to the macro landform at its borders. */
export function refine(lf, res, { quick = false } = {}) {
  const cell = INNER / (res - 1), h = new Float32Array(res * res), flow = new Float32Array(res * res), base = new Float32Array(res * res);
  for (let j = 0, i = 0; j < res; j++)
    for (let k = 0; k < res; k++, i++) {
      const x = k * cell - INNER / 2, z = j * cell - INNER / 2;
      base[i] = macroAt(lf, x, z);
    }
  for (let j = 0, i = 0; j < res; j++)
    for (let k = 0; k < res; k++, i++) {
      const x = k * cell - INNER / 2, z = j * cell - INNER / 2;
      const gx = (base[j * res + Math.min(res - 1, k + 2)] - base[j * res + Math.max(0, k - 2)]) / (4 * cell);
      const gz = (base[Math.min(res - 1, j + 2) * res + k] - base[Math.max(0, j - 2) * res + k]) / (4 * cell);
      const steep = smooth(0.45, 1.0, Math.hypot(gx, gz));
      const wx = x + fbm(x / 30, z / 30, { seed: 41 }) * 14;
      const rock = (ridged(wx / 46, z / 46, { seed: 43, octaves: 5 }) - 0.55) * 26 * steep;
      const soft = (fbm(x / 38, z / 38, { seed: 47, octaves: 3 }) - 0.5) * 5 * (1 - steep);
      const edge = smooth(0, 28, INNER / 2 - Math.max(Math.abs(x), Math.abs(z)));
      h[i] = base[i] + (rock + soft) * edge * smooth(4, 40, lakeDist(x, z));
    }
  droplets(h, res, { count: quick ? 60000 : 300000, seed: 9, flow });
  for (let j = 0, i = 0; j < res; j++)
    for (let k = 0; k < res; k++, i++) {
      const x = k * cell - INNER / 2, z = j * cell - INNER / 2;
      const edge = smooth(0, 28, INNER / 2 - Math.max(Math.abs(x), Math.abs(z)));
      h[i] = mix(base[i], h[i], edge);
    }
  return { h, flow };
}
void clamp;
