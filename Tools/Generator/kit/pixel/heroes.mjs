// The four heroes of "The Frostbound Crown" as chibi designs (see humanoid.mjs):
//  Rowan Ashby — crimson knight: steel breastplate + pauldron, crimson tabard with a gold crest, trailing scarf, longsword.
//  Isolde Venn — frost sorceress: platinum hair, gold tiara, indigo coat under an ice-blue fur-trimmed capelet and hood,
//                crystal wand, a dark grimoire with a gold clasp floating at her shoulder.
//  Brother Cedric — monk-healer: cream robe under a sage over-robe, shoulder sash with a gold sun, prayer beads, ringed staff.
//  Wren — rogue archer: copper hair, charcoal hooded half-cloak (mustard lining, feather), leather vest and bracers, shortbow.
// Each design = materials + draw(F, skeleton, pose) + pose tweaks per animation frame.
import { ramp } from './chibi.mjs';
import { boot, drawFace, GROUND, lock, shine, spike, torso } from './humanoid.mjs';

const RIM = { rim: true };
const METAL = { rim: true, spec: true };
const CLOTH = { rim: true };
const HEAD = { head: true };

// ---- shared helpers ------------------------------------------------------------------------------------------------------
const dirOf = (a) => [Math.sin(a), -Math.cos(a)]; // weapon angle: 0 = up, + = clockwise (forward when facing right)
function legs(F, sk, M, o = {}) {
  const v = sk.view;
  for (const [g, z] of [
    [sk.legF, v === 'side' ? -25 : -14],
    [sk.legN, v === 'side' ? -15 : -14],
  ]) {
    const L = F.layer(z);
    L.capsule(g[0][0], g[0][1], g[1][0], g[1][1], o.thigh ?? 2.8, 2.5, M.pants);
    L.capsule(g[1][0], g[1][1], g[2][0], g[2][1] - 2, 2.5, o.shin ?? 2.3, M.pants);
    boot(L, g[2], v, M.boots, { cuff: M.cuff, sole: M.sole ?? M.leather, h: o.bootH ?? 5.6 });
    if (o.knee) L.ellipse(g[1][0] + (v === 'side' ? 0.8 : 0), g[1][1], 2.6, 2.2, o.knee);
  }
}
function arm(L, seg, M, o = {}) {
  const [s, e, h] = seg;
  L.capsule(s[0], s[1], e[0], e[1], o.r ?? 2.4, o.r ?? 2.4, o.sleeve ?? M.coat);
  L.capsule(e[0], e[1], h[0], h[1], o.r ?? 2.4, o.bell ?? 2.4, o.fore ?? o.sleeve ?? M.coat);
  if (o.cuff) L.ellipse(h[0] + (e[0] - h[0]) * 0.18, h[1] + (e[1] - h[1]) * 0.18, (o.bell ?? 2.6) + 0.6, 2, o.cuff);
  if (o.band) L.ellipse(e[0] + (h[0] - e[0]) * 0.55, e[1] + (h[1] - e[1]) * 0.55, (o.r ?? 2.4) + 0.3, 1, o.band);
  L.ellipse(h[0], h[1], o.hand ?? 2.4, (o.hand ?? 2.4) * 0.95, o.glove ?? M.skin);
}
/** True when the near hand is raised above the shoulders in side view: the arm (and what it holds) goes behind the head. */
const raised = (sk) => sk.view === 'side' && sk.armN[2][1] < sk.sc[1] - 5 && sk.armN[2][0] < sk.head[0] + 8;
/** A swing smear: a crescent around `c` between radii r0..r1, from angle a0 to a1 (weapon angles). */
function smear(F, c, r0, r1, a0, a1, col = '#eef8ff', edge = '#8fd8ff') {
  const L = F.layer(27, { noOutline: true, cast: false });
  const In = ramp(col, { flat: true }), Ed = ramp(edge, { flat: true });
  const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
  for (let y = 0; y < 80; y++)
    for (let x = 0; x < 80; x++) {
      const dx = x + 0.5 - c[0], dy = y + 0.5 - c[1];
      const r = Math.hypot(dx, dy);
      let a = Math.atan2(dx, -dy);
      while (a < lo - Math.PI) a += 2 * Math.PI;
      while (a > hi + Math.PI) a -= 2 * Math.PI;
      if (a < lo || a > hi) continue;
      const t = (a - a0) / (a1 - a0); // 0 at the start, 1 at the blade
      const inner = Math.max(r0, r1 - (1.5 + (r1 - r0) * 0.4 * t * t));
      if (r > r1 || r < inner) continue;
      L.set(x, y, r > r1 - 1.2 || r < inner + 1 ? Ed : In);
    }
}
/** A magic circle on the ground, behind the feet (n = 1..4: how complete). */
function magicCircle(F, sk, col, n) {
  if (!n) return;
  const L = F.layer(-60, { noOutline: true, cast: false });
  const A = ramp(col, { flat: true }), B = ramp('#ffffff', { flat: true });
  const cx = sk.hip[0] + 1, cy = GROUND + 1, rx = 13 + n, ry = 3.4 + n * 0.3;
  for (let a = 0; a < 360 * Math.min(1, n / 3); a += 2) {
    const r = (a * Math.PI) / 180;
    L.set(cx + Math.cos(r) * rx, cy + Math.sin(r) * ry, A);
    if (a % 30 === 0) L.set(cx + Math.cos(r) * (rx - 3), cy + Math.sin(r) * (ry - 1), B);
  }
  for (let a = 0; a < 360; a += 3) {
    const r = (a * Math.PI) / 180;
    if (n > 1) L.set(cx + Math.cos(r) * (rx - 5), cy + Math.sin(r) * (ry - 1.6), A);
  }
}
/** Sparkles around a point (cast / glow). */
function sparkles(F, c, n, col) {
  if (!n) return;
  const L = F.layer(41, { noOutline: true, cast: false });
  const A = ramp(col, { flat: true }), W = ramp('#ffffff', { flat: true });
  L.ellipse(c[0], c[1], 1.4 + n * 0.5, 1.4 + n * 0.5, A);
  L.ellipse(c[0], c[1], 0.8 + n * 0.25, 0.8 + n * 0.25, W);
  const pts = [[-6, -4], [5, -6], [7, 3], [-5, 5], [0, -9], [9, -2]];
  for (let i = 0; i < Math.min(pts.length, n + 1); i++) {
    const [dx, dy] = pts[(i + n) % pts.length];
    L.set(c[0] + dx, c[1] + dy, W);
    L.set(c[0] + dx - 1, c[1] + dy, A);
    L.set(c[0] + dx + 1, c[1] + dy, A);
    L.set(c[0] + dx, c[1] + dy - 1, A);
    L.set(c[0] + dx, c[1] + dy + 1, A);
  }
}
/** A small emblem drawn as details (3 x 3 .. 5 x 5 pattern). */
function emblem(L, x, y, pat, R) {
  pat.forEach((row, j) => [...row].forEach((ch, i) => ch !== '.' && L.paint(x + i, y + j, [ch === 'h' ? 'h' : ch === 's' ? 's' : 'b', R])));
}
/** Neck (behind the chin, so the face casts its shadow on it) + the face; returns the face layer. */
function face(F, sk, M, v, p) {
  const [hx, hy] = sk.head, [nx, ny] = sk.neck;
  if (v !== 'back') F.layer(9, HEAD).capsule(hx + (v === 'side' ? 1 : 0), hy + 8, nx, ny + 2, 3, 3.2, M.skin);
  const L = F.layer(10, HEAD);
  drawFace(L, sk.head, 1, M, v, p.face);
  return L;
}
/** Dark lines between hair clumps (from the crown outwards) for a layered look. */
function clumpLines(L, hc, H, v, n = 6) {
  const [hx, hy] = hc;
  const cx = hx + (v === 'side' ? -2 : 0), cy = hy - 12;
  const angles = v === 'side' ? [110, 140, 175, 205, 60, 80] : v === 'front' ? [125, 150, 30, 55, 95, 75] : [60, 90, 120, 150, 30, 105];
  for (const a of angles.slice(0, n)) {
    const r = (a * Math.PI) / 180;
    for (let t = 6; t < 15; t += 0.7) {
      const x = cx + Math.cos(r) * t, y = cy + Math.sin(r) * t * 1.05;
      if (L.in(Math.floor(x), Math.floor(y)) && L.in(Math.floor(x), Math.floor(y + 2))) L.paint(x, y, ['d', H]);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------- Rowan
function longsword(L, hand, a, M, len = 21) {
  const [dx, dy] = dirOf(a);
  const [hx, hy] = hand;
  const px = -dy, py = dx;
  L.capsule(hx - dx * 3.2, hy - dy * 3.2, hx - dx * 3.2, hy - dy * 3.2, 1.4, 1.4, M.gold);
  L.capsule(hx - dx * 2, hy - dy * 2, hx + dx * 1.6, hy + dy * 1.6, 1, 1, M.leather);
  L.capsule(hx + dx * 2.4 - px * 4, hy + dy * 2.4 - py * 4, hx + dx * 2.4 + px * 4, hy + dy * 2.4 + py * 4, 1.1, 1.1, M.gold);
  L.poly(
    [
      [hx + dx * 3 - px * 1.7, hy + dy * 3 - py * 1.7],
      [hx + dx * 3 + px * 1.7, hy + dy * 3 + py * 1.7],
      [hx + dx * (len - 2.5) + px * 1.4, hy + dy * (len - 2.5) + py * 1.4],
      [hx + dx * len, hy + dy * len],
      [hx + dx * (len - 2.5) - px * 1.4, hy + dy * (len - 2.5) - py * 1.4],
    ],
    M.blade,
  );
  for (let t = 4; t < len - 4; t++) L.paint(hx + dx * t, hy + dy * t, ['s', M.blade]); // fuller
}
export const Rowan = {
  id: 'rowan',
  name: 'Rowan Ashby',
  M: {
    skin: ramp('#f9dac0', { band: [2, 3], shade: 0.9, deep: 0.78, deepEdge: false }),
    hair: ramp('#8a4326', { rim: true, band: [2, 2] }),
    eye: '#e8a030',
    tunic: ramp('#c42a3e', CLOTH),
    tunicDark: ramp('#8e1c30', CLOTH),
    steel: ramp('#a4b2d0', METAL),
    pants: ramp('#3d3858', CLOTH),
    boots: ramp('#6c3d26', RIM),
    leather: ramp('#4e2c22', CLOTH),
    gold: ramp('#f6c63e', METAL),
    trimLine: ramp('#ffd458', { flat: true }),
    scarf: ramp('#ea3c4e', CLOTH),
    blade: ramp('#e4eefa', METAL),
    sheath: ramp('#7a1e2e', RIM),
    cuff: ramp('#9a5a36', RIM),
  },
  anim: {
    pose(name, i, p) {
      if (name === 'ready') return { ...p, arms: { N: [0.75, -1.0], F: [0.95, -1.1] }, weapon: { a: 1.4 + (p.bob ? 0.05 : 0), z: 25 } };
      if (name === 'cast') return { ...p, weapon: { a: 0.2, z: 25 } };
      return p;
    },
  },
  draw(F, sk, p) {
    const M = this.M;
    const v = sk.view;
    const side = v === 'side', front = v === 'front', back = v === 'back';
    const [nx, ny] = sk.neck;
    const [sx, sy] = sk.sc, [px, py] = sk.hip;
    const sw = sk.sway, fl = sk.flow;
    magicCircle(F, sk, '#ffd25a', p.circle);
    // scarf tails
    const tails = F.layer(back ? 40 : -40);
    if (side) {
      lock(tails, [nx - 3, ny + 1.5], [nx - 13 - fl * 6, ny + 10 - fl * 5 + sw * 1.5], 4.4, 2.4, 1.5 + sw * 2, M.scarf);
      lock(tails, [nx - 2, ny + 2.5], [nx - 10 - fl * 4, ny + 14 - fl * 4 + sw], 3.6, 2, 1 + sw * 1.5, M.scarf);
    } else if (back) {
      lock(tails, [nx - 1, ny + 1], [nx - 3 + sw * 2 - fl, ny + 17 - fl * 4], 4.2, 2.6, sw * 1.5, M.scarf);
      lock(tails, [nx + 1.5, ny + 1], [nx + 3 + sw * 1.5, ny + 14 - fl * 3], 3.6, 2.2, sw, M.scarf);
    }
    arm(F.layer(back ? 20 : -30), sk.armF, M, { sleeve: M.tunic, fore: M.steel, hand: 2.6, glove: M.steel });
    legs(F, sk, M, { knee: back ? null : M.steel });
    // body: tunic, dark skirt, breastplate with gold trim, tabard with the crest
    torso(F.layer(0), sk, M.tunic);
    const skirt = F.layer(3);
    skirt.poly([[px - 6, py - 2], [px + 6, py - 2], [px + 7.4 + sw * 0.4, py + 6], [px - 7.6 + sw * 0.4, py + 6]], M.tunicDark);
    skirt.stroke([[px - 7.4 + sw * 0.4, py + 5.6], [px + 7.2 + sw * 0.4, py + 5.6]], 1, M.trimLine);
    if (!back) {
      const plate = F.layer(4);
      if (side) plate.poly([[sx - 3.6, sy - 0.5], [sx + 6.4, sy - 0.5], [sx + 7, sy + 3], [sx + 6, sy + 8], [sx - 2.4, sy + 8]], M.steel);
      else plate.poly([[sx - 5.4, sy - 0.5], [sx + 5.4, sy - 0.5], [sx + 5.8, sy + 3], [sx + 4.4, sy + 8], [sx - 4.4, sy + 8], [sx - 5.8, sy + 3]], M.steel);
      const tr = F.layer(4.5, { cast: false, noOutline: true });
      if (side) tr.stroke([[sx - 2.4, sy + 8], [sx + 6, sy + 8]], 1, M.trimLine);
      else tr.stroke([[sx - 4.4, sy + 8], [sx + 4.4, sy + 8]], 1, M.trimLine);
      const tab = F.layer(5);
      const tx = side ? px + 2.6 : px;
      tab.poly([[tx - 3, py - 3], [tx + 3, py - 3], [tx + 3.2 + sw * 0.6, py + 9], [tx + 0.2 + sw * 0.6, py + 10.5], [tx - 2.8 + sw * 0.6, py + 9]], M.tunic);
      const tg = F.layer(5.5, { cast: false, noOutline: true });
      tg.stroke([[tx - 2.8 + sw * 0.6, py + 8.6], [tx + 0.2 + sw * 0.6, py + 10], [tx + 3.2 + sw * 0.6, py + 8.6]], 1, M.trimLine);
      emblem(tab, Math.round(tx - 1 + sw * 0.3), Math.round(py + 2), ['.h.', 'hbh', '.b.'], M.gold);
    }
    const belt = F.layer(6);
    belt.rect(Math.round(px - 5.6), Math.round(py - 3.6), 12, 2, M.leather);
    if (!back) belt.rect(Math.round(side ? px + 2.5 : px - 1), Math.round(py - 3.6), 2, 2, M.gold);
    // sheath (field poses)
    if (!p.weapon && !back) {
      const sh = F.layer(side ? 7 : -5);
      const a = side ? [px - 1, py - 1] : [px - 4, py - 1];
      const b = side ? [px - 14, py + 10] : [px - 7, py + 13];
      sh.stroke([a, b], 3, M.sheath);
      sh.capsule(b[0], b[1], b[0], b[1], 1.6, 1.6, M.gold);
      if (side) {
        sh.stroke([[px + 0.5, py - 2.5], [px + 4, py - 6]], 2, M.leather);
        sh.stroke([[px - 1.5, py - 4.5], [px + 2, py + 0.5]], 2, M.gold);
      }
    }
    face(F, sk, M, v, p);
    rowanHair(F, sk.head, M, v, sw, fl);
    const wrap = F.layer(14);
    wrap.ellipse(nx, ny + 1, back ? 5.4 : 5.8, 2.8, M.scarf);
    if (front) lock(wrap, [nx - 2, ny + 2], [nx - 4 + sw, ny + 12], 3.6, 2.2, -0.5 + sw, M.scarf);
    // near arm + pauldron with a gold rim
    arm(F.layer(back ? -30 : raised(sk) ? 8.6 : 20), sk.armN, M, { sleeve: M.tunic, fore: M.steel, hand: 2.8, glove: M.steel, band: M.gold });
    const pd = F.layer(back ? -29 : 21);
    const [ax, ay] = sk.armN[0];
    pd.ellipse(ax, ay + 0.4, 4.8, 3.8, M.steel);
    pd.ellipse(ax, ay + 3.4, 4.6, 1.1, M.gold);
    pd.ellipse(ax + 0.4, ay - 1.2, 2.6, 1.6, M.steel);
    if (front) F.layer(-28).ellipse(sk.armF[0][0], sk.armF[0][1] + 0.4, 4.8, 3.8, M.steel);
    if (p.weapon) {
      if (p.weapon.smear) smear(F, sk.armN[0], 12, 30, p.weapon.smear[0], p.weapon.smear[1]);
      longsword(F.layer(raised(sk) ? 8.4 : p.weapon.z ?? 25), sk.armN[2], p.weapon.a ?? 0.3, M);
      if (p.glow) {
        const [dx, dy] = dirOf(p.weapon.a ?? 0);
        sparkles(F, [sk.armN[2][0] + dx * 16, sk.armN[2][1] + dy * 16], p.glow, '#ffd860');
      }
    }
  },
};
function rowanHair(F, hc, M, v, sw, fl) {
  const [hx, hy] = hc;
  const H = M.hair;
  const L = F.layer(12, HEAD);
  if (v === 'side') {
    L.ellipse(hx - 1, hy - 2.5, 13, 11.6, H);
    L.clear((x, y) => ((x - (hx + 5)) / 10.2) ** 2 + ((y - (hy + 6.5)) / 10.2) ** 2 < 1);
    spike(L, [hx - 2, hy - 6], [hx + 3, hy - 7], [hx + 1, hy + 0.5], 1.2, H);
    spike(L, [hx + 2, hy - 7], [hx + 7.5, hy - 6], [hx + 6.5, hy - 0.5], 1, H);
    spike(L, [hx + 6, hy - 6.5], [hx + 10.5, hy - 3.5], [hx + 12, hy - 1], 0.6, H);
    spike(L, [hx - 5, hy - 3], [hx - 1, hy - 3], [hx - 2, hy + 7], -0.6, H);
    spike(L, [hx - 12, hy - 7], [hx - 10, hy + 1], [hx - 18 - fl * 2, hy - 0.5 + sw], 1, H);
    spike(L, [hx - 11, hy - 1], [hx - 7, hy + 4], [hx - 14.5 - fl * 2, hy + 7.5 + sw], 0.8, H);
    spike(L, [hx - 8, hy - 11], [hx - 2, hy - 13.5], [hx - 11, hy - 17], 1, H);
    spike(L, [hx - 2, hy - 13], [hx + 4, hy - 12], [hx + 1, hy - 17], -0.6, H);
    lock(L, [hx + 0.5, hy - 13], [hx + 5 + sw * 0.5, hy - 19], 2.4, 0.8, -1.4, H);
    clumpLines(L, hc, H, v);
    shine(L, hc, 1, H, v);
  } else if (v === 'front') {
    L.ellipse(hx, hy - 2.5, 13.4, 11.6, H);
    L.clear((x, y) => ((x - hx) / 10) ** 2 + ((y - (hy + 6.5)) / 10) ** 2 < 1);
    spike(L, [hx - 11, hy - 5], [hx - 5, hy - 7], [hx - 8.5, hy - 0.5], 0.6, H);
    spike(L, [hx - 6, hy - 7], [hx + 0.5, hy - 7.5], [hx - 2.5, hy + 0.5], 0.8, H);
    spike(L, [hx - 0.5, hy - 7.5], [hx + 6, hy - 7], [hx + 3, hy + 0], -0.8, H);
    spike(L, [hx + 5, hy - 7], [hx + 11, hy - 5], [hx + 8.5, hy - 0.5], -0.6, H);
    spike(L, [hx - 13, hy - 3], [hx - 10, hy - 3], [hx - 11.5, hy + 7], 0.3, H);
    spike(L, [hx + 10, hy - 3], [hx + 13, hy - 3], [hx + 11.5, hy + 7], -0.3, H);
    spike(L, [hx - 10, hy - 10], [hx - 4, hy - 13], [hx - 14, hy - 15], 0.6, H);
    spike(L, [hx + 3, hy - 13], [hx + 9, hy - 10.5], [hx + 12, hy - 14], -0.6, H);
    lock(L, [hx + 1, hy - 13.5], [hx + 4 + sw * 0.5, hy - 19.5], 2.4, 0.8, -1.2, H);
    clumpLines(L, hc, H, v);
    shine(L, hc, 1, H, v);
  } else {
    L.ellipse(hx, hy - 1.5, 13.4, 12.4, H);
    spike(L, [hx - 9, hy + 6], [hx - 3, hy + 8], [hx - 6.5 + sw, hy + 13], 0.5, H);
    spike(L, [hx - 3, hy + 8], [hx + 3, hy + 8], [hx + sw, hy + 14], 0.5, H);
    spike(L, [hx + 3, hy + 8], [hx + 9, hy + 6], [hx + 6.5 + sw, hy + 13], -0.5, H);
    spike(L, [hx - 13, hy - 2], [hx - 11, hy + 5], [hx - 16, hy + 3], 0.5, H);
    spike(L, [hx + 11, hy + 5], [hx + 13, hy - 2], [hx + 16, hy + 3], -0.5, H);
    lock(L, [hx + 1, hy - 13], [hx + 4 + sw * 0.5, hy - 19], 2.4, 0.8, -1.2, H);
    clumpLines(L, hc, H, v);
    shine(L, hc, 1, H, v, { dx: 0, dy: -4, a0: 200, a1: 340 });
  }
}

// ---------------------------------------------------------------------------------------------------------------- Isolde
export const Isolde = {
  id: 'isolde',
  name: 'Isolde Venn',
  M: {
    skin: ramp('#fbe0cc', { band: [2, 3], shade: 0.9, deep: 0.78, deepEdge: false }),
    hair: ramp('#e6def8', { rim: true, shade: 0.8, deep: 0.62, band: [2, 2] }),
    eye: '#36bff0',
    coat: ramp('#3a3486', CLOTH),
    coatDark: ramp('#28226a', CLOTH),
    cape: ramp('#8fd6f2', CLOTH),
    fur: ramp('#f6f8ff', { shade: 0.86, deep: 0.72 }),
    trim: ramp('#f2c64a', METAL),
    pants: ramp('#2c2446', CLOTH),
    boots: ramp('#d8e4f8', { rim: true, shade: 0.8 }),
    cuff: ramp('#3a3486'),
    leather: ramp('#3a3458'),
    gold: ramp('#f2c64a', METAL),
    trimLine: ramp('#ffd458', { flat: true }),
    gem: ramp('#5ee8ff', METAL),
    tiara: ramp('#ffd458', { flat: true }),
    silver: ramp('#c6d0e6', METAL),
    book: ramp('#5a2a78', RIM),
    bookSpine: ramp('#3a1a52', RIM),
    page: ramp('#fff4dc', { shade: 0.9, deep: 0.82, deepEdge: false }),
  },
  anim: {
    pose(name, i, p) {
      if (name === 'ready') return { ...p, arms: { N: [1.9, -0.7], F: [0.8, -1.0] }, weapon: { a: 0.55, z: 25 }, legs: { N: [-0.55, 0.3], F: [0.5, -0.6] }, crouch: 2 };
      if (name === 'attack') return { ...p, weapon: { ...p.weapon, a: p.weapon.a * 0.6, smear: p.weapon.smear && [p.weapon.smear[0] * 0.6, p.weapon.smear[1] * 0.6] }, glow: i === 2 || i === 3 ? 3 : 0 };
      return p;
    },
  },
  draw(F, sk, p) {
    const M = this.M;
    const v = sk.view;
    const side = v === 'side', back = v === 'back';
    const [hx, hy] = sk.head;
    const [nx, ny] = sk.neck;
    const [sx, sy] = sk.sc, [px, py] = sk.hip;
    const sw = sk.sway, fl = sk.flow;
    const flare = p.flare ?? 0;
    const H = M.hair;
    magicCircle(F, sk, '#7ce8ff', p.circle);
    // long hair behind the body (over it in back view); it flares up while casting
    const bh = F.layer(back ? 30 : -35);
    if (side) {
      lock(bh, [hx - 7, hy - 4], [hx - 14 - fl * 6 + sw, hy + 30 - fl * 6], 13, 4, -2 + sw * 2, H);
      lock(bh, [hx - 3, hy], [hx - 7 - fl * 5 + sw * 1.5, hy + 31 - fl * 5], 9, 3, -1 + sw * 2, H);
      lock(bh, [hx - 11, hy - 2], [hx - 18 - fl * 7 + sw, hy + 24 - fl * 7], 6, 2, -1.5 + sw, H);
    } else {
      bh.ellipse(hx, hy - 1, 13.4, 12.4, H);
      for (const s of [-1, 1]) {
        lock(bh, [hx + s * 8, hy], [hx + s * 11 + sw, hy + 30 - fl * 3], 9, 4, s * -1 + sw, H);
        lock(bh, [hx + s * 4, hy + 4], [hx + s * 6 + sw, hy + 32 - fl * 3], 8, 3, sw, H);
      }
      if (back) lock(bh, [hx, hy + 2], [hx + sw * 1.5, hy + 33], 10, 4, sw, H);
    }
    // the hood (down, behind the head) with its fur rim
    const hood = F.layer(back ? 31 : -34);
    if (side) {
      hood.ellipse(nx - 5, ny - 1, 5.6, 4.4, M.cape);
      hood.stroke([[nx - 9, ny - 3], [nx - 6, ny - 5.5], [nx - 2, ny - 4]], 1.8, M.fur);
    }
    if (!back && !p.portrait) grimoire(F, sk, p, M, side, sw);
    legs(F, sk, M, { thigh: 2.4, shin: 2.1, bootH: 7.6 });
    torso(F.layer(0), sk, M.coat, { w: 6, waist: 4.6, hips: 5 });
    // skirt: dark under-skirt + coat skirt with gold trim and a fur hem
    const hem = py + 11;
    const fx = flare * 2.4;
    F.layer(2).poly([[px - 5, py - 2], [px + 5, py - 2], [px + 8 + fx + sw * 0.6, hem + 1.5], [px - 8 - fx + sw * 0.6, hem + 1.5]], M.coatDark);
    F.layer(3).poly([[px - 5.4, py - 3], [px + 5.6, py - 3], [px + 9.6 + fx + sw * 0.8, hem - flare], [px + 3, hem + 1], [px - 3, hem + 1], [px - 9.4 - fx + sw * 0.8, hem - flare]], M.coat);
    F.layer(4).stroke([[px - 9.4 - fx + sw * 0.8, hem - 0.5 - flare], [px - 3, hem + 0.5], [px + 3, hem + 0.5], [px + 9.6 + fx + sw * 0.8, hem - 0.5 - flare]], 2.6, M.fur);
    if (!back) {
      const tr = F.layer(5, { cast: false, noOutline: true });
      if (side) tr.stroke([[sx + 5, sy + 1], [px + 5, py - 2], [px + 7.6 + sw * 0.6, hem - 2]], 1, M.trimLine);
      else tr.stroke([[sx, sy + 1], [px, py - 2], [px + sw * 0.6, hem - 2]], 1, M.trimLine);
      tr.rect(Math.round(px - 5), Math.round(py - 3.5), 11, 1, M.trimLine);
    }
    face(F, sk, M, v, p);
    isoldeHair(F, sk.head, M, v, sw);
    // capelet (2nd cloth layer) with gold trim and a fur collar
    const cp = F.layer(14);
    if (side) cp.poly([[nx - 6, ny], [nx + 4, ny + 0.5], [sx + 7.4, sy + 5 - flare], [sx + 2, sy + 7], [sx - 7 - flare, sy + 6]], M.cape);
    else cp.poly([[nx - 5, ny], [nx + 5, ny], [sx + 8.4 + flare, sy + 5], [sx + 4, sy + 7], [sx - 4, sy + 7], [sx - 8.4 - flare, sy + 5]], M.cape);
    const ct = F.layer(14.5, { cast: false, noOutline: true });
    if (side) ct.stroke([[sx - 7 - flare, sy + 5.6], [sx + 2, sy + 6.6], [sx + 7.4, sy + 4.6 - flare]], 1, M.trimLine);
    else ct.stroke([[sx - 8.4 - flare, sy + 4.6], [sx - 4, sy + 6.6], [sx + 4, sy + 6.6], [sx + 8.4 + flare, sy + 4.6]], 1, M.trimLine);
    const col = F.layer(15);
    col.ellipse(nx, ny + 1.5, 6.6, 3, M.fur);
    for (const dx of [-5, -2, 1, 4]) col.ellipse(nx + dx + 0.5, ny + 3.4, 1.6, 1.2, M.fur);
    if (!back) col.paint(nx, ny + 3, ['b', M.gem]);
    // arms: bell sleeves with fur cuffs
    arm(F.layer(back ? 20 : -30), sk.armF, M, { sleeve: M.coat, bell: 3.2, cuff: M.fur, hand: 2.2 });
    arm(F.layer(back ? -30 : raised(sk) ? 8.6 : 20), sk.armN, M, { sleeve: M.coat, bell: 3.2, cuff: M.fur, hand: 2.2 });
    // the crystal wand
    if (!back) {
      const w = F.layer(raised(sk) ? 8.4 : side ? 24 : 21);
      const [wx, wy] = sk.armN[2];
      const a = p.weapon?.a ?? 0.35;
      const [dx, dy] = dirOf(a);
      if (p.weapon?.smear) smear(F, sk.armN[0], 10, 22, p.weapon.smear[0], p.weapon.smear[1], '#e8fcff', '#6fe0ff');
      w.stroke([[wx - dx * 2, wy - dy * 2], [wx + dx * 8, wy + dy * 8]], 1.4, M.silver);
      w.capsule(wx + dx * 7.5, wy + dy * 7.5, wx + dx * 7.5, wy + dy * 7.5, 1.4, 1.4, M.gold);
      const cx = wx + dx * 10.5, cy = wy + dy * 10.5;
      w.poly([[cx - dx * 3, cy - dy * 3], [cx - dy * 2.2, cy + dx * 2.2], [cx + dx * 4, cy + dy * 4], [cx + dy * 2.2, cy - dx * 2.2]], M.gem);
      if (p.glow) sparkles(F, [cx, cy], p.glow, '#9cf0ff');
    }
  },
};
function grimoire(F, sk, p, M, side, sw) {
  const [sx, sy] = sk.sc;
  const open = (p.glow ?? 0) >= 2;
  const bx = side ? sx + 18 : sx + 16, by = sy + Math.round(sw * 1.2) - (open ? 2 : 0);
  const B = F.layer(side ? 31 : -40);
  if (!open) {
    // closed: dark cover, cream page edge, gold corners + clasp, a glowing rune
    // page block (right + bottom), then the cover over it, spine on the left with gold bands, clasp, corners, a glowing rune
    const P = F.layer(side ? 30.5 : -40.5);
    P.poly([[bx - 3, by - 4], [bx + 5, by - 4], [bx + 6.5, by - 2.5], [bx + 6.5, by + 6], [bx - 1.5, by + 6], [bx - 3, by + 4.5]], M.page);
    for (let y = -2; y <= 5; y += 2) P.paint(bx + 5.6, by + y, ['s', M.page]);
    B.poly([[bx - 4, by - 5], [bx + 4.5, by - 5], [bx + 4.5, by + 4.5], [bx - 4, by + 4.5]], M.book);
    B.rect(Math.round(bx - 4), Math.round(by - 5), 2, 10, M.bookSpine);
    for (const y of [-3, 2]) B.paint(bx - 4, by + y, ['b', M.gold]), B.paint(bx - 3, by + y, ['b', M.gold]);
    for (const [x, y] of [[4, -5], [4, 4], [3, -5], [4, -4], [3, 4], [4, 3]]) B.paint(bx + x, by + y, ['b', M.gold]);
    B.paint(bx + 4, by - 0.5, ['h', M.gold]);
    B.paint(bx + 4, by + 0.5, ['b', M.gold]);
    B.paint(bx + 0.5, by - 1.5, ['b', M.gem]);
    B.paint(bx - 0.5, by - 0.5, ['l', M.gem]);
    B.paint(bx + 1.5, by - 0.5, ['l', M.gem]);
    B.paint(bx + 0.5, by + 0.5, ['b', M.gem]);
    B.paint(bx + 0.5, by - 0.5, ['h', M.gem]);
    return;
  }
  B.poly([[bx - 7, by - 1], [bx, by + 1], [bx + 7, by - 1], [bx + 7, by + 5], [bx, by + 7.5], [bx - 7, by + 5]], M.book);
  const pg = F.layer(side ? 32 : -39, { cast: false });
  pg.poly([[bx - 6, by - 2.5], [bx - 0.5, by - 0.5], [bx - 0.5, by + 5], [bx - 6, by + 3.2]], M.page);
  pg.poly([[bx + 0.5, by - 0.5], [bx + 6, by - 2.5], [bx + 6, by + 3.2], [bx + 0.5, by + 5]], M.page);
  for (let i = 0; i < 4; i++) {
    pg.paint(bx - 5 + i, by + 0.5 + i * 0.35, ['s', M.page]);
    pg.paint(bx + 2 + i, by + 1.5 - i * 0.35, ['s', M.page]);
  }
  sparkles(F, [bx, by - 3], Math.max(1, (p.glow ?? 0) - 1), '#9cf0ff');
}
function isoldeHair(F, hc, M, v, sw) {
  const [hx, hy] = hc;
  const H = M.hair;
  const L = F.layer(12, HEAD);
  const tiara = (cx, y, w) => {
    const T = F.layer(13, HEAD);
    T.stroke([[cx - w, y + 1.4], [cx, y], [cx + w, y + 1.4]], 1.2, M.trimLine);
    T.poly([[cx - 1.6, y], [cx, y - 3.6], [cx + 1.6, y]], M.tiara);
    T.poly([[cx - 5, y + 0.6], [cx - 4, y - 1.8], [cx - 3, y + 0.4]], M.tiara);
    T.poly([[cx + 3, y + 0.4], [cx + 4, y - 1.8], [cx + 5, y + 0.6]], M.tiara);
    T.paint(cx, y - 1, ['b', M.gem]);
  };
  if (v === 'back') {
    L.ellipse(hx, hy - 1.5, 13.4, 12.4, H);
    clumpLines(L, hc, H, v);
    shine(L, hc, 1, H, v, { dx: 0, dy: -4, a0: 200, a1: 340 });
    return;
  }
  if (v === 'side') {
    L.ellipse(hx - 1, hy - 2.5, 13, 11.8, H);
    L.clear((x, y) => ((x - (hx + 5)) / 10.2) ** 2 + ((y - (hy + 6.5)) / 10.2) ** 2 < 1);
    L.poly([[hx - 3, hy - 7], [hx + 11, hy - 5], [hx + 12, hy - 1], [hx + 10, hy - 0.5], [hx + 9, hy - 1.5], [hx + 7.5, hy + 0], [hx + 6, hy - 1.5], [hx + 4, hy + 0.5], [hx + 2.5, hy - 1], [hx + 0.5, hy + 0.5], [hx - 3, hy + 0]], H);
    lock(L, [hx - 3, hy - 2], [hx - 2 + sw * 0.6, hy + 9], 4.6, 3, 0.3, H);
    const B = F.layer(17, HEAD);
    for (let i = 0; i < 6; i++) B.ellipse(hx - 2 + sw * (0.2 + i * 0.12), hy + 9 + i * 2.2, 1.9, 1.4, H);
    B.ellipse(hx - 2 + sw * 0.9, hy + 22, 1.3, 1.7, M.cape);
    clumpLines(L, hc, H, v, 4);
    shine(L, hc, 1, H, v);
    tiara(hx + 2.5, hy - 8.5, 6);
  } else {
    L.ellipse(hx, hy - 2.5, 13.4, 11.8, H);
    L.clear((x, y) => ((x - hx) / 10) ** 2 + ((y - (hy + 6.5)) / 10) ** 2 < 1);
    L.poly([[hx - 11, hy - 5], [hx + 11, hy - 5], [hx + 10.5, hy - 1], [hx + 8, hy], [hx + 6, hy - 1.5], [hx + 3, hy + 0.5], [hx, hy - 1], [hx - 3, hy + 0.5], [hx - 6, hy - 1.5], [hx - 8, hy], [hx - 10.5, hy - 1]], H);
    for (const s of [-1, 1]) lock(L, [hx + s * 10.5, hy - 2], [hx + s * 11 + sw * 0.6, hy + 10], 4.4, 2.6, 0, H);
    const B = F.layer(17, HEAD);
    for (let i = 0; i < 6; i++) B.ellipse(hx - 11 + sw * (0.2 + i * 0.12), hy + 10 + i * 2.2, 1.9, 1.4, H);
    B.ellipse(hx - 11 + sw * 0.9, hy + 23, 1.3, 1.7, M.cape);
    clumpLines(L, hc, H, v, 4);
    shine(L, hc, 1, H, v);
    tiara(hx, hy - 8.5, 8);
  }
}

// ---------------------------------------------------------------------------------------------------------------- Cedric
export const Cedric = {
  id: 'cedric',
  name: 'Brother Cedric',
  M: {
    skin: ramp('#d39a70', { band: [2, 3], shade: 0.92, deep: 0.8, deepEdge: false }),
    hair: ramp('#3a2620', { rim: true, band: [2, 2] }),
    eye: '#4fb37a',
    blush: [214, 120, 96],
    robe: ramp('#f3ead6', { rim: true, shade: 0.84, deep: 0.68 }),
    over: ramp('#5e9e86', CLOTH),
    stole: ramp('#e0574a', CLOTH),
    gold: ramp('#ecb83c', METAL),
    trimLine: ramp('#ffd458', { flat: true }),
    rope: ramp('#c9a46a', CLOTH),
    pants: ramp('#6c5844', CLOTH),
    boots: ramp('#6a4430', RIM),
    cuff: ramp('#8a5e3e'),
    leather: ramp('#4a3024'),
    wood: ramp('#8e5a34', RIM),
    brass: ramp('#f0c85a', METAL),
    bead: ramp('#8a4e2e', RIM),
  },
  anim: {
    mouth: 'smile',
    pose(name, i, p) {
      if (name === 'ready') return { ...p, arms: { N: [1.0, -1.1], F: [1.25, -1.0] }, weapon: { a: 0.32 + (p.bob ? 0.04 : 0), z: 25 } };
      return p;
    },
  },
  draw(F, sk, p) {
    const M = this.M;
    const v = sk.view;
    const side = v === 'side', front = v === 'front', back = v === 'back';
    const [nx, ny] = sk.neck;
    const [sx, sy] = sk.sc, [px, py] = sk.hip;
    const sw = sk.sway;
    const flare = p.flare ?? 0;
    magicCircle(F, sk, '#ffe48a', p.circle);
    legs(F, sk, M, { bootH: 5 });
    torso(F.layer(0), sk, M.robe, { w: 6.8, waist: 5.4, hips: 6 });
    // long inner robe (cream) + shorter sage over-robe, gold hems
    const hem = py + 16;
    const fx = flare * 2.4;
    const robe = F.layer(2);
    robe.poly([[px - 6, py - 3], [px + 6.2, py - 3], [px + 8.6 + fx + sw * 0.7, hem - flare], [px - 8.4 - fx + sw * 0.7, hem - flare]], M.robe);
    robe.stroke([[px - 8.4 - fx + sw * 0.7, hem - 0.7 - flare], [px + 8.6 + fx + sw * 0.7, hem - 0.7 - flare]], 1.2, M.trimLine);
    const over = F.layer(3);
    const oh = py + 9;
    if (side) over.poly([[sx - 6, sy], [sx + 1, sy], [px - 0.5, py - 2], [px + sw * 0.6, oh], [px - 8.6 - fx + sw * 0.6, oh - flare]], M.over);
    else if (front) {
      over.poly([[sx - 7, sy], [sx - 2.6, sy], [px - 2.6, py - 2], [px - 3 + sw * 0.6, oh], [px - 8.6 - fx + sw * 0.6, oh - flare]], M.over);
      over.poly([[sx + 2.6, sy], [sx + 7, sy], [px + 8.6 + fx + sw * 0.6, oh - flare], [px + 3 + sw * 0.6, oh], [px + 2.6, py - 2]], M.over);
    } else over.poly([[sx - 7, sy], [sx + 7, sy], [px + 8.6 + fx + sw * 0.6, oh - flare], [px - 8.6 - fx + sw * 0.6, oh - flare]], M.over);
    // rope belt with a knot and tassels
    const belt = F.layer(6);
    belt.rect(Math.round(px - 6), Math.round(py - 4), 13, 2, M.rope);
    if (!back) {
      const kx = side ? px + 3 : px + 2;
      belt.ellipse(kx, py - 3, 1.6, 1.6, M.rope);
      belt.stroke([[kx, py - 2], [kx + 0.5 + sw * 0.8, py + 6]], 1.2, M.rope);
      belt.stroke([[kx + 1.2, py - 2], [kx + 2 + sw * 0.8, py + 5]], 1.2, M.rope);
      belt.paint(kx + 0.5 + sw * 0.8, py + 6, ['b', M.gold]);
    }
    face(F, sk, M, v, p);
    cedricHair(F, sk.head, M, v);
    // red shoulder sash with a gold sun; prayer beads with a gold pendant
    const sash = F.layer(16);
    if (side) {
      sash.stroke([[sx - 3, sy - 0.5], [sx + 1, sy + 5], [px + 4, py - 2]], 3, M.stole);
      emblem(sash, Math.round(sx), Math.round(sy + 3), ['h.h', '.b.', 'h.h'], M.gold);
      const bd = F.layer(17);
      for (let i = 0; i < 6; i++) bd.ellipse(nx + 1.5 + i * 0.9, ny + 2 + i * 1.3, 0.9, 0.9, M.bead);
      bd.ellipse(nx + 6.6, ny + 10, 1.3, 1.5, M.gold);
    } else if (front) {
      sash.stroke([[sx - 5.5, sy - 0.5], [sx - 1, sy + 5], [px + 5, py - 2.5]], 3, M.stole);
      emblem(sash, Math.round(sx - 3), Math.round(sy + 2), ['h.h', '.b.', 'h.h'], M.gold);
      const bd = F.layer(17);
      for (let i = -4; i <= 4; i++) bd.ellipse(nx + i, ny + 3 + (16 - i * i) * 0.25, 0.8, 0.8, M.bead);
      bd.ellipse(nx, ny + 8.5, 1.4, 1.6, M.gold);
    } else sash.stroke([[sx + 5.5, sy - 0.5], [sx + 1, sy + 5], [px - 5, py - 2.5]], 3, M.stole);
    // arms: wide sleeves with gold cuffs
    arm(F.layer(back ? 20 : -30), sk.armF, M, { sleeve: M.robe, bell: 3.4, cuff: M.gold, hand: 2.4 });
    arm(F.layer(back ? -30 : raised(sk) ? 8.6 : 20), sk.armN, M, { sleeve: M.robe, bell: 3.4, cuff: M.gold, hand: 2.4 });
    // the ringed staff: behind him in the field (far hand), held forward in battle
    if (!p.portrait) {
      const idle = !p.weapon;
      const hand = idle ? sk.armF[2] : sk.armN[2];
      const z = back ? 22 : idle ? -32 : raised(sk) ? 8.4 : 25;
      const w = F.layer(z);
      const [wx, wy] = hand;
      const a = p.weapon?.a ?? 0.05;
      const [dx, dy] = dirOf(a);
      if (p.weapon?.smear) smear(F, sk.armN[0], 14, 34, p.weapon.smear[0], p.weapon.smear[1], '#fff8e0', '#ffd27a');
      const up = idle ? 38 : 30;
      const top = [wx + dx * up, wy + dy * up];
      w.stroke([[wx - dx * 16, wy - dy * 16], top], 2.2, M.wood);
      w.capsule(wx + dx * (up - 4), wy + dy * (up - 4), wx + dx * (up - 4), wy + dy * (up - 4), 1.6, 1.6, M.brass);
      const r = F.layer(z + 1);
      const rc = [top[0] + dx * 3.2, top[1] + dy * 3.2];
      r.ellipse(rc[0], rc[1], 4, 4, M.brass);
      r.clear((x, y) => Math.hypot(x + 0.5 - rc[0], y + 0.5 - rc[1]) < 2.3);
      r.ellipse(rc[0] + 1.4, rc[1] + 3.6, 1.2, 1.4, M.brass);
      r.ellipse(rc[0] - 2.6, rc[1] + 2.4, 1, 1.2, M.brass);
      if (p.glow) sparkles(F, rc, p.glow, '#fff0a0');
    }
  },
};
function cedricHair(F, hc, M, v) {
  const [hx, hy] = hc;
  const H = M.hair;
  const L = F.layer(12, HEAD);
  const bumps = (pts) => pts.forEach(([x, y, r]) => L.ellipse(hx + x, hy + y, r, r * 0.9, H));
  if (v === 'side') {
    L.ellipse(hx - 1.5, hy - 3, 12.6, 10.6, H);
    bumps([[-12, -3, 3], [-11, 2, 2.8], [-9, -9, 3.2], [-4, -12.5, 3.2], [2, -12.5, 3], [7, -10, 2.8], [10.5, -6, 2.4]]);
    L.clear((x, y) => ((x - (hx + 5)) / 10.2) ** 2 + ((y - (hy + 6)) / 10) ** 2 < 1);
    bumps([[1, -5.5, 2.4], [5, -5.2, 2.3], [8.5, -4.2, 2]]);
    L.clear((x, y) => y > hy - 2.2 && x > hx - 1);
  } else if (v === 'front') {
    L.ellipse(hx, hy - 3, 12.8, 10.8, H);
    bumps([[-11.5, -4, 2.8], [11.5, -4, 2.8], [-8, -10, 3.2], [-2.5, -12.5, 3.2], [3, -12.5, 3.2], [8.5, -10, 3]]);
    L.clear((x, y) => ((x - hx) / 10) ** 2 + ((y - (hy + 6)) / 10) ** 2 < 1);
    bumps([[-6, -5, 2.4], [-2, -5.6, 2.4], [2, -5.6, 2.4], [6, -5, 2.4]]);
    L.clear((x, y) => y > hy - 2.4 && Math.abs(x - hx) < 9.6);
  } else {
    L.ellipse(hx, hy - 1.5, 12.8, 11.6, H);
    bumps([[-11, 2, 3], [11, 2, 3], [-6, 7, 3], [0, 8, 3], [6, 7, 3], [-8, -9, 3], [0, -12, 3.2], [8, -9, 3]]);
  }
  // curls: small dark / light arcs
  for (const [x, y] of v === 'side' ? [[-8, -6], [-3, -9], [3, -9], [-10, 0], [-5, -2]] : v === 'front' ? [[-7, -8], [0, -10], [7, -8], [-10, -1], [10, -1]] : [[-6, -6], [0, -8], [6, -6], [-4, 2], [4, 2]]) {
    L.paint(hx + x, hy + y, ['d', H]);
    L.paint(hx + x + 1, hy + y + 1, ['d', H]);
    L.paint(hx + x - 1, hy + y - 1, ['l', H]);
  }
  shine(L, hc, 1, H, v, v === 'back' ? { dx: 0, dy: -4, a0: 200, a1: 340 } : { ry: 7, rx: 8.5 });
}

// ---------------------------------------------------------------------------------------------------------------- Wren
export const Wren = {
  id: 'wren',
  name: 'Wren',
  M: {
    skin: ramp('#f8d6ba', { band: [2, 3], shade: 0.9, deep: 0.78, deepEdge: false }),
    hair: ramp('#e4622e', { rim: true, band: [2, 2] }),
    eye: '#22b898',
    cloak: ramp('#45425c', CLOTH),
    lining: ramp('#f4b830', RIM),
    shirt: ramp('#f2e4ca', { rim: true, shade: 0.86 }),
    vest: ramp('#a8693a', RIM),
    pants: ramp('#5a3250', CLOTH),
    boots: ramp('#4c3026', RIM),
    cuff: ramp('#f4b830'),
    leather: ramp('#6a3e26', RIM),
    bow: ramp('#9a5028', RIM),
    string: ramp('#f2e8d0', { flat: true }),
    fletch: ramp('#e24a3a'),
    feather: ramp('#f4f0ea', { rim: true }),
    metal: ramp('#f4c440', METAL),
    tip: ramp('#d8e0ee', METAL),
  },
  anim: {
    pose(name, i, p) {
      if (name === 'ready') return { ...p, arms: { N: [1.35, -2.0], F: [1.62, -0.05] }, weapon: { a: 0.25, z: 25, draw: 4, arrow: true }, legs: { N: [-0.7, 0.4], F: [0.6, -0.7] } };
      if (name === 'attack') {
        const D = [5, 6, 0, 0, 0, 2][i];
        return {
          ...p,
          x: [0, -1, -2, -1, 0, 0][i],
          lean: [-1, -2, -3, -1, 0, 1][i],
          arms: { N: [1.4, D > 3 ? -2.3 : -0.4], F: [1.62, -0.05] },
          weapon: { a: 0.25, z: 25, draw: D, arrow: D > 0, shot: i === 2 || i === 3 },
          face: { eyes: 'focus', mouth: i === 2 ? 'shout' : 'flat' },
        };
      }
      if (name === 'cast') return { ...p, arms: { N: [p.arms.N[0], -1.6], F: [p.arms.N[0] + 0.1, -0.1] }, weapon: { a: p.arms.N[0] * 0.35 - 0.2, z: 25, draw: i >= 1 && i <= 3 ? 5 : 0, arrow: i <= 3, up: true } };
      return p;
    },
  },
  draw(F, sk, p) {
    const M = this.M;
    const v = sk.view;
    const side = v === 'side', front = v === 'front', back = v === 'back';
    const [hx, hy] = sk.head;
    const [nx, ny] = sk.neck;
    const [sx, sy] = sk.sc, [px, py] = sk.hip;
    const sw = sk.sway, fl = sk.flow;
    magicCircle(F, sk, '#ffd060', p.circle);
    // the cloak behind (over the back in back view), mustard lining at its edge
    const ck = F.layer(back ? 30 : -38);
    if (side) {
      ck.poly([[nx - 1, ny], [nx - 6, ny + 1], [sx - 10 - fl * 6 + sw, py + 5 - fl * 3], [sx - 4 - fl * 3 + sw, py + 8 - fl * 2], [px - 1, py + 1], [sx + 2, sy + 2]], M.cloak);
      ck.stroke([[sx - 10 - fl * 6 + sw, py + 5 - fl * 3], [sx - 4 - fl * 3 + sw, py + 8 - fl * 2]], 1.8, M.lining);
    } else if (back) {
      ck.poly([[sx - 7, sy - 1], [sx + 7, sy - 1], [px + 8 + sw, py + 7 - fl * 2], [px - 8 + sw, py + 7 - fl * 2]], M.cloak);
      ck.stroke([[px + 8 + sw, py + 6.4 - fl * 2], [px - 8 + sw, py + 6.4 - fl * 2]], 1.8, M.lining);
    } else ck.poly([[sx - 8, sy], [sx + 8, sy], [px + 8.5 + sw, py + 7], [px - 8.5 + sw, py + 7]], M.lining);
    // the quiver on the back
    if (!front) {
      const q = F.layer(back ? 31 : -37);
      const a = back ? [sx + 3, sy + 10] : [sx - 4, sy + 10];
      const b = back ? [sx - 3, sy - 6] : [sx - 1, sy - 7];
      q.stroke([a, b], 4, M.leather);
      const m = [a[0] + (b[0] - a[0]) * 0.25, a[1] + (b[1] - a[1]) * 0.25];
      q.ellipse(m[0], m[1], 2.6, 1, M.metal);
      const f = F.layer(back ? 29.5 : -37.5);
      for (const d of [-1.4, 0, 1.4]) f.stroke([[b[0] + d, b[1]], [b[0] + d - 0.6, b[1] - 3.6]], 1.4, d === 0 ? M.feather : M.fletch);
    }
    legs(F, sk, M, { bootH: 8.4 });
    torso(F.layer(0), sk, M.shirt, { w: 6, waist: 4.8, hips: 5.4 });
    F.layer(3).poly([[px - 5.6, py - 3], [px + 5.8, py - 3], [px + 6.6 + sw * 0.3, py + 4.5], [px - 6.6 + sw * 0.3, py + 4.5]], M.pants);
    if (!back) {
      const vest = F.layer(4);
      if (side) vest.poly([[sx - 4.6, sy - 0.5], [sx + 3, sy - 0.5], [sx + 4.6, sy + 4], [px + 4.4, py - 2], [px - 5.2, py - 2]], M.vest);
      else {
        vest.poly([[sx - 6, sy - 0.5], [sx - 1.4, sy - 0.5], [px - 1.4, py - 2], [px - 5.4, py - 2]], M.vest);
        vest.poly([[sx + 1.4, sy - 0.5], [sx + 6, sy - 0.5], [px + 5.4, py - 2], [px + 1.4, py - 2]], M.vest);
      }
      const lace = F.layer(4.5, { cast: false, noOutline: true });
      for (let j = 0; j < 3; j++) lace.set(side ? sx + 3.6 : sx, sy + 2 + j * 2.4, M.metal);
    }
    const belt = F.layer(6);
    belt.rect(Math.round(px - 5.6), Math.round(py - 3.6), 12, 2, M.leather);
    if (!back) {
      belt.rect(Math.round(side ? px + 2 : px - 1), Math.round(py - 3.6), 2, 2, M.metal);
      const pouch = F.layer(7);
      pouch.ellipse(side ? px - 3.6 : px + 4, py - 0.5, 2.3, 2.1, M.leather);
      pouch.paint(side ? px - 3.6 : px + 4, py - 1, ['b', M.metal]);
    }
    const head = face(F, sk, M, v, p);
    if (!back) {
      const fx = side ? [hx + 1, hx + 3] : [hx - 7, hx - 5, hx + 5, hx + 7];
      for (const x of fx) head.paint(x, hy + 7.5 + (Math.round(x) % 2 === 0 ? 0 : -1), [196, 112, 80]);
    }
    wrenHair(F, sk.head, M, v, sw, fl);
    // the hood down on the shoulders (capelet) with lining, a feather on it
    const hood = F.layer(back ? 33 : 15);
    if (side) {
      hood.ellipse(nx - 4, ny + 0.5, 5.2, 3.8, M.cloak);
      hood.poly([[nx - 6, ny], [nx + 4, ny + 0.5], [sx + 6.6, sy + 4], [sx - 6, sy + 5]], M.cloak);
      hood.stroke([[sx - 6, sy + 4.6], [sx + 6.6, sy + 3.6]], 1.4, M.lining);
    } else if (front) {
      hood.poly([[nx - 5, ny], [nx + 5, ny], [sx + 8, sy + 4], [sx + 4, sy + 6], [sx - 4, sy + 6], [sx - 8, sy + 4]], M.cloak);
      hood.stroke([[sx - 8, sy + 3.8], [sx - 4, sy + 5.6], [sx + 4, sy + 5.6], [sx + 8, sy + 3.8]], 1.4, M.lining);
      hood.paint(nx, ny + 2, ['b', M.metal]);
    } else hood.ellipse(nx, ny + 1, 7, 4.4, M.cloak);
    const fe = F.layer(back ? 34 : -33);
    const fb = side ? [nx - 7, ny - 1] : back ? [nx + 4, ny - 1] : [nx + 6, ny - 1];
    lock(fe, fb, [fb[0] - 3 - fl * 2 + sw, fb[1] - 9], 2.8, 0.8, -1, M.feather);
    lock(fe, [fb[0] + 1, fb[1]], [fb[0] - 1 - fl * 2 + sw, fb[1] - 7], 2.2, 0.6, -0.6, M.fletch);
    // arms with leather bracers + buckles
    arm(F.layer(back ? 20 : -30), sk.armF, M, { sleeve: M.shirt, fore: M.leather, hand: 2.3, band: M.metal });
    arm(F.layer(back ? -30 : raised(sk) ? 8.6 : 20), sk.armN, M, { sleeve: M.shirt, fore: M.leather, hand: 2.3, band: M.metal });
    if (p.weapon && !back) wrenBow(F, sk, p, M);
    else if (!front) F.layer(back ? 32 : -36.5).stroke([[sx - 7, sy - 4], [sx - 3, sy + 3], [px - 1, py + 5]], 1.8, M.bow);
  },
};
function wrenBow(F, sk, p, M) {
  const W = p.weapon;
  const [bx, by] = sk.armF[2];
  const a = W.up ? W.a : 0;
  const ux = Math.sin(a), uy = -Math.cos(a), nx2 = -uy, ny2 = ux; // bow axis (up) and its forward normal
  const L = F.layer(22);
  const pts = [];
  for (let i = -6; i <= 6; i++) {
    const t = i / 6;
    const bend = 3.4 * (1 - t * t) - (Math.abs(t) > 0.78 ? (Math.abs(t) - 0.78) * 9 : 0);
    pts.push([bx + ux * t * 13 + nx2 * bend, by + uy * t * 13 + ny2 * bend]);
  }
  L.stroke(pts, 2, M.bow);
  L.capsule(bx, by, bx, by, 1.6, 1.6, M.leather);
  const draw = W.draw ?? 0;
  const nock = [bx - nx2 * draw * 1.6, by - ny2 * draw * 1.6];
  F.layer(22.5, { noOutline: true, cast: false }).stroke([pts[0], nock, pts[12]], 1, M.string);
  if (W.arrow) {
    const A = F.layer(23);
    A.stroke([nock, [bx + nx2 * 7, by + ny2 * 7]], 1.2, M.bow);
    A.poly([[bx + nx2 * 7 + ux * 1.4, by + ny2 * 7 + uy * 1.4], [bx + nx2 * 10, by + ny2 * 10], [bx + nx2 * 7 - ux * 1.4, by + ny2 * 7 - uy * 1.4]], M.tip);
    A.stroke([[nock[0], nock[1]], [nock[0] + nx2 * 2, nock[1] + ny2 * 2]], 2, M.fletch);
  }
  if (W.shot) {
    const T = F.layer(27, { noOutline: true, cast: false });
    const C = ramp('#fff0b8', { flat: true }), Wh = ramp('#ffffff', { flat: true });
    for (let t = 8; t < 34; t++) T.set(bx + nx2 * t, by + ny2 * t, t > 28 ? Wh : C);
    T.ellipse(bx + nx2 * 3, by + ny2 * 3, 2.2, 2.2, C);
  }
}
function wrenHair(F, hc, M, v, sw, fl) {
  const [hx, hy] = hc;
  const H = M.hair;
  const L = F.layer(12, HEAD);
  if (v === 'side') {
    L.ellipse(hx - 1, hy - 2.5, 12.8, 11.4, H);
    L.clear((x, y) => ((x - (hx + 5)) / 10.2) ** 2 + ((y - (hy + 6.5)) / 10.2) ** 2 < 1);
    spike(L, [hx - 2, hy - 6], [hx + 3, hy - 7], [hx + 3.5, hy + 0.5], 1.4, H);
    spike(L, [hx + 2, hy - 7], [hx + 8, hy - 6], [hx + 9, hy - 0.5], 1, H);
    spike(L, [hx + 7, hy - 6], [hx + 11, hy - 3], [hx + 12.5, hy - 1.5], 0.4, H);
    spike(L, [hx - 5, hy - 3], [hx - 1, hy - 3], [hx - 1, hy + 5], -0.5, H);
    spike(L, [hx - 12, hy - 5], [hx - 9, hy + 2], [hx - 15.5, hy + 2 + sw], 0.6, H);
    spike(L, [hx - 7, hy - 11], [hx - 1, hy - 13.5], [hx - 9.5, hy - 15.5], 0.8, H);
    spike(L, [hx - 1, hy - 13], [hx + 5, hy - 12], [hx + 4, hy - 17], -0.6, H);
    spike(L, [hx - 11, hy - 8], [hx - 8, hy - 11], [hx - 16, hy - 9], 0.5, H);
    const T = F.layer(-9, HEAD);
    lock(T, [hx - 9, hy + 3], [hx - 15 - fl * 3 + sw, hy + 10 - fl * 2], 3.6, 1.4, 0.8 + sw, H);
    T.ellipse(hx - 9.6, hy + 3.6, 1.6, 1.6, M.lining);
    clumpLines(L, hc, H, v, 5);
    shine(L, hc, 1, H, v);
  } else if (v === 'front') {
    L.ellipse(hx, hy - 2.5, 13, 11.4, H);
    L.clear((x, y) => ((x - hx) / 10) ** 2 + ((y - (hy + 6.5)) / 10) ** 2 < 1);
    spike(L, [hx - 11, hy - 5], [hx - 5, hy - 7], [hx - 9.5, hy + 0], 0.6, H);
    spike(L, [hx - 6, hy - 7], [hx + 1, hy - 7.5], [hx - 3.5, hy + 0.5], 0.8, H);
    spike(L, [hx, hy - 7.5], [hx + 6, hy - 7], [hx + 4.5, hy - 0.5], -0.8, H);
    spike(L, [hx + 5, hy - 7], [hx + 11, hy - 5], [hx + 9.5, hy + 0.5], -0.6, H);
    spike(L, [hx - 13, hy - 3], [hx - 10, hy - 3], [hx - 11, hy + 6], 0.3, H);
    spike(L, [hx + 10, hy - 3], [hx + 13, hy - 3], [hx + 11, hy + 6], -0.3, H);
    spike(L, [hx - 10, hy - 9], [hx - 5, hy - 12.5], [hx - 12.5, hy - 13], 0.8, H);
    spike(L, [hx - 2, hy - 13], [hx + 4, hy - 12.5], [hx + 3, hy - 16], -0.8, H);
    spike(L, [hx + 6, hy - 12], [hx + 10, hy - 8.5], [hx + 12, hy - 12], -0.8, H);
    clumpLines(L, hc, H, v, 5);
    shine(L, hc, 1, H, v);
  } else {
    L.ellipse(hx, hy - 1.5, 13, 12, H);
    spike(L, [hx - 8, hy + 6], [hx - 2, hy + 8], [hx - 5 + sw, hy + 12], 0.4, H);
    spike(L, [hx + 2, hy + 8], [hx + 8, hy + 6], [hx + 5 + sw, hy + 12], -0.4, H);
    spike(L, [hx - 10, hy - 9], [hx - 5, hy - 12.5], [hx - 12.5, hy - 13], 0.8, H);
    spike(L, [hx - 2, hy - 13], [hx + 4, hy - 12.5], [hx + 3, hy - 16], -0.8, H);
    spike(L, [hx + 6, hy - 12], [hx + 10, hy - 8.5], [hx + 12, hy - 12], -0.8, H);
    const T = F.layer(13, HEAD);
    lock(T, [hx, hy + 6], [hx + sw * 2, hy + 14], 3.6, 1.4, sw, H);
    T.ellipse(hx, hy + 6.4, 1.6, 1.6, M.lining);
    clumpLines(L, hc, H, v, 5);
    shine(L, hc, 1, H, v, { dx: 0, dy: -4, a0: 200, a1: 340 });
  }
}

export const HEROES = [Rowan, Isolde, Cedric, Wren];
export { arm, clumpLines, dirOf, emblem, face, legs, magicCircle, raised, smear, sparkles };
