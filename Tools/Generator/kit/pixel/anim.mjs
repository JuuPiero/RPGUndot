// Animation poses of the chibi rig: each animation = a list of poses (one per frame). Shared by every humanoid design; a design
// may adjust each frame through `o.pose(name, i, pose)` (weapon angles, arm placement, faces).
import { SHIN, THIGH } from './humanoid.mjs';

const S = Math.sin, C = Math.cos, PI = Math.PI;
const max0 = (v) => Math.max(0, v);

/** Lowers the body so the lower foot touches the ground (side view legs). */
function grounded(legs) {
  const drop = (a, k) => THIGH + SHIN - (THIGH * C(a) + SHIN * C(a + k));
  return Math.min(drop(legs.N[0], legs.N[1]), drop(legs.F[0], legs.F[1]));
}
const tweak = (o, name, list) => (o.pose ? list.map((p, i) => o.pose(name, i, p) ?? p) : list);

export function idle(view, n = 4, o = {}) {
  return tweak(
    o,
    `idle_${view[0]}`,
    Array.from({ length: n }, (_, i) => {
      const t = (i / n) * 2 * PI;
      const br = (1 - C(t)) * 0.5; // 0..1 breath
      return {
        view,
        bob: Math.round(br),
        arms: { N: [0.08 + br * 0.05, 0.12], F: [-0.1 - br * 0.04, 0.15], out: 1 },
        legs: { N: [-0.06, 0], F: [0.1, 0] },
        sway: S(t) * 0.5,
        flow: 0,
        face: { eyes: i === n - 1 && o.blink !== false ? 'closed' : 'open', mouth: o.mouth ?? 'smile' },
      };
    }),
  );
}

export function walk(view, n = 8, o = {}) {
  const run = o.run ?? false;
  const A = run ? 0.85 : 0.55;
  return tweak(
    o,
    `${run ? 'run' : 'walk'}_${view[0]}`,
    Array.from({ length: n }, (_, i) => {
      const t = (i / n) * 2 * PI;
      if (view === 'side') {
        const legs = { N: [A * S(t), -(run ? 1.4 : 0.95) * max0(C(t))], F: [A * S(t + PI), -(run ? 1.4 : 0.95) * max0(C(t + PI))] };
        return {
          view,
          bob: Math.round(grounded(legs) - (run ? 1 : 0)),
          lean: run ? 3 : 0.6,
          arms: { N: [-A * 0.9 * S(t) + (run ? 0.4 : 0), run ? 1.3 : 0.35], F: [A * 0.9 * S(t) + (run ? 0.4 : 0), run ? 1.3 : 0.35] },
          legs,
          head: [run ? 1 : 0, 0],
          sway: S(t * 2 - 1) * 0.6,
          flow: run ? 1 : 0.35,
          face: { eyes: run ? 'focus' : 'open', mouth: run ? 'open' : o.mouth ?? 'smile' },
        };
      }
      const lN = max0(S(t)) * 3, lF = max0(-S(t)) * 3;
      return {
        view,
        bob: Math.round(-Math.abs(S(t)) * 0.9 + 0.4),
        arms: { N: [(view === 'front' ? 1 : -1) * 0.5 * S(t), 0.2], F: [(view === 'front' ? -1 : 1) * 0.5 * S(t), 0.2], out: 1 },
        legs: { N: [0, 0], F: [0, 0], liftN: lN, liftF: lF },
        sway: S(t * 2 - 1) * 0.6,
        flow: 0.2,
        face: { eyes: 'open', mouth: o.mouth ?? 'smile' },
      };
    }),
  );
}

/** Battle: a wide, low ready stance (side), weight on the back leg, weapon angled forward. */
export function ready(n = 4, o = {}) {
  return tweak(
    o,
    'ready',
    Array.from({ length: n }, (_, i) => {
      const t = (i / n) * 2 * PI;
      const br = (1 - C(t)) * 0.5;
      return {
        view: 'side',
        bob: Math.round(br),
        crouch: 3,
        lean: 2,
        arms: { N: [1.1, -1.5], F: [0.9, -0.5] },
        legs: { N: [-0.7, 0.45], F: [0.75, -0.9] },
        head: [1, 0],
        sway: S(t) * 0.5,
        flow: 0.3 + br * 0.2,
        face: { eyes: 'focus', mouth: 'flat' },
        weapon: { a: 1.05 + br * 0.06, z: 25 },
      };
    }),
  );
}

/** Battle: a weapon swing — anticipation, wind-up, strike (smear), follow-through, hold, recover. */
export function attack(o = {}) {
  const K = [
    // armN shoulder, elbow, weapon angle, lean, step x, crouch, face, smear [from, to]
    [2.2, -1.6, -0.6, -2.5, -1, 3.5, 'grit', null],
    [2.9, -1.5, -1.3, -3.5, -2, 4, 'grit', null],
    [1.7, 0.1, 1.5, 5, 6, 2, 'shout', [-1.3, 1.5]],
    [0.7, 0.3, 2.6, 6, 7, 3, 'shout', [1.0, 2.6]],
    [0.6, 0.2, 2.5, 5, 6, 3.5, 'flat', null],
    [1.0, -1.0, 1.4, 2.5, 2, 2.5, 'flat', null],
  ];
  return tweak(
    o,
    'attack',
    K.map(([a1, a2, w, lean, step, crouch, m, smear], i) => ({
      view: 'side',
      x: step,
      crouch,
      lean,
      arms: { N: [a1, a2], F: [i >= 2 ? -0.6 : 1.2, i >= 2 ? 0.4 : -1.2] },
      legs: { N: [-0.75 - (i >= 2 ? 0.25 : 0), 0.4], F: [0.75 + (i >= 2 ? 0.25 : 0), -0.85] },
      head: [lean > 0 ? 1 : -1, 0],
      sway: -lean * 0.2,
      flow: lean > 2 ? 1.2 : 0.3,
      face: { eyes: 'focus', mouth: m },
      weapon: { a: w, z: 25, smear },
    })),
  );
}

/** Battle: casting — gather, raise (cloth and hair flare up), channel, release forward, settle. */
export function cast(o = {}) {
  const K = [
    // armN, elbow, armF, lean, crouch, mouth, eyes, glow, flare
    [0.5, -1.4, 0.6, -1, 3.5, 'flat', 'focus', 1, 0.2],
    [1.8, -0.5, 1.6, -1.5, 1, 'flat', 'closed', 2, 1],
    [2.0, -0.15, 2.2, -1.5, 0, 'o', 'closed', 3, 1.4],
    [2.05, 0, 2.4, -1, -1, 'open', 'closed', 4, 1.6],
    [1.6, 0.0, 1.8, 3.5, 2, 'shout', 'focus', 5, 1.2],
    [1.0, -0.6, 0.8, 1.5, 2, 'flat', 'focus', 1, 0.4],
  ];
  return tweak(
    o,
    'cast',
    K.map(([a1, a2, f1, lean, crouch, m, e, glow, flare], i) => ({
      view: 'side',
      crouch,
      lean,
      bob: i === 3 ? -1 : 0,
      arms: { N: [a1, a2], F: [f1, -0.4] },
      legs: { N: [-0.55, 0.3], F: [0.6, -0.55] },
      sway: (i % 2 ? 1 : -1) * flare * 0.8,
      flow: -flare,
      flare,
      face: { eyes: e, mouth: m },
      glow,
      circle: i >= 1 && i <= 4 ? i : 0,
      weapon: { a: 0.2 + a1 * 0.35, z: 25, cast: true },
    })),
  );
}

export function hurt(o = {}) {
  return tweak(o, 'hurt', [
    { view: 'side', x: -4, lean: -4, crouch: 3, arms: { N: [-0.6, 0.9], F: [-0.5, 0.9] }, legs: { N: [-0.6, 0.4], F: [0.35, -0.15] }, head: [-2, 1], sway: 1, flow: -0.8, face: { eyes: 'hurt', mouth: 'grit' }, weapon: { a: -0.4, z: 25 } },
    { view: 'side', x: -2, lean: -1.5, crouch: 2, arms: { N: [0.3, 0.3], F: [0.1, 0.6] }, legs: { N: [-0.5, 0.3], F: [0.45, -0.3] }, sway: 0.5, flow: -0.3, face: { eyes: 'focus', mouth: 'frown' }, weapon: { a: 0.4, z: 25 } },
  ]);
}

export function guard(o = {}) {
  return tweak(
    o,
    'guard',
    [0, 1].map((i) => ({ view: 'side', crouch: 4, lean: -0.5, arms: { N: [1.9, -2.3], F: [1.7, -1.7] }, legs: { N: [-0.7, 0.5], F: [0.7, -0.6] }, sway: i * 0.3, flow: 0, face: { eyes: 'focus', mouth: 'grit' }, weapon: { a: -0.15, z: 26 } })),
  );
}

export function victory(o = {}) {
  return tweak(
    o,
    'victory',
    Array.from({ length: 4 }, (_, i) => ({
      view: 'side',
      bob: i === 1 ? -3 : i === 2 ? -1 : 0,
      arms: { N: [2.05, -0.1], F: [-0.3, 0.3] },
      legs: { N: [-0.2, 0], F: [0.25, i === 1 ? -0.6 : 0] },
      sway: S(i * 1.6) * 0.8,
      flow: i === 1 ? -0.8 : 0.3,
      face: { eyes: 'happy', mouth: 'grin' },
      weapon: { a: 0.25, z: 25 },
    })),
  );
}

export function down(o = {}) {
  return tweak(o, 'down', [{ view: 'side', x: -2, crouch: 11, lean: -1, arms: { N: [0.6, 0.6], F: [0.8, 0.3] }, legs: { N: [1.3, -2.4], F: [1.5, -2.6] }, sway: 0.4, flow: 0, face: { eyes: 'closed', mouth: 'frown' }, weapon: { a: 1.7, z: 25 } }]);
}

/** The sheet layout every humanoid hero uses (rows of a 10-column sheet). */
export const HERO_ANIMS = [
  { name: 'idle_s', fps: 4, loop: true, make: (o) => idle('side', 4, o) },
  { name: 'idle_f', fps: 4, loop: true, make: (o) => idle('front', 4, o) },
  { name: 'idle_b', fps: 4, loop: true, make: (o) => idle('back', 4, o) },
  { name: 'walk_s', fps: 10, loop: true, make: (o) => walk('side', 8, o) },
  { name: 'walk_f', fps: 10, loop: true, make: (o) => walk('front', 8, o) },
  { name: 'walk_b', fps: 10, loop: true, make: (o) => walk('back', 8, o) },
  { name: 'run_s', fps: 14, loop: true, make: (o) => walk('side', 8, { ...o, run: true }) },
  { name: 'ready', fps: 5, loop: true, make: (o) => ready(4, o) },
  { name: 'attack', fps: 14, loop: false, make: (o) => attack(o) },
  { name: 'cast', fps: 9, loop: false, make: (o) => cast(o) },
  { name: 'hurt', fps: 8, loop: false, make: (o) => hurt(o) },
  { name: 'guard', fps: 4, loop: true, make: (o) => guard(o) },
  { name: 'victory', fps: 6, loop: true, make: (o) => victory(o) },
  { name: 'down', fps: 1, loop: false, make: (o) => down(o) },
];
/** NPCs: field animations only. */
export const FOLK_ANIMS = HERO_ANIMS.slice(0, 6);
