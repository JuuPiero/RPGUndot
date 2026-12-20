/**
 * The land of Aldmere: one height field (metres; X = north, Y = east, like UE) for the 1 km landscape and the terrain around it,
 * with the roads, lakes, the harbour terrace and the keep's crag carved in. Shared by the world generator (landscape, foliage,
 * props) and the data it writes for the game (roads, places, regions).
 *
 *   south  — the sea and Saltmarsh Harbour on a low terrace, a lighthouse on a rocky point
 *   middle — Mirrormere (a lake) and the crossroads; Brackenmoor (heath hills, standing stones, a farm) to the west;
 *            Ravenwood (autumn forest, a ruined chapel, the witch's hollow) to the east
 *   north  — the Frostspine mountains: a pass climbing to Ravenhold Keep on its crag, a frozen tarn in a side valley
 */
import { clamp, fbm, mix, ridged, smooth } from './kit/toon/noise.mjs';

export type P2 = [number, number];
/** A road control point: x, y and optionally a fixed height (else the land's, smoothed). */
export type RoadPoint = [number, number, number?];

export const MERE = { X: -6, Y: 42, RX: 52, RY: 35, Z: 10.2 };
export const TARN = { X: 300, Y: -152, RX: 46, RY: 31, Z: 93 };
export const KEEP = { X: 410, Y: 62, R: 38, Z: 124 };
export const TOWN = { X: -336, Y: 10, R: 78, Z: 3.6 };
export const FARM = { X: -152, Y: -214, R: 26 };
export const STONES = { X: -44, Y: -318, R: 16 };
export const CHAPEL = { X: -30, Y: 196, R: 18 };
export const HOLLOW = { X: 70, Y: 326, R: 22 };
export const LODGE = { X: 226, Y: 50, R: 16 };
export const LIGHTHOUSE = { X: -408, Y: -128 };
export const CROSSROADS: P2 = [-78, -32];
/** The shrine island in Mirrormere, joined to the east shore by an arched bridge. */
export const ISLE = { X: -2, Y: 52, R: 7.5 };

export const ROADS: Record<string, RoadPoint[]> = {
  // harbour gate → crossroads
  Coast: [[-312, 4], [-280, 0], [-240, -10], [-196, -26], [-150, -36], [-108, -38], [-78, -32]],
  // crossroads → the pass → the keep gate
  North: [[-78, -32], [-44, -60], [0, -70], [46, -60], [94, -40], [140, -10, 33], [182, 16, 46], [222, 40, 60], [262, 24, 72], [298, 4, 84], [330, 16, 97], [354, 40, 109], [372, 56, 118], [386, 60, 123]],
  // crossroads → Brackenmoor farm → the standing stones
  Moor: [[-78, -32], [-98, -86], [-126, -150], [-150, -196], [-136, -250], [-96, -292], [-56, -312]],
  // crossroads → Ravenwood chapel → the witch's hollow
  Wood: [[-78, -32], [-96, 24], [-84, 92], [-56, 150], [-26, 182], [10, 230], [40, 284], [62, 314]],
  // the pass → the frozen tarn
  Tarn: [[298, 4, 84], [302, -40, 88], [300, -86, 92], [298, -112, 93.5]],
};
/** Half widths of the roads (m). */
export const ROAD_WIDTH: Record<string, number> = { Coast: 2.6, North: 2.4, Moor: 1.8, Wood: 1.8, Tarn: 1.6 };

/** The coast: x of the waterline at a given y (south of it = sea). */
export function CoastX(Y: number): number {
  return -380 + 14 * Math.sin(Y / 90 + 0.4) + 8 * Math.sin(Y / 37 + 2) - 30 * Math.exp(-(((Y + 126) / 24) ** 2));
}
export const Ellipse = (X: number, Y: number, E: { X: number; Y: number; RX: number; RY: number }) => Math.hypot((X - E.X) / E.RX, (Y - E.Y) / E.RY);

/** The land before roads: hills, moor, mountains, sea, lakes, terraces. */
export function Natural(X: number, Y: number): number {
  const d = X - CoastX(Y);
  // domain warp: no grid-aligned ridges
  const wx = X + (fbm(X / 210, Y / 210, { seed: 31, octaves: 3 }) - 0.5) * 120;
  const wy = Y + (fbm(X / 210 + 7, Y / 210, { seed: 33, octaves: 3 }) - 0.5) * 120;
  let h = 2.2 + 9 * smooth(0, 170, d) + 15 * smooth(-260, 130, X);
  h += (fbm(wx / 160, wy / 160, { seed: 3, octaves: 5 }) - 0.45) * 30 * smooth(20, 150, d);
  h += (fbm(X / 38, Y / 38, { seed: 5, octaves: 3 }) - 0.5) * 3.6 * smooth(10, 60, d);
  // Brackenmoor: long rounded heath ridges
  h += ridged(wx / 150 + 3, wy / 190, { seed: 7, octaves: 4 }) * 26 * smooth(-90, -210, Y) * smooth(-330, -220, X) * smooth(190, 120, X);
  // Frostspine: mountains in the north, ranges along the east / west borders
  const North = smooth(130, 300, X + (fbm(Y / 120, 2, { seed: 9, octaves: 3 }) - 0.5) * 80);
  h += North * (30 + ridged(wx / 150, wy / 150, { seed: 11, octaves: 6 }) * 150 + smooth(260, 520, X) * 60);
  const Side = smooth(380, 480, Math.abs(wy) + (fbm(X / 90, Y / 90, { seed: 13, octaves: 3 }) - 0.5) * 56) * smooth(-320, -160, X);
  h += Side * (20 + ridged(wx / 110, wy / 110, { seed: 15, octaves: 5 }) * 90);
  // the harbour terrace and the lighthouse point
  const Town = Math.hypot(X - TOWN.X, Y - TOWN.Y);
  h = mix(TOWN.Z + (fbm(X / 30, Y / 30, { seed: 17, octaves: 2 }) - 0.5) * 0.5 + smooth(-330, -290, X) * 1.5, h, smooth(TOWN.R - 18, TOWN.R + 30, Town));
  const Point = Math.hypot(X - LIGHTHOUSE.X, Y - LIGHTHOUSE.Y);
  h = Math.max(h, mix(9.5 + ridged(X / 14, Y / 14, { seed: 19, octaves: 3 }) * 3, 0, smooth(12, 30, Point)));
  // beaches, then the sea floor
  if (d < 40) h = mix(0.35 + Math.max(0, d) * 0.07 + (fbm(X / 20, Y / 20, { seed: 21, octaves: 2 }) - 0.5) * 0.4, h, smooth(8, 40, d));
  if (d < 0) h = Math.min(h, mix(0.35, -9, smooth(0, -60, d)));
  // Mirrormere: a shallow bowl
  const m = Ellipse(X, Y, MERE);
  if (m < 2) {
    const Rim = mix(h, Math.max(h, MERE.Z + 0.7 + Math.max(0, m - 1) * 5), smooth(1.6, 1.15, m));
    h = mix(MERE.Z - 3.2 * (1 - Math.min(1, m) ** 2) - 0.25, Rim, smooth(0.92, 1.75, m));
  }
  // the tarn: a broad valley floor around frozen water
  const t = Ellipse(X, Y, TARN);
  if (t < 3) {
    const Rim = mix(h, Math.max(h, TARN.Z + 0.8 + Math.max(0, t - 1) * 6), smooth(1.9, 1.3, t));
    h = mix(TARN.Z - 2.5 * (1 - Math.min(1, t) ** 2) - 0.2, Rim, smooth(0.92, 2.6, t));
  }
  // the keep's crag: a plateau with cliffs, mountains behind it
  const k = Math.hypot(X - KEEP.X, Y - KEEP.Y);
  if (k < 120) h = mix(KEEP.Z + (fbm(X / 12, Y / 12, { seed: 23, octaves: 2 }) - 0.5) * 0.3, h, smooth(KEEP.R, KEEP.R + 14, k));
  return h;
}

// ---- roads ------------------------------------------------------------------------------------------------------------------

export interface FRoad {
  Name: string;
  /** Points every ~2 m: x, y, height. */
  Pts: [number, number, number][];
  Width: number;
}
/** Catmull-Rom through the control points, ~2 m apart, with the profile: fixed heights interpolated, the land's elsewhere. */
function BuildRoad(Name: string, C: RoadPoint[]): FRoad {
  const Pts: [number, number, number][] = [];
  const Fixed: (number | undefined)[] = [];
  for (let i = 0; i < C.length - 1; i++) {
    const p = [C[Math.max(0, i - 1)], C[i], C[i + 1], C[Math.min(C.length - 1, i + 2)]];
    const n = Math.max(2, Math.round(Math.hypot(C[i + 1][0] - C[i][0], C[i + 1][1] - C[i][1]) / 2));
    for (let s = 0; s < n; s++) {
      const f = s / n;
      const c = (k: 0 | 1) => 0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * f + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * f * f + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * f ** 3);
      Pts.push([c(0), c(1), 0]);
      const a = C[i][2];
      const b = C[i + 1][2];
      Fixed.push(a !== undefined && b !== undefined ? mix(a, b, f) : s === 0 ? a : undefined);
    }
  }
  const Last = C[C.length - 1];
  Pts.push([Last[0], Last[1], 0]);
  Fixed.push(Last[2]);
  const Raw = Pts.map(([x, y], i) => Fixed[i] ?? Math.max(Natural(x, y), 0.6));
  // smooth along the road (±16 m), keep fixed heights fixed
  for (let i = 0; i < Pts.length; i++) {
    if (Fixed[i] !== undefined) {
      Pts[i][2] = Fixed[i]!;
      continue;
    }
    let s = 0;
    let w = 0;
    for (let j = Math.max(0, i - 8); j <= Math.min(Pts.length - 1, i + 8); j++) {
      const k = 1 - Math.abs(i - j) / 9;
      s += Raw[j] * k;
      w += k;
    }
    Pts[i][2] = s / w;
  }
  return { Name, Pts, Width: ROAD_WIDTH[Name] };
}
export const ROAD_LIST: FRoad[] = Object.entries(ROADS).map(([n, c]) => BuildRoad(n, c));

/** Segments in a 16 m grid: the nearest road point quickly. */
const CELL = 16;
const Grid = new Map<number, [FRoad, number][]>();
for (const R of ROAD_LIST)
  for (let i = 0; i < R.Pts.length - 1; i++) {
    const [ax, ay] = R.Pts[i];
    const [bx, by] = R.Pts[i + 1];
    const Reach = 60;
    for (let gx = Math.floor((Math.min(ax, bx) - Reach) / CELL); gx <= Math.floor((Math.max(ax, bx) + Reach) / CELL); gx++)
      for (let gy = Math.floor((Math.min(ay, by) - Reach) / CELL); gy <= Math.floor((Math.max(ay, by) + Reach) / CELL); gy++) {
        const k = gx * 4096 + gy;
        let l = Grid.get(k);
        if (!l) Grid.set(k, (l = []));
        l.push([R, i]);
      }
  }
export interface FRoadHit {
  D: number;
  Z: number;
  Road: FRoad | null;
  Width: number;
}
const Hit: FRoadHit = { D: 99, Z: 0, Road: null, Width: 0 };
/** Distance (m) to the nearest road centre line within 60 m (99 = none), its height there and its width. Reused result. */
export function RoadAt(X: number, Y: number): FRoadHit {
  Hit.D = 99;
  Hit.Road = null;
  const l = Grid.get(Math.floor(X / CELL) * 4096 + Math.floor(Y / CELL));
  if (!l) return Hit;
  for (const [R, i] of l) {
    const [ax, ay, az] = R.Pts[i];
    const [bx, by, bz] = R.Pts[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const t = clamp(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy));
    const d = Math.hypot(X - ax - dx * t, Y - ay - dy * t) - R.Width;
    if (d < Hit.D - (Hit.Road ? 0 : 0)) {
      Hit.D = d;
      Hit.Z = mix(az, bz, t);
      Hit.Road = R;
      Hit.Width = R.Width;
    }
  }
  return Hit;
}

/** The final height (m): the land with the roads cut / filled in (the pass road runs in a valley of its own). */
export function Height(X: number, Y: number): number {
  let h = Natural(X, Y);
  // the shrine island: a flat-topped mound rising out of the mere
  const di = Math.hypot(X - ISLE.X, Y - ISLE.Y);
  if (di < ISLE.R + 6) h = Math.max(h, mix(h, MERE.Z + 1.2, smooth(ISLE.R + 5, ISLE.R, di)));
  const r = RoadAt(X, Y);
  if (r.Road) {
    const d = Math.max(0, r.D);
    const Pass = smooth(120, 170, X) * (r.Road.Name === 'North' || r.Road.Name === 'Tarn' ? 1 : 0);
    // cut: a valley in the mountains, a gentle cutting elsewhere; fill: an embankment
    const Cut = mix(9, 46, Pass);
    if (h > r.Z) h = mix(r.Z - 0.12, h, smooth(0, Cut, d) ** mix(1, 1.5, Pass));
    else h = mix(r.Z - 0.12, h, smooth(0, 6 + (r.Z - h) * 0.8, d));
  }
  return h;
}

/** Where a place lies: the region the game shows in its banner (also used for music, weather and encounters). */
export const REGIONS = [
  { Id: 'saltmarsh', Name: 'Saltmarsh Harbour', At: [TOWN.X, TOWN.Y], R: 118 },
  { Id: 'ravenhold', Name: 'Ravenhold Keep', At: [KEEP.X, KEEP.Y], R: 70 },
  { Id: 'frostspine', Name: 'The Frostspine Pass', MinX: 150 },
  { Id: 'brackenmoor', Name: 'Brackenmoor', MaxY: -78 },
  { Id: 'ravenwood', Name: 'Ravenwood', MinY: 78 },
  { Id: 'coast', Name: 'The Saltmarsh Coast', MaxX: -250 },
  { Id: 'mirrormere', Name: 'Mirrormere Vale' },
];
