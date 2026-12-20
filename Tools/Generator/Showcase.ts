/**
 * A test map of the anime model set (node Tools/run.mjs Showcase): Content/Frostbound/Maps/Showcase — a gentle meadow with
 * every building, prop and tree in rows south of the start, for screenshots while working on the look. Not shipped.
 */
import { FRotator, FVector, FVector4 } from '@undot/core';
import { Spawn, Srgb } from './kit/Kit';
import { EDGE, FWorldLevel } from './kit/WorldLevel';
import { fbm } from './kit/toon/noise.mjs';
import { Kit, LAYERS, LandscapeFar, LandscapeNear, Props, SUN, TreeMeshes } from './Content';
import { APointLight } from '@undot/core';

const L = new FWorldLevel(Kit, {
  Name: 'Showcase',
  Height: (X, Y) => (fbm(X / 90, Y / 90, { seed: 5, octaves: 3 }) - 0.5) * 3 + Math.max(0, Math.hypot(X, Y) - 160) * 0.3,
  LandscapeMaterial: LandscapeNear,
  FarMaterial: LandscapeFar,
  Layers: LAYERS.map((l) => l.Name),
  Weights: (X, Y) => [0, 0, Math.abs(X) < 2.5 ? 1 : 0, 0, 0, 0],
  Sun: { Pitch: SUN.Pitch, Yaw: SUN.Yaw, Color: Srgb(1, 0.93, 0.82), Intensity: 9 },
  SkyIntensity: 1.6,
  Ground: Srgb(0.45, 0.5, 0.32),
  Fog: { Color: Srgb(0.7, 0.8, 0.92), Density: 0.004, Falloff: 0.03, Start: 60, Max: 0.7, Z: 0, Volumetric: false },
  Clouds: { Coverage: 0.4, Density: 0.8, Bottom: 2.2, Height: 5 },
  Post: { ColorSaturation: new FVector4(1, 1, 1, 1), ColorContrast: new FVector4(1.04, 1.04, 1.04, 1), BloomIntensity: 0.8, VignetteIntensity: 0.3, AutoExposureBias: 0 },
  Start: { X: 0, Y: 0, Yaw: 0 },
});
void EDGE;
const M = Props.Meshes;
const Row = (Names: string[], X: number, Gap: number, Yaw = 90) =>
  Names.forEach((n, i) => {
    const Y = (i - (Names.length - 1) / 2) * Gap;
    L.Place(n, M[n], X, Y, L.Z(X, Y) - 0.05, { Yaw, Folder: 'Showcase' });
  });
Row(['HouseRed', 'HouseBlue', 'HouseTeal', 'HouseOrange', 'HouseSlate', 'Cottage', 'Inn'], -30, 13);
Row(['Chapel', 'Lighthouse', 'Fountain', 'Shrine', 'Windmill', 'Barn', 'WitchHut', 'Lodge'], -70, 16);
Row(['Market', 'MarketBlue', 'MarketGreen', 'Well', 'LampPost', 'Barrel', 'BarrelDark', 'Crate', 'Cart', 'Signpost', 'Fence', 'BannerRed', 'BannerBlue', 'BannerBlack', 'BannerGreen', 'Torch', 'Brazier', 'Chest', 'ChestOpen', 'Haystack', 'Bench', 'FlowerPot', 'Tent'], 0, 4.2);
Row(['RuinArch0', 'Monolith0', 'Monolith1', 'Monolith2', 'CrystalBlue', 'CrystalBig', 'CrystalPurple', 'CrystalIce', 'Rowboat'], 22, 7);
Row(['CastleWall', 'CastleTower', 'Gatehouse', 'Donjon', 'Bridge'], -120, 26);
L.Place('FountainCrystal', M.FountainCrystal, -70, -24, L.Z(-70, -24) + 3.9, { Folder: 'Showcase' });
L.Place('WindmillSails', M.WindmillSails, -70 - 2.3, 8, L.Z(-70, 8) + 9.2, { Yaw: 90, Folder: 'Showcase' });
const T = Object.values(TreeMeshes).flat();
T.forEach((t, i) => L.Place(`Tree${i}`, t.Mesh, 50, (i - T.length / 2) * 6, L.Z(50, (i - T.length / 2) * 6) - 0.1, { Folder: 'Trees' }));
const Lamp = Spawn(L.World, APointLight, 'Lamp', new FVector(-6 * 100, 0, 300), new FRotator(), 'Lights');
Lamp.PointLightComponent.Intensity = 3;
const n = L.Save();
console.log(`  Showcase: ${n} foliage, ${Object.keys(M).length} meshes, ${T.length} trees`);
