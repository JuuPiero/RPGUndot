// Float RGBA image for the painted textures of the toon samples: blending, anti-aliased discs, PNG bytes. CC0.
import { EncodePng } from '@undot-gen/MaterialSamples';
import { clamp } from './noise.mjs';

export class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Float32Array(w * h * 4);
  }
  set(x, y, r, g, b, a = 1) {
    const i = (y * this.w + x) * 4;
    this.d[i] = r;
    this.d[i + 1] = g;
    this.d[i + 2] = b;
    this.d[i + 3] = a;
  }
  /** Straight-alpha "over" blend of a color with coverage `cov` at a pixel (wraps when `wrap`). */
  blend(x, y, r, g, b, cov, wrap = false) {
    if (wrap) {
      x = ((x % this.w) + this.w) % this.w;
      y = ((y % this.h) + this.h) % this.h;
    } else if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.d;
    const a0 = d[i + 3], a = cov + a0 * (1 - cov);
    if (a <= 0) return;
    d[i] = (r * cov + d[i] * a0 * (1 - cov)) / a;
    d[i + 1] = (g * cov + d[i + 1] * a0 * (1 - cov)) / a;
    d[i + 2] = (b * cov + d[i + 2] * a0 * (1 - cov)) / a;
    d[i + 3] = a;
  }
  /** Anti-aliased disc (coverage from the distance to the edge). */
  disc(cx, cy, rad, r, g, b, alpha = 1, wrap = false) {
    const x0 = Math.floor(cx - rad - 1), x1 = Math.ceil(cx + rad + 1), y0 = Math.floor(cy - rad - 1), y1 = Math.ceil(cy + rad + 1);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const cov = clamp(rad + 0.5 - dd) * alpha;
        if (cov > 0) this.blend(x, y, r, g, b, cov, wrap);
      }
  }
  /** sRGB bytes of the image as a PNG; colours bleed into transparent texels (no dark fringes once mipmapped). */
  png() {
    const { w, h, d } = this;
    bleed(this);
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < out.length; i++) out[i] = Math.round(clamp(d[i]) * 255);
    return EncodePng(w, h, out);
  }
  /** Half size (2 x 2 box filter, alpha-weighted colours). */
  half() {
    const o = new Img(this.w >> 1, this.h >> 1);
    for (let y = 0; y < o.h; y++)
      for (let x = 0; x < o.w; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const i = ((y * 2 + dy) * this.w + x * 2 + dx) * 4, k = this.d[i + 3];
          r += this.d[i] * k; g += this.d[i + 1] * k; b += this.d[i + 2] * k; a += k;
        }
        if (a > 0) o.set(x, y, r / a, g / a, b / a, a / 4);
      }
    return o;
  }
}

/** Spreads opaque colours into transparent texels (a few dilation passes). */
function bleed(img) {
  const { w, h, d } = img;
  for (let pass = 0; pass < 6; pass++) {
    const src = d.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (src[i + 3] > 0.02) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (let k = -1; k <= 1; k++)
          for (let l = -1; l <= 1; l++) {
            const xx = x + l, yy = y + k;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const j = (yy * w + xx) * 4;
            if (src[j + 3] > 0.02) {
              r += src[j];
              g += src[j + 1];
              b += src[j + 2];
              n++;
            }
          }
        if (n) {
          d[i] = r / n;
          d[i + 1] = g / n;
          d[i + 2] = b / n;
          d[i + 3] = 0.015; // marks it filled for the next pass, still invisible
        }
      }
  }
  for (let i = 3; i < d.length; i += 4) if (d[i] < 0.02) d[i] = 0;
}
