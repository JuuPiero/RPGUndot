/**
 * Materials and meshes of the anime-medieval set (kit/anime): a palette of cel-shaded material instances keyed by slot name,
 * and every model as a static mesh with an inverted-hull ink outline and simple box collision.
 */
import { FBoxCollisionElem, FLinearColor, FVector, type UMaterialInterface, type UStaticMesh } from '@undot/core';
import { FSampleKit, Srgb } from './kit/Kit';
import type { FAnimeSet } from './kit/AnimeMaterials';
import { outline } from './kit/anime/geo.mjs';
import * as B from './kit/anime/buildings.mjs';
import * as Pr from './kit/anime/props.mjs';
import { bannerCloth } from './kit/medieval/paint.mjs';
import type { Geo } from './kit/toon/glb.mjs';

type FValues = Parameters<FSampleKit['Instance']>[2];
export const Rgb = (R: number, G: number, B: number) => new FLinearColor(R, G, B, 1);
/** A box collision element (cm, mesh space: X = geometry x, Y = geometry z, Z = up). */
export const Box = (X: number, Y: number, Z: number, Cx = 0, Cy = 0, Cz = Z / 2) => Object.assign(new FBoxCollisionElem(), { Center: new FVector(Cx, Cy, Cz), X, Y, Z });

/** Slots that never get an ink outline (cards, glows, glass). */
const NO_INK = /^(cloth|banner|sailcloth|flame|glass|stained|beacon|lamp|witchglass|pool|rune|treasure)/;

export interface FAnimeProps {
  Mats: Record<string, UMaterialInterface>;
  Meshes: Record<string, UStaticMesh>;
  Model(Name: string, Parts: Record<string, Geo>, Collision?: FBoxCollisionElem[], Ink?: number): UStaticMesh;
}

export function MakeAnimeProps(Kit: FSampleKit, A: FAnimeSet): FAnimeProps {
  const Mi = (Name: string, Parent: UMaterialInterface, V: FValues) => Kit.Instance(`Materials/MI_${Name}`, Parent, V);
  const P = (Name: string, Color: FLinearColor, V: FValues = {}) => Mi(Name, A.Prop, { Color, ...V });
  // roofs: shingles / tiles in rows, saturated anime colours
  const Roof = (Name: string, Color: FLinearColor, Rows = 3.2) => P(Name, Color, { Rows, TileAspect: 0.6, Variation: 0.07, Grooves: 0.42, Joints: 0.5, Rim: 0.5 });
  const Stone = (Name: string, Color: FLinearColor) => P(Name, Color, { Rows: 2.4, TileAspect: 0.45, Variation: 0.1, Grooves: 0.3, Joints: 1, Gradient: 0.6 });
  const Wood = (Name: string, Color: FLinearColor) => P(Name, Color, { Rows: 4.5, TileAspect: 0.08, Variation: 0.06, Grooves: 0.22, Joints: 0.4 });
  const Glow = (Name: string, Color: FLinearColor, GlowColor: FLinearColor, G: number, DayGlow = 0.05, V: FValues = {}) => P(Name, Color, { GlowColor, Glow: G, DayGlow, SnowSettles: 0, Rim: 0.1, ...V });
  const Cloth = (Name: string, Color: FLinearColor, V: FValues = {}) => Mi(Name, A.Cloth, { Color, ...V });
  const Banner = (Name: string, Img: ReturnType<typeof bannerCloth>) => Mi(Name, A.Cloth, { Color: Rgb(1, 1, 1), UseTexture: 1, Cloth: Kit.Texture(`Textures/T_${Name}`, Img, { bClamp: true }), Ripple: 14 });
  const Mats: Record<string, UMaterialInterface> = {
    plaster: P('Plaster', Srgb(0.97, 0.93, 0.84), { Gradient: 0.5 }),
    plasterRed: P('PlasterRed', Srgb(0.86, 0.22, 0.2), { Gradient: 0.4 }),
    timber: Wood('Timber', Srgb(0.4, 0.24, 0.16)),
    stone: Stone('Stone', Srgb(0.72, 0.7, 0.74)),
    stoneLight: Stone('StoneLight', Srgb(0.88, 0.85, 0.8)),
    darkstone: Stone('DarkStone', Srgb(0.42, 0.42, 0.5)),
    dark: P('Dark', Srgb(0.12, 0.1, 0.12)),
    cobble: P('Cobble', Srgb(0.66, 0.6, 0.55), { Rows: 3, TileAspect: 1, Grooves: 0.4, Joints: 1, Variation: 0.12 }),
    roofRed: Roof('RoofRed', Srgb(0.88, 0.24, 0.2)),
    roofBlue: Roof('RoofBlue', Srgb(0.2, 0.42, 0.86)),
    roofTeal: Roof('RoofTeal', Srgb(0.12, 0.62, 0.62)),
    roofOrange: Roof('RoofOrange', Srgb(0.95, 0.5, 0.18)),
    roofSlate: Roof('RoofSlate', Srgb(0.32, 0.36, 0.52), 3.6),
    roofDark: Roof('RoofDark', Srgb(0.22, 0.2, 0.38), 3.6),
    roofPurple: Roof('RoofPurple', Srgb(0.48, 0.24, 0.62), 2.6),
    roofThatch: P('RoofThatch', Srgb(0.86, 0.7, 0.36), { Rows: 2.2, TileAspect: 0.15, Variation: 0.1, Grooves: 0.5, Joints: 0.1 }),
    glass: Glow('Glass', Srgb(0.16, 0.24, 0.36), Srgb(1, 0.72, 0.36), 4, 0.04, { Roughness: 0.1 }),
    stained: Glow('Stained', Srgb(0.4, 0.4, 0.5), Srgb(1, 0.85, 0.6), 2.4, 0.35, { Stained: 1 }),
    witchglass: Glow('WitchGlass', Srgb(0.3, 0.8, 0.4), Srgb(0.5, 1, 0.45), 4.5, 0.5),
    beacon: Glow('Beacon', Srgb(1, 0.95, 0.75), Srgb(1, 0.85, 0.5), 9, 0.25),
    lamp: Glow('Lamp', Srgb(1, 0.9, 0.6), Srgb(1, 0.72, 0.35), 7, 0.1),
    trim: P('Trim', Srgb(0.98, 0.95, 0.88)),
    trimWhite: P('TrimWhite', Srgb(0.98, 0.98, 0.96)),
    shutterBlue: Wood('ShutterBlue', Srgb(0.25, 0.52, 0.85)),
    shutterRed: Wood('ShutterRed', Srgb(0.82, 0.24, 0.22)),
    wood: Wood('Wood', Srgb(0.62, 0.42, 0.26)),
    woodDark: Wood('WoodDark', Srgb(0.36, 0.24, 0.18)),
    woodLight: Wood('WoodLight', Srgb(0.82, 0.64, 0.42)),
    woodRed: Wood('WoodRed', Srgb(0.74, 0.2, 0.18)),
    woodPurple: Wood('WoodPurple', Srgb(0.42, 0.22, 0.5)),
    logs: P('Logs', Srgb(0.58, 0.38, 0.24), { Rows: 1.2, TileAspect: 0.05, Grooves: 0.2 }),
    iron: P('Iron', Srgb(0.2, 0.2, 0.24), { Roughness: 0.4, SnowSettles: 0 }),
    gold: P('Gold', Srgb(1, 0.78, 0.25), { Roughness: 0.25, Rim: 1.2, SnowSettles: 0 }),
    treasure: Glow('Treasure', Srgb(1, 0.82, 0.3), Srgb(1, 0.8, 0.3), 1.5, 1),
    leaf: P('LeafBall', Srgb(0.3, 0.68, 0.28), { Rim: 0.7, SnowSettles: 0.5 }),
    flowerRed: P('FlowerRed', Srgb(0.95, 0.2, 0.28), { SnowSettles: 0 }),
    flowerPink: P('FlowerPink', Srgb(1, 0.55, 0.75), { SnowSettles: 0 }),
    flowerYellow: P('FlowerYellow', Srgb(1, 0.85, 0.25), { SnowSettles: 0 }),
    fruitRed: P('FruitRed', Srgb(0.9, 0.12, 0.15), { SnowSettles: 0 }),
    fruitOrange: P('FruitOrange', Srgb(1, 0.55, 0.1), { SnowSettles: 0 }),
    fruitGreen: P('FruitGreen', Srgb(0.55, 0.85, 0.2), { SnowSettles: 0 }),
    crystal: Mi('CrystalBlue', A.Crystal, { Color: Srgb(0.4, 0.8, 1) }),
    crystalPurple: Mi('CrystalPurple', A.Crystal, { Color: Srgb(0.75, 0.4, 1) }),
    crystalIce: Mi('CrystalIce', A.Crystal, { Color: Srgb(0.6, 0.92, 1), Glow: 1.4 }),
    rune: Glow('Rune', Srgb(0.4, 0.9, 1), Srgb(0.4, 0.9, 1), 3, 0.6),
    pool: P('Pool', Srgb(0.3, 0.7, 0.9), { Roughness: 0.05, Rim: 1, SnowSettles: 0 }),
    moss: P('Moss', Srgb(0.36, 0.62, 0.26)),
    rock: P('Rock', Srgb(0.6, 0.6, 0.66), { Gradient: 0.4, Rim: 0.5 }),
    hay: P('Hay', Srgb(0.95, 0.8, 0.38), { Rows: 3, TileAspect: 0.1, Grooves: 0.25 }),
    snow: P('Snow', Srgb(0.93, 0.96, 1), { Rim: 0.6 }),
    clay: P('Clay', Srgb(0.8, 0.42, 0.26)),
    sailcloth: Cloth('SailCloth', Srgb(0.96, 0.92, 0.82), { Ripple: 3 }),
    clothRed: Cloth('ClothRed', Srgb(0.88, 0.18, 0.2), { Ripple: 4 }),
    clothCream: Cloth('ClothCream', Srgb(0.98, 0.94, 0.84), { Ripple: 4 }),
    clothBlue: Cloth('ClothBlue', Srgb(0.2, 0.42, 0.9), { Ripple: 4 }),
    clothGold: Cloth('ClothGold', Srgb(1, 0.78, 0.22), { Ripple: 4 }),
    clothGreen: Cloth('ClothGreen', Srgb(0.25, 0.68, 0.35), { Ripple: 4 }),
    flame: Mi('Flame', A.Flame, {}),
    flameBlue: Mi('FlameBlue', A.Flame, { HotColor: Srgb(0.85, 0.95, 1), CoolColor: Srgb(0.25, 0.55, 1) }),
    bannerRed: Banner('BannerRed', bannerCloth({ field: [0.72, 0.1, 0.12], border: [0.95, 0.75, 0.2], charge: [1, 0.85, 0.3], device: 'crown' })),
    bannerBlue: Banner('BannerBlue', bannerCloth({ field: [0.12, 0.28, 0.72], border: [0.95, 0.92, 0.85], charge: [0.98, 0.96, 0.9], device: 'tower' })),
    bannerBlack: Banner('BannerBlack', bannerCloth({ field: [0.1, 0.08, 0.16], border: [0.5, 0.75, 0.95], charge: [0.7, 0.9, 1], device: 'flake' })),
    bannerGreen: Banner('BannerGreen', bannerCloth({ field: [0.16, 0.5, 0.26], border: [0.95, 0.8, 0.3], charge: [1, 0.85, 0.3], device: 'sun' })),
  };
  const Ink = Mi('Ink', A.Outline, {});

  const Model = (Name: string, Parts: Record<string, Geo>, Collision: FBoxCollisionElem[] = [], InkW = 0.035): UStaticMesh => {
    const Entries = Object.entries(Parts);
    for (const [k] of Entries) if (!Mats[k]) throw new Error(`${Name}: no material for slot '${k}'`);
    const List = Entries.map(([k, Geo]) => ({ Geo, Material: Mats[k], Slot: k }));
    if (InkW > 0) {
      const Solid = Entries.filter(([k]) => !NO_INK.test(k)).map(([, g]) => g);
      if (Solid.length) List.push({ Geo: outline(Solid, InkW) as unknown as Geo, Material: Ink, Slot: 'ink' });
    }
    return Kit.Mesh(`Meshes/SM_${Name}`, List, (G) => G.BoxElems.push(...Collision));
  };

  const T = (o: Parameters<typeof B.townhouse>[0]) => B.townhouse(o) as Record<string, Geo>;
  const Meshes: Record<string, UStaticMesh> = {
    // town
    HouseRed: Model('HouseRed', T({ W: 6, D: 5, roof: 'roofRed', shutter: 'shutterBlue', seed: 1 }), [Box(660, 560, 700)]),
    HouseBlue: Model('HouseBlue', T({ W: 6.6, D: 5.2, roof: 'roofBlue', shutter: 'shutterRed', seed: 2, turretAt: -1 }), [Box(720, 580, 700)]),
    HouseTeal: Model('HouseTeal', T({ W: 5.6, D: 5, roof: 'roofTeal', shutter: 'shutterRed', seed: 3, floors: 3, pitch: 58 }), [Box(620, 560, 900)]),
    HouseOrange: Model('HouseOrange', T({ W: 7, D: 5.4, roof: 'roofOrange', shutter: 'shutterBlue', seed: 4, doorX: -1.6 }), [Box(760, 600, 700)]),
    HouseSlate: Model('HouseSlate', T({ W: 6.2, D: 5.6, roof: 'roofSlate', shutter: 'shutterRed', seed: 6, turretAt: 1, floors: 3 }), [Box(680, 620, 900)]),
    Cottage: Model('Cottage', T({ W: 6, D: 4.8, floors: 1, roof: 'roofThatch', shutter: 'shutterBlue', seed: 7, dormer: false }), [Box(640, 520, 420)]),
    Inn: Model('Inn', B.inn() as Record<string, Geo>, [Box(980, 720, 1100)]),
    Chapel: Model('Chapel', B.chapel() as Record<string, Geo>, [Box(700, 1150, 900), Box(340, 340, 1300, 0, -670)]),
    Lighthouse: Model('Lighthouse', B.lighthouse() as Record<string, Geo>, [Box(480, 480, 1800)]),
    Fountain: Model('Fountain', B.fountain() as Record<string, Geo>, [Box(760, 760, 150)]),
    FountainCrystal: Model('FountainCrystal', B.floatingCrystal(1.1) as Record<string, Geo>, [], 0.02),
    SaveCrystal: Model('SaveCrystal', B.floatingCrystal(0.8) as Record<string, Geo>, [], 0.015),
    Shrine: Model('Shrine', B.shrine() as Record<string, Geo>, [Box(140, 140, 300, 135, 0), Box(140, 140, 300, -135, 0), Box(140, 140, 300, 0, 135), Box(140, 140, 300, 0, -135)]),
    // the deck as a row of boxes following the hump (walkable), parapets as walls
    Bridge: Model('Bridge', B.bridge() as Record<string, Geo>, [
      ...[-8, -4.8, -1.6, 1.6, 4.8, 8].map((x) => Box(340, 290, 30, x * 100, 0, (2.6 + Math.cos((x / 9) * Math.PI * 0.5)) * 100 - 15)),
      Box(2000, 30, 300, 0, 165, 300),
      Box(2000, 30, 300, 0, -165, 300),
    ]),
    Quay: Model('Quay', Pr.quay() as Record<string, Geo>, [Box(400, 4000, 300, 0, 0, -50)]),
    Market: Model('Market', Pr.marketStall('clothRed', 'clothCream', 1) as Record<string, Geo>, [Box(340, 200, 100, 0, 75)]),
    MarketBlue: Model('MarketBlue', Pr.marketStall('clothBlue', 'clothCream', 2) as Record<string, Geo>, [Box(340, 200, 100, 0, 75)]),
    MarketGreen: Model('MarketGreen', Pr.marketStall('clothGreen', 'clothGold', 3) as Record<string, Geo>, [Box(340, 200, 100, 0, 75)]),
    Well: Model('Well', Pr.well() as Record<string, Geo>, [Box(220, 220, 150)]),
    LampPost: Model('LampPost', Pr.lampPost() as Record<string, Geo>, [Box(40, 40, 300)], 0.02),
    Barrel: Model('Barrel', Pr.barrel(1) as Record<string, Geo>, [Box(80, 80, 95)], 0.02),
    BarrelDark: Model('BarrelDark', Pr.barrel(2) as Record<string, Geo>, [Box(80, 80, 95)], 0.02),
    Crate: Model('Crate', Pr.crate() as Record<string, Geo>, [Box(80, 80, 80)], 0.02),
    Cart: Model('Cart', Pr.cart() as Record<string, Geo>, [Box(200, 160, 120)], 0.025),
    Signpost: Model('Signpost', Pr.signpost() as Record<string, Geo>, [Box(30, 30, 280)], 0.02),
    Fence: Model('Fence', Pr.fence() as Record<string, Geo>, [Box(400, 20, 140)], 0.02),
    BannerRed: Model('BannerRed', Pr.bannerPole('bannerRed') as Record<string, Geo>, [Box(30, 30, 500)], 0.02),
    BannerBlue: Model('BannerBlue', Pr.bannerPole('bannerBlue') as Record<string, Geo>, [Box(30, 30, 500)], 0.02),
    BannerBlack: Model('BannerBlack', Pr.bannerPole('bannerBlack', 6) as Record<string, Geo>, [Box(30, 30, 600)], 0.02),
    BannerGreen: Model('BannerGreen', Pr.bannerPole('bannerGreen') as Record<string, Geo>, [Box(30, 30, 500)], 0.02),
    Torch: Model('Torch', Pr.torch() as Record<string, Geo>, [Box(20, 20, 200)], 0.015),
    Brazier: Model('Brazier', Pr.brazier() as Record<string, Geo>, [Box(130, 130, 110)], 0.02),
    Chest: Model('Chest', Pr.chest(false) as Record<string, Geo>, [Box(90, 60, 75)], 0.015),
    ChestOpen: Model('ChestOpen', Pr.chest(true) as Record<string, Geo>, [Box(90, 60, 50)], 0.015),
    Rowboat: Model('Rowboat', Pr.rowboat() as Record<string, Geo>, [], 0.025),
    Pier: Model('Pier', Pr.pier() as Record<string, Geo>, [Box(280, 1600, 20, 0, 800, 120)], 0.025),
    Haystack: Model('Haystack', Pr.haystack() as Record<string, Geo>, [Box(250, 250, 220)], 0.03),
    Bench: Model('Bench', Pr.bench() as Record<string, Geo>, [Box(200, 50, 50)], 0.015),
    Bunting: Model('Bunting', Pr.bunting(16, 1) as Record<string, Geo>, [], 0),
    FlowerPot: Model('FlowerPot', Pr.flowerPot(1, 'flowerPink') as Record<string, Geo>, [], 0.015),
    FlowerPotRed: Model('FlowerPotRed', Pr.flowerPot(2, 'flowerRed') as Record<string, Geo>, [], 0.015),
    Tent: Model('Tent', Pr.tent('clothRed') as Record<string, Geo>, [Box(320, 260, 180)], 0),
    // countryside
    Windmill: Model('Windmill', B.windmill() as Record<string, Geo>, [Box(620, 620, 1100)]),
    WindmillSails: Model('WindmillSails', B.windmillSails() as Record<string, Geo>, [], 0.03),
    Barn: Model('Barn', B.barn() as Record<string, Geo>, [Box(920, 670, 700)]),
    WitchHut: Model('WitchHut', B.witchHut() as Record<string, Geo>, [Box(560, 560, 600)]),
    Lodge: Model('Lodge', B.lodge() as Record<string, Geo>, [Box(940, 740, 650)]),
    RuinArch0: Model('RuinArch0', B.ruinArch(1) as Record<string, Geo>, [Box(160, 120, 550, -240, 0), Box(160, 120, 450, 240, 0)]),
    RuinArch1: Model('RuinArch1', B.ruinArch(2) as Record<string, Geo>, [Box(160, 120, 550, -240, 0), Box(160, 120, 450, 240, 0)]),
    Monolith0: Model('Monolith0', B.monolith(1, 4.2) as Record<string, Geo>, [Box(160, 100, 460)]),
    Monolith1: Model('Monolith1', B.monolith(2, 3.4) as Record<string, Geo>, [Box(160, 100, 380)]),
    Monolith2: Model('Monolith2', B.monolith(3, 5) as Record<string, Geo>, [Box(160, 100, 540)]),
    CrystalBlue: Model('CrystalBlue', B.crystals(3, 5, 1) as Record<string, Geo>, [Box(120, 120, 160)], 0.025),
    CrystalBig: Model('CrystalBig', B.crystals(7, 7, 2.2) as Record<string, Geo>, [Box(260, 260, 340)], 0.04),
    // castle
    CastleWall: Model('CastleWall', B.curtainWall() as Record<string, Geo>, [Box(1200, 260, 850)], 0.05),
    CastleTower: Model('CastleTower', B.castleTower() as Record<string, Geo>, [Box(640, 640, 1300)], 0.05),
    Gatehouse: Model('Gatehouse', B.gatehouse() as Record<string, Geo>, [Box(420, 600, 1300, -390, 0), Box(420, 600, 1300, 390, 0), Box(360, 600, 500, 0, 0, 900)], 0.05),
    Donjon: Model('Donjon', B.donjon() as Record<string, Geo>, [Box(1500, 1500, 2000), Box(600, 600, 3200, 300, -850)], 0.06),
  };
  // the crystal material per model (the cluster meshes use the blue one; the hollow's are purple)
  Meshes.CrystalPurple = Kit.Mesh('Meshes/SM_CrystalPurple', [{ Geo: (B.crystals(11, 6, 1.4) as Record<string, Geo>).crystal, Material: Mats.crystalPurple, Slot: 'crystal' }]);
  Meshes.CrystalIce = Kit.Mesh('Meshes/SM_CrystalIce', [{ Geo: (B.crystals(13, 6, 1.6) as Record<string, Geo>).crystal, Material: Mats.crystalIce, Slot: 'crystal' }]);
  return { Mats, Meshes, Model };
}
