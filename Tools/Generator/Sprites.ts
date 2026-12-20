/**
 * Sprites, portraits and effects of The Frostbound Crown (node Tools/run.mjs Sprites):
 *   Content/Frostbound/Sprites/T_<id>   one sheet per character / monster (one row per animation), nearest-filtered
 *   Content/Frostbound/Fx/T_PixelFx     the pixel effect flipbooks (one row of 8 per effect, kit/pixel/fx.mjs)
 *   Content/Frostbound/Fx/M_PixelFx(Add), M_BlobShadow, M_Fx* particle materials, NS_* Niagara systems
 *   Source/RpgUndot/Data/Sprites.json   sheet layout (cell size, rows, frame counts, fps, foot line) per sheet
 *   Source/RpgUndot/Data/Portraits.json portraits as PNG data URLs (the DOM dialogue box draws them)
 * The game reads the sheets through M_PixelSprite (Content generator) with a dynamic instance per actor.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  BuildNiagaraSystemFromTemplate,
  EBlendMode,
  EMaterialShadingModel,
  ENiagaraLoopBehavior,
  ENiagaraScriptUsage,
  ENiagaraShapePrimitive,
  ENiagaraSpriteAlignment,
  ENiagaraSpriteRotationMode,
  ENiagaraSpriteSizeMode,
  ENiagaraSystemTemplate,
  ENiagaraValueMode,
  ENiagaraVelocityMode,
  FBox,
  FLinearColor,
  FNiagaraColorCurve,
  FRichCurve,
  FVector,
  FVector2D,
  NIAGARA_SYSTEM_VERSION,
  UMaterial,
  UMaterialExpressionMultiply,
  UMaterialExpressionParticleColor,
  UMaterialExpressionTextureSample,
  UNiagaraModuleAddVelocity,
  UNiagaraModuleColor,
  UNiagaraModuleCurlNoiseForce,
  UNiagaraModuleDrag,
  UNiagaraModuleEmitterState,
  UNiagaraModuleGravityForce,
  UNiagaraModuleInitializeParticle,
  UNiagaraModuleParticleState,
  UNiagaraModuleScaleColor,
  UNiagaraModuleSolveForcesAndVelocity,
  UNiagaraModuleScaleSpriteSize,
  UNiagaraModuleShapeLocation,
  UNiagaraModuleSpawnBurstInstantaneous,
  UNiagaraModuleSpawnRate,
  UNiagaraSpriteRendererProperties,
  UNiagaraSystem,
  type UMaterialInterface,
  type UTexture2D,
} from '@undot/core';
import { FSampleKit } from './kit/Kit';
import { PX } from './kit/pixel/canvas.mjs';
import { sheet } from './kit/pixel/chibi.mjs';
import { CELL, EXPRESSIONS, drawFigure, drawPortrait } from './kit/pixel/humanoid.mjs';
import { FOLK_ANIMS, HERO_ANIMS } from './kit/pixel/anim.mjs';
import { HEROES } from './kit/pixel/heroes.mjs';
import { FOLK, MALACHAR } from './kit/pixel/folk.mjs';
import { MONSTERS, MONSTER_ANIMS, drawMonster } from './kit/pixel/monsters.mjs';
import { FX, FX_CELL, FX_FRAMES } from './kit/pixel/fx.mjs';

declare const __PROJECT_ROOT__: string;
const Kit = new FSampleKit('Frostbound', __PROJECT_ROOT__, '/Game/Frostbound');
const DATA = path.join(__PROJECT_ROOT__, 'Source', 'RpgUndot', 'Data');
fs.mkdirSync(DATA, { recursive: true });

interface FAnimRow {
  Row: number;
  Frames: number;
  Fps: number;
  Loop: boolean;
}
interface FSheetInfo {
  Tex: string;
  Cell: number;
  Cols: number;
  Rows: number;
  /** pixel row of the feet (lowest opaque pixel of the first frame), from the top of a cell */
  Foot: number;
  /** pixel row of the top of the body (highest opaque pixel of the first frame), from the top of a cell */
  Top: number;
  /** pixels of the design per cell pixel (big monsters are drawn larger than 1:1) */
  Scale: number;
  Anims: Record<string, FAnimRow>;
}
const Sheets: Record<string, FSheetInfo> = {};

type Frame = PX;
function lowest(f: Frame): number {
  for (let y = f.h - 1; y >= 0; y--) for (let x = 0; x < f.w; x++) if (f.alpha(x, y) > 0) return y;
  return f.h - 1;
}
function highest(f: Frame): number {
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (f.alpha(x, y) > 0) return y;
  return 0;
}
function writeSheet(Id: string, Rows: { name: string; fps: number; loop: boolean; frames: Frame[] }[], Cell: number, Scale = 1): void {
  const Cols = Math.max(...Rows.map((r) => r.frames.length));
  const cells: (Frame | null)[] = [];
  for (const r of Rows) for (let i = 0; i < Cols; i++) cells.push(r.frames[i] ?? null);
  const img = sheet(cells, Cols, Cell, Cell);
  const T = Kit.Texture(`Sprites/T_${Id}`, img, { bPixel: true, bClamp: true });
  Sheets[Id] = {
    Tex: T._AssetPath!,
    Cell,
    Cols,
    Rows: Rows.length,
    Foot: lowest(Rows[0].frames[0]),
    Top: highest(Rows[0].frames[0]),
    Scale,
    Anims: Object.fromEntries(Rows.map((r, i) => [r.name, { Row: i, Frames: r.frames.length, Fps: r.fps, Loop: r.loop }])),
  };
}

// ---- characters ------------------------------------------------------------------------------------------------------------
const t0 = Date.now();
const cellOf = (D: { scale?: number }) => Math.round(CELL * Math.max(1, D.scale ?? 1));
for (const H of HEROES) writeSheet(H.id, HERO_ANIMS.map((A: any) => ({ name: A.name, fps: A.fps, loop: A.loop, frames: A.make(H.anim ?? {}).map((p: any) => drawFigure(H, p)) })), CELL);
for (const D of [...FOLK, MALACHAR]) {
  const c = cellOf(D);
  const anims = D.hero ? HERO_ANIMS : FOLK_ANIMS;
  writeSheet(D.id, anims.map((A: any) => ({ name: A.name, fps: A.fps, loop: A.loop, frames: A.make(D.anim ?? {}).map((p: any) => drawFigure(D, p, D.scale ?? 1, c)) })), c, D.scale ?? 1);
}
for (const M of MONSTERS) {
  const size = M.size ?? 80;
  writeSheet(M.id, MONSTER_ANIMS.map((A: any) => ({ name: A.name, fps: A.fps, loop: A.loop, frames: A.make().map((p: any) => drawMonster(M, p)) })), size, size / 80);
}
console.log(`sheets: ${Object.keys(Sheets).length} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

// ---- portraits: every named person in 5 moods, plain villagers neutral only --------------------------------------------------
const Portraits: Record<string, Record<string, string>> = {};
const url = (f: Frame) => `data:image/png;base64,${f.png().toString('base64')}`;
for (const D of [...HEROES, ...FOLK, MALACHAR]) {
  const moods = D.id.startsWith('villager') ? ['neutral'] : Object.keys(EXPRESSIONS);
  Portraits[D.id] = Object.fromEntries(moods.map((m) => [m, url(drawPortrait(D, (EXPRESSIONS as any)[m]))]));
}
fs.writeFileSync(path.join(DATA, 'Portraits.json'), JSON.stringify(Portraits) + '\n');

// ---- pixel effects -----------------------------------------------------------------------------------------------------------
const FxFrames = FX.map((e: any) => e.make() as Frame[]);
const FxSheet = Kit.Texture('Fx/T_PixelFx', sheet(FxFrames.flat(), FX_FRAMES, FX_CELL, FX_CELL), { bPixel: true, bClamp: true });
const FxRows = Object.fromEntries(FX.map((e: any, i: number) => [e.id, { Row: i, Add: !!e.add }]));
const FxCount = FX.length;

// A frame of the sheet: (col, row, 1 / cols, 1 / rows) in Cell, mirrored by Flip (like M_PixelSprite).
const FrameCode = `float2 uv = float2(Flip > 0.5 ? 1.0 - UV.x : UV.x, UV.y);
return (float2(Cell.x, Cell.y) + uv) * float2(Cell.z, Cell.w);`;
function PixelFx(Name: string, Blend: EBlendMode): UMaterial {
  return Kit.Material(`Fx/${Name}`, { ShadingModel: EMaterialShadingModel.MSM_Unlit, BlendMode: Blend, TwoSided: true }, (G) => {
    const T = G.Texture('Sheet', FxSheet);
    const F = G.Custom('Frame uv', 2, FrameCode, { UV: G.Uv(), Cell: [G.Vector('Cell', new FLinearColor(0, 0, 1 / FX_FRAMES, 1 / FxCount), 'Fx'), 5], Flip: G.Scalar('Flip', 0, 'Fx') });
    const Tx = G.Custom('Texel', 4, 'return Texture2DSampleLevel(Tex, TexSampler, F, 0.0);', { Tex: T, F });
    const Tint = G.Vector('Tint', new FLinearColor(1, 1, 1, 1), 'Fx');
    const Op = G.Scalar('Opacity', 1, 'Fx');
    if (Blend === EBlendMode.BLEND_Additive) {
      G.Out(G.Custom('Additive light', 3, 'return Tx.rgb * Tint.rgb * Intensity * Tx.a * Opacity;', { Tx, Tint, Intensity: G.Scalar('Intensity', 2.2, 'Fx'), Opacity: Op }), 'EmissiveColor');
    } else {
      G.Out(G.Custom('Colour', 3, 'return Tx.rgb * Tint.rgb * Intensity;', { Tx, Tint, Intensity: G.Scalar('Intensity', 1.2, 'Fx') }), 'EmissiveColor');
      G.Out(G.Custom('Alpha', 1, 'return Tx.a * Opacity;', { Tx, Opacity: Op }), 'Opacity');
    }
  });
}
PixelFx('M_PixelFxAdd', EBlendMode.BLEND_Additive);
PixelFx('M_PixelFx', EBlendMode.BLEND_Translucent);
// contact shadow under every sprite: a soft dark ellipse on a ground quad
Kit.Material('Fx/M_BlobShadow', { ShadingModel: EMaterialShadingModel.MSM_Unlit, BlendMode: EBlendMode.BLEND_Translucent, TwoSided: true }, (G) => {
  G.Out(G.Vector('ShadowColor', new FLinearColor(0.02, 0.02, 0.05, 1), 'Shadow'), 'EmissiveColor');
  G.Out(G.Custom('Soft ellipse', 1, 'float2 d = (UV - 0.5) * 2.0; float r = saturate(dot(d, d)); return (1.0 - r) * (1.0 - r) * Opacity;', { UV: G.Uv(), Opacity: G.Scalar('Opacity', 0.5, 'Shadow') }), 'Opacity');
});
// ground decal ring (interaction markers, battle target rings): a thin glowing circle
Kit.Material('Fx/M_GroundRing', { ShadingModel: EMaterialShadingModel.MSM_Unlit, BlendMode: EBlendMode.BLEND_Additive, TwoSided: true }, (G) => {
  G.Out(
    G.Custom(
      'Ring',
      3,
      `float2 d = (UV - 0.5) * 2.0; float r = length(d);
float ring = smoothstep(0.78, 0.86, r) * (1.0 - smoothstep(0.9, 0.98, r));
float tick = step(0.5, frac(atan2(d.y, d.x) * 2.546 + Time * Spin));
return Color.rgb * (ring * (0.6 + 0.4 * tick) + smoothstep(0.9, 0.0, r) * 0.08) * Intensity;`,
      { UV: G.Uv(), Time: G.Time(), Spin: G.Scalar('Spin', 0.4, 'Ring'), Color: G.Vector('Color', new FLinearColor(1, 0.8, 0.35, 1), 'Ring'), Intensity: G.Scalar('Intensity', 2, 'Ring') },
    ),
    'EmissiveColor',
  );
});

// ---- particle textures + materials (Particle Color × texture, like the engine's Niagara samples) -----------------------------
function Img(S: number, fn: (u: number, v: number) => [number, number, number, number]): PX {
  const o = new PX(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const [r, g, b, a] = fn((x + 0.5) / S, (y + 0.5) / S);
      if (a > 0) o.px(x, y, [r, g, b], Math.round(a * 255));
    }
  return o;
}
const Soft = Kit.Texture('Fx/T_FxSoft', Img(64, (u, v) => {
  const r = Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2);
  return [255, 255, 255, Math.max(0, Math.exp(-r * r * 4.5) * (1 - r * r))];
}), { bClamp: true });
const Streak = Kit.Texture('Fx/T_FxStreak', Img(32, (u, v) => [255, 255, 255, Math.max(0, 1 - Math.abs(u - 0.5) * 4) * Math.sin(v * Math.PI)]), { bClamp: true });
const Flake = Kit.Texture('Fx/T_FxFlake', Img(16, (u, v) => {
  const x = Math.abs(u - 0.5) * 16, y = Math.abs(v - 0.5) * 16;
  const a = (x < 1 && y < 6) || (y < 1 && x < 6) || (Math.abs(x - y) < 0.8 && x < 4.5) ? 1 : Math.max(0, 1 - Math.hypot(x, y) / 3) * 0.8;
  return [255, 255, 255, a];
}), { bClamp: true, bPixel: true });
const Leaf = Kit.Texture('Fx/T_FxLeaf', Img(16, (u, v) => {
  const x = (u - 0.5) * 2, y = (v - 0.5) * 2;
  const inside = x * x * 2.2 + y * y < 0.75;
  const vein = Math.abs(x) < 0.08 && inside;
  return [vein ? 200 : 255, vein ? 200 : 255, vein ? 200 : 255, inside ? 1 : 0];
}), { bClamp: true, bPixel: true });

function ParticleMaterial(Name: string, Blend: EBlendMode, Tex: UTexture2D): UMaterial {
  const M = Kit.NewAsset(UMaterial, `Fx/${Name}`);
  M.MaterialGraphVersion = 1;
  M.BlendMode = Blend;
  M.ShadingModel = EMaterialShadingModel.MSM_Unlit;
  M.TwoSided = true;
  const S = M.CreateExpression(UMaterialExpressionTextureSample, -640, -40);
  S.Texture = Tex;
  const PC = M.CreateExpression(UMaterialExpressionParticleColor, -640, 200);
  const Rgb = M.CreateExpression(UMaterialExpressionMultiply, -320, -40);
  M.ConnectExpression(S, 0, Rgb, 'A');
  M.ConnectExpression(PC, 0, Rgb, 'B');
  const Alpha = M.CreateExpression(UMaterialExpressionMultiply, -320, 160);
  M.ConnectExpression(S, 4, Alpha, 'A');
  M.ConnectExpression(PC, 4, Alpha, 'B');
  if (Blend === EBlendMode.BLEND_Additive) {
    const Add = M.CreateExpression(UMaterialExpressionMultiply, -120, 40);
    M.ConnectExpression(Rgb, 0, Add, 'A');
    M.ConnectExpression(Alpha, 0, Add, 'B');
    M.ConnectMaterialProperty(Add, 0, 'EmissiveColor');
  } else {
    M.ConnectMaterialProperty(Rgb, 0, 'EmissiveColor');
    M.ConnectMaterialProperty(Alpha, 0, 'Opacity');
  }
  const Ids = new Map<string, string>();
  M.Expressions.forEach((e, i) => {
    const g = Kit.Guid(`${M._AssetPath}:${i}`);
    Ids.set(e.MaterialExpressionGuid, g);
    e.MaterialExpressionGuid = g;
  });
  for (const c of M.Connections) {
    c.OutputExpression = Ids.get(c.OutputExpression) ?? c.OutputExpression;
    if (c.InputExpression) c.InputExpression = Ids.get(c.InputExpression) ?? c.InputExpression;
  }
  M._MarkChanged();
  const r = M.GetCompiledMaterial();
  if (!r.bSuccess) throw new Error(`${Name}: ${r.Errors.map((e) => e.Message).join('; ')}`);
  return Kit.Save(M);
}
const Mat = {
  Soft: ParticleMaterial('M_FxSoft', EBlendMode.BLEND_Translucent, Soft),
  Add: ParticleMaterial('M_FxAdd', EBlendMode.BLEND_Additive, Soft),
  Streak: ParticleMaterial('M_FxStreak', EBlendMode.BLEND_Translucent, Streak),
  Flake: ParticleMaterial('M_FxFlake', EBlendMode.BLEND_Translucent, Flake),
  Leaf: ParticleMaterial('M_FxLeaf', EBlendMode.BLEND_Translucent, Leaf),
  Spark: ParticleMaterial('M_FxSpark', EBlendMode.BLEND_Additive, Streak),
};

// ---- Niagara systems ---------------------------------------------------------------------------------------------------------
const U = ENiagaraScriptUsage;
const Lin = (r: number, g: number, b: number, a = 1) => new FLinearColor(r, g, b, a);
const FadeIO = (In = 0.15, Out = 0.75) => FNiagaraColorCurve.Make([[0, Lin(1, 1, 1)], [1, Lin(1, 1, 1)]], [[0, 0], [In, 1], [Out, 1], [1, 0]]);
function Finish(S: UNiagaraSystem): UNiagaraSystem {
  S.NiagaraVersion = NIAGARA_SYSTEM_VERSION;
  S.Emitters.forEach((e, i) => {
    e.EmitterGuid = Kit.Guid(`${S._AssetPath}:emitter:${i}`);
    e.GetAllModules().forEach((m, j) => (m.ModuleGuid = Kit.Guid(`${S._AssetPath}:${i}:module:${j}`)));
    e.Renderers.forEach((r, j) => (r.RendererGuid = Kit.Guid(`${S._AssetPath}:${i}:renderer:${j}`)));
  });
  if (S.GetIssues().length) throw new Error(`${S.GetName()}: ${S.GetIssues().map((x) => x.Text).join('; ')}`);
  return Kit.Save(S);
}
/** An empty-template system with a fully specified stack. */
function System(Name: string, Build: (S: UNiagaraSystem) => void): UNiagaraSystem {
  const S = Kit.NewAsset(UNiagaraSystem, `Fx/${Name}`);
  S.NiagaraVersion = NIAGARA_SYSTEM_VERSION;
  Build(S);
  return Finish(S);
}
interface FEmitterSpec {
  Name: string;
  Material: UMaterialInterface;
  Once?: boolean;
  Rate?: number;
  Burst?: number;
  Life: [number, number];
  Color: FLinearColor;
  ColorMax?: FLinearColor;
  Size: [number, number] | { Min: [number, number]; Max: [number, number] };
  Box?: FVector;
  Sphere?: number;
  Offset?: FVector;
  Velocity?: FVector;
  Random?: FVector;
  FromPoint?: [number, number];
  Gravity?: number;
  Drag?: number;
  Curl?: [number, number, FVector?];
  Stretch?: boolean;
  Fade?: FNiagaraColorCurve;
  Grow?: FRichCurve;
  Local?: boolean;
  Bounds?: number;
}
function Emitter(S: UNiagaraSystem, E: FEmitterSpec): void {
  const em = S.AddEmitter(E.Name);
  em.bLocalSpace = !!E.Local;
  const st = em.AddModule(U.EmitterUpdateScript, UNiagaraModuleEmitterState);
  if (E.Once) {
    st.LoopBehavior = ENiagaraLoopBehavior.Once;
    st.LoopDuration = Math.max(0.2, E.Life[1]);
  }
  if (E.Rate) em.AddModule(U.EmitterUpdateScript, UNiagaraModuleSpawnRate).SpawnRate = E.Rate;
  if (E.Burst) em.AddModule(U.EmitterUpdateScript, UNiagaraModuleSpawnBurstInstantaneous).SpawnCount = E.Burst;
  const ini = em.AddModule(U.ParticleSpawnScript, UNiagaraModuleInitializeParticle);
  ini.LifetimeMode = ENiagaraValueMode.Random;
  ini.LifetimeMin = E.Life[0];
  ini.LifetimeMax = E.Life[1];
  ini.Color = E.Color;
  if (E.ColorMax) {
    ini.ColorMode = ENiagaraValueMode.Random;
    ini.ColorMax = E.ColorMax;
  }
  if (Array.isArray(E.Size)) {
    ini.SpriteSizeMode = ENiagaraSpriteSizeMode.RandomUniform;
    ini.UniformSpriteSizeMin = E.Size[0];
    ini.UniformSpriteSizeMax = E.Size[1];
  } else {
    ini.SpriteSizeMode = ENiagaraSpriteSizeMode.RandomNonUniform;
    ini.SpriteSize = new FVector2D(...E.Size.Min);
    ini.SpriteSizeMax = new FVector2D(...E.Size.Max);
  }
  if (E.Stretch) ini.SpriteRotationMode = ENiagaraSpriteRotationMode.Unset;
  if (E.Box || E.Sphere) {
    const sh = em.AddModule(U.ParticleSpawnScript, UNiagaraModuleShapeLocation);
    if (E.Box) {
      sh.ShapePrimitive = ENiagaraShapePrimitive.Box;
      sh.BoxSize = E.Box;
    } else sh.SphereRadius = E.Sphere!;
    if (E.Offset) sh.Offset = E.Offset;
  }
  if (E.Velocity || E.FromPoint) {
    const v = em.AddModule(U.ParticleSpawnScript, UNiagaraModuleAddVelocity);
    if (E.FromPoint) {
      v.VelocityMode = ENiagaraVelocityMode.FromPoint;
      v.VelocitySpeedMin = E.FromPoint[0];
      v.VelocitySpeedMax = E.FromPoint[1];
    } else {
      v.Velocity = E.Velocity!;
      if (E.Random) v.VelocityRandomness = E.Random;
    }
  }
  em.AddModule(U.ParticleUpdateScript, UNiagaraModuleParticleState);
  if (E.Gravity) em.AddModule(U.ParticleUpdateScript, UNiagaraModuleGravityForce).Gravity = new FVector(0, 0, -E.Gravity);
  if (E.Curl) {
    const c = em.AddModule(U.ParticleUpdateScript, UNiagaraModuleCurlNoiseForce);
    c.NoiseStrength = E.Curl[0];
    c.NoiseFrequency = E.Curl[1];
    if (E.Curl[2]) c.PanNoiseField = E.Curl[2];
  }
  if (E.Drag) em.AddModule(U.ParticleUpdateScript, UNiagaraModuleDrag).Drag = E.Drag;
  if (E.Grow) em.AddModule(U.ParticleUpdateScript, UNiagaraModuleScaleSpriteSize).ScaleCurve = E.Grow;
  em.AddModule(U.ParticleUpdateScript, UNiagaraModuleScaleColor).ScaleCurve = E.Fade ?? FadeIO();
  em.AddModule(U.ParticleUpdateScript, UNiagaraModuleSolveForcesAndVelocity);
  void UNiagaraModuleColor;
  const r = em.AddRenderer(UNiagaraSpriteRendererProperties);
  r.Material = E.Material;
  if (E.Stretch) r.Alignment = ENiagaraSpriteAlignment.VelocityAligned;
  if (E.Bounds) {
    S.bFixedBounds = true;
    S.FixedBounds = new FBox(new FVector(-E.Bounds, -E.Bounds, -E.Bounds), new FVector(E.Bounds, E.Bounds, E.Bounds));
  }
}
void BuildNiagaraSystemFromTemplate;
void ENiagaraSystemTemplate;

// weather + ambience (attached to the camera's pawn; particles stay in the world)
System('NS_Rain', (S) => {
  Emitter(S, { Name: 'Drops', Material: Mat.Streak, Rate: 1500, Life: [0.55, 0.75], Color: Lin(0.75, 0.85, 1, 0.75), Size: { Min: [3.2, 80], Max: [4.6, 120] }, Box: new FVector(3600, 3600, 10), Offset: new FVector(600, 0, 1300), Velocity: new FVector(0, 260, -2600), Random: new FVector(40, 40, 300), Stretch: true, Bounds: 4000 });
  Emitter(S, { Name: 'Splashes', Material: Mat.Soft, Rate: 260, Life: [0.18, 0.3], Color: Lin(0.8, 0.9, 1, 0.5), Size: [6, 14], Box: new FVector(2600, 2600, 10), Offset: new FVector(500, 0, 20), Velocity: new FVector(0, 0, 90), Random: new FVector(30, 30, 30), Grow: FRichCurve.Make([0, 0.4], [1, 1.6]) });
});
System('NS_Snow', (S) => {
  Emitter(S, { Name: 'Flakes', Material: Mat.Flake, Rate: 360, Life: [6, 8], Color: Lin(1, 1, 1, 0.95), Size: [7, 13], Box: new FVector(3600, 3600, 10), Offset: new FVector(500, 0, 1100), Velocity: new FVector(0, 60, -170), Random: new FVector(40, 40, 30), Curl: [60, 25], Fade: FadeIO(0.08, 0.85), Bounds: 4000 });
});
System('NS_Blizzard', (S) => {
  Emitter(S, { Name: 'Flakes', Material: Mat.Flake, Rate: 900, Life: [2.5, 3.5], Color: Lin(1, 1, 1, 0.85), Size: [5, 11], Box: new FVector(3600, 3600, 10), Offset: new FVector(500, -1200, 900), Velocity: new FVector(0, 900, -320), Random: new FVector(80, 120, 60), Curl: [140, 30], Bounds: 4000 });
});
System('NS_Leaves', (S) => {
  Emitter(S, { Name: 'Leaves', Material: Mat.Leaf, Rate: 26, Life: [5, 7], Color: Lin(0.95, 0.6, 0.22, 1), ColorMax: Lin(0.6, 0.85, 0.3, 1), Size: [10, 16], Box: new FVector(3000, 3000, 400), Offset: new FVector(400, -900, 500), Velocity: new FVector(0, 420, -60), Random: new FVector(60, 80, 40), Curl: [120, 35], Fade: FadeIO(0.1, 0.85), Bounds: 4000 });
});
System('NS_Fireflies', (S) => {
  Emitter(S, { Name: 'Fireflies', Material: Mat.Add, Rate: 34, Life: [4, 6], Color: Lin(2.2, 2.6, 0.6, 1), ColorMax: Lin(1.4, 2.8, 0.9, 1), Size: [5, 9], Box: new FVector(2600, 2600, 260), Offset: new FVector(300, 0, 140), Curl: [45, 40], Drag: 1, Fade: FNiagaraColorCurve.Make([[0, Lin(1, 1, 1)], [1, Lin(1, 1, 1)]], [[0, 0], [0.2, 1], [0.35, 0.2], [0.5, 1], [0.7, 0.3], [0.85, 1], [1, 0]]), Bounds: 4000 });
});
System('NS_Motes', (S) => {
  Emitter(S, { Name: 'Motes', Material: Mat.Add, Rate: 30, Life: [5, 8], Color: Lin(1.2, 1.05, 0.7, 0.7), Size: [2, 4], Box: new FVector(2400, 2400, 400), Offset: new FVector(300, 0, 200), Curl: [30, 30], Drag: 1, Bounds: 4000 });
});
System('NS_Mist', (S) => {
  Emitter(S, { Name: 'Mist', Material: Mat.Soft, Rate: 14, Life: [7, 10], Color: Lin(0.9, 0.93, 1, 0.16), Size: [500, 900], Box: new FVector(3600, 3600, 80), Offset: new FVector(500, 0, 80), Velocity: new FVector(0, 40, 0), Random: new FVector(20, 20, 4), Fade: FadeIO(0.3, 0.7), Bounds: 4000 });
});
System('NS_Embers', (S) => {
  Emitter(S, { Name: 'Embers', Material: Mat.Add, Rate: 24, Life: [1.5, 2.8], Color: Lin(3, 1.1, 0.25, 1), ColorMax: Lin(3.5, 1.8, 0.4, 1), Size: [2, 4], Sphere: 40, Velocity: new FVector(0, 0, 120), Random: new FVector(40, 40, 40), Curl: [80, 60], Bounds: 600 });
});
System('NS_ShrineFlame', (S) => {
  Emitter(S, { Name: 'Flame', Material: Mat.Add, Rate: 60, Life: [0.6, 1.1], Color: Lin(0.8, 1.6, 3.2, 1), ColorMax: Lin(1.6, 2.4, 3.6, 1), Size: [22, 38], Sphere: 14, Velocity: new FVector(0, 0, 130), Random: new FVector(10, 10, 30), Curl: [50, 70], Grow: FRichCurve.Make([0, 0.6], [0.3, 1], [1, 0.2]), Bounds: 500 });
  Emitter(S, { Name: 'Sparks', Material: Mat.Add, Rate: 14, Life: [1.2, 2], Color: Lin(1.5, 2.5, 3.5, 1), Size: [2, 4], Sphere: 30, Velocity: new FVector(0, 0, 160), Random: new FVector(50, 50, 40), Curl: [90, 50] });
});
// battle + feedback bursts (one-shot)
const burst = (Name: string, Color: FLinearColor, ColorMax: FLinearColor, Count = 40, Speed: [number, number] = [250, 560], Extra?: (S: UNiagaraSystem) => void) =>
  System(Name, (S) => {
    Emitter(S, { Name: 'Sparks', Material: Mat.Spark, Once: true, Burst: Count, Life: [0.35, 0.8], Color, ColorMax, Size: { Min: [2, 10], Max: [3.5, 22] }, Sphere: 12, FromPoint: Speed, Gravity: 600, Drag: 1.5, Stretch: true, Bounds: 800 });
    Emitter(S, { Name: 'Glow', Material: Mat.Add, Once: true, Burst: 3, Life: [0.25, 0.4], Color, Size: [90, 150], Grow: FRichCurve.Make([0, 0.3], [1, 1.4]), Fade: FNiagaraColorCurve.Make([[0, Lin(1, 1, 1)], [1, Lin(1, 1, 1)]], [[0, 1], [1, 0]]) });
    Extra?.(S);
  });
burst('NS_HitPhysical', Lin(3, 2.6, 2, 1), Lin(4, 3.4, 2.4, 1));
burst('NS_HitFire', Lin(4, 1.2, 0.2, 1), Lin(5, 2.6, 0.6, 1), 55, [250, 600], (S) =>
  Emitter(S, { Name: 'Flames', Material: Mat.Add, Once: true, Burst: 24, Life: [0.4, 0.9], Color: Lin(3, 0.9, 0.15, 1), ColorMax: Lin(3.5, 1.6, 0.3, 1), Size: [30, 60], Sphere: 30, Velocity: new FVector(0, 0, 200), Random: new FVector(80, 80, 60), Grow: FRichCurve.Make([0, 0.5], [0.3, 1], [1, 0.3]) }),
);
burst('NS_HitIce', Lin(1.4, 2.6, 4, 1), Lin(2.4, 3.4, 4.5, 1), 45, [200, 480], (S) =>
  Emitter(S, { Name: 'Frost', Material: Mat.Flake, Once: true, Burst: 30, Life: [0.8, 1.4], Color: Lin(1.6, 2.4, 3, 1), Size: [8, 14], Sphere: 40, FromPoint: [60, 180], Gravity: 120, Drag: 2 }),
);
burst('NS_HitStorm', Lin(2.4, 2, 4.5, 1), Lin(4, 4, 5, 1), 60, [400, 900]);
burst('NS_HitHoly', Lin(4, 3.4, 1.6, 1), Lin(4.5, 4.2, 3, 1), 40, [150, 400], (S) =>
  Emitter(S, { Name: 'Rise', Material: Mat.Add, Once: true, Burst: 26, Life: [0.8, 1.4], Color: Lin(3, 2.6, 1.2, 1), Size: [4, 8], Box: new FVector(120, 120, 20), Velocity: new FVector(0, 0, 260), Random: new FVector(20, 20, 60), Drag: 0.5 }),
);
burst('NS_HitShadow', Lin(1.6, 0.4, 2.6, 1), Lin(2.4, 0.8, 3.2, 1), 40, [150, 380], (S) =>
  Emitter(S, { Name: 'Smoke', Material: Mat.Soft, Once: true, Burst: 14, Life: [0.7, 1.2], Color: Lin(0.12, 0.02, 0.2, 0.8), Size: [50, 90], Sphere: 40, FromPoint: [40, 120], Drag: 2, Grow: FRichCurve.Make([0, 0.5], [1, 1.5]) }),
);
burst('NS_Break', Lin(4.5, 3.6, 1.2, 1), Lin(5, 4.5, 2.5, 1), 90, [450, 1000]);
System('NS_Heal', (S) => {
  Emitter(S, { Name: 'Rise', Material: Mat.Add, Once: true, Burst: 40, Life: [0.9, 1.5], Color: Lin(0.8, 3, 1.4, 1), ColorMax: Lin(1.8, 3.5, 2.2, 1), Size: [4, 9], Box: new FVector(110, 110, 10), Velocity: new FVector(0, 0, 220), Random: new FVector(20, 20, 60), Drag: 0.6, Curl: [40, 40] });
});
System('NS_LevelUp', (S) => {
  Emitter(S, { Name: 'Rise', Material: Mat.Add, Once: true, Burst: 70, Life: [1, 1.8], Color: Lin(3.5, 2.8, 1, 1), ColorMax: Lin(4, 3.6, 2, 1), Size: [4, 9], Box: new FVector(80, 80, 10), Velocity: new FVector(0, 0, 340), Random: new FVector(40, 40, 80), Drag: 0.8, Curl: [60, 40] });
});
System('NS_Aura', (S) => {
  Emitter(S, { Name: 'Aura', Material: Mat.Add, Rate: 40, Life: [0.8, 1.4], Color: Lin(0.6, 1.4, 3.2, 1), ColorMax: Lin(1.8, 0.4, 2.8, 1), Size: [20, 40], Box: new FVector(160, 160, 20), Velocity: new FVector(0, 0, 160), Random: new FVector(20, 20, 40), Curl: [60, 60], Grow: FRichCurve.Make([0, 1], [1, 0.2]), Bounds: 800 });
});
System('NS_Dust', (S) => {
  Emitter(S, { Name: 'Dust', Material: Mat.Soft, Once: true, Burst: 10, Life: [0.5, 0.9], Color: Lin(0.75, 0.68, 0.56, 0.45), Size: [30, 60], Sphere: 20, FromPoint: [60, 140], Drag: 3, Grow: FRichCurve.Make([0, 0.6], [1, 1.6]) });
});
System('NS_Sparkle', (S) => {
  Emitter(S, { Name: 'Glint', Material: Mat.Add, Rate: 6, Life: [0.6, 1.0], Color: Lin(3, 2.6, 1.4, 1), Size: [6, 12], Sphere: 30, Velocity: new FVector(0, 0, 40), Random: new FVector(10, 10, 10), Fade: FNiagaraColorCurve.Make([[0, Lin(1, 1, 1)], [1, Lin(1, 1, 1)]], [[0, 0], [0.5, 1], [1, 0]]), Bounds: 300 });
});

// ---- layout data for the game ------------------------------------------------------------------------------------------------
fs.writeFileSync(
  path.join(DATA, 'Sprites.json'),
  JSON.stringify({ '// about': 'Generated by Tools/Generator/Sprites.ts — sprite sheet layouts. Do not edit by hand.', Sheets, Fx: { Tex: FxSheet._AssetPath, Cell: FX_CELL, Cols: FX_FRAMES, Rows: FxCount, Effects: FxRows } }, null, 1) + '\n',
);
console.log(`portraits: ${Object.keys(Portraits).length}, effects: ${FxCount}`);
