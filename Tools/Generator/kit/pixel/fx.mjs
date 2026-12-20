// Pixel-art effect flipbooks of The Frostbound Crown: one row of 8 frames (64 x 64) per effect, drawn procedurally with
// hand-picked palettes (white-hot cores, coloured rims, dithered fades). Played by the game on additive / translucent
// quads (M_PixelFx) next to Niagara particles. Frame 0 = start.
import { PX, hex } from './canvas.mjs';

export const FX_CELL = 64;
export const FX_FRAMES = 8;
const S = FX_CELL;
const C = S / 2;

/** Bayer 4x4 threshold for dithered fades (pixel-art transparency without soft alpha). */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dith = (x, y, a) => a > BAYER[(y & 3) * 4 + (x & 3)];
const pal = (...h) => h.map(hex);
/** Colour of a 0..1 intensity through a palette (dark rim → white core). */
const grade = (P, t) => P[Math.max(0, Math.min(P.length - 1, Math.floor(t * P.length)))];
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function plot(F, x, y, P, t, a = 1) {
  x = Math.round(x);
  y = Math.round(y);
  if (t <= 0 || !dith(x, y, a)) return;
  F.px(x, y, grade(P, Math.min(0.999, t)));
}
function disc(F, cx, cy, r, P, a = 1, soft = 0.5) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
      if (d <= 1) plot(F, x, y, P, 1 - d * soft, a);
    }
}
function ring(F, cx, cy, r, w, P, a = 1, sy = 1) {
  for (let y = Math.floor(cy - r * sy - w); y <= cy + r * sy + w; y++)
    for (let x = Math.floor(cx - r - w); x <= cx + r + w; x++) {
      const dx = x + 0.5 - cx, dy = (y + 0.5 - cy) / sy;
      const d = Math.abs(Math.hypot(dx, dy) - r);
      if (d <= w) plot(F, x, y, P, 1 - d / (w + 0.01) * 0.7, a);
    }
}
function line(F, x0, y0, x1, y1, P, t = 1, w = 0) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) + 1;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    for (let oy = -w; oy <= w; oy++) for (let ox = -w; ox <= w; ox++) plot(F, x + ox, y + oy, P, t - (Math.abs(ox) + Math.abs(oy)) * 0.3);
  }
}
/** 4-point twinkle star. */
function star(F, x, y, r, P, a = 1) {
  for (let i = -r; i <= r; i++) {
    const t = 1 - Math.abs(i) / (r + 1);
    plot(F, x + i, y, P, t, a);
    plot(F, x, y + i, P, t, a);
  }
  plot(F, x, y, P, 1, a);
}
const frames = (fn) => Array.from({ length: FX_FRAMES }, (_, i) => {
  const F = new PX(S, S);
  fn(F, i / (FX_FRAMES - 1), i);
  return F;
});

// ---------------------------------------------------------------------------------------------------------------- effects
const STEEL = pal('#3a5a9a', '#6a9ae0', '#b8dcff', '#ffffff');
const FIRE = pal('#7a1a10', '#d0401a', '#ff8a2a', '#ffd24a', '#fff6c8');
const ICE = pal('#1a4a8a', '#3a8ad8', '#8ad8ff', '#d8f6ff', '#ffffff');
const STORM = pal('#4a2a9a', '#8a6aff', '#c8b8ff', '#fffad8', '#ffffff');
const HOLY = pal('#a07a20', '#e8c050', '#fff0a0', '#fffbe8', '#ffffff');
const SHADOW = pal('#1a0a2a', '#4a1a6a', '#8a3ab0', '#d070f0', '#ffd0ff');
const HEAL = pal('#1a6a4a', '#3ab07a', '#8af0b0', '#e0fff0', '#ffffff');
const WIND = pal('#2a6a6a', '#5ab0a0', '#a8f0d8', '#f0fff8');
const GOLD = pal('#8a5a10', '#e0a030', '#ffe080', '#fffbe0');
const BLOOD = pal('#6a0a1a', '#c02030', '#ff7060', '#ffe0d0');

/** A sword slash: a crescent swept over the frame, bright edge, fading tail. */
const slash = (P) => frames((F, t) => {
  const sweep = Math.min(1, t * 2.2);
  const fade = t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55;
  const a0 = -2.4, a1 = a0 + 3.2 * sweep;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - C, dy = y + 0.5 - C - 4;
      const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (a < a0 || a > a1) continue;
      const along = (a - a0) / (a1 - a0 + 1e-6); // 0 tail .. 1 head
      const R = 24, w = 2 + 5 * Math.sin(along * Math.PI) * (0.6 + 0.4 * along);
      const d = r - R;
      if (d < -w || d > 2) continue;
      const edge = 1 - Math.abs(d + w * 0.25) / (w + 1);
      plot(F, x, y, P, edge * (0.45 + 0.55 * along), fade * (0.35 + 0.65 * along));
    }
  if (t > 0.15 && t < 0.6) star(F, C + 22 * Math.cos(a1), C + 4 + 22 * Math.sin(a1), 4, P, fade);
});
/** A hit spark: a star of spikes + an expanding ring. */
const burst = (P, seed = 1) => frames((F, t) => {
  const r = seeded(seed);
  const n = 9, grow = Math.min(1, t * 3), fade = 1 - Math.max(0, (t - 0.3) / 0.7);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + r() * 0.4;
    const L = (10 + r() * 16) * grow;
    const x1 = C + Math.cos(a) * L, y1 = C + Math.sin(a) * L;
    line(F, C + Math.cos(a) * L * 0.35, C + Math.sin(a) * L * 0.35, x1, y1, P, fade, 0);
  }
  ring(F, C, C, 4 + 22 * t, 1.2, P, fade * 0.8);
  if (t < 0.4) disc(F, C, C, 7 * (1 - t * 2), P, 1, 0.4);
});
const fire = () => frames((F, t, i) => {
  const r = seeded(17);
  for (let k = 0; k < 26; k++) {
    const x = C + (r() - 0.5) * 34, life = r() * 0.6, sp = 18 + r() * 30, sz = 4 + r() * 6;
    const u = t - life * 0.5;
    if (u < 0) continue;
    const y = 54 - u * sp * 1.6 - r() * 6;
    const rad = sz * (1 - u * 0.9);
    if (rad <= 0.6) continue;
    for (let yy = -rad; yy <= rad; yy++)
      for (let xx = -rad; xx <= rad; xx++) {
        const d = Math.hypot(xx, yy * 0.8) / rad;
        if (d > 1) continue;
        plot(F, x + xx + Math.sin(i + k) * 1.5, y + yy, FIRE, (1 - d) * (1.1 - u), 1 - u * 0.8);
      }
  }
  if (t < 0.35) disc(F, C, 48, 12 * (1 - t), FIRE, 1, 0.5);
});
const ice = () => frames((F, t) => {
  const r = seeded(29);
  const grow = Math.min(1, t * 2.5), shatter = t > 0.6 ? (t - 0.6) / 0.4 : 0;
  for (let k = 0; k < 7; k++) {
    const bx = 12 + k * 6.5 + (r() - 0.5) * 3, h = (16 + r() * 26) * grow, w = 3 + r() * 3, lean = (r() - 0.5) * 8;
    if (shatter > 0 && r() < shatter) continue;
    for (let y = 0; y < h; y++) {
      const ww = w * (1 - y / h);
      for (let x = -ww; x <= ww; x++) {
        const t2 = 0.4 + 0.6 * (x > 0 ? 1 - x / (ww + 0.5) : 0.6) + (y / h) * 0.2;
        plot(F, bx + x + (lean * y) / h, 58 - y, ICE, t2 * (1 - shatter * 0.5), 1 - shatter);
      }
    }
  }
  if (shatter > 0)
    for (let k = 0; k < 18; k++) {
      const a = r() * Math.PI * 2, d = 6 + shatter * 26 * (0.5 + r());
      plot(F, C + Math.cos(a) * d, 40 + Math.sin(a) * d * 0.6, ICE, 0.9, 1 - shatter);
    }
  ring(F, C, 58, 6 + 20 * grow, 1, ICE, 0.7 * (1 - shatter), 0.3);
});
const storm = () => frames((F, t, i) => {
  const r = seeded(41 + (i >> 1));
  const on = t < 0.7;
  if (on) {
    let x = C + (r() - 0.5) * 10, y = 0;
    const pts = [[x, y]];
    while (y < 58) {
      y += 5 + r() * 6;
      x += (r() - 0.5) * 12;
      pts.push([x, Math.min(58, y)]);
    }
    for (let k = 1; k < pts.length; k++) {
      line(F, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], STORM, 0.75, 1);
      line(F, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], STORM, 1, 0);
      if (r() < 0.35) {
        const bx = pts[k][0] + (r() - 0.5) * 18, by = pts[k][1] + 4 + r() * 8;
        line(F, pts[k][0], pts[k][1], bx, by, STORM, 0.6, 0);
      }
    }
  }
  ring(F, C, 58, 4 + t * 24, 1.3, STORM, 1 - t, 0.35);
  if (t < 0.25) disc(F, C, 56, 9, STORM, 1, 0.6);
});
const holy = () => frames((F, t) => {
  const open = Math.sin(Math.min(1, t * 1.3) * Math.PI);
  const w = 3 + 9 * open;
  for (let y = 0; y < S; y++)
    for (let x = Math.floor(C - w); x <= C + w; x++) {
      const d = Math.abs(x + 0.5 - C) / w;
      plot(F, x, y, HOLY, (1 - d) * (0.6 + 0.4 * (y / S)), open * (1 - d * 0.6));
    }
  const r = seeded(53);
  for (let k = 0; k < 10; k++) {
    const y = (r() * 64 + t * 70) % 64, x = C + (r() - 0.5) * 30;
    star(F, x, 64 - y, 2, HOLY, open);
  }
  ring(F, C, 58, 6 + 18 * open, 1, HOLY, open, 0.3);
});
const shadow = () => frames((F, t) => {
  const r = seeded(67);
  const grow = Math.sin(Math.min(1, t * 1.15) * Math.PI);
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI * 2 + r();
    let x = C, y = C;
    const len = (16 + r() * 12) * grow;
    for (let s = 0; s < len; s++) {
      const a = a0 + Math.sin(s * 0.25 + t * 6 + k) * 0.6;
      x += Math.cos(a);
      y += Math.sin(a);
      plot(F, x, y, SHADOW, 0.9 - s / (len + 1) * 0.6, grow);
      plot(F, x + 1, y, SHADOW, 0.5 - s / (len + 1) * 0.4, grow);
    }
  }
  disc(F, C, C, 4 + 8 * grow, SHADOW, 1, 1.1);
  ring(F, C, C, 6 + 20 * t, 1, SHADOW, 1 - t);
});
const heal = () => frames((F, t) => {
  const r = seeded(79);
  for (let k = 0; k < 9; k++) {
    const x = 12 + r() * 40, start = r() * 0.4, u = t - start;
    if (u < 0) continue;
    const y = 58 - u * 60, a = 1 - u;
    const s = 2 + Math.round(r() * 1.5);
    for (let i = -s; i <= s; i++) {
      plot(F, x + i, y, HEAL, 0.8 - Math.abs(i) * 0.1, a);
      plot(F, x, y + i, HEAL, 0.8 - Math.abs(i) * 0.1, a);
    }
  }
  ring(F, C, 56, 6 + 22 * t, 1.4, HEAL, 1 - t, 0.32);
  ring(F, C, 56, 2 + 14 * t, 1, HEAL, 1 - t, 0.32);
});
const wind = () => frames((F, t) => {
  for (let k = 0; k < 3; k++) {
    const R = 10 + k * 7, ph = t * 9 + k * 2.1;
    for (let s = 0; s < 40; s++) {
      const a = ph + s * 0.09;
      const x = C + Math.cos(a) * R, y = C + 8 - k * 9 + Math.sin(a) * R * 0.35;
      plot(F, x, y, WIND, 0.95 - s / 40, Math.sin(Math.min(1, t * 1.2) * Math.PI) * (1 - s / 48));
    }
  }
});
/** Magic circle, drawn flat (seen from above): rings + rune ticks + a hexagram, rotating; a ground decal quad. */
const circle = (P) => frames((F, t) => {
  const open = Math.min(1, t * 3), fade = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
  const rot = t * 1.4;
  ring(F, C, C, 28 * open, 0.9, P, fade);
  ring(F, C, C, 23 * open, 0.6, P, fade);
  ring(F, C, C, 12 * open, 0.6, P, fade);
  for (let k = 0; k < 24; k++) {
    const a = rot + (k / 24) * Math.PI * 2;
    const r0 = 23.5 * open, r1 = 27.5 * open;
    if (k % 2) line(F, C + Math.cos(a) * r0, C + Math.sin(a) * r0, C + Math.cos(a) * r1, C + Math.sin(a) * r1, P, 0.8);
    else plot(F, C + Math.cos(a) * 25.5 * open, C + Math.sin(a) * 25.5 * open, P, 1, fade);
  }
  for (let tri = 0; tri < 2; tri++) {
    const pts = [0, 1, 2].map((k) => {
      const a = -rot * 0.7 + tri * Math.PI + (k / 3) * Math.PI * 2;
      return [C + Math.cos(a) * 22 * open, C + Math.sin(a) * 22 * open];
    });
    for (let k = 0; k < 3; k++) line(F, pts[k][0], pts[k][1], pts[(k + 1) % 3][0], pts[(k + 1) % 3][1], P, 0.7 * fade);
  }
  disc(F, C, C, 3 * open, P, fade, 0.3);
});
const arrow = () => frames((F, t, i) => {
  // a flying arrow pointing right, with a short wind trail
  const y = C;
  line(F, 14, y, 50, y, pal('#5a3a20', '#8a6a3a', '#c8a060'), 0.7);
  for (let k = 0; k < 5; k++) line(F, 50 + k, y - (4 - k), 50 + k, y + (4 - k), STEEL, 0.9);
  line(F, 12, y - 3, 18, y, pal('#d8d0c0', '#ffffff'), 0.9);
  line(F, 12, y + 3, 18, y, pal('#d8d0c0', '#ffffff'), 0.9);
  for (let k = 0; k < 10; k++) plot(F, 12 - k * 1.2 - (i % 2), y + ((k + i) % 3) - 1, WIND, 0.6, 1 - k / 10);
});
const orb = (P) => frames((F, t, i) => {
  disc(F, C, C, 9 + Math.sin(i) * 1.2, P, 1, 0.8);
  ring(F, C, C, 12 + (i % 3), 0.8, P, 0.6);
  const r = seeded(91 + i);
  for (let k = 0; k < 6; k++) plot(F, C - 10 - r() * 18, C + (r() - 0.5) * 10, P, 0.7, 0.8);
});
const levelup = () => frames((F, t) => {
  const r = seeded(101);
  for (let k = 0; k < 14; k++) {
    const x = 10 + r() * 44, u = t - r() * 0.3;
    if (u < 0) continue;
    star(F, x, 60 - u * 64, 2 + Math.round(r()), GOLD, 1 - u * 0.8);
  }
  ring(F, C, 58, 4 + 26 * t, 1.2, GOLD, 1 - t, 0.3);
});
const blood = () => burst(BLOOD, 7);
/** Snowflake / ember / leaf / petal motes for small ambient sprite bursts (4 variants, 2 frames each). */
const motes = () => frames((F, t, i) => {
  const kind = i >> 1, alt = i & 1;
  if (kind === 0) star(F, C, C, 2 + alt, ICE, 1); // snowflake
  if (kind === 1) disc(F, C, C, 1.5 + alt, FIRE, 1, 0.8); // ember
  if (kind === 2) {
    const L = pal('#3a6a2a', '#6aa03a', '#b8d860');
    for (let y = -3; y <= 3; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y) * 0.7 <= 2.4) plot(F, C + x + (alt ? y * 0.5 : 0), C + y, L, 0.6 - x * 0.1);
  }
  if (kind === 3) {
    const P = pal('#c05a8a', '#f0a0c0', '#ffe0ee');
    disc(F, C, C, 2.2, P, 1, 0.6);
    if (alt) plot(F, C + 2, C - 2, P, 0.9);
  }
});

export const FX = [
  { id: 'slash', make: () => slash(STEEL), add: true },
  { id: 'slash_fire', make: () => slash(FIRE), add: true },
  { id: 'hit', make: () => burst(STEEL, 3), add: true },
  { id: 'fire', make: fire, add: true },
  { id: 'ice', make: ice, add: true },
  { id: 'storm', make: storm, add: true },
  { id: 'holy', make: holy, add: true },
  { id: 'shadow', make: shadow, add: false },
  { id: 'heal', make: heal, add: true },
  { id: 'wind', make: wind, add: true },
  { id: 'circle_holy', make: () => circle(HOLY), add: true },
  { id: 'circle_arcane', make: () => circle(STORM), add: true },
  { id: 'circle_frost', make: () => circle(ICE), add: true },
  { id: 'circle_blood', make: () => circle(BLOOD), add: true },
  { id: 'arrow', make: arrow, add: false },
  { id: 'orb_fire', make: () => orb(FIRE), add: true },
  { id: 'orb_ice', make: () => orb(ICE), add: true },
  { id: 'orb_shadow', make: () => orb(SHADOW), add: true },
  { id: 'levelup', make: levelup, add: true },
  { id: 'blood', make: blood, add: true },
  { id: 'motes', make: motes, add: true },
];
