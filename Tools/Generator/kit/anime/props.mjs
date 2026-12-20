// Small props of the anime-medieval set: lamp posts, barrels, crates, a cart, a well, market stalls, signposts, fences,
// banner poles, torches, braziers, treasure chests, rowboats, piers, haystacks, benches, bunting, rocks.
// Same conventions as buildings.mjs (slots → AnimeProps materials, metres, Y up, front +Z).
import { AGeo, add, mul, unit, yawFrame } from './geo.mjs';
import { Parts, cone, finial } from './buildings.mjs';
import { rng } from '../toon/noise.mjs';

/** Wrought-iron lamp post with a glass lantern (slot `lamp` glows at night). Lantern centre ≈ [0, 3.35, 0.55]. */
export function lampPost() {
  const P = new Parts();
  P.get('stone').lathe([0, -0.4, 0], [[0.32, 0], [0.3, 0.55], [0.18, 0.65]], { sides: 8, flat: true });
  P.get('iron').lathe([0, 0.25, 0], [[0.09, 0], [0.065, 3.1], [0.09, 3.2]], { sides: 8 });
  P.get('iron').bar([0, 3.15, 0], [0, 3.15, 0.62], 0.06, 0.06, 0.01);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI;
    P.get('iron').bar([0, 2.6 + Math.sin(a) * 0.35, Math.cos(a) * 0.3 + 0.3], [0, 2.6 + Math.sin(a + 0.52) * 0.35, Math.cos(a + 0.52) * 0.3 + 0.3], 0.04, 0.04, 0.01, [1, 0, 0]);
  }
  P.get('lamp').lathe([0, 2.85, 0.6], [[0.14, 0], [0.2, 0.2], [0.18, 0.42], [0.1, 0.5]], { sides: 6, flat: true, capBottom: true });
  P.get('iron').lathe([0, 3.33, 0.6], [[0.24, 0], [0.01, 0.26]], { sides: 6, flat: true, capBottom: true });
  P.get('iron').ball([0, 3.62, 0.6], 0.05, 3, 6);
  return P.out();
}

export function barrel(seed = 1) {
  const P = new Parts();
  const prof = [];
  for (let j = 0; j <= 6; j++) {
    const t = j / 6;
    prof.push([0.34 + Math.sin(t * Math.PI) * 0.07, t * 0.95]);
  }
  P.get(seed % 2 ? 'wood' : 'woodDark').lathe([0, 0, 0], prof, { sides: 12, capTop: true, uvScale: 0.5 });
  for (const t of [0.12, 0.85]) P.get('iron').lathe([0, t * 0.95 - 0.03, 0], [[0.36 + Math.sin(t * Math.PI) * 0.07 + 0.015, 0], [0.36 + Math.sin(t * Math.PI) * 0.07 + 0.015, 0.06]], { sides: 12 });
  return P.out();
}

export function crate(s = 0.8) {
  const P = new Parts();
  P.get('wood').block([-s / 2, 0, -s / 2], [s, s, s], 0.04);
  for (const z of [-1, 1]) {
    P.get('woodDark').bar([-s / 2 + 0.06, 0.06, (z * s) / 2 + z * 0.02], [s / 2 - 0.06, s - 0.06, (z * s) / 2 + z * 0.02], 0.1, 0.04, 0.01, [0, 0, z]);
    P.get('woodDark').block([-s / 2, s - 0.11, (z * s) / 2 - 0.02 + z * 0.02], [s, 0.1, 0.06], 0.02);
    P.get('woodDark').block([-s / 2, 0.01, (z * s) / 2 - 0.02 + z * 0.02], [s, 0.1, 0.06], 0.02);
  }
  return P.out();
}

/** A market stall: posts, a counter, a striped sloping awning with a scalloped edge, crates of fruit. */
export function marketStall(a = 'clothRed', b = 'clothCream', seed = 1) {
  const P = new Parts();
  const R = rng(seed);
  const W = 3.4, D = 2;
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) P.get('wood').block([x - 0.07, 0, z - 0.07], [0.14, z > 0 ? 2.4 : 2.9, 0.14], 0.03);
  P.get('wood').block([-W / 2, 0, D / 2 - 0.55], [W, 1.0, 0.55], 0.04);
  P.get(a).block([-W / 2 - 0.02, 0.62, D / 2 + 0.0], [W + 0.04, 0.32, 0.03], 0.01);
  // awning: stripes from the back (2.95) down to the front (2.35), over the edge by 0.4
  const n = 8;
  for (let i = 0; i < n; i++) {
    const x0 = -W / 2 - 0.15 + ((W + 0.3) * i) / n, x1 = -W / 2 - 0.15 + ((W + 0.3) * (i + 1)) / n;
    const g = P.get(i % 2 ? b : a);
    const q = [[x0, 2.95, -D / 2 - 0.1], [x1, 2.95, -D / 2 - 0.1], [x1, 2.3, D / 2 + 0.4], [x0, 2.3, D / 2 + 0.4]];
    const nn = unit([0, 1, 0.6]);
    g.card(q[3], q[2], q[1], q[0], nn, nn, nn, nn, [[0, 0], [1, 0], [1, 1], [0, 1]], true);
    // scallop
    g.card([x0, 2.3, D / 2 + 0.4], [x1, 2.3, D / 2 + 0.4], [x1, 2.12, D / 2 + 0.41], [x0 + (x1 - x0) * 0.5, 2.0, D / 2 + 0.41], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], undefined, true);
  }
  // goods
  for (let k = 0; k < 3; k++) {
    const cx = -1.1 + k * 1.1;
    P.get('woodDark').block([cx - 0.42, 1.0, D / 2 - 0.5], [0.84, 0.22, 0.45], 0.03);
    const fruit = ['fruitRed', 'fruitOrange', 'fruitGreen'][(k + seed) % 3];
    for (let i = 0; i < 9; i++) P.get(fruit).ball([cx - 0.28 + (i % 3) * 0.28 + (R() - 0.5) * 0.04, 1.27 + Math.floor(i / 3) * 0.02, D / 2 - 0.4 + Math.floor(i / 3) * 0.13], 0.1, 3, 7);
  }
  return P.out();
}

/** A roofed well: a round stone ring, two posts, a little gable roof, a winch and a bucket. */
export function well() {
  const P = new Parts();
  P.get('stone').lathe([0, -0.5, 0], [[1.05, 0], [1.05, 1.35], [1.15, 1.4], [1.15, 1.55], [0.8, 1.55], [0.8, 1.2]], { sides: 14 });
  P.get('pool').lathe([0, 0.75, 0], [[0.81, 0], [0.01, 0]], { sides: 14 });
  for (const s of [-1, 1]) P.get('timber').block([s * 0.95 - 0.09, 0.9, -0.09], [0.18, 2.1, 0.18], 0.03);
  P.get('timber').bar([-1.05, 2.25, 0], [1.05, 2.25, 0], 0.12, 0.12, 0.02);
  P.get('roofBlue').gable([0, 2.85, 0], 2.3, 1.7, 45, 0.25, 0.12);
  P.get('woodDark').lathe([0.2, 1.2, 0], [[0.18, 0], [0.22, 0.3]], { sides: 8, capBottom: true });
  return P.out();
}

/** A signpost with arrow boards (yaws in degrees). */
export function signpost(yaws = [20, 150, 260]) {
  const P = new Parts();
  P.get('timber').lathe([0, -0.4, 0], [[0.11, 0], [0.09, 2.9]], { sides: 7 });
  P.get('gold').ball([0, 2.55 + 0.4, 0], 0.11, 3, 7);
  yaws.forEach((y, i) => {
    const F = yawFrame(y);
    const c = add([0, 2.2 - i * 0.42, 0], mul(F.x, 0.55));
    P.get(i % 2 ? 'wood' : 'woodLight').bevelBox(c, [0.55, 0.14, 0.04], 0.03, F);
    P.get(i % 2 ? 'wood' : 'woodLight').lathe(add(c, mul(F.x, 0.55)), [[0.001, -0.17], [0.001, 0.17]], { sides: 3 });
  });
  return P.out();
}

/** A fence section along X (length L) with round posts and two rails. */
export function fence(L = 4) {
  const P = new Parts();
  const n = Math.round(L / 1.6);
  for (let i = 0; i <= n; i++) P.get('wood').lathe([-L / 2 + (L * i) / n, -0.3, 0], [[0.08, 0], [0.07, 1.4], [0.01, 1.5]], { sides: 6 });
  for (const y of [0.55, 1.0]) P.get('woodLight').bar([-L / 2, y, 0.06], [L / 2, y, 0.06], 0.1, 0.06, 0.02, [0, 0, 1]);
  return P.out();
}

/** A banner pole: a post, a crossbar, the banner cloth (slot `cloth`, uv over the whole banner), a gold finial. */
export function bannerPole(cloth = 'bannerRed', H = 5) {
  const P = new Parts();
  P.get('stone').lathe([0, -0.4, 0], [[0.35, 0], [0.3, 0.5]], { sides: 6, flat: true, capTop: true });
  P.get('iron').lathe([0, 0, 0], [[0.07, 0], [0.06, H]], { sides: 6 });
  finial(P.get('gold'), [0, H, 0], 0.7);
  P.get('iron').bar([-0.7, H - 0.35, 0.08], [0.7, H - 0.35, 0.08], 0.06, 0.06, 0.01);
  const g = P.get(cloth);
  const rows = 8;
  for (let j = 0; j < rows; j++) {
    const y0 = H - 0.4 - (j / rows) * 2.6, y1 = H - 0.4 - ((j + 1) / rows) * 2.6;
    const tip = j === rows - 1;
    g.card([-0.62, y1 + (tip ? 0.3 : 0), 0.1], [0.62, y1 + (tip ? 0.3 : 0), 0.1], [0.62, y0, 0.1], [-0.62, y0, 0.1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [[0, (j + 1) / rows], [1, (j + 1) / rows], [1, j / rows], [0, j / rows]], true);
    if (tip) g.card([-0.62, y1 + 0.3, 0.1], [0, y1 - 0.05, 0.1], [0.62, y1 + 0.3, 0.1], [0, y1 + 0.3, 0.1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [[0, 0.95], [0.5, 1], [1, 0.95], [0.5, 0.95]], true);
  }
  return P.out();
}

/** A wall torch / standing torch: a pole, an iron cup, a flame core (slot `flame`, emissive). */
export function torch(H = 1.9) {
  const P = new Parts();
  P.get('woodDark').lathe([0, -0.3, 0], [[0.06, 0], [0.05, H]], { sides: 6 });
  P.get('iron').lathe([0, H - 0.05, 0], [[0.06, 0], [0.18, 0.22], [0.2, 0.28]], { sides: 7, capBottom: true });
  P.get('flame').lathe([0, H + 0.15, 0], [[0.15, 0], [0.12, 0.2], [0.01, 0.55]], { sides: 6, flat: true });
  return P.out();
}

export function brazier() {
  const P = new Parts();
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    P.get('iron').bar([Math.cos(a) * 0.55, -0.1, Math.sin(a) * 0.55], [Math.cos(a) * 0.3, 0.8, Math.sin(a) * 0.3], 0.07, 0.07, 0.01);
  }
  P.get('iron').lathe([0, 0.7, 0], [[0.2, 0], [0.6, 0.3], [0.68, 0.45], [0.6, 0.47]], { sides: 10, capBottom: true });
  P.get('flame').lathe([0, 1.05, 0], [[0.55, 0], [0.4, 0.3], [0.01, 0.8]], { sides: 7, flat: true });
  return P.out();
}

/** Treasure chest (closed / open): wood with gold bands, a rounded lid, a lock. Front +Z, 0.9 × 0.6 m. */
export function chest(open = false) {
  const P = new Parts();
  const W = 0.9, D = 0.6, H = 0.45;
  P.get('woodRed').block([-W / 2, 0, -D / 2], [W, H, D], 0.03);
  for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) P.get('gold').block([x - 0.05, -0.01, -D / 2 - 0.02], [0.1, H + 0.02, D + 0.04], 0.02);
  P.get('gold').block([-0.09, H - 0.18, D / 2], [0.18, 0.2, 0.05], 0.02);
  // lid: a half cylinder along X, hinged at the back top edge
  const lid = new AGeo().arch([0, 0, 0], 0.001, D / 2, -W / 2, W / 2, 7, -0.35, { x: [0, 0, 1], y: [0, 1, 0], z: [1, 0, 0] });
  const bands = new AGeo();
  for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) bands.arch([0, 0, 0], D / 2 - 0.02, 0.05, x - 0.05, x + 0.05, 7, -0.35, { x: [0, 0, 1], y: [0, 1, 0], z: [1, 0, 0] });
  const ang = open ? -1.9 : 0;
  const T = (p) => {
    // rotate about the hinge line (y = 0, z = -D/2) by `ang` around X, then lift onto the box
    const y = p[1], z = p[2] + D / 2;
    return [p[0], H + y * Math.cos(ang) + z * Math.sin(ang), -D / 2 + (-y * Math.sin(ang) + z * Math.cos(ang))];
  };
  const Rn = (n) => [n[0], n[1] * Math.cos(ang) + n[2] * Math.sin(ang), -n[1] * Math.sin(ang) + n[2] * Math.cos(ang)];
  P.get('woodRed').merge(lid, T, Rn);
  P.get('gold').merge(bands, T, Rn);
  if (open) P.get('treasure').block([-W / 2 + 0.06, H - 0.12, -D / 2 + 0.06], [W - 0.12, 0.1, D - 0.12], 0.04);
  return P.out();
}

/** A small rowboat (oval tub hull). */
export function rowboat() {
  const P = new Parts();
  P.get('woodRed').lathe([0, 0, 0], [[0.01, -0.35], [0.6, -0.3], [0.95, 0.05], [1.0, 0.3]], { sides: 14, sx: 2.6, sz: 1 });
  P.get('wood').lathe([0, 0.25, 0], [[0.92, 0], [1.03, 0.08]], { sides: 14, sx: 2.6, sz: 1 });
  P.get('woodLight').block([-0.25, 0.05, -0.9], [0.5, 0.08, 1.8], 0.02);
  return P.out();
}

/** A pier: plank deck on round posts, along +Z (length L). */
export function pier(L = 16) {
  const P = new Parts();
  P.get('woodLight').block([-1.4, 1.2, 0], [2.8, 0.18, L], 0.03, 0.4);
  for (let z = 1; z < L; z += 3.2) for (const x of [-1.25, 1.25]) P.get('woodDark').lathe([x, -3, z], [[0.16, 0], [0.16, 4.6]], { sides: 7, capTop: true });
  for (const x of [-1.3, 1.3]) P.get('wood').bar([x, 1.95, 0.2], [x, 1.95, L - 0.2], 0.1, 0.1, 0.02);
  return P.out();
}

export function haystack() {
  const P = new Parts();
  P.get('hay').lathe([0, -0.2, 0], [[1.3, 0], [1.35, 0.8], [1.05, 1.7], [0.4, 2.3], [0.01, 2.4]], { sides: 12, uvScale: 0.6 });
  return P.out();
}

export function bench() {
  const P = new Parts();
  P.get('woodLight').block([-1, 0.45, -0.22], [2, 0.08, 0.44], 0.02);
  P.get('woodLight').block([-1, 0.7, -0.3], [2, 0.3, 0.06], 0.02);
  for (const x of [-0.8, 0.8]) P.get('iron').block([x - 0.04, 0, -0.25], [0.08, 0.98, 0.5], 0.01);
  return P.out();
}

/** Festival bunting: triangle flags on a sagging line along X (span L). */
export function bunting(L = 16, seed = 1) {
  const P = new Parts();
  const slots = ['clothRed', 'clothCream', 'clothBlue', 'clothGold', 'clothGreen'];
  const sag = (x) => -0.9 * (1 - ((2 * x) / L) ** 2);
  P.get('iron').bar([-L / 2, 0, 0], [0, sag(0), 0], 0.02, 0.02, 0.0);
  P.get('iron').bar([0, sag(0), 0], [L / 2, 0, 0], 0.02, 0.02, 0.0);
  const n = Math.round(L / 0.55);
  for (let i = 0; i < n; i++) {
    const x0 = -L / 2 + 0.2 + ((L - 0.4) * i) / n, x1 = x0 + 0.36;
    const g = P.get(slots[(i + seed) % slots.length]);
    const nn = [0, 0, 1];
    g.card([x0, sag(x0), 0], [x1, sag(x1), 0], [(x0 + x1) / 2, sag((x0 + x1) / 2) - 0.45, 0.0], [(x0 + x1) / 2, sag((x0 + x1) / 2) - 0.45, 0.0], nn, nn, nn, nn, [[0, 0], [1, 0], [0.5, 1], [0.5, 1]], true);
  }
  return P.out();
}

/** A chunky bevelled boulder (anime rock): a few overlapping bevelled blocks. */
export function rockPile(seed = 1, s = 1) {
  const P = new Parts();
  const R = rng(seed);
  const n = 2 + Math.floor(R() * 3);
  for (let k = 0; k < n; k++) {
    const h = [0.6 + R() * 0.7, 0.45 + R() * 0.6, 0.55 + R() * 0.6].map((v) => v * s * (k ? 0.7 : 1));
    const c = k ? [(R() - 0.5) * 1.6 * s, h[1] * 0.5 - 0.2, (R() - 0.5) * 1.6 * s] : [0, h[1] * 0.6 - 0.3, 0];
    const F = yawFrame(R() * 360);
    const tilt = (R() - 0.5) * 0.4;
    P.get('rock').bevelBox(c, h, Math.min(...h) * 0.35, { x: F.x, y: unit([tilt, 1, 0]), z: F.z });
  }
  return P.out();
}

/** A cart with two wheels (wheel discs along Z axis turned to face X). */
export function cart() {
  const P = new Parts();
  P.get('wood').block([-0.9, 0.7, -0.6], [1.8, 0.12, 1.2], 0.03);
  for (const z of [-1, 1]) P.get('wood').block([-0.9, 0.82, z * 0.6 - 0.04], [1.8, 0.4, 0.08], 0.02);
  for (const x of [-1, 1]) P.get('wood').block([x * 0.9 - 0.04, 0.82, -0.6], [0.08, 0.4, 1.2], 0.02);
  P.get('wood').bar([0.9, 0.72, -0.35], [2.4, 0.4, -0.3], 0.08, 0.08, 0.01);
  P.get('wood').bar([0.9, 0.72, 0.35], [2.4, 0.4, 0.3], 0.08, 0.08, 0.01);
  for (const z of [-1, 1]) {
    const w = new AGeo().lathe([0, 0, 0], [[0.12, -0.06], [0.48, -0.06], [0.5, 0], [0.48, 0.06], [0.12, 0.06]], { sides: 12, capTop: false });
    P.get('woodDark').merge(w, (p) => [p[0], p[2] + 0.5, z * 0.72 + p[1]], (n) => [n[0], n[2], n[1]]);
  }
  for (let k = 0; k < 3; k++) P.get('hay').ball([-0.4 + k * 0.4, 1.0, 0], 0.32, 3, 7, 0.6);
  return P.out();
}

/** A potted flower bush. */
export function flowerPot(seed = 1, flower = 'flowerPink') {
  const P = new Parts();
  const R = rng(seed);
  P.get('clay').lathe([0, 0, 0], [[0.2, 0], [0.28, 0.4], [0.32, 0.45]], { sides: 10, capBottom: true });
  P.get('leaf').ball([0, 0.65, 0], 0.32, 4, 8, 0.9);
  for (let k = 0; k < 6; k++) {
    const a = R() * Math.PI * 2;
    P.get(flower).ball([Math.cos(a) * 0.24, 0.7 + R() * 0.2, Math.sin(a) * 0.24], 0.07, 3, 6);
  }
  return P.out();
}

/** A tent (camp in the Frostspine): a ridge tent of coloured cloth. */
export function tent(cloth = 'clothRed') {
  const P = new Parts();
  P.get(cloth).gable([0, 0, 0], 3.2, 2.6, 52, 0.05, 0.06);
  P.get('woodDark').bar([-1.7, 0, 0], [-1.7, 1.75, 0], 0.08, 0.08, 0.01);
  P.get('woodDark').bar([1.7, 0, 0], [1.7, 1.75, 0], 0.08, 0.08, 0.01);
  return P.out();
}

/** A conical spire roof alone (the horizon castle silhouette etc.). */
export function spire(R = 2, H = 6, slot = 'roofDark') {
  const P = new Parts();
  finial(P.get('gold'), cone(P.get(slot), [0, 0, 0], R, H), 1);
  return P.out();
}

/** A stone quay along Z (length L): a battered wall, a cobbled top, bollards and a ladder. Top at y = 1. */
export function quay(L = 40) {
  const P = new Parts();
  P.get('stone').block([-2, -3, -L / 2], [4, 3.9, L], 0.1);
  P.get('stoneLight').block([-2.15, 0.85, -L / 2 - 0.1], [0.5, 0.2, L + 0.2], 0.05);
  P.get('cobble').block([-1.7, 0.86, -L / 2], [3.6, 0.14, L], 0.0);
  for (let z = -L / 2 + 3; z < L / 2; z += 6) P.get('iron').lathe([-1.6, 1, z], [[0.16, 0], [0.13, 0.45], [0.2, 0.5], [0.2, 0.58], [0.01, 0.6]], { sides: 8 });
  for (let k = 0; k < 6; k++) P.get('iron').bar([-2.12, -0.4 + k * 0.25, 2.6], [-2.12, -0.4 + k * 0.25, 3.4], 0.05, 0.05, 0.01);
  return P.out();
}
