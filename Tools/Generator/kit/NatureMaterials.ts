/**
 * Realistic (Default Lit) master materials of the nature samples: surfaces with normal maps, rock projected along the world
 * axes (strata by height), foliage with sunlight shining through, grass, a sky dome with drifting clouds, reflecting water and
 * the landscape material with its twin for the far terrain. The shader code lives in Custom nodes.
 */
import { EBlendMode, EMaterialShadingModel, FGrassInput, FLinearColor, UMaterialExpressionLandscapeGrassOutput, UMaterialExpressionPixelDepth, type ULandscapeGrassType, type UMaterial, type UMaterialExpression, type UTexture2D } from '@undot/core';
import { FGraph, FSampleKit, Srgb } from './Kit';
import { Img } from './toon/image.mjs';
import * as Tex from './nature/textures.mjs';

const LIT = { ShadingModel: EMaterialShadingModel.MSM_DefaultLit };
const WIND = `
float t = Time * Speed + WP.x * 0.0011 + WP.y * 0.0008;
float gust = sin(t) * 0.6 + sin(t * 2.31 + 1.7) * 0.3 + 0.25;`;

/** Albedo + normal map of one surface. */
export interface FSurface {
  Color: UTexture2D;
  Normal: UTexture2D;
  Name: string;
  NormalImage: Img;
}
export function MakeSurface(K: FSampleKit, Name: string, T: { albedo: Img; normal: Img }): FSurface {
  return { Color: K.Texture(`Textures/T_${Name}`, T.albedo), Normal: K.Texture(`Textures/T_${Name}_N`, T.normal, { bLinear: true }), Name, NormalImage: T.normal };
}
/** Two normal maps in one texture (xy of the first in RG, of the second in BA): WebGL gives a material 16 textures. */
function PackNormals(K: FSampleKit, A: FSurface, B: FSurface): UTexture2D {
  const O = new Img(A.NormalImage.w, A.NormalImage.h);
  const a = A.NormalImage.d;
  const b = B.NormalImage;
  for (let y = 0, i = 0; y < O.h; y++)
    for (let x = 0; x < O.w; x++, i += 4) {
      const j = (Math.floor((y * b.h) / O.h) * b.w + Math.floor((x * b.w) / O.w)) * 4;
      O.set(x, y, a[i], a[i + 1], b.d[j], b.d[j + 1]);
    }
  return K.Texture(`Textures/T_${A.Name}_${B.Name}_NN`, O, { bLinear: true });
}

export interface FNatureSet {
  Noise: UTexture2D;
  /** Texture + normal map by UV0. */
  Surface: UMaterial;
  /** Texture + normal map projected along the world axes, tinted by strata. */
  Rock: UMaterial;
  Foliage: UMaterial;
  Grass: UMaterial;
  Sky: UMaterial;
  Water: UMaterial;
  FallingLeaves: UMaterial;
}

/** Rock projected from the sides and the top; `n` = world normal, outputs `rock` (rgb) / `rn` (normal offset). */
const ROCK_WEIGHTS = `
float3 rw = pow(abs(N), float3(4.0, 4.0, 4.0)); rw /= (rw.x + rw.y + rw.z);
float3 rp = WP * 0.01 / RockSize;`;
const ROCK_COLOR = `${ROCK_WEIGHTS}
float3 rock = Texture2DSample(TRock, TRockSampler, float2(rp.y, -rp.z)).rgb * rw.x + Texture2DSample(TRock, TRockSampler, float2(rp.x, -rp.z)).rgb * rw.y + Texture2DSample(TRock, TRockSampler, rp.xy).rgb * rw.z;
float3 rock2 = Texture2DSample(TRock, TRockSampler, float2(rp.y, -rp.z) * 0.23 + 0.37).rgb * rw.x + Texture2DSample(TRock, TRockSampler, float2(rp.x, -rp.z) * 0.23 + 0.37).rgb * rw.y + Texture2DSample(TRock, TRockSampler, rp.yx * 0.23).rgb * rw.z;
rock *= 0.45 + 0.75 * rock2;`;
const ROCK_NORMAL = `${ROCK_WEIGHTS}
float3 nx = Texture2DSample(NRock, NRockSampler, float2(rp.y, -rp.z)).rgb * 2.0 - 1.0;
float3 ny = Texture2DSample(NRock, NRockSampler, float2(rp.x, -rp.z)).rgb * 2.0 - 1.0;
float3 nz = Texture2DSample(NRock, NRockSampler, rp.xy).rgb * 2.0 - 1.0;
float3 rn = float3(0.0, nx.x, nx.y) * rw.x + float3(ny.x, 0.0, ny.y) * rw.y + float3(nz.x, -nz.y, 0.0) * rw.z;`;
const STRATA = `
float warp = Texture2DSample(Noise, NoiseSampler, WP.xy * 0.00004).r * 5.0;
rock *= lerp(RockTint.rgb, Texture2DSample(Strata, StrataSampler, float2((WP.x + WP.y) * 0.0002, (WP.z * 0.01 + warp) / 42.0)).rgb * 1.25, StrataAmount);`;

export interface FNatureLook {
  Sun: FLinearColor;
  SunColor: FLinearColor;
  Strata: UTexture2D;
  Rock: FSurface;
}

export function MakeNatureMaterials(K: FSampleKit, L: FNatureLook): FNatureSet {
  const Noise = K.Texture('Textures/T_CloudNoise', Tex.cloudNoise(), { bLinear: true });
  const WaterN = K.Texture('Textures/T_Water_N', Tex.waterNormal(), { bLinear: true });

  const Surface = K.Material('Materials/M_Surface', LIT, (G) => {
    const C = G.Custom('Texture x colour, uneven', 3, 'float n = Texture2DSample(Noise, NoiseSampler, (WP.xy + WP.zx) * 0.0011).r;\nfloat3 c = Texture2DSample(Tex, TexSampler, UV * Tiling).rgb * Color.rgb * (0.82 + 0.36 * n);\nfloat s = smoothstep(0.62, 0.86, N.z + (n - 0.5) * 0.3) * SnowCover * Outdoor;\nc *= lerp(1.0, 0.62, Wet * Outdoor);\nreturn lerp(c, float3(0.86, 0.89, 0.95), s);', {
      N: G.Normal(),
      SnowCover: G.World('SnowCover', 0),
      Wet: G.World('Wet', 0),
      Outdoor: G.Scalar('Outdoor', 1, 'Surface'),
      Tex: G.Texture('Color Map', L.Rock.Color),
      Noise: G.Texture('Noise', Noise),
      UV: G.Uv(),
      WP: G.WorldPosition(),
      Tiling: G.Scalar('Tiling', 1, 'Surface'),
      Color: G.Vector('Color', new FLinearColor(1, 1, 1, 1), 'Surface'),
    });
    G.Out(C, 'BaseColor');
    // the maps are OpenGL style: green points up in the image, the V axis points down
    G.Out(G.Custom('Normal', 3, 'float3 n = Texture2DSample(Tex, TexSampler, UV * Tiling).rgb * 2.0 - 1.0;\nreturn normalize(float3(n.xy * Strength, n.z));', { Tex: G.Texture('Normal Map', L.Rock.Normal), UV: G.Uv(), Tiling: G.Scalar('Tiling', 1, 'Surface'), Strength: G.Scalar('NormalStrength', 1, 'Surface') }), 'Normal');
    G.Out(G.Scalar('Roughness', 0.9, 'Surface'), 'Roughness');
    G.Out(G.Custom('Glow', 3, 'return Color.rgb * Glow;', { Color: G.Vector('GlowColor', Srgb(1, 0.6, 0.25), 'Glow'), Glow: G.Scalar('Glow', 0, 'Glow') }), 'EmissiveColor');
  });

  const Rock = K.Material('Materials/M_Rock', { ...LIT, bTangentSpaceNormal: false }, (G) => {
    const In = { WP: G.WorldPosition(), N: G.Normal(), RockSize: G.Scalar('RockSize', 5, 'Rock') };
    G.Out(
      G.Custom('Rock, strata, dust on top', 3, `${ROCK_COLOR}\n${STRATA}\nfloat dust = smoothstep(0.55, 0.95, N.z + (rock2.r - 0.6) * 0.6) * TopAmount;\nrock = lerp(rock, TopColor.rgb * (0.7 + 0.5 * rock2.r), dust) * lerp(1.0, 0.6, Wet);\nfloat sn = smoothstep(0.5, 0.85, N.z + (rock2.r - 0.6) * 0.5) * SnowCover;\nreturn lerp(rock, float3(0.86, 0.89, 0.95), sn);`, {
        SnowCover: G.World('SnowCover', 0),
        Wet: G.World('Wet', 0),
        ...In,
        TRock: G.Texture('Rock', L.Rock.Color),
        Noise: G.Texture('Noise', Noise),
        Strata: G.Texture('Strata', L.Strata),
        StrataAmount: G.Scalar('StrataAmount', 1, 'Rock'),
        RockTint: G.Vector('RockTint', Srgb(0.62, 0.6, 0.57), 'Rock'),
        TopColor: G.Vector('TopColor', Srgb(0.8, 0.56, 0.4), 'Rock'),
        TopAmount: G.Scalar('TopAmount', 0.6, 'Rock'),
      }),
      'BaseColor',
    );
    G.Out(G.Custom('World normal', 3, `${ROCK_NORMAL}\nreturn normalize(N + rn * 0.9);`, { ...In, NRock: G.Texture('Rock Normal', L.Rock.Normal) }), 'Normal');
    G.Out(G.Scalar('Roughness', 0.92, 'Rock'), 'Roughness');
  });

  const Masked = { ...LIT, BlendMode: EBlendMode.BLEND_Masked, OpacityMaskClipValue: 0.4 };
  const Leaf = K.Texture('Textures/T_LeafCluster', Tex.leafCluster(7), { bClamp: true });
  /** Sunlight through a leaf: seen when looking towards the sun. */
  const Through = (G: FGraph, Base: UMaterialExpression, Amount: number) =>
    G.Custom('Light through the leaves', 3, 'float s = saturate(dot(-Cam, Sun.xyz));\nreturn Base * SunColor.rgb * (pow(s, 4.0) * 0.8 + 0.2 * s) * Amount;', { Base, Cam: G.Camera(), Sun: G.Sun(L.Sun), SunColor: G.SunColor(L.SunColor), Amount: G.Scalar('Translucency', Amount, 'Sun') });

  const Foliage = K.Material('Materials/M_Foliage', Masked, (G) => {
    const T = G.Texture('Leaves', Leaf);
    const Base = G.Custom(
      'Leaves tinted tree by tree',
      3,
      `float4 c = Texture2DSample(Tex, TexSampler, UV);
// (the noise is wider than a crown: neighbouring trees differ, a crown varies a little)
float a = Texture2DSample(Noise, NoiseSampler, WP.xy * 0.00031).r, b = Texture2DSample(Noise, NoiseSampler, WP.yx * 0.00107 + 0.3).g;
float k = saturate((a - 0.5) * 2.2 + 0.5 + (b - 0.5) * 0.7);
float3 tint = lerp(lerp(TintA.rgb, TintB.rgb, smoothstep(0.0, 0.5, k)), TintC.rgb, smoothstep(0.5, 1.0, k));
return c.rgb * tint;`,
      {
        Tex: T,
        Noise: G.Texture('Noise', Noise),
        UV: G.Uv(),
        WP: G.WorldPosition(),
        TintA: G.Vector('TintA', new FLinearColor(1, 1, 1, 1), 'Leaves'),
        TintB: G.Vector('TintB', new FLinearColor(1, 1, 1, 1), 'Leaves'),
        TintC: G.Vector('TintC', new FLinearColor(1, 1, 1, 1), 'Leaves'),
      },
    );
    G.Out(Base, 'BaseColor');
    G.Out(G.Custom('Mask', 1, 'return Texture2DSample(Tex, TexSampler, UV).a;', { Tex: T, UV: G.Uv() }), 'OpacityMask');
    G.Out(G.Scalar('Roughness', 0.75, 'Leaves'), 'Roughness');
    G.Out(G.Scalar('Specular', 0.25, 'Leaves'), 'Specular');
    G.Out(Through(G, Base, 0.9), 'EmissiveColor');
    G.Out(
      G.Custom('Wind', 3, `${WIND}\nfloat f = sin(Time * 6.1 + dot(WP, float3(0.031, 0.027, 0.019)));\nreturn float3(gust * Sway + f * Flutter, gust * Sway * 0.5 - f * Flutter, f * Flutter * 0.7);`, {
        Time: G.Time(),
        WP: G.WorldPosition(),
        Speed: G.Scalar('WindSpeed', 1.1, 'Wind'),
        Sway: G.Scalar('WindSway', 3.5, 'Wind'),
        Flutter: G.Scalar('WindFlutter', 1.6, 'Wind'),
      }),
      'WorldPositionOffset',
    );
  });

  const Grass = K.Material('Materials/M_Grass', { ...Masked, OpacityMaskClipValue: 0.35 }, (G) => {
    const T = G.Texture('Blades', Leaf);
    const Base = G.Custom('Blades', 3, `float3 c = Texture2DSample(Tex, TexSampler, UV).rgb * Color.rgb;\nfloat n = Texture2DSample(Noise, NoiseSampler, WP.xy * 0.0004).r;\nc *= lerp(float3(0.8, 0.95, 0.75), float3(1.2, 1.05, 0.95), smoothstep(0.3, 0.7, n));\nreturn c * 1.3 * lerp(1.0, 0.45, UV.y * UV.y * RootShade);`, {
      Tex: T,
      Noise: G.Texture('Noise', Noise),
      UV: G.Uv(),
      WP: G.WorldPosition(),
      Color: G.Vector('Color', new FLinearColor(1, 1, 1, 1), 'Blades'),
      RootShade: G.Scalar('RootShade', 0.75, 'Blades'),
    });
    G.Out(Base, 'BaseColor');
    G.Out(G.Custom('Mask', 1, 'return Texture2DSample(Tex, TexSampler, UV).a;', { Tex: T, UV: G.Uv() }), 'OpacityMask');
    G.Out(G.Scalar('Roughness', 0.85, 'Blades'), 'Roughness');
    G.Out(G.Scalar('Specular', 0.2, 'Blades'), 'Specular');
    G.Out(Through(G, Base, 0.6), 'EmissiveColor');
    G.Out(
      G.Custom('Wind waves', 3, `${WIND}\nfloat h = (1.0 - UV.y) * (1.0 - UV.y) * Sway;\nfloat w = Texture2DSampleLevel(Noise, NoiseSampler, WP.xy * 0.0003 - float2(Time * 0.04, Time * 0.018), 0.0).r - 0.45;\nreturn float3((gust * 0.4 + w * 3.0) * h, (gust * 0.2 + w * 1.5) * h, -abs(w) * h);`, {
        Time: G.Time(),
        WP: G.WorldPosition(),
        UV: G.Uv(),
        Noise: G.Texture('Noise', Noise),
        Speed: G.Scalar('WindSpeed', 1.8, 'Wind'),
        Sway: G.Scalar('WindSway', 12, 'Wind'),
      }),
      'WorldPositionOffset',
    );
  });

  const Sky = K.Material('Materials/M_Sky', { ShadingModel: EMaterialShadingModel.MSM_Unlit, TwoSided: true }, (G) => {
    G.Out(
      G.Custom(
        'Sky, sun, two cloud layers',
        3,
        `float3 d = -Cam;
float h = max(d.z, 0.0), s = saturate(dot(d, Sun.xyz));
float3 c = lerp(Horizon.rgb, Middle.rgb, smoothstep(0.0, 0.28, h));
c = lerp(c, Zenith.rgb, smoothstep(0.15, 0.85, h));
// haze lit by the sun, stronger near the horizon
float3 glow = SunColor.rgb * (pow(s, 5.0) * 0.22 + pow(s, 40.0) * 0.35) * lerp(1.3, 0.6, saturate(h * 2.5));
c += glow + SunColor.rgb * smoothstep(0.99965, 0.99985, s) * 14.0;
// high streaks, then billowy clouds lit from the sun's side
float2 p = d.xy / (h + 0.11);
float2 w = float2(Time * 0.0011, Time * 0.0004);
float high = Texture2DSampleLevel(Noise, NoiseSampler, p * 0.045 + w, 0.0).g;
high = smoothstep(1.0 - HighClouds * 0.75, 1.15, high + 0.25 * Texture2DSampleLevel(Noise, NoiseSampler, p * 0.21 + w, 0.0).b);
float2 q = p * 0.085 + w * 1.7;
float n = Texture2DSampleLevel(Noise, NoiseSampler, q, 0.0).r + (Texture2DSampleLevel(Noise, NoiseSampler, q * 3.7, 0.0).b - 0.5) * 0.3;
float toSun = Texture2DSampleLevel(Noise, NoiseSampler, q + normalize(Sun.xy) * 0.022, 0.0).r + (Texture2DSampleLevel(Noise, NoiseSampler, q * 3.7 + normalize(Sun.xy) * 0.05, 0.0).b - 0.5) * 0.3;
float cover = 1.0 - Clouds;
float a = smoothstep(cover, cover + 0.22, n);
float lit = saturate(0.55 + (n - toSun) * 4.5 - smoothstep(cover + 0.1, cover + 0.6, n) * 0.35);
float3 cc = lerp(CloudShade.rgb, CloudLight.rgb, lit) + SunColor.rgb * pow(s, 8.0) * (1.0 - a) * 0.8;
float edge = smoothstep(0.02, 0.2, h);
c = lerp(c, lerp(c, CloudLight.rgb, 0.75), high * edge * 0.7);
c = lerp(c, cc, a * edge * 0.94);
return c * Brightness;`,
        {
          Cam: G.Camera(),
          Time: G.Time(),
          Noise: G.Texture('Noise', Noise),
          Sun: G.Sun(L.Sun),
          SunColor: G.SunColor(L.SunColor),
          Horizon: G.Vector('HorizonColor', Srgb(0.8, 0.86, 0.9), 'Sky'),
          Middle: G.Vector('MiddleColor', Srgb(0.45, 0.64, 0.84), 'Sky'),
          Zenith: G.Vector('ZenithColor', Srgb(0.16, 0.34, 0.62), 'Sky'),
          CloudLight: G.Vector('CloudLight', Srgb(1, 0.97, 0.92), 'Clouds'),
          CloudShade: G.Vector('CloudShade', Srgb(0.6, 0.64, 0.72), 'Clouds'),
          Clouds: G.Scalar('CloudCover', 0.5, 'Clouds'),
          HighClouds: G.Scalar('HighClouds', 0.5, 'Clouds'),
          Brightness: G.Scalar('Brightness', 1.2, 'Sky'),
        },
      ),
      'EmissiveColor',
    );
  });

  // opaque on purpose: screen space reflections need it. uv1.x = water depth / 10 m (baked by the generator). The more the view
  // grazes the water the more it mirrors: metallic with a bright base colour (stronger than plain Fresnel, like a still lake)
  const MIRROR = 'float m = Mirror * pow(1.0 - saturate(Cam.z), 2.5);';
  const Water = K.Material('Materials/M_Water', { ...LIT, bTangentSpaceNormal: false }, (G) => {
    G.Out(
      G.Custom('Colour by depth', 3, `float d = Depth.x * 10.0 + (Texture2DSample(Noise, NoiseSampler, WP.xy * 0.0021).b - 0.5) * 0.35;\nfloat3 c = lerp(Bed.rgb, Shallow.rgb, smoothstep(0.02, 0.55, d));\n${MIRROR}\nreturn lerp(lerp(c, Deep.rgb, smoothstep(0.4, 3.2, d)), float3(0.62, 0.75, 0.88), m);`, {
        Cam: G.Camera(),
        Mirror: G.Scalar('Mirror', 0.75, 'Water'),
        Depth: G.Uv(1),
        WP: G.WorldPosition(),
        Noise: G.Texture('Noise', Noise),
        Bed: G.Vector('BedColor', Srgb(0.4, 0.33, 0.24), 'Water'),
        Shallow: G.Vector('ShallowColor', Srgb(0.24, 0.27, 0.2), 'Water'),
        Deep: G.Vector('DeepColor', Srgb(0.05, 0.1, 0.1), 'Water'),
      }),
      'BaseColor',
    );
    G.Out(
      G.Custom('Ripples, calmer far away', 3, 'float2 p = WP.xy * 0.01;\nfloat2 a = Texture2DSample(Tex, TexSampler, p / 5.3 + Flow.xy * Time).xy + Texture2DSample(Tex, TexSampler, p.yx / 13.7 - Flow.yx * Time * 0.6).xy - 1.0;\nfloat k = Strength * (0.25 + 0.75 * exp(-Dist * 0.00012));\nreturn normalize(float3(a * k, 1.0));', {
        WP: G.WorldPosition(),
        Time: G.Time(),
        Dist: G.Add(UMaterialExpressionPixelDepth),
        Tex: G.Texture('Water Normal', WaterN),
        Flow: G.Vector('Flow', new FLinearColor(0.012, 0.006, 0, 0), 'Water'),
        Strength: G.Scalar('WaveStrength', 0.16, 'Water'),
      }),
      'Normal',
    );
    G.Out(G.Custom('Mirror', 1, `${MIRROR}\nreturn m;`, { Cam: G.Camera(), Mirror: G.Scalar('Mirror', 0.75, 'Water') }), 'Metallic');
    G.Out(G.Scalar('Roughness', 0.06, 'Water'), 'Roughness');
  });

  const FallingLeaves = K.Material('Materials/M_FallingLeaves', { ...Masked, TwoSided: true }, (G) => {
    const T = G.Texture('Leaf', K.Texture('Textures/T_Leaf', Tex.singleLeaf(), { bClamp: true }));
    const Base = G.Custom('Colour per leaf', 3, 'return Texture2DSample(Tex, TexSampler, UV).rgb * lerp(TintA.rgb, TintB.rgb, frac(Leaf.x * 7.3));', { Tex: T, UV: G.Uv(), Leaf: G.Uv(1), TintA: G.Vector('TintA', Srgb(0.95, 0.72, 0.2), 'Leaves'), TintB: G.Vector('TintB', Srgb(0.8, 0.3, 0.1), 'Leaves') });
    G.Out(Base, 'BaseColor');
    G.Out(Through(G, Base, 1.2), 'EmissiveColor');
    G.Out(G.Custom('Mask', 1, 'return Texture2DSample(Tex, TexSampler, UV).a;', { Tex: T, UV: G.Uv() }), 'OpacityMask');
    // uv1 = (its height in the box 0..1, a random value): the leaf falls, swinging, and starts again at the top
    G.Out(
      G.Custom('Fall', 3, 'float z = frac(Leaf.x - Time * (55.0 + 70.0 * Leaf.y) / Height);\nfloat a = Time * (1.1 + Leaf.y) + Leaf.x * 40.0;\nreturn float3(sin(a) * 60.0 - z * 250.0, cos(a * 0.7) * 50.0, (z - Leaf.x) * Height);', { Time: G.Time(), Leaf: G.Uv(1), Height: G.Scalar('Height', 1400, 'Leaves') }),
      'WorldPositionOffset',
    );
  });
  return { Noise, Surface, Rock, Foliage, Grass, Sky, Water, FallingLeaves };
}

/** Snow lying on whatever faces up when it snows (SnowCover 0..1 of the world collection); expects N, p, Noise and snow. */
const WEATHER = `snow = max(snow, smoothstep(0.55, 0.9, N.z + (Texture2DSample(Noise, NoiseSampler, p / 7.0).g - 0.5) * 0.5 + SnowCover * 0.45 - 0.45) * SnowCover);`;
const Weather = (G: FGraph) => ({ SnowCover: G.World('SnowCover', 0), Wet: G.World('Wet', 0) });

// ---- landscape ------------------------------------------------------------------------------------------------------------------

export interface FGroundLayer {
  Name: string;
  /** Texture + normal map; none = a flat colour (Tint) broken up by noise (saves texture units: WebGL gives a material 16). */
  Surface?: FSurface;
  /** Metres per tile. */
  Size: number;
  Tint?: FLinearColor;
}
export interface FLandscapeLook {
  /** First layer = the base, then painted over it in order; the Rock layer is triplanar and always last. */
  Layers: FGroundLayer[];
  StrataAmount: number;
  RockTint: FLinearColor;
  RockSize: number;
  /** Snow above this height (m), 0 = none. */
  SnowLine?: number;
  Grass: { Name: string; Type: ULandscapeGrassType; Layer: string }[];
}

/**
 * The landscape material (`Far` = false: weights from the painted layers) or its twin for the terrain mesh around it
 * (`Far` = HLSL computing WRock and one weight per layer from N / WP, the same rules the generator painted with).
 */
export function LandscapeMaterial(K: FSampleKit, Path: string, S: FNatureSet, L: FNatureLook, Look: FLandscapeLook, Far = ''): UMaterial {
  const Names = Look.Layers.map((x) => x.Name);
  return K.Material(Path, { ...LIT, bTangentSpaceNormal: false }, (G) => {
    const In: Record<string, UMaterialExpression> = { WP: G.WorldPosition(), N: G.Normal(), Noise: G.Texture('Noise', S.Noise), RockSize: G.Scalar('RockSize', Look.RockSize, 'Rock') };
    const W: Record<string, UMaterialExpression> = Far ? {} : Object.fromEntries([...Names, 'Rock'].map((n) => [`W${n}`, G.Layer(n)]));
    /** Weights sharpened by noise: the blur of the 1 m weight map becomes a ragged edge. */
    const Blend = `float2 p = WP.xy * 0.01;
${Far}
float d = (Texture2DSample(Noise, NoiseSampler, p / 3.1).b - 0.5) * 1.3 + (Texture2DSample(Noise, NoiseSampler, p / 17.0).r - 0.5) * 0.9;`;
    const Sharp = (Code: string) => Code.replace(/SHARP\((\w+)\)/g, (_, w: string) => `smoothstep(0.35, 0.65, ${w} + d * ${w} * (1.0 - ${w}) * 4.0)`);
    // layers with the same surface share its textures
    const Surfaces = [...new Set(Look.Layers.filter((x) => x.Surface).map((x) => x.Surface!))];
    const Index = (n: string) => Surfaces.indexOf(Look.Layers.find((x) => x.Name === n)!.Surface!);
    const Colors = Object.fromEntries(Surfaces.map((x, i) => [`T${i}`, G.Texture(x.Name, x.Color)]));
    // normal maps: two surfaces in one texture
    const Normals: Record<string, UMaterialExpression> = {};
    for (let i = 0; i < Surfaces.length; i += 2) {
      const [a, b] = [Surfaces[i], Surfaces[i + 1] ?? Surfaces[i]];
      Normals[`NN${i / 2}`] = G.Texture(`${a.Name} + ${b.Name} Normals`, PackNormals(K, a, b));
    }
    const Tints = Object.fromEntries(Look.Layers.filter((x) => x.Tint).map((x) => [`C${x.Name}`, G.Vector(`${x.Name} Tint`, x.Tint!, 'Layers')]));
    const Snow = Look.SnowLine ? { SnowLine: G.Scalar('SnowLine', Look.SnowLine, 'Snow') } : {};
    const SnowCode = Look.SnowLine ? `float snow = smoothstep(0.0, 26.0, WP.z * 0.01 - SnowLine + (Texture2DSample(Noise, NoiseSampler, p / 140.0).r - 0.5) * 90.0) * smoothstep(0.5, 0.78, N.z + (Texture2DSample(Noise, NoiseSampler, p / 11.0).b - 0.5) * 0.3);` : 'float snow = 0.0;';
    G.Out(
      G.Custom(
        'Ground layers, rock, snow',
        3,
        Sharp(`${Blend}
float big = Texture2DSample(Noise, NoiseSampler, p / 210.0).r;
float3 c = GROUND_${Names[0]};
${Names.slice(1)
  .map((n) => `c = lerp(c, GROUND_${n}, SHARP(W${n}));`)
  .join('\n')}
c *= 0.78 + 0.44 * big;
${ROCK_COLOR}
${Look.StrataAmount ? STRATA : 'rock *= RockTint.rgb;'}
c = lerp(c, rock, SHARP(WRock));
${SnowCode}
${WEATHER}
c *= lerp(1.0, 0.6, Wet * (1.0 - snow));
return lerp(c, float3(0.82, 0.86, 0.93), snow);`
          .replace(/GROUND_(\w+)/g, (_, n: string) => {
            const x = Look.Layers.find((l) => l.Name === n)!;
            const t = `T${Index(n)}`;
            if (!x.Surface) return `(C${n}.rgb * (0.82 + 0.3 * Texture2DSample(Noise, NoiseSampler, p / ${(x.Size * 3).toFixed(1)}).g + 0.12 * Texture2DSample(Noise, NoiseSampler, p / ${x.Size.toFixed(1)}).b))`;
            return `((Texture2DSample(${t}, ${t}Sampler, p / ${x.Size.toFixed(1)}).rgb * 0.6 + Texture2DSample(${t}, ${t}Sampler, p.yx / ${(x.Size * 4.3).toFixed(1)}).rgb * 0.4)${x.Tint ? ` * C${n}.rgb` : ''})`;
          }),
        ),
        { ...In, ...W, ...Colors, ...Tints, ...Snow, ...Weather(G), TRock: G.Texture('Rock', L.Rock.Color), ...(Look.StrataAmount ? { Strata: G.Texture('Strata', L.Strata), StrataAmount: G.Scalar('StrataAmount', Look.StrataAmount, 'Rock') } : {}), RockTint: G.Vector('RockTint', Look.RockTint, 'Rock') },
      ),
      'BaseColor',
    );
    G.Out(
      G.Custom(
        'World normal',
        3,
        Sharp(`${Blend}
float2 g = NORMAL_${Names[0]};
${Names.slice(1)
  .map((n) => `g = lerp(g, NORMAL_${n}, SHARP(W${n}));`)
  .join('\n')}
${ROCK_NORMAL}
${SnowCode}
${WEATHER}
float3 o = lerp(float3(g.x, -g.y, 0.0), rn * 1.1, SHARP(WRock));
return normalize(N + o * (1.0 - snow * 0.75));`
          .replace(/NORMAL_(\w+)/g, (_, n: string) => {
            if (!Look.Layers.find((l) => l.Name === n)!.Surface) return 'float2(0.0, 0.0)';
            const t = `NN${Index(n) >> 1}`;
            const xy = Index(n) & 1 ? 'zw' : 'xy';
            return `(Texture2DSample(${t}, ${t}Sampler, p / ${Look.Layers.find((l) => l.Name === n)!.Size.toFixed(1)}).${xy} * 2.0 - 1.0)`;
          }),
        ),
        { ...In, ...W, ...Normals, ...Snow, ...Weather(G), NRock: G.Texture('Rock Normal', L.Rock.Normal) },
      ),
      'Normal',
    );
    G.Out(G.Custom('Wet roughness', 1, 'return lerp(Rough, 0.42, Wet);', { Rough: G.Scalar('Roughness', 0.93, 'Layers'), Wet: G.World('Wet', 0) }), 'Roughness');
    G.Out(G.Scalar('Specular', 0.2, 'Layers'), 'Specular');
    if (Far || !Look.Grass.length) return;
    const Out = G.Add(UMaterialExpressionLandscapeGrassOutput);
    Out.GrassTypes = Look.Grass.map((g) => new FGrassInput(g.Name, g.Type));
    for (const g of Look.Grass) G.M.ConnectExpression(W[`W${g.Layer}`], 0, Out, g.Name);
  });
}
