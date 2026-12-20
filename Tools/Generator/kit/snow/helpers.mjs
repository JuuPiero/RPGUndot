// Helpers of the Snow Mountain port (from PiaEngine's sample generators: forest textures, reef rock). CC0.
import { Img } from '../toon/image.mjs';
import { TGeo } from '../toon/models.mjs';
import { cross, norm } from '../toon/glb.mjs';
import { fbm, ridged, mix } from '../toon/noise.mjs';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

/** Tangent-space normal map (OpenGL: +Y up) of a tileable height field. */
export function normalMap(height, w, h, strength) {
  const img = new Img(w, h);
  const at = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      // image rows go down: +v (up) is -y
      const dy = (at(x, y - 1) - at(x, y + 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      img.set(x, y, (-dx / l) * 0.5 + 0.5, (-dy / l) * 0.5 + 0.5, 1 / l * 0.5 + 0.5, 1);
    }
  return img;
}

/** Bark: vertical furrows (u around, v up). */
export function barkTexture(dark = 0) {
  const W = 256, H = 512, hgt = new Float32Array(W * H);
  const img = new Img(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = (x / W) * 8, v = (y / H) * 4;
      const fur = ridged(u * 1.2, v * 0.25, { seed: 101, period: 8 * 1.2, octaves: 4 });
      const n = fbm(u * 2, v * 2, { seed: 103, period: 16, octaves: 3 });
      const g = mix(0.16, 0.34, fur * 0.7 + n * 0.3) * (1 - dark * 0.3);
      img.set(x, y, g * 1.05, g * 0.82, g * 0.6);
      hgt[y * W + x] = fur;
    }
  return { albedo: img, normal: normalMap(hgt, W, H, 4) };
}

/** A rough reef rock: a noisy, flattened sphere (uv: spherical, × tiles), half sunk when placed. */
export function rock(seed, { size = 1, flat = 0.65, tiles = 2 } = {}) {
  const g = new TGeo();
  const W = 22, H = 12;
  const pos = [];
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= W; i++) {
      const th = (j / H) * Math.PI, ph = (i / W) * Math.PI * 2;
      const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      const n = fbm(d[0] * 1.8 + seed, d[2] * 1.8 + d[1] * 1.5, { seed, octaves: 4 });
      const r = size * (0.7 + n * 0.6);
      pos.push([d[0] * r, d[1] * r * flat, d[2] * r]);
    }
  const at = (i, j) => pos[Math.min(H, Math.max(0, j)) * (W + 1) + ((i + W) % W)];
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= W; i++) {
      const p = at(i, j);
      let n = norm(cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1))));
      if (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < 0) n = mul(n, -1);
      if (j === 0) n = [0, 1, 0];
      if (j === H) n = [0, -1, 0];
      g.u2 = [0, 0];
      g.vert(p, n, [(i / W) * tiles * 2, (j / H) * tiles]);
    }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const a = j * (W + 1) + i, b = a + W + 1;
      g.indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return g;
}
