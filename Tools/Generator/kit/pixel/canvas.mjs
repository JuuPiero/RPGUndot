// RGBA pixel canvas for the generated pixel art: shaded primitives (capsules, ellipses, polygons lit by one light through a
// 4-tone ramp), a selective outline, mirroring, rotation by quarter turns, PNG output. Colours are [r, g, b] 0..255.
import zlib from 'node:zlib';

export const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
/** Darker (k < 1) or lighter (k > 1, towards white) colour; hue-shifted ramps keep shadows cool and lights warm. */
export function shade(c, k) {
  if (k >= 1) return mixc(c, [255, 250, 235], Math.min(1, k - 1));
  const cool = [c[0] * 0.82, c[1] * 0.86, c[2] * 1.02 + 8];
  return mixc(mixc(c, cool, 1 - k), [0, 0, 0], (1 - k) * 0.6).map((v) => clamp(Math.round(v), 0, 255));
}
/** A 4-tone ramp (dark, shade, base, light) around a base colour. */
export const ramp = (c, light = 1.22) => [shade(c, 0.52), shade(c, 0.76), c, shade(c, light)];

/** Light direction in screen space (x right, y down, z to the viewer): from the upper left, in front. */
const L = (() => {
  const v = [-0.55, -0.62, 0.56];
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
})();
/** Ramp index of a surface normal (nx, ny in -1..1, nz derived); `bias` brightens / darkens. */
export function toneOf(nx, ny, bias = 0) {
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  const d = nx * L[0] + ny * L[1] + nz * L[2] + bias;
  return d > 0.86 ? 3 : d > 0.5 ? 2 : d > 0.16 ? 1 : 0;
}

export class PX {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8Array(w * h * 4);
    /** Material id per pixel (outline colours follow the part they surround). */
    this.m = new Int16Array(w * h).fill(-1);
  }
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    const i = (y * this.w + x) * 4;
    return this.d[i + 3] ? [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]] : null;
  }
  alpha(x, y) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[(y * this.w + x) * 4 + 3];
  }
  px(x, y, c, a = 255) {
    x = Math.round(x);
    y = Math.round(y);
    if (!c || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    if (a < 255) {
      const t = a / 255;
      const a0 = this.d[i + 3] / 255;
      const ao = t + a0 * (1 - t);
      if (ao <= 0) return;
      for (let k = 0; k < 3; k++) this.d[i + k] = Math.round((c[k] * t + this.d[i + k] * a0 * (1 - t)) / ao);
      this.d[i + 3] = Math.round(ao * 255);
      return;
    }
    this.d[i] = c[0];
    this.d[i + 1] = c[1];
    this.d[i + 2] = c[2];
    this.d[i + 3] = 255;
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  /** Capsule between two points, shaded as a cylinder (radius r0 at p0 → r1 at p1) with a ramp. */
  capsule(x0, y0, x1, y1, r0, R, r1 = r0, bias = 0) {
    const minx = Math.floor(Math.min(x0 - r0, x1 - r1)), maxx = Math.ceil(Math.max(x0 + r0, x1 + r1));
    const miny = Math.floor(Math.min(y0 - r0, y1 - r1)), maxy = Math.ceil(Math.max(y0 + r0, y1 + r1));
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6, len = Math.sqrt(l2);
    for (let y = miny; y <= maxy; y++)
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        const t = clamp(((px - x0) * dx + (py - y0) * dy) / l2);
        const cx = x0 + dx * t, cy = y0 + dy * t, r = r0 + (r1 - r0) * t;
        const ox = px - cx, oy = py - cy, dd = Math.hypot(ox, oy);
        if (dd > r) continue;
        // normal: across the axis (plus the round caps)
        let nx = ox / r, ny = oy / r;
        if (t > 0 && t < 1) {
          const ax = -dy / len, ay = dx / len, s = (ox * ax + oy * ay) / r;
          nx = ax * s;
          ny = ay * s;
        }
        this.px(x, y, R[toneOf(nx, ny, bias)]);
      }
  }
  /** Filled ellipse shaded as a dome; `fn(nx, ny, x, y)` may override the colour per pixel. */
  ellipse(cx, cy, rx, ry, R, bias = 0, fn = null) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        const c = fn ? fn(nx, ny, x, y) : null;
        this.px(x, y, c ?? R[toneOf(nx * 0.9, ny * 0.9, bias)]);
      }
  }
  /** Filled polygon; colour = ramp tone from a horizontal / vertical gradient, or `fn(x, y)`. */
  poly(pts, R, fn = null, bias = 0) {
    let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    for (const p of pts) {
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
    }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const xs = [];
      const yy = y + 0.5;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= yy && b[1] > yy) || (b[1] <= yy && a[1] > yy)) xs.push(a[0] + ((yy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) {
          if (fn) {
            const c = fn(x, y);
            if (c) this.px(x, y, c);
            continue;
          }
          const nx = ((x + 0.5 - x0) / Math.max(1, x1 - x0)) * 2 - 1;
          this.px(x, y, R[toneOf(nx * 0.85, 0.1, bias)]);
        }
    }
  }
  line(x0, y0, x1, y1, c, w = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
      if (w <= 1) this.px(x, y, c);
      else this.rect(Math.round(x - (w - 1) / 2), Math.round(y - (w - 1) / 2), w, w, c);
    }
  }
  /** Outline around the silhouette: each empty pixel next to an opaque one gets that pixel's colour, darkened. */
  outline(k = 0.32, tint = [22, 16, 30], inner = true) {
    const src = new Uint8Array(this.d);
    const at = (x, y) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : src[(y * this.w + x) * 4 + 3]);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (at(x, y)) continue;
        let n = null;
        for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]])
          if (at(x + dx, y + dy) > 128) {
            const i = ((y + dy) * this.w + x + dx) * 4;
            n = [src[i], src[i + 1], src[i + 2]];
            break;
          }
        if (n) this.px(x, y, mixc(shade(n, k), tint, 0.5));
      }
    void inner;
  }
  blit(src, dx, dy, { flip = false, rot = 0 } = {}) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const sx = flip ? src.w - 1 - x : x;
        const c = src.get(sx, y);
        if (!c) continue;
        let tx = x, ty = y;
        if (rot === 1) [tx, ty] = [src.h - 1 - y, x];
        else if (rot === 3) [tx, ty] = [y, src.w - 1 - x];
        this.px(dx + tx, dy + ty, c, c[3]);
      }
  }
  png() {
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) {
      raw[y * (this.w * 4 + 1)] = 0;
      Buffer.from(this.d.buffer, y * this.w * 4, this.w * 4).copy(raw, y * (this.w * 4 + 1) + 1);
    }
    const chunk = (type, data) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length);
      const td = Buffer.concat([Buffer.from(type), data]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(td) >>> 0);
      return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  }
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(b) {
  let c = -1;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return ~c;
}
