// Procedural textures of the realistic nature samples: tileable ground layers with normal maps (soil, rock, sand, gravel,
// leaf litter), foliage cards (needles, leaves, palm fronds, grass, reeds, shrubs), barks, clouds, water. CC0.
import { Img } from '../toon/image.mjs';
import { clamp, fbm, mix, ridged, rng, smooth, vnoise } from '../toon/noise.mjs';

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

const S = 512;
const P = 8; // noise period (cells over the texture) for tiling

/** Grey rock with cracks and lichen. */
export function rockGround() {
  const img = new Img(S, S), hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * P, v = (y / S) * P;
      const r = ridged(u * 1.5, v * 1.5, { seed: 61, period: P * 1.5, octaves: 5 });
      const n = fbm(u * 3, v * 3, { seed: 63, period: P * 3, octaves: 4 });
      const lichen = smooth(0.6, 0.75, fbm(u * 2, v * 2, { seed: 65, period: P * 2 }));
      const g = mix(0.32, 0.55, n) * (0.55 + r * 0.45);
      img.set(x, y, mix(g, 0.42, lichen * 0.5), mix(g, 0.46, lichen * 0.5), mix(g * 1.02, 0.25, lichen * 0.5));
      hgt[y * S + x] = r * 0.7 + n * 0.3;
    }
  return { albedo: img, normal: normalMap(hgt, S, S, 5) };
}

/** Conifer branch card: a twig along +x with dense needles (texture u = along the branch). */
export function needleCard() {
  const W = 512, H = 256;
  const img = new Img(W, H);
  const R = rng(13);
  const mainY = H / 2;
  // sub-branches
  for (let b = 0; b < 16; b++) {
    const x0 = W * (0.05 + (b / 16) * 0.85);
    const dir = b % 2 ? 1 : -1;
    const len = H * (0.42 * (1 - b / 20) + 0.08) * (0.8 + R() * 0.4);
    const ang = (dir * (0.55 + R() * 0.3));
    for (let t = 0; t <= 1; t += 0.01) {
      const px = x0 + Math.cos(ang) * 0 + t * len * 0.55, py = mainY + dir * t * len;
      for (let k = 0; k < 6; k++) {
        const na = ang + (R() - 0.5) * 2.4;
        const nl = 10 + R() * 8;
        for (let q = 0; q <= 1; q += 0.12) img.disc(px + Math.cos(na) * nl * q, py + Math.sin(na) * nl * q * dir, 1.9, 0.11 + R() * 0.08, 0.2 + R() * 0.12, 0.09 + R() * 0.05, 0.95);
      }
    }
  }
  for (let t = 0; t <= 1; t += 0.002) img.disc(W * 0.02 + t * W * 0.95, mainY, 3 * (1 - t) + 1, 0.22, 0.15, 0.08, 1);
  for (let t = 0; t <= 1; t += 0.003) {
    const px = W * 0.02 + t * W * 0.95;
    for (let k = 0; k < 3; k++) {
      const na = (R() - 0.5) * Math.PI * 2, nl = 12 + R() * 10;
      for (let q = 0; q <= 1; q += 0.12) img.disc(px + Math.cos(na) * nl * q, mainY + Math.sin(na) * nl * q, 1.3, 0.06 + R() * 0.06, 0.22 + R() * 0.15, 0.09, 0.95);
    }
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


const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Fills a tileable S x S texture from (u, v in noise cells) → [r, g, b, height]; returns albedo + normal map. */
export function ground(fn, strength, s = S) {
  const img = new Img(s, s), hgt = new Float32Array(s * s);
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const [r, g, b, h] = fn((x / s) * P, (y / s) * P);
      img.set(x, y, r, g, b);
      hgt[y * s + x] = h;
    }
  return { albedo: img, normal: normalMap(hgt, s, s, strength), height: hgt };
}

/** Wind-rippled sand. */
export const sand = () =>
  ground((u, v) => {
    const w = fbm(u, v, { seed: 201, period: P, octaves: 3 });
    const r = 0.5 + 0.5 * Math.sin((v + w) * Math.PI * 8);
    const g = vnoise(u * 32, v * 32, 205, P * 32), n = fbm(u * 2, v * 2, { seed: 207, period: P * 2, octaves: 4 });
    const t = r * 0.35 + n * 0.5 + g * 0.15;
    const c = mix3([0.66, 0.44, 0.3], [0.86, 0.64, 0.45], t);
    return [...c, Math.pow(r, 1.6) * 0.5 + g * 0.06 + n * 0.3];
  }, 3);

/** Cracked desert floor with pebbles. */
export function desertGround() {
  const o = ground((u, v) => {
    const n = fbm(u * 2, v * 2, { seed: 211, period: P * 2, octaves: 5 }), g = vnoise(u * 32, v * 32, 213, P * 32);
    const c = mix3([0.48, 0.28, 0.18], [0.7, 0.45, 0.3], n * 0.8 + g * 0.2);
    return [...c, n * 0.5 + g * 0.12];
  }, 2.4);
  stones(o, 1500, 215, (R) => { const t = R(); return mix3([0.42, 0.25, 0.18], [0.74, 0.55, 0.42], t); }, 1, 4.5);
  return { albedo: o.albedo, normal: normalMap(o.height, S, S, 2.4) };
}
/** Scatters round stones over a ground (colour + height). */
function stones(o, count, seed, color, r0, r1) {
  const R = rng(seed);
  for (let k = 0; k < count; k++) {
    const cx = R() * S, cy = R() * S, rad = r0 + R() * R() * (r1 - r0), c = color(R);
    o.albedo.disc(cx + rad * 0.25, cy + rad * 0.3, rad * 1.15, c[0] * 0.35, c[1] * 0.35, c[2] * 0.35, 0.6, true);
    o.albedo.disc(cx, cy, rad, c[0], c[1], c[2], 1, true);
    o.albedo.disc(cx - rad * 0.25, cy - rad * 0.3, rad * 0.55, c[0] * 1.15, c[1] * 1.15, c[2] * 1.15, 0.6, true);
    for (let yy = -Math.ceil(rad); yy <= rad; yy++)
      for (let xx = -Math.ceil(rad); xx <= rad; xx++) {
        const d = Math.hypot(xx, yy) / rad;
        if (d > 1) continue;
        o.height[((((cy + yy) | 0) % S + S) % S) * S + ((((cx + xx) | 0) % S + S) % S)] += Math.sqrt(1 - d * d) * Math.min(0.6, rad * 0.12);
      }
  }
}
/** River / lake shore pebbles. */
export function pebbles() {
  const o = ground((u, v) => { const n = fbm(u * 3, v * 3, { seed: 221, period: P * 3, octaves: 4 }); return [mix(0.2, 0.32, n), mix(0.17, 0.27, n), mix(0.13, 0.21, n), n * 0.2]; }, 2);
  stones(o, 2600, 223, (R) => { const g = 0.28 + R() * 0.32, w = R() * 0.08; return [g + w, g, g - w * 0.8]; }, 3, 13);
  return { albedo: o.albedo, normal: normalMap(o.height, S, S, 2.6) };
}
/** Rock face for side projections: blocky horizontal beds with vertical joints; the colour is near white (tinted by strata). */
export const rockFace = () =>
  ground((u, v) => {
    const w = fbm(u, v, { seed: 231, period: P, octaves: 4 });
    const bed = fbm(u, v * 6, { seed: 235, period: P, octaves: 3 });
    const joint = ridged(u * 2, v * 0.5, { seed: 237, period: P / 2, octaves: 3 });
    const f = fbm(u * 6, v * 6, { seed: 239, period: P * 6, octaves: 3 });
    const crack = smooth(0.86, 0.97, joint);
    const h = bed * 0.75 + f * 0.25 - crack * 0.35 + w * 0.3;
    const t = clamp(0.5 + (bed - 0.5) * 0.9 + (f - 0.5) * 0.5 + (w - 0.5) * 0.5 - crack * 0.4);
    return [mix(0.5, 0.98, t), mix(0.47, 0.96, t), mix(0.45, 0.94, t), h];
  }, 5);
/** Sandstone strata colours along v (world height), slight variation along u. */
export function strata() {
  const W = 128, H = 1024, img = new Img(W, H), R = rng(241);
  const palette = [[0.65, 0.4, 0.29], [0.72, 0.48, 0.35], [0.78, 0.57, 0.43], [0.6, 0.35, 0.26], [0.84, 0.68, 0.53], [0.69, 0.44, 0.32], [0.57, 0.35, 0.29], [0.75, 0.52, 0.38]];
  const bands = [];
  for (let y = 0; y < H; ) { const h = 10 + R() * R() * 90; bands.push([y, h, palette[Math.floor(R() * palette.length)], 0.92 + R() * 0.14]); y += h; }
  for (let x = 0; x < W; x++)
    for (let y = 0; y < H; y++) {
      const yy = (y + (fbm((x / W) * 4, y / 60, { seed: 243, octaves: 3, period: 0 }) - 0.5) * 8 + H) % H;
      let i = bands.findIndex(([a, h]) => yy >= a && yy < a + h);
      if (i < 0) i = bands.length - 1;
      const [a, h, c, k] = bands[i], n = bands[(i + 1) % bands.length];
      const t = smooth(0.7, 1, (yy - a) / h) * 0.8, fine = 0.93 + 0.14 * vnoise(x / 30, yy / 2.2, 245);
      const q = mix3(c, n[2], t);
      img.set(x, y, q[0] * k * fine, q[1] * k * fine, q[2] * k * fine);
    }
  return img;
}

/** One pointed leaf at (cx, cy), direction `a`. */
function leaf(img, cx, cy, a, len, wid, c, wrap = false, hgt = null) {
  for (let t = -1; t <= 1; t += 1.6 / len) {
    const w = wid * Math.pow(Math.max(0, 1 - t * t), 0.75) * (1 - t * 0.25);
    const x = cx + Math.cos(a) * len * t * 0.5, y = cy + Math.sin(a) * len * t * 0.5;
    const k = 0.88 + 0.2 * (t * 0.5 + 0.5);
    img.disc(x, y, Math.max(0.5, w * 0.5), c[0] * k, c[1] * k, c[2] * k, 1, wrap);
    if (hgt) hgt[((((y | 0) % S) + S) % S) * S + (((x | 0) % S) + S) % S] += 0.3;
  }
  for (let t = -0.9; t <= 0.9; t += 2 / len) img.disc(cx + Math.cos(a) * len * t * 0.5, cy + Math.sin(a) * len * t * 0.5, 0.7, c[0] * 0.7, c[1] * 0.66, c[2] * 0.6, 0.6, wrap);
}
const AUTUMN = [[0.82, 0.5, 0.1], [0.76, 0.33, 0.07], [0.62, 0.18, 0.06], [0.86, 0.66, 0.18], [0.5, 0.29, 0.12], [0.42, 0.24, 0.13]];
/** Forest floor covered in fallen autumn leaves. */
export function leafLitter() {
  const o = ground((u, v) => { const n = fbm(u * 2, v * 2, { seed: 251, period: P * 2, octaves: 4 }); return [mix(0.12, 0.24, n), mix(0.08, 0.16, n), mix(0.05, 0.09, n), n * 0.3]; }, 2);
  const R = rng(253);
  for (let k = 0; k < 2600; k++) {
    const c = AUTUMN[Math.floor(R() * AUTUMN.length)], s = 0.42 + R() * 0.5 * (0.5 + k / 2600), g = R() * 0.12;
    leaf(o.albedo, R() * S, R() * S, R() * 6.3, 11 + R() * 10, 6 + R() * 4, mix3(c, [0.4, 0.27, 0.15], 0.3).map((v) => v * s + g * 0.2), true, o.height);
  }
  return { albedo: o.albedo, normal: normalMap(o.height, S, S, 1.6) };
}
/** Sun-bleached autumn meadow. */
export const goldenGrass = () =>
  ground((u, v) => {
    const b = vnoise(u * 32, v * 8, 261, P * 8) * 0.6 + vnoise(u * 8, v * 32, 263, P * 8) * 0.4, n = fbm(u, v, { seed: 265, period: P, octaves: 4 }), f = fbm(u * 8, v * 8, { seed: 267, period: P * 8, octaves: 2 });
    const t = clamp(b * 0.6 + f * 0.4);
    return [...mix3(mix3([0.2, 0.17, 0.06], [0.52, 0.42, 0.18], t), mix3([0.12, 0.16, 0.04], [0.34, 0.4, 0.13], t), smooth(0.42, 0.66, n)), t];
  }, 2.4);
/** Tree crowns seen from a distance (the far hills): blobs in autumn colours between dark conifers. */
export function canopy() {
  const img = new Img(S, S), hgt = new Float32Array(S * S), R = rng(271);
  for (let i = 0; i < S * S; i++) img.set(i % S, (i / S) | 0, 0.06, 0.07, 0.04);
  for (let k = 0; k < 2600; k++) {
    const x = R() * S, y = R() * S, r = 5 + R() * 6, dark = fbm((x / S) * 4, (y / S) * 4, { seed: 273, period: 4, octaves: 3 }) + (R() - 0.5) * 0.3 > 0.55;
    const c = dark ? mix3([0.06, 0.12, 0.06], [0.12, 0.2, 0.09], R()) : mix3(AUTUMN[Math.floor(R() * 4)], [0.35, 0.36, 0.1], R() * 0.6);
    img.disc(x, y, r, c[0] * 0.45, c[1] * 0.42, c[2] * 0.42, 1, true);
    img.disc(x - r * 0.15, y - r * 0.2, r * 0.75, c[0] * 0.75, c[1] * 0.75, c[2] * 0.75, 1, true);
    img.disc(x - r * 0.25, y - r * 0.3, r * 0.4, c[0], c[1], c[2], 0.8, true);
    for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) { const d = Math.hypot(xx, yy) / r; if (d < 1) { const j = ((((y + yy) | 0) + S) % S) * S + ((((x + xx) | 0) + S) % S); hgt[j] = Math.max(hgt[j], Math.sqrt(1 - d * d) * (0.6 + R() * 0.02)); } }
  }
  return { albedo: img, normal: normalMap(hgt, S, S, 2.5) };
}

/** A cluster of leaves in light neutral tones: the material tints it (yellow, orange, red, green). */
export function leafCluster(seed, count = 260) {
  const W = 512, img = new Img(W, W), R = rng(seed);
  for (let k = 0; k < 14; k++) { // twigs
    const a = R() * 6.3;
    for (let t = 0; t < 1; t += 0.01) img.disc(W / 2 + Math.cos(a + t * 0.4) * t * W * 0.38, W / 2 + Math.sin(a + t * 0.4) * t * W * 0.38, 2.2 * (1 - t) + 0.6, 0.22, 0.17, 0.13, 1);
  }
  for (let k = 0; k < count; k++) {
    const a = R() * 6.3, rr = Math.pow(R(), 0.6) * W * 0.43, g = 0.5 + 0.5 * R() * (0.35 + (0.65 * k) / count) + (k / count) * 0.1;
    leaf(img, W / 2 + Math.cos(a) * rr, W / 2 + Math.sin(a) * rr, a + (R() - 0.5) * 1.6, 25 + R() * 17, 15 + R() * 8, [g, g * (0.9 + R() * 0.08), g * (0.78 + R() * 0.1)]);
  }
  return img;
}
/** Feather palm frond: leaflets on both sides of the rib; image bottom = base. */
export function palmFrond() {
  const W = 256, H = 1024, img = new Img(W, H), R = rng(281);
  for (let i = 0; i < 150; i++) {
    const v = 0.08 + (i / 150) * 0.9, y = H - v * H, len = W * 0.47 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.86)), 0.6);
    for (const s of [-1, 1]) {
      const g = 0.75 + R() * 0.35, dry = R() < 0.1 ? 1 : 0, tip = 60 + R() * 30;
      for (let t = 0; t <= 1; t += 0.012) {
        const c = mix3(mix3([0.16, 0.25, 0.09], [0.36, 0.44, 0.17], t), [0.6, 0.48, 0.25], dry * 0.8 + smooth(0.8, 1, t) * 0.4);
        img.disc(W / 2 + s * len * t, y - tip * t * (1 - t * 0.35), 3.3 * Math.pow(1 - t, 0.6) + 0.5, c[0] * g, c[1] * g, c[2] * g, 1);
      }
    }
  }
  for (let y = 0; y < H; y++) img.disc(W / 2, y, 1.5 + (y / H) * 3, 0.46, 0.43, 0.2, 1);
  return img;
}
/** Palm trunk: rings of old leaf bases. */
export const palmBark = () =>
  ground((u, v) => {
    const r = (v * 1.5 + vnoise(u, v * 1.5, 293, P) * 0.15) % 1, n = fbm(u * 4, v * 2, { seed: 291, period: P * 2, octaves: 4 });
    const t = smooth(0, 0.25, r) * smooth(1, 0.7, r) * 0.6 + n * 0.4;
    return [...mix3([0.2, 0.14, 0.1], [0.52, 0.42, 0.32], t), t];
  }, 4, 256);
/** White birch bark with dark lenticels. */
export function birchBark() {
  const o = ground((u, v) => { const n = fbm(u * 1, v * 4, { seed: 301, period: P, octaves: 4 }), k = smooth(0.66, 0.74, fbm(u, v * 2, { seed: 303, period: P, octaves: 3 })); const c = mix3([0.62, 0.59, 0.54], [0.88, 0.86, 0.81], n); return [...mix3(c, [0.13, 0.11, 0.1], k), n * 0.3 - k * 0.4]; }, 2.5, 256);
  const R = rng(305);
  for (let k = 0; k < 130; k++) { const x = R() * 256, y = R() * 256, l = 4 + R() * 16; for (let t = -1; t < 1; t += 0.08) o.albedo.disc(x + t * l, y, 1.2 * (1 - t * t) + 0.2, 0.16, 0.13, 0.12, 0.9, true); }
  return o;
}
/** Saguaro skin: vertical ribs (u = around, 16 ribs) with rows of pale spines. */
export function cactusSkin() {
  const W = 512, H = 256, img = new Img(W, H), hgt = new Float32Array(W * H), R = rng(311);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const r = Math.abs((((x / W) * 16) % 1) - 0.5) * 2, n = fbm((x / W) * 16, (y / H) * 8, { seed: 313, period: 16, octaves: 3 });
      const c = mix3([0.08, 0.14, 0.06], [0.3, 0.38, 0.19], smooth(0.1, 1, 1 - r) * 0.8 + n * 0.25);
      img.set(x, y, ...c);
      hgt[y * W + x] = Math.sqrt(1 - r * r) * 1.4 + n * 0.1;
    }
  for (let k = 0; k < 16; k++) for (let y = 6; y < H; y += 16) for (let q = 0; q < 7; q++) { const a = R() * 6.3, x = (k + 0.5) * 32; for (let t = 0; t < 8; t++) img.disc(x + Math.cos(a) * t, y + Math.sin(a) * t, 0.6, 0.78, 0.7, 0.5, 0.8, true); }
  return { albedo: img, normal: normalMap(hgt, W, H, 3) };
}
/** Grass / reed blades in a colour range (image bottom = root). `seeds` adds feathery heads. */
export function blades(seed, { count = 34, tall = 1, width = 3, root = [0.12, 0.1, 0.04], tip = [0.6, 0.5, 0.22], heads = 0, lean = 0.4 } = {}) {
  const W = 256, img = new Img(W, W), R = rng(seed);
  for (let k = 0; k < count; k++) {
    const x0 = W * (0.12 + R() * 0.76), h = W * (0.45 + R() * 0.5) * tall, l = (R() - 0.5) * W * lean, g = 0.75 + R() * 0.45, w = width * (0.6 + R() * 0.7);
    for (let t = 0; t <= 1; t += 0.004) { const c = mix3(root, tip, t).map((v) => v * g); img.disc(x0 + l * t * t, W - 1 - h * t, w * (1 - t) + 0.45, ...c, 1); }
    if (k < heads) for (let t = 0.82; t <= 1.08; t += 0.006) for (const s of [-1, 1]) { const q = (1.08 - t) * 9 + 0.6; img.disc(x0 + l * t * t + s * R() * q, W - 1 - h * t, 1.3, 0.7 * g, 0.56 * g, 0.36 * g, 0.9); }
  }
  return img;
}
/** Dry desert shrub: branching twigs with small grey-green leaves. */
export function shrub(seed, leafColor = [0.42, 0.44, 0.28], density = 1) {
  const W = 512, img = new Img(W, W), R = rng(seed);
  const grow = (x, y, a, l, w, d) => {
    let px = x, py = y;
    for (let t = 0; t < l; t += 2) { a += (R() - 0.5) * 0.16; px += Math.cos(a) * 2; py += Math.sin(a) * 2; const g = 0.8 + R() * 0.4; img.disc(px, py, Math.max(0.7, w * (1 - t / l) + 0.6), 0.34 * g, 0.26 * g, 0.19 * g, 1); if (d < 2 && R() < 0.3 * density) { const s = 0.75 + R() * 0.5; leaf(img, px + (R() - 0.5) * 16, py + (R() - 0.5) * 16, R() * 6.3, 9 + R() * 8, 4 + R() * 3, leafColor.map((v) => v * s)); } }
    if (d > 0) for (let k = 0; k < 3; k++) grow(px, py, a + (R() - 0.5) * 1.5, l * 0.62, w * 0.6, d - 1);
  };
  for (let k = 0; k < 11; k++) grow(W / 2 + (R() - 0.5) * 70, W - 2, -Math.PI / 2 + (k / 10 - 0.5) * 2.2, 120 + R() * 60, 3.5, 3);
  return img;
}
/** A handful of fallen leaves seen from above. */
export function fallenLeaves() {
  const W = 256, img = new Img(W, W), R = rng(331);
  for (let k = 0; k < 16; k++) leaf(img, W * (0.12 + R() * 0.76), W * (0.12 + R() * 0.76), R() * 6.3, 30 + R() * 18, 18 + R() * 8, AUTUMN[Math.floor(R() * 4)]);
  return img;
}
/** Tileable cloud noise: r = billowy density, g = wispy streaks, b = fine detail. */
export function cloudNoise() {
  const N = 512, img = new Img(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = (x / N) * 4, v = (y / N) * 4;
      const wx = fbm(u, v, { seed: 341, period: 4, octaves: 4 }), wy = fbm(u, v, { seed: 343, period: 4, octaves: 4 });
      const a = fbm(u + wx * 0.9, v + wy * 0.9, { seed: 345, period: 4, octaves: 7 });
      const b = fbm(u + wy * 1.6, v * 4 + wx * 1.6, { seed: 347, period: 4, octaves: 6 });
      img.set(x, y, clamp((a - 0.2) * 1.65), clamp((b - 0.2) * 1.65), fbm(u * 6, v * 6, { seed: 349, period: 24, octaves: 4 }));
    }
  return img;
}
/** Tileable water normal map: crossing wavelets. */
export function waterNormal() {
  const N = 256, h = new Float32Array(N * N), R = rng(351), W = [];
  for (let k = 0; k < 26; k++) { const a = R() * 6.3, f = 2 + Math.floor(R() * 12); W.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), R() * 6.3, 1 / (1 + f * 0.6)]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [fx, fy, p, a] of W) s += Math.sin(((x * fx + y * fy) / N) * Math.PI * 2 + p) * a; h[y * N + x] = s * 0.35; }
  return normalMap(h, N, N, 3);
}
/** Weathered planks along u. */
export const planks = () =>
  ground((u, v) => {
    const b = Math.floor(v), f = v - b, g = fbm(u * 0.5 + b * 3.7, v * 6, { seed: 361, octaves: 4 }), k = 0.8 + 0.35 * vnoise(b, 3, 363), gap = smooth(0, 0.06, Math.min(f, 1 - f));
    const c = mix3([0.22, 0.16, 0.11], [0.5, 0.39, 0.28], g);
    return [c[0] * k * gap, c[1] * k * gap, c[2] * k * gap, g * 0.4 + gap];
  }, 3);
/** Sun-baked adobe plaster. */
export const adobe = () => ground((u, v) => { const n = fbm(u * 1, v * 1, { seed: 371, period: P, octaves: 5 }), g = vnoise(u * 24, v * 24, 373, P * 24); return [...mix3([0.6, 0.4, 0.27], [0.8, 0.59, 0.42], n * 0.8 + g * 0.2), n * 0.6 + g * 0.12]; }, 2);
/** One leaf (tinted by the material). */
export function singleLeaf() {
  const img = new Img(64, 64);
  leaf(img, 32, 32, 0.8, 56, 34, [0.95, 0.9, 0.8]);
  return img;
}
