/**
 * Level builder of the game world (adapted from the engine's nature-sample builder): one map = a 1009² landscape of 1 m quads
 * on a height field, the same field continued as a coarser mesh to the horizon, a sky atmosphere with volumetric clouds and
 * volumetric height fog (the day / night cycle of the game moves the sun), post processing, foliage (one Instanced Foliage
 * Actor, payload file), several water sheets with invisible walls where they get deep, invisible walls at the borders.
 */
import zlib from 'node:zlib';
import {
  ADirectionalLight,
  AExponentialHeightFog,
  AInstancedFoliageActor,
  ALandscape,
  APlayerStart,
  APostProcessVolume,
  ASkyAtmosphere,
  ASkyLight,
  AVolumetricCloud,
  ASphereReflectionCapture,
  AssetRegistry,
  AStaticMeshActor,
  ComputeLandscapeSizing,
  EAutoExposureMethod,
  ECollisionChannel,
  ECollisionResponse,
  EncodeFoliagePayloadSync,
  EncodeLandscapePayloadSync,
  EWorldType,
  FActorSpawnParameters,
  FInt32Interval,
  FLandscapeEditorLayerSettings,
  FLinearColor,
  FRotator,
  FTransform,
  FVector,
  GetFoliagePayloadFileName,
  GetLandscapePayloadFileName,
  MakeLandscapeHeights,
  NormalizeWeightsAt,
  SerializeLevel,
  UFoliageType_InstancedStaticMesh,
  ULandscapeLayerInfoObject,
  UPrimitiveComponent,
  UStaticMesh,
  UWorld,
  type UMaterialInterface,
} from '@undot/core';
import { At, FSampleKit, InstancedActor, Spawn } from './Kit';
import { farRange, waterSheet } from './nature/models.mjs';
import { clamp, mix } from './toon/noise.mjs';
import type { Geo } from './toon/glb.mjs';

/** 8 × 8 components of 2 × 2 sections of 63 quads of 1 m: 1008 m. */
export const SIZE = 1009;
export const EDGE = (SIZE - 1) / 2;
/** The terrain mesh around it: up to ±2016 m in 18 m steps. */
export const FAR = 2016;
const FAR_CELL = 18;

export interface FNatureMapSettings {
  Name: string;
  /** Height (m) anywhere; the landscape and the far mesh both read it. */
  Height: (X: number, Y: number) => number;
  LandscapeMaterial: UMaterialInterface;
  FarMaterial: UMaterialInterface;
  Layers: string[];
  /** Weights 0..1 of every layer but the first (it takes what is left), painted in order over each other. */
  Weights: (X: number, Y: number, Z: number, Slope: number) => number[];
  Sun: { Pitch: number; Yaw: number; Color: FLinearColor; Intensity: number };
  SkyIntensity: number;
  Ground: FLinearColor;
  Fog: { Color: FLinearColor; Density: number; Falloff: number; Start: number; Max: number; Z: number; Volumetric?: boolean };
  Clouds?: { Coverage: number; Density: number; Bottom: number; Height: number };
  Post: Record<string, unknown>;
  Start: { X: number; Y: number; Yaw: number };
}

export class FWorldLevel {
  readonly World: UWorld;
  readonly Map: string;
  readonly Heights = new Float32Array(SIZE * SIZE);
  private readonly Landscape: ALandscape;
  private readonly Foliage: AInstancedFoliageActor;

  constructor(
    readonly Kit: FSampleKit,
    readonly S: FNatureMapSettings,
  ) {
    this.Map = `${Kit.Root}/Maps/${S.Name}`;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) this.Heights[y * SIZE + x] = S.Height(x - EDGE, y - EDGE);
    const World = (this.World = UWorld.CreateWorld(EWorldType.Editor, S.Name));
    World.MapName = this.Map;
    this.Lighting();
    this.Landscape = this.MakeLandscape();
    // the horizon
    const Far = farRange((X: number, Z: number) => this.FarZ(X, Z), FAR, EDGE, FAR_CELL) as Geo[];
    Far.forEach((Geo, i) => this.Place(`FarTerrain_${i}`, Kit.Mesh(`Meshes/SM_${S.Name}_Far${i}`, [{ Geo, Material: S.FarMaterial, Slot: 'terrain' }]), 0, 0, 0, { bCollide: false, bShadow: false, Folder: 'Scenery' }));
    const p = new FActorSpawnParameters();
    p.bTransient = false;
    p.Name = 'InstancedFoliageActor';
    this.Foliage = World.SpawnActor(AInstancedFoliageActor, new FVector(), new FRotator(), p)!;
    this.Foliage.SetActorLabel('Foliage');
    this.Foliage.FoliageGuid = Kit.Guid(`${S.Name}:Foliage`);
    const { X, Y, Yaw } = S.Start;
    Spawn(World, APlayerStart, 'PlayerStart', new FVector(X * 100, Y * 100, this.Z(X, Y) * 100 + 110), new FRotator(0, Yaw, 0));
    // the world ends a little before the landscape does
    const E = EDGE - 14;
    this.Walls('WorldBorder', [At(E * 100, 0, 5000, 0, [4, E * 2, 400]), At(-E * 100, 0, 5000, 0, [4, E * 2, 400]), At(0, E * 100, 5000, 0, [E * 2, 4, 400]), At(0, -E * 100, 5000, 0, [E * 2, 4, 400])]);
  }

  /** Landscape height (m), bilinear. */
  Z(X: number, Y: number): number {
    const gx = clamp(X + EDGE, 0, SIZE - 1.001);
    const gy = clamp(Y + EDGE, 0, SIZE - 1.001);
    const x = Math.floor(gx);
    const y = Math.floor(gy);
    const i = y * SIZE + x;
    const H = this.Heights;
    return mix(mix(H[i], H[i + 1], gx - x), mix(H[i + SIZE], H[i + SIZE + 1], gx - x), gy - y);
  }
  Slope(X: number, Y: number): number {
    return Math.hypot(this.Z(X + 1.5, Y) - this.Z(X - 1.5, Y), this.Z(X, Y + 1.5) - this.Z(X, Y - 1.5)) / 3;
  }
  private FarZ(X: number, Y: number): number {
    return Math.max(Math.abs(X), Math.abs(Y)) <= EDGE ? this.Z(X, Y) : this.S.Height(X, Y);
  }

  private Lighting(): void {
    const { World, S } = this;
    const Sun = Spawn(World, ADirectionalLight, 'DirectionalLight', new FVector(0, 0, 30000), new FRotator(S.Sun.Pitch, S.Sun.Yaw, 0), 'Lighting').LightComponent;
    Sun.SetLightColor(S.Sun.Color);
    Sun.Intensity = S.Sun.Intensity;
    Sun.DynamicShadowDistanceMovableLight = 20000;
    Spawn(World, ASkyAtmosphere, 'SkyAtmosphere', new FVector(), new FRotator(), 'Lighting');
    const Sky = Spawn(World, ASkyLight, 'SkyLight', new FVector(0, 0, 30000), new FRotator(), 'Lighting').LightComponent;
    Sky.Intensity = S.SkyIntensity;
    Sky.LowerHemisphereColor = S.Ground;
    const Fog = Spawn(World, AExponentialHeightFog, 'ExponentialHeightFog', new FVector(0, 0, S.Fog.Z * 100), new FRotator(), 'Lighting').Component;
    Fog.FogDensity = S.Fog.Density;
    Fog.FogHeightFalloff = S.Fog.Falloff;
    Fog.FogInscatteringLuminance = S.Fog.Color;
    Fog.FogMaxOpacity = S.Fog.Max;
    Fog.StartDistance = S.Fog.Start * 100;
    Fog.bEnableVolumetricFog = !!S.Fog.Volumetric;
    Fog.VolumetricFogDistance = 9000;
    Fog.VolumetricFogScatteringDistribution = 0.45;
    if (S.Clouds) {
      const C = Spawn(World, AVolumetricCloud, 'VolumetricCloud', new FVector(), new FRotator(), 'Lighting').VolumetricCloudComponent;
      C.CloudCoverage = S.Clouds.Coverage;
      C.CloudDensity = S.Clouds.Density;
      C.LayerBottomAltitude = S.Clouds.Bottom;
      C.LayerHeight = S.Clouds.Height;
    }
    const PP = Spawn(World, APostProcessVolume, 'PostProcessVolume', new FVector(), new FRotator(), 'Lighting');
    PP.bUnbound = true;
    const Settings: Record<string, unknown> = { AutoExposureMethod: EAutoExposureMethod.AEM_Manual, AutoExposureBias: 0.45, ToneCurveAmount: 1, BloomIntensity: 0.5, VignetteIntensity: 0.3, AmbientOcclusionIntensity: 0.6, AmbientOcclusionRadius: 120, ScreenSpaceReflectionIntensity: 100, ScreenSpaceReflectionQuality: 60, ...S.Post };
    for (const [k, v] of Object.entries(Settings)) Object.assign(PP.Settings, { [`bOverride_${k}`]: true, [k]: v });
  }
  /** A sphere reflection capture: what reflections (and the ambient light) see where the screen doesn't show it. */
  Capture(X: number, Y: number, Z: number, Radius: number): void {
    const a = Spawn(this.World, ASphereReflectionCapture, 'SphereReflectionCapture', new FVector(X * 100, Y * 100, Z * 100), new FRotator(), 'Lighting');
    a.CaptureComponent.InfluenceRadius = Radius * 100;
    a.CaptureComponent.Brightness = 1.2;
    a.CaptureComponent.CaptureGuid = this.Kit.Guid(`${this.S.Name}:Capture:${X},${Y},${Z}`); // stable across regenerations
  }

  private MakeLandscape(): ALandscape {
    const { World, S, Kit } = this;
    const Sizing = { QuadsPerSection: 63, SectionsPerComponent: 2, ComponentCountX: 8, ComponentCountY: 8 };
    const R = ComputeLandscapeSizing(Sizing);
    if (R.ResolutionX !== SIZE) throw new Error(`landscape size ${R.ResolutionX}`);
    const p = new FActorSpawnParameters();
    p.bTransient = false;
    p.bDeferConstruction = true;
    p.Name = 'Landscape';
    // Z scale 200: ±512 m of range
    const L = World.SpawnActor(ALandscape, new FTransform(new FRotator(), new FVector(-EDGE * 100, -EDGE * 100, 0), new FVector(100, 100, 200)), p) as ALandscape;
    L.SetActorLabel('Landscape');
    L.LandscapeMaterial = S.LandscapeMaterial;
    const Colors = [new FLinearColor(0.7, 0.6, 0.3, 1), new FLinearColor(0.3, 0.5, 0.2, 1), new FLinearColor(0.6, 0.3, 0.2, 1), new FLinearColor(0.3, 0.4, 0.6, 1), new FLinearColor(0.5, 0.5, 0.5, 1)];
    const Infos = S.Layers.map((n, i) => Kit.Save(Object.assign(Kit.NewAsset(ULandscapeLayerInfoObject, `${this.Map}_sharedAssets/${n}_LayerInfo`), { LayerName: n, LayerUsageDebugColor: Colors[i % 5] })));
    L.EditorLayerSettings = Infos.map((i) => new FLandscapeEditorLayerSettings(i));
    const D = L.InitializeLandscape(Sizing, MakeLandscapeHeights(SIZE, SIZE, (x, y) => this.Heights[y * SIZE + x] / 2));
    L.LandscapeGuid = Kit.Guid(`${S.Name}:Landscape`);
    World.FinishSpawningActor(L);
    const W = S.Layers.map((n) => D.AddLayer(n));
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const i = y * SIZE + x;
        const X = x - EDGE;
        const Y = y - EDGE;
        const w = S.Weights(X, Y, this.Heights[i], this.Slope(X, Y));
        let Left = 1;
        for (let k = w.length - 1; k >= 0; k--) {
          W[k + 1].Weights[i] = Math.round(w[k] * Left * 255);
          Left *= 1 - w[k];
        }
        W[0].Weights[i] = Math.max(0, 255 - W.slice(1).reduce((s, l) => s + l.Weights[i], 0));
        NormalizeWeightsAt(D, i, null);
      }
    return L;
  }

  Place(Name: string, Mesh: UStaticMesh, X: number, Y: number, Z: number, O: { Yaw?: number; Scale?: number; bCollide?: boolean; bShadow?: boolean; Folder?: string } = {}): AStaticMeshActor {
    const a = Spawn(this.World, AStaticMeshActor, Name, new FVector(X * 100, Y * 100, Z * 100), new FRotator(0, O.Yaw ?? 0, 0), O.Folder ?? 'Props');
    a.StaticMeshComponent.SetStaticMesh(Mesh);
    if (O.Scale) a.SetActorScale3D(new FVector(O.Scale, O.Scale, O.Scale));
    if (O.bCollide === false) a.StaticMeshComponent.SetCollisionProfileName('NoCollision');
    if (O.bShadow === false) a.StaticMeshComponent.CastShadow = false;
    return a;
  }

  FoliageType(Name: string, Mesh: UStaticMesh, Cull: number, ShadowCull: number, bCollide = false): UFoliageType_InstancedStaticMesh {
    const F = this.Kit.NewAsset(UFoliageType_InstancedStaticMesh, `Foliage/FT_${Name}`);
    F.Mesh = Mesh;
    if (!bCollide) F.CollisionProfileName = 'NoCollision';
    F.CullDistance = new FInt32Interval(Math.round(Cull * 85), Cull * 100);
    F.CastShadow = ShadowCull > 0;
    F.ShadowCullDistance = ShadowCull * 100;
    F.Density = 1;
    return this.Kit.Save(F);
  }
  /** Adds one instance (metres); `Sink` = how deep the pivot goes into the ground. */
  Plant(Type: UFoliageType_InstancedStaticMesh, X: number, Y: number, Yaw: number, S: number, Sink = 0.1, Tall = 1): void {
    this.Foliage.GetFoliageInfo(Type, true)!.Add({ Location: new FVector(X * 100, Y * 100, (this.Z(X, Y) - Sink) * 100), Rotation: new FRotator(0, Yaw, 0).Quaternion(), Scale: new FVector(S, S, S * Tall) });
  }

  /** The water at height `Level` (m) and the walls that keep the player out of it, opened along the crossings (piers, bridges). */
  Water(Level: number, Material: UMaterialInterface, Cell: number, Crossings: { X: number; Y: number; Yaw: number; Length: number; Half: number; bBridge?: boolean }[], Inside: (X: number, Y: number) => boolean = () => true, Name = 'Water', bWalls = true): void {
    const Depth = (X: number, Y: number) => (Inside(X, Y) ? Level - this.Z(X, Y) : -99);
    const Mesh = this.Kit.Mesh(`Meshes/SM_${this.S.Name}_${Name}`, [{ Geo: waterSheet(EDGE, Cell, Depth), Material, Slot: 'water' }]);
    this.Place(Name, Mesh, 0, 0, Level, { bCollide: false, bShadow: false, Folder: 'Scenery' });
    if (!bWalls) return;
    const W = 3;
    const N = Math.floor((EDGE * 2) / W);
    const Deep = (cx: number, cy: number) => {
      const X = cx * W - EDGE;
      const Y = cy * W - EDGE;
      return Math.min(Depth(X, Y), Depth(X + W, Y), Depth(X, Y + W), Depth(X + W, Y + W)) > 0.8;
    };
    const Dirs = Crossings.map((C) => ({ ...C, Dx: Math.cos((C.Yaw * Math.PI) / 180), Dy: Math.sin((C.Yaw * Math.PI) / 180) }));
    const Edge = (cx: number, cy: number) => {
      if (!Deep(cx, cy)) return false;
      let bShore = false;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) bShore ||= !Deep(cx + a, cy + b);
      const X = (cx + 0.5) * W - EDGE;
      const Y = (cy + 0.5) * W - EDGE;
      return bShore && !Dirs.some((C) => Math.abs((X - C.X) * -C.Dy + (Y - C.Y) * C.Dx) < C.Half + 2.2 && (X - C.X) * C.Dx + (Y - C.Y) * C.Dy > -4 && (X - C.X) * C.Dx + (Y - C.Y) * C.Dy < C.Length + 4);
    };
    const T: FTransform[] = [];
    const Zc = (Level + 2) * 100;
    for (let cy = 0; cy < N; cy++)
      for (let cx = 0; cx < N; cx++) {
        if (!Edge(cx, cy)) continue;
        const From = cx;
        while (cx + 1 < N && Edge(cx + 1, cy)) cx++;
        T.push(At((((From + cx + 1) / 2) * W - EDGE) * 100, ((cy + 0.5) * W - EDGE) * 100, Zc, 0, [(cx - From + 1) * W, W, 12]));
      }
    for (const C of Dirs) {
      const Put = (Along: number, Side: number, L: number, B: number) => T.push(At((C.X + C.Dx * Along - C.Dy * Side) * 100, (C.Y + C.Dy * Along + C.Dx * Side) * 100, Zc, C.Yaw, [L, B, 12]));
      for (const s of [-1, 1]) Put(C.Length / 2 + (C.bBridge ? 0 : 2), s * (C.Half + 1.5), C.Length - (C.bBridge ? 3 : 1), 3);
      if (!C.bBridge) Put(C.Length + 1.5, 0, 3, C.Half * 2 + 1);
    }
    this.Walls(`${Name}Walls`, T);
  }

  Walls(Name: string, T: FTransform[]): void {
    const a = InstancedActor(this.World, Name, new FVector(), 'Scenery', [{ Mesh: AssetRegistry.LoadObject(UStaticMesh, '/Engine/BasicShapes/Cube')!, T, bCollide: true, bNoShadow: true }]);
    for (const c of a.GetComponentsByClass(UPrimitiveComponent)) {
      c.SetCollisionProfileName('InvisibleWall');
      c.SetCollisionResponseToChannel(ECollisionChannel.ECC_Camera, ECollisionResponse.ECR_Ignore);
      c.SetVisibility(false);
    }
    a.SetActorHiddenInGame(true);
  }

  /** Writes the map and its payloads; `Records` = actors of project Source classes (not loaded in this process), by class path. */
  Save(Records: Record<string, unknown>[] = []): number {
    const { Kit, World, S } = this;
    const Folder = `${Kit.FileOf(`${Kit.Root}/Maps`, '')}`;
    const Deflate = (b: Uint8Array) => new Uint8Array(zlib.deflateSync(b, { level: 9 }));
    const LP = GetLandscapePayloadFileName(S.Name, this.Landscape.LandscapeGuid);
    Kit.WriteText(`${Folder}/${LP}`, EncodeLandscapePayloadSync(this.Landscape.GetLandscapeData()!, Deflate));
    const FP = GetFoliagePayloadFileName(S.Name, this.Foliage.FoliageGuid);
    Kit.WriteText(`${Folder}/${FP}`, EncodeFoliagePayloadSync(this.Foliage.GetFoliageData()!, Deflate));
    const Level = SerializeLevel(World, Kit.Guid(`Map:${S.Name}`));
    Level.Payloads = [LP, FP];
    Level.Actors.push(...(Records as never[]));
    Kit.WriteText(`${Folder}/${S.Name}.umap.json`, JSON.stringify(Level, null, 2) + '\n');
    let n = 0;
    for (const I of this.Foliage.GetFoliageData()!.Infos.values()) n += I.Count;
    return n;
  }
}
