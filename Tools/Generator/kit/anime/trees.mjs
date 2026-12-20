// Anime trees of The Frostbound Crown: big round "puff" broadleaves (Ghibli-like clumps), tiered conifers with drooping
// skirts, blossom / autumn variants (same shapes, other materials), bushes. Crowns use the toon crown technique (toon/models.mjs
// `crown`: blobs + fringe cards, uv2 = height in the crown, a random value per clump) drawn with a masked leaves material.
import { AGeo, add, lerp3 } from './geo.mjs';
import { crown } from '../toon/models.mjs';
import { rng } from '../toon/noise.mjs';

/** A round broadleaf: a curved trunk, limbs to each clump, 5-9 big clumps (≈ `size` m tall). */
export function puffTree(seed = 1, size = 9) {
  const R = rng(seed);
  const bark = new AGeo(), leaves = new AGeo();
  const s = size / 9;
  const trunkH = 4.2 * s, lean = [(R() - 0.5) * 0.8 * s, (R() - 0.5) * 0.8 * s];
  const top = [lean[0], trunkH, lean[1]];
  bark.cylinder([0, -0.5, 0], [0, 0.9 * s, 0], 0.5 * s, 0.34 * s, 9, 1, 2, 2);
  bark.cylinder([0, 0.9 * s, 0], top, 0.34 * s, 0.24 * s, 9, 3, 2, 2);
  const clumps = [{ c: add(top, [0, 2.4 * s, 0]), r: 2.5 * s }];
  const n = 5 + Math.floor(R() * 4);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + R() * 0.6;
    const d = (2.1 + R() * 0.9) * s;
    clumps.push({ c: add(top, [Math.cos(a) * d, (0.6 + R() * 1.8) * s, Math.sin(a) * d]), r: (1.5 + R() * 0.7) * s });
  }
  clumps.push({ c: add(top, [(R() - 0.5) * s, 4.1 * s, (R() - 0.5) * s]), r: 1.7 * s });
  for (const c of clumps.slice(1)) if (R() < 0.7) bark.cylinder(lerp3([0, 0, 0], top, 0.75 + R() * 0.25), lerp3(top, c.c, 0.75), 0.15 * s, 0.06 * s, 6, 2, 1, 2);
  crown(leaves, clumps, { seed, cards: 7, bend: 0.4 });
  return { bark, leaves, height: 4.1 * s + 1.7 * s + trunkH };
}

/** A tiered conifer: stacked drooping cone skirts (crisp anime silhouette), ≈ `size` m tall. */
export function tierPine(seed = 1, size = 11, tiers = 5) {
  const R = rng(seed);
  const bark = new AGeo(), leaves = new AGeo();
  const s = size / 11;
  bark.cylinder([0, -0.5, 0], [0, 2.2 * s, 0], 0.32 * s, 0.24 * s, 8, 1, 2, 2);
  bark.cylinder([0, 2.2 * s, 0], [0, 9 * s, 0], 0.24 * s, 0.06 * s, 8, 2, 2, 2);
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y0 = (1.6 + f * 7.2) * s, h = (3.4 - f * 1.4) * s, r = (3.1 - f * 2.3) * s * (0.92 + R() * 0.16);
    const base = leaves.positions.length / 3;
    leaves.u2 = [0.15 + f * 0.85, R()];
    // drooping skirt: hangs below the ring, then rises in a concave curve to the tip; a ragged edge
    const prof = [[r * 0.55, -0.15 * s], [r, 0.12 * s], [r * 0.92, 0.38 * s], [r * 0.55, h * 0.45], [r * 0.22, h * 0.8], [0, h]];
    leaves.lathe([0, y0, 0], prof, { sides: 12, phase: R(), capBottom: true });
    // ragged edge: push every other bottom vertex out / down
    const ring = 13;
    for (let i = 0; i < ring - 1; i++) {
      const v = base + ring + i;
      if (i % 2) {
        leaves.positions[v * 3] *= 1.12;
        leaves.positions[v * 3 + 2] *= 1.12;
        leaves.positions[v * 3 + 1] -= 0.25 * s;
      }
    }
    // uvs into the blob half of the foliage atlas
    for (let v = base; v < leaves.positions.length / 3; v++) {
      const u = leaves.uvs[v * 2], w = leaves.uvs[v * 2 + 1];
      leaves.uvs[v * 2] = 0.52 + 0.46 * ((((u * 0.25) % 1) + 1) % 1);
      leaves.uvs[v * 2 + 1] = 0.04 + 0.92 * ((((w * 0.35) % 1) + 1) % 1);
    }
  }
  return { bark, leaves, height: (1.6 + 7.2 + 2) * s };
}

/** A round bush (≈ 1.5 m). */
export function puffBush(seed = 1, size = 1) {
  const R = rng(seed);
  const leaves = new AGeo();
  const clumps = [{ c: [0, 0.8 * size, 0], r: 0.8 * size }];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + R();
    clumps.push({ c: [Math.cos(a) * 0.7 * size, (0.45 + R() * 0.3) * size, Math.sin(a) * 0.7 * size], r: (0.55 + R() * 0.2) * size });
  }
  crown(leaves, clumps, { seed, cards: 6 });
  return { leaves };
}

/** A bare, twisted dead tree (Ravenwood hollow, the Frostspine): branching limbs only. */
export function deadTree(seed = 1, size = 7) {
  const R = rng(seed);
  const bark = new AGeo();
  const s = size / 7;
  const grow = (p, d, r, l, depth) => {
    const q = add(p, [d[0] * l, d[1] * l, d[2] * l]);
    bark.cylinder(p, q, r, r * 0.68, 6, 2, 1, 2);
    if (depth <= 0 || r < 0.04) return;
    const k = depth > 2 ? 2 : 2 + (R() < 0.4 ? 1 : 0);
    for (let i = 0; i < k; i++) {
      const a = R() * Math.PI * 2;
      const nd = [d[0] * 0.6 + Math.cos(a) * 0.55, d[1] * 0.75 + 0.2, d[2] * 0.6 + Math.sin(a) * 0.55];
      const L = Math.hypot(...nd);
      grow(q, nd.map((v) => v / L), r * 0.68, l * (0.62 + R() * 0.2), depth - 1);
    }
  };
  grow([0, -0.5, 0], [0, 1, 0], 0.34 * s, 3.2 * s, 4);
  return { bark };
}
