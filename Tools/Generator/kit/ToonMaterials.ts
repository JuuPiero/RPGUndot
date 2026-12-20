/**
 * Toon content shared by the samples: painted textures (paint noise, foliage atlas, bark, clouds, water noise) and the toon
 * master materials (shading model Toon): props, tree crowns (opaque balls + masked fringe cards), grass cards, painted
 * clouds, water with depth bands and shore foam. The shader code lives in Custom nodes.
 */
import { EBlendMode, EMaterialShadingModel, FLinearColor, type UMaterial, type UMaterialExpression, type UTexture2D } from '@undot/core';
import { FGraph, FSampleKit, Srgb } from './Kit';
import * as Paint from './toon/paint.mjs';

/** Direction towards the sun (UE axes), from the directional light's rotation in degrees. */
export function SunDirection(Pitch: number, Yaw: number): FLinearColor {
  const p = (Pitch * Math.PI) / 180;
  const y = (Yaw * Math.PI) / 180;
  return new FLinearColor(-Math.cos(p) * Math.cos(y), -Math.cos(p) * Math.sin(y), -Math.sin(p), 0);
}

/** Large soft patches of warmer / cooler grass: the landscape, the grass cards and the trees share it (world cm). */
export const MACRO_TINT = `
float m = Texture2DSample(Paint, PaintSampler, WP.xy * 0.00011).r * 0.6 + Texture2DSample(Paint, PaintSampler, WP.yx * 0.00043).r * 0.4;
float3 macro = lerp(float3(0.80, 0.95, 0.90), float3(1.20, 1.07, 0.72), smoothstep(0.38, 0.62, m));`;

/** The horizon: the painted sky's lowest band, what far water fades to. */
const HAZE = Srgb(0.76, 0.92, 0.98);

const WIND = `
float t = Time * Speed + WP.x * 0.0013 + WP.y * 0.0009;
float gust = sin(t) * 0.7 + sin(t * 2.31 + 1.7) * 0.3;`;

export interface FToonSet {
  Paint: UTexture2D;
  Foliage: UTexture2D;
  Prop: UMaterial;
  /** Flat colour without UVs or world-space paint (it would swim on a moving mesh). */
  Character: UMaterial;
  Textured: UMaterial;
  Crown: UMaterial;
  Leaves: UMaterial;
  Grass: UMaterial;
  Cloud: UMaterial;
  Water: UMaterial;
  Sky: UMaterial;
}

export function MakeToonMaterials(K: FSampleKit, Sun: FLinearColor): FToonSet {
  const PaintT = K.Texture('Textures/T_PaintNoise', Paint.paintNoise(), { bLinear: true });
  const Foliage = K.Texture('Textures/T_Foliage', Paint.foliageAtlas(), { bClamp: true });
  const Bark = K.Texture('Textures/T_Bark', Paint.barkPaint());
  const Clouds = K.Texture('Textures/T_Clouds', Paint.cloudAtlas().half(), { bClamp: true });
  const WaterNoise = K.Texture('Textures/T_WaterNoise', Paint.waterNoise(), { bLinear: true });

  const Rim = (G: FGraph, Base: UMaterialExpression, Amount: number) =>
    G.Custom(
      'Sunlit rim',
      3,
      `float rim = pow(1.0 - saturate(dot(Cam, N)), 3.0) * saturate(dot(N, Sun.xyz));
return Base * RimColor.rgb * (rim * Rim);`,
      { Base, Cam: G.Camera(), N: G.Normal(), Sun: G.Vector('SunDirection', Sun, 'Rim'), RimColor: G.Vector('RimColor', Srgb(1, 0.95, 0.8), 'Rim'), Rim: G.Scalar('Rim', Amount, 'Rim') },
    );
  /** Uneven gouache: the paint noise projected along the three axes. */
  const PAINT = `
float3 w = pow(abs(N), float3(6.0, 6.0, 6.0)); w /= (w.x + w.y + w.z);
float3 q = WP * (PaintScale * 0.01);
float n = Texture2DSample(Paint, PaintSampler, q.yz).r * w.x + Texture2DSample(Paint, PaintSampler, q.xz).r * w.y + Texture2DSample(Paint, PaintSampler, q.xy).r * w.z;
c *= 1.0 + (n - 0.5) * 2.0 * PaintAmount;`;

  const Prop = K.Material('Materials/M_Toon', {}, (G) => {
    const Base = G.Custom(
      'Flat colour + paint + tile rows',
      3,
      `float3 c = Color.rgb;
${PAINT}
if (Rows > 0.0) {
  // roof tiles / planks: rows along V, every second row shifted, a tone per tile, a dark line under each row
  float2 tq = float2(UV.x * Rows * 0.8, UV.y * Rows);
  float row = floor(tq.y);
  tq.x += 0.5 * fmod(row, 2.0);
  float h = frac(sin(dot(float2(floor(tq.x), row), float2(12.9898, 78.233))) * 43758.5453);
  float2 f = frac(tq);
  c *= 0.9 + 0.2 * h;
  c *= 1.0 - 0.38 * smoothstep(0.16, 0.02, f.y) - 0.2 * smoothstep(0.08, 0.0, min(f.x, 1.0 - f.x));
}
return c;`,
      {
        Color: G.Vector('Color', Srgb(0.8, 0.8, 0.8)),
        N: G.Normal(),
        WP: G.WorldPosition(),
        UV: G.Uv(),
        Paint: G.Texture('PaintNoise', PaintT),
        PaintScale: G.Scalar('PaintScale', 0.35),
        PaintAmount: G.Scalar('PaintAmount', 0.12),
        Rows: G.Scalar('Rows', 0),
      },
    );
    G.Out(Base, 'BaseColor');
    const Glow = G.Custom('Rim + glow', 3, 'return Rim + Color.rgb * Glow;', { Rim: Rim(G, Base, 0.3), Color: G.Vector('GlowColor', Srgb(1, 0.62, 0.2), 'Glow'), Glow: G.Scalar('Glow', 0, 'Glow') });
    G.Out(Glow, 'EmissiveColor');
  });

  const Character = K.Material('Materials/M_ToonCharacter', {}, (G) => {
    const Color = G.Vector('Color', Srgb(0.9, 0.9, 0.88));
    G.Out(Color, 'BaseColor');
    const Glow = G.Custom('Rim + glow', 3, 'return Rim + Color.rgb * Glow;', { Rim: Rim(G, Color, 0.5), Color: G.Vector('GlowColor', Srgb(0.2, 0.75, 1), 'Glow'), Glow: G.Scalar('Glow', 0, 'Glow') });
    G.Out(Glow, 'EmissiveColor');
  });

  const Textured = K.Material('Materials/M_ToonTextured', {}, (G) => {
    const Base = G.Custom(
      'Texture x colour + paint',
      3,
      `float3 c = Texture2DSample(Tex, TexSampler, UV).rgb * Color.rgb;
${PAINT}
return c;`,
      { Tex: G.Texture('Texture', Bark), Color: G.Vector('Color', new FLinearColor(1, 1, 1, 1)), N: G.Normal(), WP: G.WorldPosition(), UV: G.Uv(), Paint: G.Texture('PaintNoise', PaintT), PaintScale: G.Scalar('PaintScale', 0.35), PaintAmount: G.Scalar('PaintAmount', 0.05) },
    );
    G.Out(Base, 'BaseColor');
    G.Out(Rim(G, Base, 0.2), 'EmissiveColor');
  });

  // tree crowns: UV1 = (height in the crown 0..1, a random value per clump); the normals point away from each clump's centre
  const Crown = (Name: string, bMasked: boolean) =>
    K.Material(Name, bMasked ? { BlendMode: EBlendMode.BLEND_Masked, OpacityMaskClipValue: 0.45 } : {}, (G) => {
      const Tex = G.Texture('Leaves', Foliage);
      const Base = G.Custom(
        'Crown gradient',
        3,
        `float3 c = Texture2DSample(Tex, TexSampler, UV).rgb * Color.rgb;
${MACRO_TINT}
float3 tint = lerp(Bottom.rgb, Top.rgb, smoothstep(0.0, 1.0, Crown.x));
tint *= 1.0 + (Crown.y - 0.5) * 2.0 * Variation;
return c * tint * lerp(float3(1.0, 1.0, 1.0), macro, 0.8);`,
        {
          Tex,
          UV: G.Uv(),
          Crown: G.Uv(1),
          WP: G.WorldPosition(),
          Paint: G.Texture('PaintNoise', PaintT),
          Color: G.Vector('Color', new FLinearColor(1, 1, 1, 1)),
          Top: G.Vector('TopTint', new FLinearColor(1.3, 1.18, 0.62, 1)),
          Bottom: G.Vector('BottomTint', new FLinearColor(0.42, 0.6, 0.62, 1)),
          Variation: G.Scalar('ClumpVariation', 0.16),
        },
      );
      G.Out(Base, 'BaseColor');
      G.Out(Rim(G, Base, 0.6), 'EmissiveColor');
      G.Out(G.Scalar('ShadeThreshold', 0.02), 'CustomData0');
      G.Out(G.Scalar('ShadeSoftness', 0.1), 'CustomData1');
      if (bMasked) G.Out(G.Custom('Leaf mask', 1, 'return Texture2DSample(Tex, TexSampler, UV).a;', { Tex, UV: G.Uv() }), 'OpacityMask');
      const Sway = G.Custom(
        'Wind',
        3,
        `${WIND}
float flutter = sin(Time * 5.3 + dot(WP, float3(0.021, 0.017, 0.013)));
float k = Crown.x * Crown.x * Sway;
return float3(gust * k + flutter * 2.5 * Crown.x, gust * k * 0.45 - flutter * 2.5 * Crown.x, flutter * 1.2 * Crown.x);`,
        { Time: G.Time(), WP: G.WorldPosition(), Crown: G.Uv(1), Speed: G.Scalar('WindSpeed', 1.2, 'Wind'), Sway: G.Scalar('WindSway', 14, 'Wind') },
      );
      G.Out(Sway, 'WorldPositionOffset');
    });
  const CrownM = Crown('Materials/M_ToonCrown', false);
  const Leaves = Crown('Materials/M_ToonLeaves', true);

  const Tall = K.Texture('Textures/T_GrassTall', Paint.grassCard(11, { blades: 24, tall: 1 }), { bClamp: true });
  const Grass = K.Material('Materials/M_ToonGrass', { BlendMode: EBlendMode.BLEND_Masked, OpacityMaskClipValue: 0.4 }, (G) => {
    const Tex = G.Texture('Blades', Tall);
    const Base = G.Custom(
      'Blades: ground colour at the root',
      3,
      `float3 c = Texture2DSample(Tex, TexSampler, UV).rgb;
${MACRO_TINT}
c = lerp(c, Root.rgb, smoothstep(0.35, 1.0, UV.y) * 0.85);
return c * macro * Color.rgb;`,
      { Tex, UV: G.Uv(), WP: G.WorldPosition(), Paint: G.Texture('PaintNoise', PaintT), Root: G.Vector('RootColor', Srgb(0.4, 0.64, 0.24)), Color: G.Vector('Color', new FLinearColor(1.75, 1.7, 1.5, 1)) },
    );
    G.Out(Base, 'BaseColor');
    G.Out(G.Custom('Mask', 1, 'return Texture2DSample(Tex, TexSampler, UV).a;', { Tex, UV: G.Uv() }), 'OpacityMask');
    const Sway = G.Custom(
      'Wind waves',
      3,
      `${WIND}
float h = 1.0 - UV.y;
float wave = Texture2DSampleLevel(Paint, PaintSampler, WP.xy * 0.00035 - float2(Time * 0.045, Time * 0.02), 0.0).r - 0.5;
float k = h * h * Sway;
return float3((gust * 0.35 + wave * 3.0) * k, (gust * 0.2 + wave * 1.4) * k, -abs(wave) * k * 0.8);`,
      { Time: G.Time(), WP: G.WorldPosition(), UV: G.Uv(), Paint: G.Texture('WindNoise', PaintT), Speed: G.Scalar('WindSpeed', 2, 'Wind'), Sway: G.Scalar('WindSway', 16, 'Wind') },
    );
    G.Out(Sway, 'WorldPositionOffset');
  });

  const Cloud = K.Material('Materials/M_ToonCloud', { ShadingModel: EMaterialShadingModel.MSM_Unlit, BlendMode: EBlendMode.BLEND_Translucent }, (G) => {
    const Tex = G.Texture('Clouds', Clouds);
    G.Out(G.Custom('Painted cloud', 3, 'return Texture2DSample(Tex, TexSampler, UV).rgb * Color.rgb * Brightness;', { Tex, UV: G.Uv(), Color: G.Vector('Color', new FLinearColor(1, 1, 1, 1)), Brightness: G.Scalar('Brightness', 1.5) }), 'EmissiveColor');
    // the banks rise out of the haze on the horizon
    G.Out(G.Custom('Alpha', 1, 'return Texture2DSample(Tex, TexSampler, UV).a * smoothstep(0.0, 26000.0, WP.z);', { Tex, UV: G.Uv(), WP: G.WorldPosition() }), 'Opacity');
  });

  // a painted sky: a gradient by the height of the view ray, warmer around the sun
  const Sky = K.Material('Materials/M_ToonSky', { ShadingModel: EMaterialShadingModel.MSM_Unlit, TwoSided: true }, (G) => {
    G.Out(
      G.Custom(
        'Sky gradient',
        3,
        `float h = saturate(-Cam.z);
float3 c = lerp(Horizon.rgb, Middle.rgb, smoothstep(-0.02, 0.3, h));
c = lerp(c, Zenith.rgb, smoothstep(0.12, 0.8, h));
float s = saturate(dot(-Cam, Sun.xyz));
c += SunColor.rgb * (pow(s, 6.0) * 0.12 + pow(s, 60.0) * 0.25 + smoothstep(0.9988, 0.9991, s) * 3.0);
return c * Brightness;`,
        {
          Cam: G.Camera(),
          Sun: G.Vector('SunDirection', Sun),
          Horizon: G.Vector('HorizonColor', HAZE),
          Middle: G.Vector('MiddleColor', Srgb(0.42, 0.74, 0.95)),
          Zenith: G.Vector('ZenithColor', Srgb(0.13, 0.45, 0.82)),
          SunColor: G.Vector('SunColor', Srgb(1, 0.93, 0.72)),
          Brightness: G.Scalar('Brightness', 1.55),
        },
      ),
      'EmissiveColor',
    );
  });

  const Water = K.Material('Materials/M_ToonWater', { ShadingModel: EMaterialShadingModel.MSM_Unlit, BlendMode: EBlendMode.BLEND_Translucent }, (G) => {
    const Depth = G.Depth(20000);
    // rgb = colour, a = opacity
    const W = G.Custom(
      'Depth bands, foam, glints',
      4,
      `float2 p = WP.xy * 0.01;
float2 a = Texture2DSample(Noise, NoiseSampler, p * 0.055 + float2(Time * 0.012, Time * 0.007)).rg;
float2 b = Texture2DSample(Noise, NoiseSampler, p * 0.083 - float2(Time * 0.009, -Time * 0.011)).rg;
float n = (a.x + b.x) * 0.5;
// water depth below the surface in metres (the view ray's depth x its slope)
float d = Depth * 200.0 * max(abs(Cam.z), 0.06);
float e = d + (n - 0.5) * 1.6;
float3 c = lerp(Shallow.rgb, Middle.rgb, smoothstep(0.9, 1.15, e) * 0.55 + smoothstep(2.0, 2.3, e) * 0.45);
c = lerp(c, Deep.rgb, smoothstep(4.2, 4.6, e) * 0.5 + smoothstep(8.0, 8.6, e) * 0.5);
// soft painted ripples: thin lines where two noise layers cross
float ripple = smoothstep(0.035, 0.0, abs(a.y - b.y)) * smoothstep(0.46, 0.6, n);
c = lerp(c, Foam.rgb, ripple * 0.35);
// the sky at grazing angles
c = lerp(c, Sky.rgb, pow(1.0 - saturate(Cam.z), 5.0) * 0.6);
// foam: the waterline and a ring that rolls in
float line0 = 1.0 - smoothstep(0.16, 0.2, d + (b.y - 0.5) * 0.28);
float ph = frac(d * 0.75 + Time * 0.16 + (a.x - 0.5) * 0.9);
float ring = smoothstep(0.10, 0.06, abs(ph - 0.5)) * (1.0 - smoothstep(0.9, 1.4, d)) * smoothstep(0.35, 0.5, b.x);
float foam = saturate(max(line0, ring * 0.85));
c = lerp(c, Foam.rgb, foam);
// far water melts into the haze of the painted sky
c = lerp(c, Haze.rgb, smoothstep(900.0, 6500.0, length(p)) * 0.95);
float o = lerp(0.5, 0.96, smoothstep(0.1, 3.0, d));
return float4(c * Brightness * lerp(1.0, 0.2, Night), max(o, foam) * smoothstep(0.0, 0.04, d));`,
      {
        WP: G.WorldPosition(),
        Cam: G.Camera(),
        Time: G.Time(),
        Depth,
        Noise: G.Texture('WaterNoise', WaterNoise),
        Shallow: G.Vector('ShallowColor', Srgb(0.5, 0.9, 0.84)),
        Middle: G.Vector('MiddleColor', Srgb(0.18, 0.68, 0.8)),
        Deep: G.Vector('DeepColor', Srgb(0.1, 0.42, 0.7)),
        Foam: G.Vector('FoamColor', Srgb(1, 1, 0.98)),
        Haze: G.Vector('HazeColor', HAZE),
        Sky: G.Vector('SkyColor', Srgb(0.6, 0.82, 0.96)),
        Brightness: G.Scalar('Brightness', 1.55),
        Night: G.World('Night', 0),
      },
    );
    G.Out(G.Custom('Colour', 3, 'return W.rgb;', { W }), 'EmissiveColor');
    G.Out(G.Custom('Opacity', 1, 'return W.a;', { W }), 'Opacity');
  });
  return { Paint: PaintT, Foliage, Prop, Character, Textured, Crown: CrownM, Leaves, Grass, Cloud, Water, Sky };
}
