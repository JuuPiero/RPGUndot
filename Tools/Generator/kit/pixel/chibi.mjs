// Chibi pixel-art figures: layers of flat material shapes, cel-shaded per layer (a shadow band on the lower-right of each
// silhouette, a rim light on the upper-left, specular streaks on metal / hair), outlined per layer in the material's own dark
// colour (selective outlines: lines between parts are coloured, the outer silhouette is near-black violet) and composited
// front to back, front layers casting a 1-px shadow on what lies behind them. Light comes from the upper left.
import { PX } from './canvas.mjs';

// ---- colours: hue-shifted ramps (cool violet shadows, warm yellow lights)
export const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
function rgb2hsl([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb([h, s, l]) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) return [l, l, l].map((v) => Math.round(v * 255));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => {
    t = (t + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255));
}
const toward = (h, t, k) => {
  let d = ((t - h + 540) % 360) - 180;
  return h + d * k;
};
const cl = (v) => Math.min(1, Math.max(0, v));
/** Ramp: o outline, d deep shadow, s shadow, b base, l light, h highlight. */
export function ramp(base, o = {}) {
  const c = typeof base === 'string' ? hex(base) : base;
  const [h, s, l] = rgb2hsl(c);
  const grey = s < 0.08;
  const sh = (k, dl, ds = 0) => hsl2rgb([grey ? h : toward(h, 250, k), cl(s + ds), cl(l * dl)]);
  const R = {
    o: hsl2rgb([grey ? 255 : toward(h, 262, 0.45), cl(grey ? 0.3 : s * 0.7 + 0.15), cl(Math.min(0.2, l * 0.32) + 0.04)]),
    d: sh(0.3, o.deep ?? 0.56, 0.06),
    s: sh(0.17, o.shade ?? 0.76, 0.05),
    b: c,
    l: hsl2rgb([grey ? h : toward(h, 52, 0.1), cl(s * 0.96), cl(l + (1 - l) * (o.light ?? 0.32))]),
    h: hsl2rgb([grey ? h : toward(h, 52, 0.18), cl(s * 0.7), cl(l + (1 - l) * 0.72)]),
  };
  return Object.assign(R, { rim: o.rim ?? false, spec: o.spec ?? false, flat: o.flat ?? false, band: o.band ?? [1, 2], deepEdge: o.deepEdge ?? true, vol: o.vol ?? false });
}
export const SIL = [26, 16, 40];

// ---- a layer of material ids
export class Layer {
  constructor(w, h, z, opt = {}) {
    this.w = w;
    this.h = h;
    this.z = z;
    this.cast = opt.cast ?? true;
    this.noOutline = opt.noOutline ?? false;
    this.m = new Array(w * h).fill(null);
    /** unshaded details painted over the cel result */
    this.det = new Array(w * h).fill(null);
  }
  in(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.m[y * this.w + x] !== null;
  }
  set(x, y, R) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.m[y * this.w + x] = R;
  }
  /** a detail colour (or a ramp tone ['s', R]) drawn after shading */
  paint(x, y, c) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !this.m[y * this.w + x]) return;
    this.det[y * this.w + x] = c;
  }
  ellipse(cx, cy, rx, ry, R, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot), r = Math.max(rx, ry) + 1;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
        if (u * u + v * v <= 1) this.set(x, y, R);
      }
    return this;
  }
  poly(pts, R) {
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pts) {
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const xs = [];
      const yy = y + 0.5;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= yy && b[1] > yy) || (b[1] <= yy && a[1] > yy)) xs.push(a[0] + ((yy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, R);
    }
    return this;
  }
  /** capsule from p0 (radius r0) to p1 (radius r1) */
  capsule(x0, y0, x1, y1, r0, r1, R) {
    const minx = Math.floor(Math.min(x0 - r0, x1 - r1)) - 1, maxx = Math.ceil(Math.max(x0 + r0, x1 + r1)) + 1;
    const miny = Math.floor(Math.min(y0 - r0, y1 - r1)) - 1, maxy = Math.ceil(Math.max(y0 + r0, y1 + r1)) + 1;
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6;
    for (let y = miny; y <= maxy; y++)
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        const t = Math.min(1, Math.max(0, ((px - x0) * dx + (py - y0) * dy) / l2));
        const r = r0 + (r1 - r0) * t;
        if (Math.hypot(px - x0 - dx * t, py - y0 - dy * t) <= r) this.set(x, y, R);
      }
    return this;
  }
  /** a thick polyline (strands, straps, staffs) */
  stroke(pts, w, R) {
    for (let i = 0; i + 1 < pts.length; i++) this.capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w / 2, w / 2, R);
    return this;
  }
  rect(x, y, w, h, R) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, R);
    return this;
  }
  clear(fn) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (fn(x + 0.5, y + 0.5)) this.m[y * this.w + x] = null;
  }
}

/** Cel-shade one layer into colours + tone indices (0 d, 1 s, 2 b, 3 l, 4 h; -1 = detail). */
function shadeLayer(L) {
  const { w, h } = L;
  const col = new Array(w * h).fill(null);
  const tone = new Int8Array(w * h).fill(-2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const R = L.m[y * w + x];
      if (!R) continue;
      const same = (dx, dy) => L.in(x + dx, y + dy);
      let t = 2;
      if (!R.flat && R.vol) {
        // volume shading for big shapes: the position along the light diagonal inside the shape picks the tone
        let a = 0, b = 0;
        while (a < 40 && L.m[(y - a - 1) * w + x - a - 1] === R && y - a - 1 >= 0 && x - a - 1 >= 0) a++;
        while (b < 40 && y + b + 1 < h && x + b + 1 < w && L.m[(y + b + 1) * w + x + b + 1] === R) b++;
        const f = (a + 0.5) / (a + b + 1);
        t = a + b < 4 ? 2 : f > 0.8 ? 0 : f > 0.56 ? 1 : f < 0.16 && R.rim ? 3 : 2;
        const [ba, bb] = R.band;
        if (t > 1 && (!same(ba, bb) || !same(ba + 1, bb))) t = 1;
        if (R.spec && t === 3 && same(1, 1)) t = 4;
      } else if (!R.flat) {
        const [a, b] = R.band;
        if (!same(a, b) || !same(a + 1, b)) t = 1;
        if (!same(1, 1) && !same(0, 1)) t = Math.min(t, 1);
        if (t === 1 && R.deepEdge !== false && !same(1, 1) && (!same(0, 1) || !same(1, 0))) t = 0;
        if (R.rim && (!same(-1, -1) || !same(-1, 0)) && t === 2) t = 3;
        if (R.spec && t >= 2 && !same(-1, -1) && same(1, 1)) t = 4;
      }
      tone[y * w + x] = t;
      col[y * w + x] = [R.d, R.s, R.b, R.l, R.h][t];
      const d = L.det[y * w + x];
      if (d) {
        if (Array.isArray(d) && typeof d[0] === 'string') {
          const k = { d: 0, s: 1, b: 2, l: 3, h: 4 }[d[0]];
          col[y * w + x] = [d[1].d, d[1].s, d[1].b, d[1].l, d[1].h][k];
          tone[y * w + x] = k;
        } else {
          col[y * w + x] = d;
          tone[y * w + x] = -1;
        }
      }
    }
  return { col, tone };
}

/** A figure: layers composited by z. */
export class Figure {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.layers = [];
    /** detail pixels drawn over everything of the head (brows over the bangs) */
    this.over = [];
  }
  _make(z, opt) {
    const L = new Layer(this.w, this.h, z, opt);
    L.fig = this;
    this.layers.push(L);
    return L;
  }
  /** opt.head: the layer is drawn through `this.head` = { s, c } (a scale around the head centre). */
  layer(z, opt) {
    const L = this._make(z, opt);
    if (opt?.head && this.head && this.head.s !== 1) return new ScaledLayer(L, this.head.s, this.head.c[0], this.head.c[1], this.head.c[0], this.head.c[1]);
    return L;
  }
  render() {
    const { w, h } = this;
    if (this.over.length) {
      const O = new Layer(w, h, 13.5, { noOutline: true, cast: false });
      const cache = new Map();
      for (const [x, y, col] of this.over) {
        const key = col.join(',');
        if (!cache.has(key)) cache.set(key, ramp(col, { flat: true }));
        O.set(x, y, cache.get(key));
      }
      this.layers.push(O);
      this.over = [];
    }
    const out = new PX(w, h);
    const R = new Array(w * h).fill(null); // ramp under each pixel (for cast shadows)
    const T = new Int8Array(w * h).fill(-2);
    const line = new Uint8Array(w * h);
    const order = [...this.layers].sort((a, b) => a.z - b.z);
    for (const L of order) {
      const { col, tone } = shadeLayer(L);
      // cast shadow on what is behind (down-right of this layer's pixels)
      if (L.cast)
        for (let y = h - 1; y >= 0; y--)
          for (let x = w - 1; x >= 0; x--) {
            const i = y * w + x;
            if (L.m[i] || !R[i] || T[i] < 1) continue;
            if (L.in(x - 1, y - 1) || L.in(x, y - 1)) {
              const t = Math.max(0, Math.min(T[i], 2) - 1);
              out.px(x, y, [R[i].d, R[i].s, R[i].b][t]);
              T[i] = t;
            }
          }
      // outline in the material's own dark colour
      if (!L.noOutline)
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (L.m[i]) continue;
            let n = null;
            for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]])
              if (L.in(x + dx, y + dy)) {
                n = L.m[(y + dy) * w + x + dx];
                break;
              }
            if (!n) continue;
            out.px(x, y, n.o);
            R[i] = null;
            T[i] = -2;
            line[i] = 1;
          }
      for (let i = 0; i < w * h; i++)
        if (col[i]) {
          out.px(i % w, Math.floor(i / w), col[i]);
          R[i] = L.m[i];
          T[i] = tone[i];
          line[i] = 0;
        }
    }
    // the silhouette: outline pixels touching the outside go near-black
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!line[i]) continue;
        let edge = false;
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) if (!out.alpha(x + dx, y + dy)) edge = true;
        if (edge) {
          const c = out.get(x, y);
          out.px(x, y, [Math.round(c[0] * 0.45 + SIL[0] * 0.55), Math.round(c[1] * 0.45 + SIL[1] * 0.55), Math.round(c[2] * 0.45 + SIL[2] * 0.55)]);
        }
      }
    return out;
  }
}

/** Nearest-neighbour upscale (previews). */
export function scaled(src, k) {
  const o = new PX(src.w * k, src.h * k);
  for (let y = 0; y < o.h; y++)
    for (let x = 0; x < o.w; x++) {
      const c = src.get(Math.floor(x / k), Math.floor(y / k));
      if (c) o.px(x, y, c, c[3]);
    }
  return o;
}
/** A sheet of frames (cells of cw x ch). */
export function sheet(frames, cols, cw, ch, bg = null) {
  const rows = Math.ceil(frames.length / cols);
  const o = new PX(cols * cw, rows * ch);
  if (bg) o.rect(0, 0, o.w, o.h, bg);
  frames.forEach((f, i) => f && o.blit(f, (i % cols) * cw, Math.floor(i / cols) * ch));
  return o;
}

/** A layer seen through a scale (portraits): sprite coordinates around (ox, oy) are drawn k times larger, so shapes are
 * re-rasterized at the higher resolution (crisp, not blown-up pixels) while detail pixels become k x k blocks. */
export class ScaledLayer {
  constructor(L, k, ox, oy, tx = 0, ty = 0) {
    this.L = L;
    this.k = k;
    this.ox = ox;
    this.oy = oy;
    this.tx = tx;
    this.ty = ty;
    this.z = L.z;
  }
  X(x) {
    return (x - this.ox) * this.k + this.tx;
  }
  Y(y) {
    return (y - this.oy) * this.k + this.ty;
  }
  in(x, y) {
    return this.L.in(Math.floor(this.X(x)), Math.floor(this.Y(y)));
  }
  set(x, y, R) {
    for (let j = 0; j < Math.max(1, this.k); j++) for (let i = 0; i < Math.max(1, this.k); i++) this.L.set(this.X(Math.floor(x)) + i, this.Y(Math.floor(y)) + j, R);
  }
  paint(x, y, c) {
    const x0 = this.X(Math.floor(x)), y0 = this.Y(Math.floor(y));
    for (let j = 0; j < Math.max(1, this.k); j++) for (let i = 0; i < Math.max(1, this.k); i++) this.L.paint(x0 + i, y0 + j, c);
  }
  ellipse(cx, cy, rx, ry, R, rot = 0) {
    this.L.ellipse(this.X(cx), this.Y(cy), rx * this.k, ry * this.k, R, rot);
    return this;
  }
  poly(pts, R) {
    this.L.poly(pts.map(([x, y]) => [this.X(x), this.Y(y)]), R);
    return this;
  }
  capsule(x0, y0, x1, y1, r0, r1, R) {
    this.L.capsule(this.X(x0), this.Y(y0), this.X(x1), this.Y(y1), r0 * this.k, r1 * this.k, R);
    return this;
  }
  stroke(pts, w, R) {
    this.L.stroke(pts.map(([x, y]) => [this.X(x), this.Y(y)]), w * this.k, R);
    return this;
  }
  rect(x, y, w, h, R) {
    this.L.rect(this.X(x), this.Y(y), w * this.k, h * this.k, R);
    return this;
  }
  clear(fn) {
    this.L.clear((x, y) => fn((x - this.tx) / this.k + this.ox, (y - this.ty) / this.k + this.oy));
  }
}
/** A figure drawn k times larger around (ox, oy) into a w x h image. */
export class ScaledFigure extends Figure {
  constructor(w, h, k, ox, oy) {
    super(w, h);
    this.k = k;
    this.ox = ox;
    this.oy = oy;
  }
  _make(z, opt) {
    return new ScaledLayer(super._make(z, opt), this.k, this.ox, this.oy);
  }
}
