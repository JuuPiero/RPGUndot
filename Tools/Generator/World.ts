/**
 * Generates the world of "The Frostbound Crown" (node Tools/run.mjs World): Content/Frostbound/Maps/Aldmere — the 1 km land of
 * Aldmere (Landform.ts) in the anime-medieval look (Content.ts: cel-shaded materials, ink outlines, toon foliage): Saltmarsh
 * Harbour, the farm, the standing stones, the chapel ruins, the witch's hollow, the shrine isle, the Frostspine lodge and
 * Ravenhold Keep — plus Data/World.json (places, regions, roads, lights) read by the game. Deterministic.
 */
import fs from 'node:fs';
import path from 'node:path';
import { APointLight, EComponentMobility, FLinearColor, FRotator, FVector, FVector4, type UStaticMesh } from '@undot/core';
import { Spawn, Srgb } from './kit/Kit';
import { EDGE, FWorldLevel } from './kit/WorldLevel';
import { fbm, rng, smooth } from './kit/toon/noise.mjs';
import * as Paint from './kit/toon/paint.mjs';
import * as Extras from './kit/toon/extras.mjs';
import * as Pr from './kit/anime/props.mjs';
import { CHAPEL, CoastX, CROSSROADS, Ellipse, FARM, Height, HOLLOW, ISLE, KEEP, LIGHTHOUSE, LODGE, MERE, REGIONS, ROAD_LIST, RoadAt, STONES, TARN, TOWN } from './Landform';
import { Kit, LAYERS, LandscapeFar, LandscapeNear, Mi, Props, ROOT, SUN, Anime, Toon, TreeMeshes } from './Content';
import { Box } from './AnimeProps';

declare const __PROJECT_ROOT__: string;
const Log = (s: string) => console.log(`  ${s}`);
const t0 = Date.now();
const Secs = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
const { Meshes } = Props;
type Geo = Parameters<typeof Props.Model>[1][string];
Log(`materials, props, foliage meshes (${Secs()})`);

// ---- where things grow
const North = (X: number, Y: number) => smooth(150, 205, X + (fbm(X / 40, Y / 40, { seed: 91, octaves: 3 }) - 0.5) * 40);
const Woods = (X: number, Y: number) =>
  fbm(X / 70 + 20, Y / 70, { seed: 71, octaves: 3 }) + smooth(40, 140, Y) * 0.22 - smooth(-60, -160, Y) * 0.2 - smooth(140, 60, Math.hypot(X - TOWN.X, Y - TOWN.Y)) * 0.6 - smooth(1.6, 1.0, Ellipse(X, Y, MERE)) * 0.4;
const Taken: { X: number; Y: number; R: number }[] = [];
const Clear = (X: number, Y: number, Pad: number) => !Taken.some((t) => Math.hypot(X - t.X, Y - t.Y) < t.R + Pad);

const L = new FWorldLevel(Kit, {
  Name: 'Aldmere',
  Height,
  LandscapeMaterial: LandscapeNear,
  FarMaterial: LandscapeFar,
  Layers: LAYERS.map((l) => l.Name),
  Weights: (X, Y, Z, Slope) => {
    const n = fbm(X / 14, Y / 14, { seed: 41, octaves: 3 }) - 0.5;
    const nb = North(X, Y);
    const Road = RoadAt(X, Y);
    const Town = Math.hypot(X - TOWN.X, Y - TOWN.Y);
    const Coast = X - CoastX(Y);
    return [
      // heath: Brackenmoor
      smooth(-60, -120, Y + n * 40) * smooth(0.45, 0.55, fbm(X / 60, Y / 60, { seed: 43, octaves: 3 }) + 0.1) * (1 - nb),
      // forest floor: under the woods
      smooth(0.5, 0.58, Woods(X, Y) + n * 0.1) * (1 - nb),
      // roads, the town's lanes, the isle
      Math.max(smooth(0.8, -0.6, Road.D + n * 1.2), smooth(36, 26, Town + n * 8) * 0.9, smooth(ISLE.R - 1, ISLE.R - 3, Math.hypot(X - ISLE.X, Y - ISLE.Y) + n * 2)),
      // beaches and lake shores
      Math.max(smooth(30, 12, Coast + n * 10) * smooth(2.8, 1.6, Z + n), smooth(1.25, 1.05, Ellipse(X, Y, MERE) + n * 0.1) * smooth(MERE.Z + 1.2, MERE.Z + 0.5, Z)),
      // snow in the north
      nb,
      // rock: cliffs
      smooth(0.85, 1.2, Slope + n * 0.3),
    ];
  },
  Sun: { Pitch: SUN.Pitch, Yaw: SUN.Yaw, Color: Srgb(1, 0.93, 0.82), Intensity: 9 },
  SkyIntensity: 1.5,
  Ground: Srgb(0.42, 0.48, 0.3),
  Fog: { Color: Srgb(0.7, 0.8, 0.92), Density: 0.005, Falloff: 0.03, Start: 60, Max: 0.75, Z: 0, Volumetric: true },
  Clouds: { Coverage: 0.42, Density: 0.8, Bottom: 2.2, Height: 5 },
  Post: { ColorSaturation: new FVector4(1.02, 1.02, 1.02, 1), ColorContrast: new FVector4(1.03, 1.03, 1.03, 1), BloomIntensity: 0.8, VignetteIntensity: 0.3, AutoExposureBias: 0 },
  Start: { X: TOWN.X + 10, Y: TOWN.Y + 3, Yaw: 0 },
});
Log(`landscape (${Secs()})`);
L.Capture(TOWN.X, TOWN.Y, TOWN.Z + 8, 300);
L.Capture(MERE.X, MERE.Y, MERE.Z + 6, 400);
L.Capture(TARN.X, TARN.Y, TARN.Z + 6, 300);
L.Capture(KEEP.X, KEEP.Y, KEEP.Z + 10, 260);

// ---- places the game reads (metres)
const Places: Record<string, { X: number; Y: number; Z: number; Yaw?: number }> = {};
const Place = (Id: string, X: number, Y: number, Yaw?: number, Z?: number) => (Places[Id] = { X: +X.toFixed(2), Y: +Y.toFixed(2), Z: +(Z ?? L.Z(X, Y)).toFixed(2), ...(Yaw !== undefined ? { Yaw } : {}) });
const Lights: { X: number; Y: number; Z: number; Kind: string }[] = [];
/** A warm point light that the game switches on at dusk (tags NightLight + its kind). */
function NightLight(Name: string, X: number, Y: number, Z: number, Radius = 9, Intensity = 6, Color = Srgb(1, 0.66, 0.36), Kind = 'lamp'): void {
  const a = Spawn(L.World, APointLight, Name, new FVector(X * 100, Y * 100, Z * 100), new FRotator(), 'Lights');
  const c = a.PointLightComponent;
  c.Mobility = EComponentMobility.Movable;
  c.bUseInverseSquaredFalloff = false;
  c.LightFalloffExponent = 2.5;
  c.AttenuationRadius = Radius * 100;
  c.Intensity = Intensity;
  c.SetLightColor(Color);
  c.CastShadows = false;
  a.Tags = ['NightLight', Kind];
  Lights.push({ X, Y, Z, Kind });
}
/** A mesh at (X, Y) on the ground, `Yaw` in degrees (0 = the model's front (+z) faces UE +Y; 90 = faces south, the camera). */
const Put = (Name: string, Mesh: UStaticMesh, X: number, Y: number, Yaw = 90, O: { Z?: number; Sink?: number; Scale?: number; bCollide?: boolean; bShadow?: boolean; Folder?: string; Pad?: number } = {}) => {
  Taken.push({ X, Y, R: O.Pad ?? 4 });
  return L.Place(Name, Mesh, X, Y, (O.Z ?? L.Z(X, Y)) - (O.Sink ?? 0), { Yaw, Scale: O.Scale, bCollide: O.bCollide, bShadow: O.bShadow, Folder: O.Folder ?? 'Props' });
};
/** Ground under a footprint: the lowest corner (buildings sink their stone base into slopes). */
const Low = (X: number, Y: number, R: number) => Math.min(L.Z(X - R, Y - R), L.Z(X + R, Y - R), L.Z(X - R, Y + R), L.Z(X + R, Y + R), L.Z(X, Y));
/** The direction a model faces (UE X, Y) at a yaw. */
const Front = (Yaw: number) => [-Math.sin((Yaw * Math.PI) / 180), Math.cos((Yaw * Math.PI) / 180)] as const;

// ==== Saltmarsh Harbour ===========================================================================================================
{
  const T = TOWN;
  const F = 'Saltmarsh';
  // the square: a fountain with a floating crystal, market stalls, bunting, benches, flower pots
  Place('town_square', T.X + 6, T.Y);
  const fz = Low(T.X + 6, T.Y, 3.5);
  Put('Fountain', Meshes.Fountain, T.X + 6, T.Y, 90, { Z: fz, Folder: F, Pad: 5 });
  Put('FountainCrystal', Meshes.FountainCrystal, T.X + 6, T.Y, 0, { Z: fz + 3.9, bCollide: false, Folder: F, Pad: 0 });
  Place('fountain', T.X + 1.2, T.Y);
  for (const [dx, dy, M, Yaw] of [[16, -11, 'Market', 0], [16, 11, 'MarketBlue', 180], [-4, -12, 'MarketGreen', 0]] as const) Put(M, Meshes[M], T.X + dx, T.Y + dy, Yaw, { Folder: F, Pad: 2.6 });
  Place('market', T.X + 16, T.Y - 7.5);
  for (const [dx, dy, Yaw] of [[-1, 6, 0], [13, -4.5, 90], [13, 4.5, 90]] as const) Put('Bench', Meshes.Bench, T.X + dx, T.Y + dy, Yaw, { Folder: F, Pad: 1 });
  for (const [dx, dy, M] of [[2, -5, 'FlowerPot'], [2, 5, 'FlowerPotRed'], [10, -5, 'FlowerPotRed'], [10, 5, 'FlowerPot'], [-3, 2, 'FlowerPot']] as const) Put(M, Meshes[M], T.X + dx, T.Y + dy, 0, { Folder: F, Pad: 0.6 });
  for (const [dx, dy, Yaw] of [[6, -15, 0], [6, 15, 0], [-8, 0, 90]] as const) Put('Bunting', Meshes.Bunting, T.X + dx, T.Y + dy, Yaw, { Z: L.Z(T.X + dx, T.Y + dy) + 6, bCollide: false, bShadow: false, Folder: F, Pad: 0 });
  // houses around the square, doors facing in
  const Ring: [string, string, number, number, number][] = [
    // id, mesh, x, y (relative), yaw
    ['inn', 'Inn', 28, -2, 90],
    ['shop', 'HouseOrange', 20, -27, 0],
    ['smithy', 'HouseSlate', 20, 28, 180],
    ['rowan', 'HouseRed', -16, -27, 0],
    ['elder', 'HouseBlue', -18, 27, 180],
    ['house3', 'HouseTeal', 42, -26, 45],
    ['house4', 'HouseTeal', 42, 30, 135],
    ['house5', 'Cottage', 2, -40, 0],
    ['house6', 'HouseRed', 52, 4, 90],
    ['house7', 'HouseBlue', 2, 42, 180],
    ['house8', 'HouseOrange', -36, -12, -90],
    ['house9', 'Cottage', -36, 16, -90],
  ];
  Ring.forEach(([Id, Mesh, dx, dy, Yaw], i) => {
    const X = T.X + dx;
    const Y = T.Y + dy;
    const Z = Low(X, Y, 3.6) + 0.3;
    Put(`${Mesh}_${Id}`, Meshes[Mesh], X, Y, Yaw, { Z, Folder: F, Pad: 6.5 });
    const [fx, fy] = Front(Yaw);
    const Depth = Mesh === 'Inn' ? 3.6 : 2.8;
    Place(`door_${Id}`, X + fx * (Depth + 1.6), Y + fy * (Depth + 1.6), Yaw);
    NightLight(`Window_${i}`, X + fx * (Depth + 0.8), Y + fy * (Depth + 0.8), Z + 2.4, 7, 4, Srgb(1, 0.62, 0.32), 'window');
  });
  // barrels, crates, a cart; a brazier at the smithy
  for (const [dx, dy, M, yaw] of [[13, -25, 'Barrel', 0], [14, -23.4, 'BarrelDark', 40], [27, -24, 'Crate', 10], [27, 25, 'Brazier', 0], [13, 25, 'BarrelDark', 0], [14, 23.4, 'Crate', 20], [-8, -24, 'Cart', 30], [34, 4, 'Barrel', 0], [34, 6, 'Crate', 15]] as const)
    Put(M, Meshes[M], T.X + dx, T.Y + dy, yaw, { Folder: F, Pad: 1.2 });
  NightLight('SmithyFire', T.X + 27, T.Y + 25, L.Z(T.X + 27, T.Y + 25) + 1.6, 9, 7, Srgb(1, 0.5, 0.2), 'fire');
  // the chapel north of the square, its door facing the town
  const CX = T.X + 68;
  Put('Chapel', Meshes.Chapel, CX, T.Y + 2, 90, { Z: Low(CX, T.Y + 2, 6) + 0.3, Folder: F, Pad: 11 });
  Place('chapel_door', CX - 8.2, T.Y + 2, 90);
  NightLight('ChapelWindow', CX - 6.5, T.Y + 2, Low(CX, T.Y + 2, 6) + 6, 9, 5, Srgb(1, 0.8, 0.5), 'window');
  // lamp posts along the lanes, banners at the square
  for (const [dx, dy] of [[0, -8], [0, 8], [14, -17], [14, 17], [32, -10], [32, 12], [-12, -5], [-12, 6], [52, -12], [58, 14], [-28, 0]] as const) {
    const X = T.X + dx;
    const Y = T.Y + dy;
    const Yaw = dy > 0 ? 180 : 0;
    Put('LampPost', Meshes.LampPost, X, Y, Yaw, { Folder: F, Pad: 1.2 });
    const [fx, fy] = Front(Yaw);
    NightLight('Lantern', X + fx * 0.6, Y + fy * 0.6, L.Z(X, Y) + 3.2, 11, 7);
  }
  for (const [dx, dy, M] of [[21, -7, 'BannerBlue'], [21, 7, 'BannerRed'], [-9, -8, 'BannerBlue'], [-9, 8, 'BannerRed'], [60, -6, 'BannerRed'], [60, 10, 'BannerBlue']] as const) Put(M, Meshes[M], T.X + dx, T.Y + dy, 90, { Folder: F, Pad: 1 });
  // the save shrine at the town gate (east, on the coast road)
  const SX = T.X + 36, SY = T.Y - 50;
  Put('Shrine_Town', Meshes.Shrine, SX, SY, 90, { Folder: F, Pad: 3 });
  Place('shrine_town', SX - 3, SY);
  // the harbour: a stone quay along the shore, piers, rowboats
  const QX = CoastX(T.Y) + 2.5;
  Put('Quay', Meshes.Quay, QX, T.Y + 6, 0, { Z: 0, Folder: 'Harbour', Pad: 0 });
  for (const dy of [-6, 18]) {
    Put('Pier', Meshes.Pier, QX - 2, T.Y + dy, 90, { Z: -0.35, Folder: 'Harbour', Pad: 0 });
    Put('Rowboat', Meshes.Rowboat, QX - 10, T.Y + dy + 3.4, 8, { Z: 0.1, bCollide: false, Folder: 'Harbour', Pad: 0 });
  }
  for (const [dy, M] of [[0, 'Barrel'], [1.3, 'Crate'], [12, 'Crate']] as const) Put(M, Meshes[M], QX + 0.6, T.Y + dy, 20, { Z: 1, Folder: 'Harbour', Pad: 0 });
  Place('docks', QX + 3, T.Y + 8);
  // the lighthouse on its point
  Put('Lighthouse', Meshes.Lighthouse, LIGHTHOUSE.X, LIGHTHOUSE.Y, 90, { Z: L.Z(LIGHTHOUSE.X, LIGHTHOUSE.Y) - 0.3, Folder: 'Harbour', Pad: 6 });
  NightLight('Beacon', LIGHTHOUSE.X, LIGHTHOUSE.Y, L.Z(LIGHTHOUSE.X, LIGHTHOUSE.Y) + 16.5, 70, 30, Srgb(1, 0.85, 0.6), 'beacon');
  Place('lighthouse', LIGHTHOUSE.X + 6, LIGHTHOUSE.Y + 2);
}

// ==== the farm, the stones, the chapel ruins, the witch's hollow, the isle, the lodge =============================================
{
  const F = FARM;
  Put('FarmHouse', Meshes.Cottage, F.X, F.Y, 90, { Z: Low(F.X, F.Y, 3.5) + 0.25, Folder: 'Farm', Pad: 6 });
  Put('Barn', Meshes.Barn, F.X + 4, F.Y + 17, 180, { Z: Low(F.X + 4, F.Y + 17, 5) + 0.2, Folder: 'Farm', Pad: 7 });
  Place('farm_door', F.X - 4.4, F.Y, 90);
  const wz = Low(F.X + 14, F.Y - 20, 3);
  Put('Windmill', Meshes.Windmill, F.X + 14, F.Y - 20, 90, { Z: wz + 0.1, Folder: 'Farm', Pad: 6 });
  Put('WindmillSails', Meshes.WindmillSails, F.X + 14 - 2.3, F.Y - 20, 90, { Z: wz + 9.3, bCollide: false, Folder: 'Farm', Pad: 0 });
  for (const [dx, dy] of [[-9, 11], [-13, 16], [-6, 20]] as const) Put('Haystack', Meshes.Haystack, F.X + dx, F.Y + dy, dx * 20, { Folder: 'Farm', Pad: 2.5 });
  for (let k = 0; k < 6; k++) Put('Fence', Meshes.Fence, F.X - 15, F.Y - 10 + k * 4, 0, { Folder: 'Farm', Pad: 0 });
  NightLight('FarmWindow', F.X - 3.6, F.Y, L.Z(F.X, F.Y) + 2.2, 7, 4, Srgb(1, 0.6, 0.3), 'window');
  Place('farm', F.X - 9, F.Y + 4);

  const S = STONES;
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    Put(`Monolith_${k}`, Meshes[`Monolith${k % 3}`], S.X + Math.cos(a) * S.R, S.Y + Math.sin(a) * S.R, (a * 180) / Math.PI + 90, { Sink: 0.4, Folder: 'Stones', Pad: 2 });
  }
  Put('StonesCrystal', Meshes.CrystalBig, S.X, S.Y, 0, { Sink: 0.3, Folder: 'Stones', Pad: 3 });
  Place('stones', S.X - 5, S.Y);

  const C = CHAPEL;
  for (const [dx, dy, M, yaw] of [[0, -6, 'RuinArch0', 90], [10, 5, 'RuinArch1', 100], [18, -3, 'RuinArch0', 80], [6, 9, 'Monolith1', 30]] as const) Put(M, Meshes[M], C.X + dx, C.Y + dy, yaw, { Sink: 0.3, Folder: 'Ruins', Pad: 3 });
  Place('chapel_ruins', C.X - 6, C.Y);

  const H = HOLLOW;
  Put('WitchHut', Meshes.WitchHut, H.X, H.Y, 120, { Z: Low(H.X, H.Y, 3.5) + 0.2, Folder: 'Hollow', Pad: 7 });
  for (const [dx, dy] of [[-6, 4], [5, -7], [7, 6]] as const) Put('HollowCrystal', Meshes.CrystalPurple, H.X + dx, H.Y + dy, dx * 30, { Sink: 0.2, Folder: 'Hollow', Pad: 2 });
  NightLight('HutWindow', H.X - 2.4, H.Y - 1.6, L.Z(H.X, H.Y) + 2, 9, 6, Srgb(0.55, 1, 0.5), 'window');
  Place('hollow', H.X - 9, H.Y - 5);

  // the shrine isle in Mirrormere, reached by an arched bridge from the north shore
  const iz = L.Z(ISLE.X, ISLE.Y);
  Put('Shrine_Isle', Meshes.Shrine, ISLE.X, ISLE.Y - 1, 90, { Z: iz - 0.1, Folder: 'Isle', Pad: 3 });
  Put('IsleCrystal', Meshes.CrystalBlue, ISLE.X + 3, ISLE.Y + 3, 40, { Folder: 'Isle', Pad: 1 });
  Put('IsleBridge', Meshes.Bridge, ISLE.X, ISLE.Y + 16, 90, { Z: MERE.Z - 1.3, Folder: 'Isle', Pad: 0 });
  Place('shrine_isle', ISLE.X - 3.5, ISLE.Y - 1);
  Place('isle_bridge', ISLE.X, ISLE.Y + 27);

  const G = LODGE;
  Put('Lodge', Meshes.Lodge, G.X, G.Y, 90, { Z: Low(G.X, G.Y, 4.5) + 0.25, Folder: 'Pass', Pad: 7 });
  Put('LodgeTent', Meshes.Tent, G.X - 6, G.Y + 12, 30, { Folder: 'Pass', Pad: 3 });
  Put('LodgeBrazier', Meshes.Brazier, G.X - 8, G.Y + 6, 0, { Folder: 'Pass', Pad: 1.5 });
  NightLight('LodgeFire', G.X - 8, G.Y + 6, L.Z(G.X - 8, G.Y + 6) + 1.6, 10, 7, Srgb(1, 0.55, 0.25), 'fire');
  NightLight('LodgeWindow', G.X - 4.4, G.Y, L.Z(G.X, G.Y) + 2, 8, 5, Srgb(1, 0.6, 0.3), 'window');
  Put('Shrine_Pass', Meshes.Shrine, G.X - 14, G.Y - 9, 90, { Folder: 'Pass', Pad: 3 });
  Place('shrine_pass', G.X - 17, G.Y - 9);
  Place('lodge', G.X - 8, G.Y - 2);
  for (const [dx, dy] of [[-10, -40], [16, -60], [-4, -70]] as const) Put('TarnCrystal', Meshes.CrystalIce, TARN.X + dx, TARN.Y + dy, dx * 20, { Sink: 0.2, Folder: 'Tarn', Pad: 2 });
  Place('tarn', TARN.X + TARN.RX + 4, TARN.Y);
}

// ==== Ravenhold Keep ===============================================================================================================
{
  const K = KEEP;
  const Z = K.Z;
  const R = K.R - 6;
  // curtain wall: a ring of segments with towers between, the gatehouse facing the road (south-west); fronts face out
  const Gate = Math.atan2(60 - K.Y, 386 - K.X - 30);
  const N = 12;
  for (let k = 0; k < N; k++) {
    const a = Gate + (k / N) * Math.PI * 2;
    const Yaw = (a * 180) / Math.PI - 90;
    Put(k ? `CastleWall_${k}` : 'Gatehouse', k ? Meshes.CastleWall : Meshes.Gatehouse, K.X + Math.cos(a) * R, K.Y + Math.sin(a) * R, Yaw, { Z, Folder: 'Keep', Pad: 0 });
    const b = a + Math.PI / N;
    Put(`CastleTower_${k}`, Meshes.CastleTower, K.X + Math.cos(b) * (R + 0.3), K.Y + Math.sin(b) * (R + 0.3), 0, { Z, Folder: 'Keep', Pad: 0 });
  }
  Put('Donjon', Meshes.Donjon, K.X + 8, K.Y, (Gate * 180) / Math.PI - 90, { Z, Folder: 'Keep', Pad: 0 });
  const gx = K.X + Math.cos(Gate) * (R + 5);
  const gy = K.Y + Math.sin(Gate) * (R + 5);
  for (const s of [-1, 1]) {
    const X = gx + Math.cos(Gate + Math.PI / 2) * 7 * s;
    const Y = gy + Math.sin(Gate + Math.PI / 2) * 7 * s;
    Put('BannerBlack', Meshes.BannerBlack, X, Y, (Gate * 180) / Math.PI - 90, { Z, Folder: 'Keep', Pad: 0 });
    Put('Brazier', Meshes.Brazier, X + Math.cos(Gate) * 2, Y + Math.sin(Gate) * 2, 0, { Z, Folder: 'Keep', Pad: 0 });
    NightLight('Brazier', X + Math.cos(Gate) * 2, Y + Math.sin(Gate) * 2, Z + 1.6, 12, 8, Srgb(0.55, 0.8, 1), 'fire');
  }
  Place('keep_gate', gx + Math.cos(Gate) * 6, gy + Math.sin(Gate) * 6, undefined, Z);
  Place('keep_court', K.X - 10, K.Y, undefined, Z);
  Place('keep_throne', K.X + 8 + Math.cos(Gate) * 9.5, K.Y + Math.sin(Gate) * 9.5, undefined, Z);
}
// signposts, a wayside shrine, torches and lamps along the roads
{
  for (const [X, Y] of [CROSSROADS, [140, -14], [-150, -190], [-60, 150]] as const) Put('Signpost', Meshes.Signpost, X + 3.5, Y + 3.5, 30, { Pad: 1 });
  Put('Shrine_Crossroads', Meshes.Shrine, CROSSROADS[0] - 6, CROSSROADS[1] - 7, 90, { Pad: 3 });
  Place('shrine_crossroads', CROSSROADS[0] - 9, CROSSROADS[1] - 7);
  Place('crossroads', CROSSROADS[0], CROSSROADS[1]);
  Place('mere_shore', MERE.X - MERE.RX - 3, MERE.Y);
  Place('pass_foot', 140, -10);
  Place('pass_top', 330, 16);
  const NorthRoad = ROAD_LIST.find((r) => r.Name === 'North')!;
  for (let i = 40; i < NorthRoad.Pts.length - 10; i += 22) {
    const [X, Y] = NorthRoad.Pts[i];
    const [x2, y2] = NorthRoad.Pts[i + 1];
    if (X < 120) continue;
    const d = Math.hypot(x2 - X, y2 - Y);
    const s = i % 44 ? 1 : -1;
    const tx = X - ((y2 - Y) / d) * 4 * s;
    const ty = Y + ((x2 - X) / d) * 4 * s;
    Put('Torch', Meshes.Torch, tx, ty, 0, { Pad: 1 });
    NightLight('RoadTorch', tx, ty, L.Z(tx, ty) + 2.4, 10, 7, Srgb(1, 0.6, 0.3), 'fire');
  }
  const Coast = ROAD_LIST.find((r) => r.Name === 'Coast');
  if (Coast)
    for (let i = 30; i < Coast.Pts.length - 20; i += 36) {
      const [X, Y] = Coast.Pts[i];
      if (Math.hypot(X - TOWN.X, Y - TOWN.Y) < 75) continue;
      Put('LampPost', Meshes.LampPost, X + 3, Y + 3, 0, { Pad: 1 });
      NightLight('RoadLamp', X + 3, Y + 3.6, L.Z(X + 3, Y + 3) + 3.2, 11, 6);
    }
}
Log(`settlements (${Secs()})`);

// ==== waters ======================================================================================================================
L.Water(0, Mi('Water_Sea', Toon.Water, {}), 8, [], (X) => X < -250, 'Sea');
L.Water(
  MERE.Z,
  Mi('Water_Mere', Toon.Water, { ShallowColor: Srgb(0.55, 0.92, 0.8), MiddleColor: Srgb(0.22, 0.7, 0.75), DeepColor: Srgb(0.12, 0.45, 0.62) }),
  4,
  [{ X: ISLE.X, Y: ISLE.Y + 26, Yaw: -90, Length: 20, Half: 1.6, bBridge: true }],
  (X, Y) => Ellipse(X, Y, MERE) < 1.4,
  'Mere',
);
// the tarn is frozen: a sheet of ice you can walk on
L.Water(TARN.Z, Mi('Ice', Anime.Prop, { Color: Srgb(0.72, 0.88, 0.98), Roughness: 0.1, Rim: 1.2, SnowSettles: 0.3, Rows: 0.3, TileAspect: 1, Grooves: 0.15, Joints: 1, Variation: 0.05 }), 4, [], (X, Y) => Ellipse(X, Y, TARN) < 1.3, 'Tarn', false);

// ==== foliage ======================================================================================================================
{
  const FT = (Name: string, t: { Mesh: UStaticMesh }, Cull = 1400, Shadow = 90, bCollide = true) => L.FoliageType(Name, t.Mesh, Cull, Shadow, bCollide);
  const Puff = TreeMeshes.Puff.map((t, i) => FT(`Puff${i}`, t));
  const Deep = TreeMeshes.Deep.map((t, i) => FT(`Deep${i}`, t));
  const Autumn = TreeMeshes.Autumn.map((t, i) => FT(`Autumn${i}`, t));
  const Blossom = TreeMeshes.Blossom.map((t, i) => FT(`Blossom${i}`, t));
  const Pine = TreeMeshes.Pine.map((t, i) => FT(`Pine${i}`, t));
  const SnowPine = TreeMeshes.SnowPine.map((t, i) => FT(`SnowPine${i}`, t));
  const Witch = TreeMeshes.Witch.map((t, i) => FT(`Witch${i}`, t));
  const Dead = TreeMeshes.Dead.map((t, i) => FT(`Dead${i}`, t));
  const Bush = [...TreeMeshes.Bush, ...TreeMeshes.BushBlossom].map((t, i) => FT(`Bush${i}`, t, 700, 40, false));
  const BushAutumn = FT('BushAutumn', TreeMeshes.BushAutumn[0], 700, 40, false);
  // rocks: snow settles on their tops in the north by itself (the prop material's weather code)
  const Rocks = [1, 2, 3].map((s) => L.FoliageType(`RockPile${s}`, Props.Model(`RockPile${s}`, Pr.rockPile(s * 5, 1) as Record<string, Geo>, [Box(160, 160, 100, 0, 0, 0)], 0.03), 700, 40, true));
  const ReedMat = Mi('AnimeReeds', Toon.Grass, { Blades: Kit.Texture('Textures/T_AnimeReeds', Paint.reedCard(43), { bClamp: true }), Color: new FLinearColor(1.1, 1.1, 0.9, 1) });
  const Reeds = L.FoliageType('Reeds', Kit.Mesh('Meshes/SM_AnimeReeds', [{ Geo: Extras.grassClump(1.2, 1.7, 3), Material: ReedMat, Slot: 'cards' }]), 180, 0);

  const R = rng(9001);
  const Grid = new Map<string, [number, number][]>();
  const Free = (X: number, Y: number, r: number) => {
    const gx = Math.floor(X / 8);
    const gy = Math.floor(Y / 8);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [x, y] of Grid.get(`${gx + a},${gy + b}`) ?? []) if (Math.hypot(X - x, Y - y) < r) return false;
    Grid.set(`${gx},${gy}`, [...(Grid.get(`${gx},${gy}`) ?? []), [X, Y]]);
    return true;
  };
  let Trees = 0;
  const Tree = (T: (typeof Puff)[number], X: number, Y: number, yaw: number, S: number, Tall = 1) => {
    L.Plant(T, X, Y, yaw, S, 0.2, Tall);
    Trees++;
  };
  for (let k = 0; k < 90000; k++) {
    const X = (R() * 2 - 1) * (EDGE - 6);
    const Y = (R() * 2 - 1) * (EDGE - 6);
    const [a, b, e, yaw] = [R(), R(), R(), R() * 360];
    const z = L.Z(X, Y);
    const Slope = L.Slope(X, Y);
    if (z < 0.4) continue;
    const Road = RoadAt(X, Y).D;
    if (Road < 2.5 || !Clear(X, Y, 2)) continue;
    const nb = North(X, Y);
    const m = Ellipse(X, Y, MERE);
    const t = Ellipse(X, Y, TARN);
    if (m < 1.02 || t < 1.05 || Math.hypot(X - ISLE.X, Y - ISLE.Y) < ISLE.R + 2) continue;
    if (m < 1.25 && z < MERE.Z + 0.7) {
      if (a < 0.5 && Free(X, Y, 1.2)) L.Plant(Reeds, X, Y, yaw, 0.75 + b * 0.5, 0.15);
      continue;
    }
    if (a < 0.05) {
      if ((Slope > 0.5 ? b < 0.5 : b < 0.15) && Slope < 1.1 && Free(X, Y, 3)) L.Plant(Rocks[k % 3], X, Y, yaw, 0.5 + e * e * 1.4, 0.2);
      continue;
    }
    if (Slope > 1.05) continue;
    const InTown = Math.hypot(X - TOWN.X, Y - TOWN.Y) < 100;
    if (nb > 0.5) {
      // Frostspine: snowy pines in groves, thinning out higher up
      const g = fbm(X / 40, Y / 40, { seed: 83, octaves: 2 }) - smooth(110, 200, z) * 0.3;
      if (a < 0.4 && g > 0.5 && Free(X, Y, 4.2) && Road > 5) Tree(SnowPine[k % 3], X, Y, yaw, 0.7 + e * 0.5, 0.9 + b * 0.25);
      else if (a > 0.985 && Road > 5 && Free(X, Y, 4)) Tree(Dead[k % 2], X, Y, yaw, 0.8 + e * 0.4);
      continue;
    }
    const w = Woods(X, Y);
    const Moor = smooth(-60, -120, Y);
    const East = smooth(60, 120, Y);
    const Hollow = smooth(60, 30, Math.hypot(X - HOLLOW.X, Y - HOLLOW.Y));
    if (a < 0.16) {
      if (InTown) {
        if (b < 0.08 && Free(X, Y, 3)) L.Plant(Bush[k % 3], X, Y, yaw, 0.8 + e * 0.5);
      } else if (w > 0.42 && Free(X, Y, 2.2)) L.Plant(East > 0.5 ? BushAutumn : Bush[k % 3], X, Y, yaw, 0.7 + b * 0.6);
      else if (Moor > 0.5 && b < 0.3 && Free(X, Y, 2.2)) L.Plant(Bush[k % 2], X, Y, yaw, 0.6 + b * 0.5);
      continue;
    }
    if (Road < 5 || InTown) continue;
    if (Hollow > 0.3) {
      // the witch's hollow: purple-leaved trees and dead ones
      if (a < 0.5 && Free(X, Y, 5)) Tree(b < 0.25 ? Dead[k % 2] : Witch[k % 2], X, Y, yaw, 0.8 + e * 0.4);
      continue;
    }
    // Brackenmoor: lone blossom trees and pines on the heath
    if (Moor > 0.5) {
      if (w > 0.6 && a < 0.3 && Free(X, Y, 6)) Tree(b < 0.5 ? Blossom[k % 2] : Pine[k % 3], X, Y, yaw, 0.8 + e * 0.4);
      continue;
    }
    if ((w < 0.53 && b > 0.04) || !Free(X, Y, 4.8)) continue;
    const g = fbm(X / 48, Y / 48, { seed: 81, octaves: 2 }) + (e - 0.5) * 0.2;
    // Ravenwood: autumn puffs and pines; the vale: green puffs, deep oaks, blossoms by the mere
    if (East > 0.5) Tree(g > 0.6 ? Pine[k % 3] : Autumn[k % 3], X, Y, yaw, 0.8 + e * 0.45, 0.9 + b * 0.2);
    else if (m < 1.8 && b < 0.3) Tree(Blossom[k % 2], X, Y, yaw, 0.8 + e * 0.3);
    else Tree(g < 0.45 ? Deep[k % 2] : Puff[k % 3], X, Y, yaw, 0.8 + e * 0.4, 0.9 + b * 0.2);
  }
  Log(`foliage: ${Trees} trees (${Secs()})`);
}

// ==== the game's data =============================================================================================================
const Data = {
  '// about': 'Generated by Tools/Generator/World.ts — places (metres, ground height Z), regions, roads and the night lights of the map Aldmere. Do not edit by hand.',
  Map: `${ROOT}/Maps/Aldmere`,
  Places,
  Regions: REGIONS,
  Areas: { Mere: MERE, Tarn: TARN, Keep: KEEP, Town: TOWN, Farm: FARM, Stones: STONES, Chapel: CHAPEL, Hollow: HOLLOW, Lodge: LODGE, Lighthouse: LIGHTHOUSE, Isle: ISLE },
  Roads: Object.fromEntries(ROAD_LIST.map((r) => [r.Name, r.Pts.filter((_, i) => i % 4 === 0).map((p) => p.map((v) => +v.toFixed(1)))])),
  Lights: Lights.length,
};
fs.mkdirSync(path.join(__PROJECT_ROOT__, 'Data'), { recursive: true });
fs.writeFileSync(path.join(__PROJECT_ROOT__, 'Data', 'World.json'), JSON.stringify(Data, null, 1) + '\n');
const n = L.Save();
Log(`Aldmere: ${n} foliage instances, ${Lights.length} night lights (${Secs()})`);
