// Painted textures of the medieval props: lime plaster, ashlar masonry, slate and thatch roofs, oak timber, cobbles, and the
// heraldic cloth of banners (the Frost Regent's black and silver, Aldmere's crimson and gold). Tileable, with normal maps.
import { ground } from '../nature/textures.mjs';
import { Img } from '../toon/image.mjs';
import { clamp, fbm, mix, rng, smooth, vnoise } from '../toon/noise.mjs';

const P = 8;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Lime plaster: off-white, stained near the bottom of each tile (rain), patches showing the stone behind. */
export const plaster = () =>
  ground((u, v) => {
    const n = fbm(u, v, { seed: 401, period: P, octaves: 5 });
    const g = vnoise(u * 30, v * 30, 403, P * 30);
    const patch = smooth(0.66, 0.72, fbm(u * 0.8 + 3, v * 0.8, { seed: 405, period: P * 0.8, octaves: 4 }));
    const c = mix3([0.78, 0.74, 0.66], [0.9, 0.87, 0.8], n * 0.85 + g * 0.15);
    const s = mix3(c, [0.52, 0.47, 0.42], patch);
    return [...s, n * 0.3 + g * 0.05 - patch * 0.4];
  }, 2.5);

/** Ashlar: courses of cut stone blocks with mortar joints (u along the course). */
export const ashlar = (tint = [1, 1, 1]) =>
  ground((u, v) => {
    const rows = 2.5;
    const r = Math.floor(v * rows);
    const fv = v * rows - r;
    const off = (r % 2) * 0.5;
    const bu = u * 1.25 + off + vnoise(r, 1, 411) * 0.3;
    const b = Math.floor(bu);
    const fu = bu - b;
    const joint = smooth(0, 0.045, Math.min(fv, 1 - fv)) * smooth(0, 0.035, Math.min(fu, 1 - fu));
    const n = fbm(u * 2, v * 2, { seed: 413, period: P * 2, octaves: 4 });
    const k = 0.78 + 0.3 * vnoise(b * 7.1, r * 3.3, 415);
    const moss = smooth(0.62, 0.78, fbm(u * 0.7, v * 0.7, { seed: 417, period: P * 0.7, octaves: 3 })) * 0.5;
    let c = mix3([0.4, 0.39, 0.37], [0.62, 0.6, 0.56], n);
    c = mix3(c, [0.3, 0.36, 0.2], moss);
    c = c.map((x, i) => x * k * tint[i] * mix(0.45, 1, joint));
    return [...c, joint * 0.8 + n * 0.25];
  }, 3.5);

/** Slate roof tiles, rows along u. */
export const slate = () =>
  ground((u, v) => {
    const rows = 5;
    const r = Math.floor(v * rows);
    const fv = v * rows - r;
    const bu = u * 2.4 + (r % 2) * 0.5;
    const b = Math.floor(bu);
    const fu = bu - b;
    const edge = smooth(0, 0.08, fu) * smooth(1, 0.9, fu);
    const n = fbm(u * 3, v * 3, { seed: 421, period: P * 3, octaves: 3 });
    const k = 0.75 + 0.35 * vnoise(b * 3.1, r * 5.7, 423);
    const c = mix3([0.16, 0.17, 0.2], [0.3, 0.31, 0.35], n).map((x) => x * k * mix(0.5, 1, edge) * mix(1, 0.7, fv));
    return [...c, fv * 0.6 + edge * 0.3];
  }, 3);

/** Weathered straw thatch, strands along v. */
export const thatch = () =>
  ground((u, v) => {
    const s = fbm(u * 18, v * 1.2, { seed: 431, period: P * 18, octaves: 4 });
    const n = fbm(u, v, { seed: 433, period: P, octaves: 4 });
    const layer = (v * 4) % 1;
    const c = mix3([0.33, 0.25, 0.14], [0.66, 0.53, 0.32], s * 0.7 + n * 0.3).map((x) => x * mix(0.65, 1, layer));
    return [...mix3(c, [0.28, 0.3, 0.18], smooth(0.6, 0.75, n) * 0.5), s * 0.6 + layer * 0.4];
  }, 4);

/** Dark oak timber, grain along u. */
export const timber = () =>
  ground((u, v) => {
    const g = fbm(u * 0.6, v * 9, { seed: 441, period: P * 0.6, octaves: 5 });
    const c = mix3([0.13, 0.09, 0.06], [0.3, 0.21, 0.14], g);
    return [...c, g * 0.5];
  }, 2);

/** Rounded cobbles with dirt between. */
export const cobbles = () =>
  ground((u, v) => {
    const s = 3.2;
    let best = 9;
    let second = 9;
    let id = 0;
    const cu = Math.floor(u * s);
    const cv = Math.floor(v * s);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const x = cu + a;
        const y = cv + b;
        const px = x + vnoise(x * 1.7, y * 2.3, 451, P * s);
        const py = y + vnoise(x * 3.1, y * 1.3, 453, P * s);
        const d = Math.hypot(u * s - px, v * s - py);
        if (d < best) {
          second = best;
          best = d;
          id = x * 31 + y * 17;
        } else if (d < second) second = d;
      }
    const e = smooth(0, 0.22, second - best);
    const k = 0.7 + 0.4 * vnoise(id, 7, 455);
    const n = fbm(u * 4, v * 4, { seed: 457, period: P * 4, octaves: 3 });
    const c = mix3([0.2, 0.17, 0.13], mix3([0.42, 0.4, 0.37], [0.56, 0.53, 0.48], n).map((x) => x * k), e);
    return [...c, e * (1 - best * 0.6)];
  }, 4);

// ---- heraldry -----------------------------------------------------------------------------------------------------------

/** Cloth texture (straight alpha) of a banner: field, border, a charge (crown / tower / snowflake / sun), fabric weave. */
export function bannerCloth({ field, border, charge, device = 'crown' }, W = 128, H = 256) {
  const img = new Img(W, H);
  const R = rng(461);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      const weave = 0.92 + 0.08 * ((x + y) % 2) + (fbm(u * 6, v * 12, { seed: 463, octaves: 3 }) - 0.5) * 0.18;
      const edge = Math.min(u, 1 - u, v) < 0.06;
      const c = edge ? border : field;
      img.set(x, y, c[0] * weave, c[1] * weave, c[2] * weave, 1);
    }
  const cx = W / 2;
  const cy = H * 0.42;
  const put = (x, y, r) => img.disc(x, y, r, charge[0], charge[1], charge[2]);
  if (device === 'crown') {
    for (let x = -30; x <= 30; x++) for (let y = 0; y < 14; y++) put(cx + x, cy + y, 1);
    for (const [px, h] of [[-28, 26], [-14, 18], [0, 34], [14, 18], [28, 26]]) {
      for (let k = 0; k < h; k++) put(cx + px * (1 - k / h / 3), cy - k, 3.2 * (1 - k / h) + 1);
      put(cx + px, cy - h, 4.5);
    }
  } else if (device === 'tower') {
    for (let x = -18; x <= 18; x++) for (let y = -30; y < 34; y++) put(cx + x, cy + y, 1);
    for (const px of [-18, -6, 6, 18]) for (let y = -42; y < -30; y++) put(cx + px, cy + y, 3.5);
  } else if (device === 'flake') {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      for (let t = 0; t < 40; t++) {
        put(cx + Math.cos(a) * t, cy + Math.sin(a) * t, 2.2);
        if (t === 18 || t === 28) for (const s of [-1, 1]) for (let q = 0; q < 9; q++) put(cx + Math.cos(a) * t + Math.cos(a + s * 0.9) * q, cy + Math.sin(a) * t + Math.sin(a + s * 0.9) * q, 1.6);
      }
    }
  } else if (device === 'sun') {
    put(cx, cy, 18);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      for (let t = 22; t < 38; t++) put(cx + Math.cos(a) * t, cy + Math.sin(a) * t, 2.8 * (1 - (t - 22) / 18) + 0.6);
    }
  }
  void R;
  return img;
}
