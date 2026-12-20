/**
 * Anime look of The Frostbound Crown: cel-shaded (shading model Toon) materials with soft sunlit rims, flat saturated colours,
 * procedural tiles / bricks / planks by uv rows, night glow (windows, lamps), weather (snow on up faces, wet darkening), crystals,
 * flames, inverted-hull ink outlines and the painted toon landscape. The world collection (MPC_World) drives sun, night, wind,
 * snow and wetness.
 */
import { EBlendMode, EMaterialShadingModel, FGrassInput, FLinearColor, UMaterialExpressionLandscapeGrassOutput, type ULandscapeGrassType, type UMaterial, type UMaterialExpression, type UTexture2D } from '@undot/core';
import { FGraph, FSampleKit, Srgb } from './Kit';
import { MACRO_TINT } from './ToonMaterials';
import * as Paint from './toon/paint.mjs';

const UNLIT = { ShadingModel: EMaterialShadingModel.MSM_Unlit };

/** Sunlit rim (soft, warm) — strong on the shaded side's silhouette like anime key art. */
export function Rim(G: FGraph, Base: UMaterialExpression, Amount: number, Group = 'Rim'): UMaterialExpression {
  return G.Custom(
    'Sunlit rim',
    3,
    `float f = pow(1.0 - saturate(dot(Cam, N)), 3.0);
float lit = saturate(dot(N, Sun.xyz) * 0.6 + 0.4);
return Base * SunColor.rgb * (f * lit * Rim);`,
    { Base, Cam: G.Camera(), N: G.Normal(), Sun: G.Sun(Srgb(0.4, 0.2, 0.7)), SunColor: G.SunColor(Srgb(1, 0.9, 0.75)), Rim: G.Scalar('Rim', Amount, Group) },
  );
}

/** Snow on up faces (weather, and always in the Frostspine north of X 150 m), wet darkening. Expects c, N, WP, SnowCover, Wet, SnowOk. */
const WEATHER = `
float up = smoothstep(0.35, 0.8, N.z);
float snowy = max(SnowCover, smoothstep(14500.0, 19000.0, WP.x)) * SnowOk;
float snow = smoothstep(0.25, 0.6, up * snowy + (frac(sin(dot(floor(WP.xy * 0.02), float2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.15);
c *= lerp(1.0, 0.68, Wet * (1.0 - snow) * saturate(0.4 + up));
c = lerp(c, float3(0.9, 0.94, 1.0), snow);`;

export interface FAnimeSet {
  Paint: UTexture2D;
  Prop: UMaterial;
  Crystal: UMaterial;
  Flame: UMaterial;
  Outline: UMaterial;
  Cloth: UMaterial;
  Sprite: UMaterial;
}

export function MakeAnimeMaterials(K: FSampleKit): FAnimeSet {
  const PaintT = K.Texture('Textures/T_AnimePaint', Paint.paintNoise(331), { bLinear: true });

  // ---- the prop master: flat colour, soft paint, tiles / bricks / planks, stained glass, night glow, weather
  const Prop = K.Material('Materials/M_AnimeProp', {}, (G) => {
    const Base = G.Custom(
      'Anime surface',
      3,
      `float3 c = Color.rgb;
// soft gouache wash (triplanar paint noise)
float3 w = pow(abs(N), float3(6.0, 6.0, 6.0)); w /= (w.x + w.y + w.z);
float3 q = WP * 0.0035;
float n = Texture2DSample(Paint, PaintSampler, q.yz).r * w.x + Texture2DSample(Paint, PaintSampler, q.xz).r * w.y + Texture2DSample(Paint, PaintSampler, q.xy).r * w.z;
c *= 1.0 + (n - 0.5) * 2.0 * PaintAmount;
// gradient: darker at the bottom of tall surfaces (soft ambient occlusion feel)
c *= lerp(1.0, 0.86, Gradient * saturate(1.0 - UV.y * 0.25));
if (Rows > 0.0) {
  // tiles / bricks / planks: rows along v, staggered, a tone per tile, dark grooves
  float2 tq = float2(UV.x * Rows * TileAspect, UV.y * Rows);
  float row = floor(tq.y);
  tq.x += 0.5 * fmod(abs(row), 2.0);
  float h = frac(sin(dot(float2(floor(tq.x), row), float2(12.9898, 78.233))) * 43758.5453);
  float2 f = frac(tq);
  c *= 1.0 - Variation + 2.0 * Variation * h;
  c *= 1.0 - Grooves * smoothstep(0.12, 0.0, f.y) - Grooves * Joints * smoothstep(0.07, 0.0, min(f.x, 1.0 - f.x));
}
if (Stained > 0.0) {
  // stained glass: leaded cells of jewel colours
  float2 sq = UV * 4.0;
  float h2 = frac(sin(dot(floor(sq), float2(41.3, 289.1))) * 43758.5453);
  float3 jewel = h2 < 0.25 ? float3(0.9, 0.15, 0.2) : h2 < 0.5 ? float3(0.15, 0.35, 0.95) : h2 < 0.75 ? float3(1.0, 0.75, 0.15) : float3(0.2, 0.75, 0.45);
  float2 sf = frac(sq);
  float lead = smoothstep(0.1, 0.0, min(min(sf.x, 1.0 - sf.x), min(sf.y, 1.0 - sf.y)));
  c = lerp(jewel, float3(0.05, 0.04, 0.05), lead);
}
${WEATHER}
return c;`,
      {
        Color: G.Vector('Color', Srgb(0.8, 0.8, 0.8), 'Surface'),
        N: G.Normal(),
        WP: G.WorldPosition(),
        UV: G.Uv(),
        Paint: G.Texture('PaintNoise', PaintT),
        PaintAmount: G.Scalar('PaintAmount', 0.1, 'Surface'),
        Gradient: G.Scalar('Gradient', 0, 'Surface'),
        Rows: G.Scalar('Rows', 0, 'Tiles'),
        TileAspect: G.Scalar('TileAspect', 0.55, 'Tiles'),
        Variation: G.Scalar('Variation', 0.09, 'Tiles'),
        Grooves: G.Scalar('Grooves', 0.35, 'Tiles'),
        Joints: G.Scalar('Joints', 0.6, 'Tiles'),
        Stained: G.Scalar('Stained', 0, 'Surface'),
        SnowOk: G.Scalar('SnowSettles', 1, 'Weather'),
        SnowCover: G.World('SnowCover', 0),
        Wet: G.World('Wet', 0),
      },
    );
    G.Out(Base, 'BaseColor');
    G.Out(
      G.Custom('Rim + night glow', 3, 'return Rim + GlowColor.rgb * Glow * lerp(DayGlow, 1.0, Night) * (Stained > 0.0 ? Base : float3(1.0, 1.0, 1.0));', {
        Rim: Rim(G, Base, 0.45),
        Base,
        GlowColor: G.Vector('GlowColor', Srgb(1, 0.66, 0.32), 'Glow'),
        Glow: G.Scalar('Glow', 0, 'Glow'),
        DayGlow: G.Scalar('DayGlow', 0.05, 'Glow'),
        Night: G.World('Night', 0),
        Stained: G.Scalar('Stained', 0, 'Surface'),
      }),
      'EmissiveColor',
    );
    G.Out(G.Scalar('Roughness', 0.7, 'Surface'), 'Roughness');
    G.Out(G.Scalar('ShadeThreshold', 0.12, 'Toon'), 'CustomData0');
    G.Out(G.Scalar('ShadeSoftness', 0.05, 'Toon'), 'CustomData1');
  });

  // ---- crystals: faceted, glowing from inside, a slow pulse, a bright fresnel edge
  const Crystal = K.Material('Materials/M_AnimeCrystal', {}, (G) => {
    const C = G.Vector('Color', Srgb(0.45, 0.8, 1), 'Crystal');
    G.Out(G.Custom('Crystal body', 3, 'return Color.rgb * 0.55;', { Color: C }), 'BaseColor');
    G.Out(
      G.Custom(
        'Crystal glow',
        3,
        `float f = pow(1.0 - saturate(dot(Cam, N)), 2.0);
float pulse = 0.8 + 0.2 * sin(Time * 1.7 + WP.x * 0.01 + WP.y * 0.013);
float band = smoothstep(0.4, 0.6, frac(WP.z * 0.006 - Time * 0.12)) * 0.25;
return Color.rgb * Glow * (0.35 + f * 1.6 + band) * pulse * lerp(0.6, 1.0, Night);`,
        { Cam: G.Camera(), N: G.Normal(), WP: G.WorldPosition(), Time: G.Time(), Color: C, Glow: G.Scalar('Glow', 2.2, 'Crystal'), Night: G.World('Night', 0) },
      ),
      'EmissiveColor',
    );
    G.Out(G.Scalar('Roughness', 0.15, 'Crystal'), 'Roughness');
    G.Out(G.Scalar('ShadeThreshold', 0.0, 'Toon'), 'CustomData0');
    G.Out(G.Scalar('ShadeSoftness', 0.2, 'Toon'), 'CustomData1');
  });

  // ---- flames: unlit, flickering, hotter at the base
  const Flame = K.Material('Materials/M_AnimeFlame', UNLIT, (G) => {
    G.Out(
      G.Custom(
        'Flame',
        3,
        `float fl = 0.75 + 0.25 * sin(Time * 17.0 + WP.x * 0.3) * sin(Time * 11.0 + WP.y * 0.2);
return lerp(Hot.rgb, Cool.rgb, smoothstep(0.0, 0.6, frac(UV.y * 0.6))) * Glow * fl;`,
        { WP: G.WorldPosition(), Time: G.Time(), UV: G.Uv(), Hot: G.Vector('HotColor', Srgb(1, 0.92, 0.55), 'Flame'), Cool: G.Vector('CoolColor', Srgb(1, 0.38, 0.08), 'Flame'), Glow: G.Scalar('Glow', 6, 'Flame') },
      ),
      'EmissiveColor',
    );
  });

  // ---- ink outline (inverted hull): unlit, one-sided
  const Outline = K.Material('Materials/M_InkOutline', UNLIT, (G) => {
    G.Out(G.Custom('Ink', 3, 'return Color.rgb * lerp(1.0, 0.55, Night);', { Color: G.Vector('Color', Srgb(0.13, 0.09, 0.12), 'Ink'), Night: G.World('Night', 0) }), 'EmissiveColor');
  });

  // ---- cloth: banners, awnings, bunting, sails — two-sided, masked, rippling with the wind
  const Cloth = K.Material('Materials/M_AnimeCloth', { BlendMode: EBlendMode.BLEND_Masked, TwoSided: true, OpacityMaskClipValue: 0.5 }, (G) => {
    const T = G.Texture('Cloth', PaintT);
    const Base = G.Custom('Cloth colour', 3, 'float4 t = Texture2DSample(Tex, TexSampler, UV); return lerp(Color.rgb, t.rgb * Color.rgb, UseTexture);', { Tex: T, UV: G.Uv(), Color: G.Vector('Color', Srgb(0.8, 0.15, 0.15), 'Cloth'), UseTexture: G.Scalar('UseTexture', 0, 'Cloth') });
    G.Out(Base, 'BaseColor');
    G.Out(G.Custom('Mask', 1, 'return lerp(1.0, Texture2DSample(Tex, TexSampler, UV).a, UseTexture);', { Tex: T, UV: G.Uv(), UseTexture: G.Scalar('UseTexture', 0, 'Cloth') }), 'OpacityMask');
    G.Out(Rim(G, Base, 0.3), 'EmissiveColor');
    G.Out(
      G.Custom(
        'Wind ripple',
        3,
        `float free = saturate(UV.y * Free + (1.0 - Free) * 0.6);
float t = Time * (2.2 + Wind * 3.0) + WP.x * 0.004 + WP.y * 0.003;
float w = sin(t + UV.x * 3.0 - UV.y * 4.0) * 0.6 + sin(t * 1.7 + UV.y * 7.0) * 0.4;
return float3(w * 0.7, w, w * 0.3) * free * Amount * (0.4 + Wind);`,
        { UV: G.Uv(), WP: G.WorldPosition(), Time: G.Time(), Wind: G.World('Wind', 0.3), Amount: G.Scalar('Ripple', 10, 'Cloth'), Free: G.Scalar('FreeEnd', 1, 'Cloth') },
      ),
      'WorldPositionOffset',
    );
    G.Out(G.Scalar('ShadeThreshold', 0.05, 'Toon'), 'CustomData0');
    G.Out(G.Scalar('ShadeSoftness', 0.12, 'Toon'), 'CustomData1');
  });

  // ---- pixel sprites (characters, monsters): cel-lit like the world, masked (sharp shadows), frame from a sheet
  const Sprite = K.Material('Materials/M_PixelSprite', { BlendMode: EBlendMode.BLEND_Masked, TwoSided: true, OpacityMaskClipValue: 0.5 }, (G) => {
    const T = G.Texture('Sheet', PaintT);
    const Frame = G.Custom(
      'Frame uv',
      2,
      `float2 uv = float2(Flip > 0.5 ? 1.0 - UV.x : UV.x, UV.y);
return (float2(Cell.x, Cell.y) + uv) * float2(Cell.z, Cell.w);`,
      { UV: G.Uv(), Cell: [G.Vector('Cell', new FLinearColor(0, 0, 1 / 12, 1 / 8), 'Sprite'), 5], Flip: G.Scalar('Flip', 0, 'Sprite') },
    );
    const Texel = G.Custom('Texel', 4, 'return Texture2DSampleLevel(Tex, TexSampler, F, 0.0);', { Tex: T, F: Frame });
    const Base = G.Custom('Sprite colour', 3, 'return lerp(Tx.rgb * Tint.rgb, FlashColor.rgb, Flash);', { Tx: Texel, Tint: G.Vector('Tint', new FLinearColor(1, 1, 1, 1), 'Sprite'), Flash: G.Scalar('Flash', 0, 'Sprite'), FlashColor: G.Vector('FlashColor', new FLinearColor(1, 1, 1, 1), 'Sprite') });
    G.Out(Base, 'BaseColor');
    G.Out(G.Custom('Sprite glow', 3, 'return Base * (Glow + Flash * 1.5) + Rim;', { Base, Glow: G.Scalar('Glow', 0.12, 'Sprite'), Flash: G.Scalar('Flash', 0, 'Sprite'), Rim: Rim(G, Base, 0.25, 'Sprite') }), 'EmissiveColor');
    // dissolve for fades / deaths: pixel-sized noise
    G.Out(
      G.Custom('Mask + dissolve', 1, `float n = frac(sin(dot(floor(F * 512.0), float2(12.9898, 78.233))) * 43758.5453); return Tx.a * step(Fade, n * 0.999 + 0.0005);`, { Tx: Texel, F: Frame, Fade: G.Scalar('Fade', 0, 'Sprite') }),
      'OpacityMask',
    );
    G.Out(G.Scalar('ShadeThreshold', -0.15, 'Toon'), 'CustomData0');
    G.Out(G.Scalar('ShadeSoftness', 0.2, 'Toon'), 'CustomData1');
    G.Out(G.Scalar('Roughness', 1, 'Sprite'), 'Roughness');
  });
  return { Paint: PaintT, Prop, Crystal, Flame, Outline, Cloth, Sprite };
}

// ---- landscape -------------------------------------------------------------------------------------------------------------------

export interface FAnimeLayer {
  Name: string;
  /** painted texture (grass / path / sand / cliff) or none (flat colour × paint noise) */
  Texture?: 'Grass' | 'Path' | 'Sand' | 'Cliff';
  Tint: FLinearColor;
  /** metres per tile */
  Size: number;
}

/**
 * Painted toon landscape: layers of painted textures × tints, brushed edges between them, rock on slopes (Cliff layer named
 * 'Rock'), weather. `Far` = code computing W<Layer> weights for the far terrain mesh (no weight maps).
 */
export function AnimeLandscape(K: FSampleKit, Path: string, A: FAnimeSet, Layers: FAnimeLayer[], Grass: { Name: string; Type: ULandscapeGrassType; Layer: string }[], Far = ''): UMaterial {
  const Tex = {
    Grass: K.Texture('Landscape/T_AnimeGrass', Paint.meadowGrass()),
    Path: K.Texture('Landscape/T_AnimePath', Paint.pathGround()),
    Sand: K.Texture('Landscape/T_AnimeSand', Paint.sandGround()),
    Cliff: K.Texture('Landscape/T_AnimeCliff', Paint.cliffGround()),
  };
  const Used = [...new Set(Layers.map((l) => l.Texture).filter((t): t is NonNullable<typeof t> => !!t))];
  return K.Material(Path, {}, (G) => {
    const In: Record<string, UMaterialExpression> = { WP: G.WorldPosition(), N: G.Normal(), Paint: G.Texture('PaintNoise', A.Paint), SnowCover: G.World('SnowCover', 0), Wet: G.World('Wet', 0), SnowOk: G.Scalar('SnowSettles', 1, 'Weather') };
    for (const t of Used) In[`T${t}`] = G.Texture(t, Tex[t]);
    for (const l of Layers) In[`C${l.Name}`] = G.Vector(`${l.Name}Tint`, l.Tint, 'Layers');
    if (!Far) for (const l of Layers) In[`W${l.Name}`] = G.Layer(l.Name);
    const Sample = (l: FAnimeLayer) =>
      l.Texture
        ? `(lerp(Texture2DSample(T${l.Texture}, T${l.Texture}Sampler, p / ${l.Size.toFixed(1)}).rgb, Texture2DSample(T${l.Texture}, T${l.Texture}Sampler, p.yx / ${(l.Size * 3.4).toFixed(1)}).rgb, 0.4) * C${l.Name}.rgb)`
        : `(C${l.Name}.rgb * (0.86 + 0.28 * Texture2DSample(Paint, PaintSampler, p / ${(l.Size * 2.7).toFixed(1)}).r))`;
    const [First, ...Rest] = Layers;
    const Code = `float2 p = WP.xy * 0.01;
${Far}
${MACRO_TINT}
float d = (Texture2DSample(Paint, PaintSampler, p / 2.6).r - 0.5) * 0.9 + (Texture2DSample(Paint, PaintSampler, p / 9.7).r - 0.5) * 0.7;
float3 c = ${Sample(First)} * macro;
${Rest.map((l) => `c = lerp(c, ${Sample(l)}${l.Name === 'Rock' ? '' : ' * lerp(float3(1.0, 1.0, 1.0), macro, 0.6)'}, smoothstep(0.42, 0.58, W${l.Name} + d * W${l.Name} * (1.0 - W${l.Name}) * 4.0));`).join('\n')}
${WEATHER}
return c;`;
    G.Out(G.Custom('Painted layers', 3, Code, In), 'BaseColor');
    G.Out(G.Scalar('Roughness', 0.9, 'Layers'), 'Roughness');
    G.Out(G.Scalar('ShadeThreshold', 0.2, 'Toon'), 'CustomData0');
    G.Out(G.Scalar('ShadeSoftness', 0.08, 'Toon'), 'CustomData1');
    if (Far || !Grass.length) return;
    const Out = G.Add(UMaterialExpressionLandscapeGrassOutput);
    Out.GrassTypes = Grass.map((g) => new FGrassInput(g.Name, g.Type));
    for (const g of Grass) G.M.ConnectExpression(In[`W${g.Layer}`], 0, Out, g.Name);
  });
}
