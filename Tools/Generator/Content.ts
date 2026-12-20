/**
 * Shared content of The Frostbound Crown's generators: the kit, the world parameter collection (MPC_World), the anime
 * materials and props, the toon foliage (trees, bushes, grass cards) and the landscape materials. World.ts and Showcase.ts
 * both build from here, so every asset is written the same way by either.
 */
import { EGrassScaling, FCollectionScalarParameter, FCollectionVectorParameter, FFloatInterval, FGrassVariety, FLinearColor, ULandscapeGrassType, UMaterialParameterCollection, type UMaterialInterface, type UStaticMesh } from '@undot/core';
import { FGraph, FSampleKit, Srgb } from './kit/Kit';
import { AnimeLandscape, MakeAnimeMaterials, type FAnimeLayer } from './kit/AnimeMaterials';
import { MakeToonMaterials, SunDirection } from './kit/ToonMaterials';
import { MakeAnimeProps, Box } from './AnimeProps';
import * as Trees from './kit/anime/trees.mjs';
import * as Paint from './kit/toon/paint.mjs';
import * as Extras from './kit/toon/extras.mjs';
import type { Geo } from './kit/toon/glb.mjs';

declare const __PROJECT_ROOT__: string;
export const ID = 'Frostbound';
export const ROOT = '/Game/Frostbound';
export const Kit = new FSampleKit(ID, __PROJECT_ROOT__, ROOT);
type FValues = Parameters<FSampleKit['Instance']>[2];
export const Mi = (Name: string, Parent: UMaterialInterface, V: FValues) => Kit.Instance(`Materials/MI_${Name}`, Parent, V);

// ---- the world parameter collection: the game writes the sun, night, wetness, snow cover and wind into it every frame
const MPC = Kit.NewAsset(UMaterialParameterCollection, 'Materials/MPC_World');
MPC.ScalarParameters = (['Night', 'Wet', 'SnowCover', 'Wind'] as const).map((n, i) => Object.assign(new FCollectionScalarParameter(), { ParameterName: n, Id: Kit.Guid(`mpc:${n}`), DefaultValue: [0, 0, 0, 0.3][i] }));
export const SUN = { Pitch: -42, Yaw: 200 };
const SunDefault = SunDirection(SUN.Pitch, SUN.Yaw);
MPC.VectorParameters = [
  Object.assign(new FCollectionVectorParameter(), { ParameterName: 'SunDirection', Id: Kit.Guid('mpc:SunDirection'), DefaultValue: SunDefault }),
  Object.assign(new FCollectionVectorParameter(), { ParameterName: 'SunColor', Id: Kit.Guid('mpc:SunColor'), DefaultValue: Srgb(1, 0.92, 0.8) }),
];
Kit.Save(MPC);
FGraph.Collection = MPC;

export const Anime = MakeAnimeMaterials(Kit);
export const Toon = MakeToonMaterials(Kit, SunDefault);
export const Props = MakeAnimeProps(Kit, Anime);

// ---- foliage materials: anime crowns (masked leaves) in seasonal / regional tints
const Crown = (Name: string, Top: FLinearColor, Bottom: FLinearColor, Color = new FLinearColor(1, 1, 1, 1)) => Mi(`Crown${Name}`, Toon.Leaves, { TopTint: Top, BottomTint: Bottom, Color });
export const Crowns = {
  Green: Crown('Green', new FLinearColor(1.15, 1.15, 0.62, 1), new FLinearColor(0.35, 0.62, 0.55, 1)),
  Deep: Crown('Deep', new FLinearColor(0.95, 1.15, 0.7, 1), new FLinearColor(0.2, 0.42, 0.45, 1)),
  Autumn: Crown('Autumn', new FLinearColor(1.9, 1.05, 0.3, 1), new FLinearColor(1.0, 0.35, 0.25, 1)),
  Gold: Crown('Gold', new FLinearColor(2.0, 1.6, 0.35, 1), new FLinearColor(1.1, 0.6, 0.25, 1)),
  Blossom: Crown('Blossom', new FLinearColor(2.1, 1.5, 1.7, 1), new FLinearColor(1.3, 0.62, 0.85, 1)),
  Pine: Crown('Pine', new FLinearColor(0.7, 0.95, 0.8, 1), new FLinearColor(0.14, 0.3, 0.36, 1)),
  SnowPine: Crown('SnowPine', new FLinearColor(1.9, 2.0, 2.1, 1), new FLinearColor(0.3, 0.5, 0.55, 1)),
  Witch: Crown('Witch', new FLinearColor(1.1, 0.75, 1.5, 1), new FLinearColor(0.3, 0.22, 0.45, 1)),
};
const Bark = Mi('AnimeBark', Toon.Textured, { Color: Srgb(0.72, 0.56, 0.48) });
const BarkPale = Mi('AnimeBarkPale', Toon.Textured, { Color: Srgb(0.95, 0.9, 0.85) });

export interface FTreeMesh {
  Mesh: UStaticMesh;
  Height: number;
}
const TreeMesh = (Name: string, T: { bark?: unknown; leaves?: unknown; height?: number }, Leaves: UMaterialInterface | null, B: UMaterialInterface = Bark, Col = 60): FTreeMesh => ({
  Mesh: Kit.Mesh(
    `Meshes/SM_${Name}`,
    [...(T.bark ? [{ Geo: T.bark as Geo, Material: B, Slot: 'bark' }] : []), ...(T.leaves && Leaves ? [{ Geo: T.leaves as Geo, Material: Leaves, Slot: 'leaves' }] : [])],
    (G) => void (Col > 0 && G.BoxElems.push(Box(Col, Col, 300))),
  ),
  Height: T.height ?? 2,
});
export const TreeMeshes = {
  Puff: [1, 2, 3].map((s, i) => TreeMesh(`PuffTree${i}`, Trees.puffTree(s * 11, 8 + i * 1.5), Crowns.Green)),
  Deep: [4, 5].map((s, i) => TreeMesh(`DeepTree${i}`, Trees.puffTree(s * 11, 9 + i * 2), Crowns.Deep)),
  Autumn: [6, 7, 8].map((s, i) => TreeMesh(`AutumnTree${i}`, Trees.puffTree(s * 11, 8 + i * 1.4), i === 2 ? Crowns.Gold : Crowns.Autumn, i === 2 ? BarkPale : Bark)),
  Blossom: [9, 10].map((s, i) => TreeMesh(`BlossomTree${i}`, Trees.puffTree(s * 11, 7 + i), Crowns.Blossom, BarkPale)),
  Pine: [1, 2, 3].map((s, i) => TreeMesh(`TierPine${i}`, Trees.tierPine(s * 7, 10 + i * 2.5, 5 + i), Crowns.Pine)),
  SnowPine: [4, 5, 6].map((s, i) => TreeMesh(`SnowPine${i}`, Trees.tierPine(s * 7, 9 + i * 3, 5 + i), Crowns.SnowPine)),
  Witch: [12, 13].map((s, i) => TreeMesh(`WitchTree${i}`, Trees.puffTree(s * 11, 9 + i * 2), Crowns.Witch)),
  Dead: [1, 2].map((s, i) => TreeMesh(`DeadTree${i}`, Trees.deadTree(s * 5, 6 + i * 2), null)),
  Bush: [1, 2].map((s, i) => TreeMesh(`Bush${i}`, Trees.puffBush(s * 3, 1 + i * 0.3), Crowns.Green, Bark, 0)),
  BushBlossom: [TreeMesh('BushBlossom', Trees.puffBush(17, 1.1), Crowns.Blossom, Bark, 0)],
  BushAutumn: [TreeMesh('BushAutumn', Trees.puffBush(19, 1.2), Crowns.Autumn, Bark, 0)],
};

// ---- grass cards
const Card = (Name: string, Img: ReturnType<typeof Paint.grassCard>, V: FValues = {}) => Mi(Name, Toon.Grass, { Blades: Kit.Texture(`Textures/T_${Name}`, Img, { bClamp: true }), ...V });
const Clump = (Name: string, Mat: UMaterialInterface, W: number, H: number, Cards = 3) => Kit.Mesh(`Meshes/SM_${Name}`, [{ Geo: Extras.grassClump(W, H, Cards), Material: Mat, Slot: 'cards' }]);
const Variety = (Mesh: UStaticMesh, Density: number, Cull: number, Z: [number, number] = [0.75, 1.3]) =>
  Object.assign(new FGrassVariety(), { GrassMesh: Mesh, GrassDensity: Density, StartCullDistance: Cull * 60, EndCullDistance: Cull * 100, Scaling: EGrassScaling.LockXY, ScaleX: new FFloatInterval(0.8, 1.3), ScaleZ: new FFloatInterval(...Z) });
const GrassType = (Name: string, V: FGrassVariety[]) => Kit.Save(Object.assign(Kit.NewAsset(ULandscapeGrassType, `Foliage/${Name}`), { GrassVarieties: V }));
const Meadow = Clump('AnimeGrass', Card('AnimeGrass', Paint.grassCard(11, { blades: 24, tall: 1 }), { Color: new FLinearColor(1.1, 1.15, 0.92, 1) }), 1.1, 0.5);
const Flowers = Clump('AnimeFlowers', Card('AnimeFlowers', Paint.grassCard(23, { blades: 14, tall: 0.9, flowers: [[1, 0.95, 0.98], [1, 0.55, 0.7], [0.65, 0.75, 1], [1, 0.85, 0.3]] }), { Color: new FLinearColor(1.1, 1.15, 0.95, 1) }), 0.9, 0.5);
const Heather = Clump('AnimeHeather', Card('AnimeHeather', Paint.grassCard(31, { blades: 18, tall: 0.7, flowers: [[0.75, 0.45, 0.95], [0.9, 0.55, 0.9]] }), { RootColor: Srgb(0.42, 0.4, 0.3) }), 1, 0.45);
const Fern = Clump('AnimeFern', Card('AnimeFern', Paint.grassCard(41, { blades: 16, tall: 1 }), { Color: new FLinearColor(1.2, 1.35, 1.1, 1), RootColor: Srgb(0.2, 0.36, 0.22) }), 1.3, 0.75, 4);
const AutumnGrass = Clump('AnimeAutumnGrass', Card('AnimeAutumnGrass', Paint.grassCard(43, { blades: 22 }), { Color: new FLinearColor(2.2, 1.5, 0.75, 1), RootColor: Srgb(0.5, 0.36, 0.2) }), 1, 0.45);
const Dune = Clump('AnimeDune', Card('AnimeDune', Paint.grassCard(47, { blades: 16, tall: 1.2 }), { Color: new FLinearColor(2.3, 2.1, 1.3, 1), RootColor: Srgb(0.75, 0.66, 0.45) }), 0.9, 0.7);
const SnowTuft = Clump('AnimeSnowTuft', Card('AnimeSnowTuft', Paint.grassCard(53, { blades: 12, tall: 0.6 }), { Color: new FLinearColor(1.9, 2.1, 2.0, 1), RootColor: Srgb(0.85, 0.9, 0.95) }), 0.8, 0.3);
export const Grass = [
  { Name: 'Meadow', Type: GrassType('LGT_AnimeMeadow', [Variety(Meadow, 260, 70), Variety(Flowers, 26, 55)]), Layer: 'Grass' },
  { Name: 'Heath', Type: GrassType('LGT_AnimeHeath', [Variety(Heather, 140, 55), Variety(Meadow, 60, 45)]), Layer: 'Heath' },
  { Name: 'Forest', Type: GrassType('LGT_AnimeForest', [Variety(Fern, 18, 50), Variety(AutumnGrass, 90, 45)]), Layer: 'Forest' },
  { Name: 'Sand', Type: GrassType('LGT_AnimeDunes', [Variety(Dune, 16, 50)]), Layer: 'Sand' },
  { Name: 'Snow', Type: GrassType('LGT_AnimeSnow', [Variety(SnowTuft, 12, 40)]), Layer: 'Snow' },
];

// ---- landscape layers: Grass, Heath, Forest, Path, Sand, Snow, Rock (the Weights callback of World.ts follows this order)
export const LAYERS: FAnimeLayer[] = [
  { Name: 'Grass', Texture: 'Grass', Tint: new FLinearColor(0.9, 1.0, 0.74, 1), Size: 9 },
  { Name: 'Heath', Texture: 'Grass', Tint: new FLinearColor(0.98, 0.74, 0.92, 1), Size: 8 },
  { Name: 'Forest', Texture: 'Grass', Tint: new FLinearColor(1.0, 0.78, 0.5, 1), Size: 7 },
  { Name: 'Path', Texture: 'Path', Tint: new FLinearColor(1.08, 1.0, 0.92, 1), Size: 5 },
  { Name: 'Sand', Texture: 'Sand', Tint: new FLinearColor(1.1, 1.05, 0.95, 1), Size: 8 },
  { Name: 'Snow', Tint: Srgb(0.92, 0.95, 1), Size: 7 },
  { Name: 'Rock', Texture: 'Cliff', Tint: new FLinearColor(1.0, 1.0, 1.08, 1), Size: 13 },
];
export const LandscapeNear = AnimeLandscape(Kit, 'Landscape/M_Aldmere', Anime, LAYERS, Grass);
export const LandscapeFar = AnimeLandscape(
  Kit,
  'Landscape/M_Aldmere_Far',
  Anime,
  LAYERS,
  [],
  `float WHeath = 0.0; float WForest = 0.0; float WPath = 0.0; float WSand = 0.0;
float WRock = smoothstep(0.75, 0.6, N.z);
float WSnow = smoothstep(150.0, 210.0, WP.x * 0.01) * (1.0 - WRock);`,
);
