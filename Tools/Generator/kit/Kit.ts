/**
 * Shared helpers of the sample generators: a writer for one sample folder (assets with stable GUIDs, payload files),
 * painted textures, static meshes from the toon geometry builders, material graphs written as Custom nodes (the HLSL is
 * readable in the Material Editor), instances, foliage / grass types, actors.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  AActor,
  AssetRegistry,
  ECustomMaterialOutputType,
  EComponentMobility,
  EMaterialShadingModel,
  FActorSpawnParameters,
  FBoxSphereBounds,
  FCustomInput,
  FKAggregateGeom,
  FLinearColor,
  FRotator,
  FScalarParameterValue,
  FStaticMaterial,
  FTextureParameterValue,
  FTransform,
  FVector,
  FVectorParameterValue,
  NewObject,
  TextureAddress,
  TextureFilter,
  TextureMipGenSettings,
  UHierarchicalInstancedStaticMeshComponent,
  UMaterial,
  UMaterialExpression,
  UMaterialExpressionCameraVectorWS,
  UMaterialExpressionCollectionParameter,
  UMaterialParameterCollection,
  UMaterialExpressionCustom,
  UMaterialExpressionDepthFade,
  UMaterialExpressionLandscapeLayerSample,
  UMaterialExpressionScalarParameter,
  UMaterialExpressionTextureCoordinate,
  UMaterialExpressionTextureObjectParameter,
  UMaterialExpressionTime,
  UMaterialExpressionVectorParameter,
  UMaterialExpressionVertexNormalWS,
  UMaterialExpressionWorldPosition,
  UMaterialInstanceConstant,
  UStaticMesh,
  UTexture2D,
  UWorld,
  type ConcreteConstructor,
  type EMaterialProperty,
  type UMaterialInterface,
  type UObject,
} from '@undot/core';
import { writeGLB, type Geo } from './toon/glb.mjs';
import type { Img } from './toon/image.mjs';

/** sRGB colour (what a painter picks) → linear colour of a material parameter. */
export function Srgb(R: number, G: number, B: number, A = 1): FLinearColor {
  const f = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return new FLinearColor(f(R), f(G), f(B), A);
}

/** Expression graph of one material: every call adds a node (laid out in columns: inputs left, code right). */
export class FGraph {
  /**
   * The game's world parameter collection (sun direction / colour, night, wetness, snow cover) — set by the generator before
   * any material is built; Sun() / SunColor() / World() read it (else plain parameters with the given defaults).
   */
  static Collection: UMaterialParameterCollection | null = null;
  private Row = 0;
  private CustomRow = 0;
  private readonly Shared = new Map<string, UMaterialExpression>();
  constructor(readonly M: UMaterial) {}
  Add<T extends UMaterialExpression>(Class: ConcreteConstructor<T>, Setup?: (e: T) => void): T {
    const e = this.M.CreateExpression(Class, -1300, -400 + this.Row++ * 130);
    Setup?.(e);
    return e;
  }
  private Once<T extends UMaterialExpression>(Key: string, Class: ConcreteConstructor<T>, Setup?: (e: T) => void): T {
    let e = this.Shared.get(Key) as T | undefined;
    if (!e) this.Shared.set(Key, (e = this.Add(Class, Setup)));
    return e;
  }
  Uv = (i = 0) => this.Once(`uv${i}`, UMaterialExpressionTextureCoordinate, (e) => (e.CoordinateIndex = i));
  WorldPosition = () => this.Once('wp', UMaterialExpressionWorldPosition);
  Normal = () => this.Once('n', UMaterialExpressionVertexNormalWS);
  Camera = () => this.Once('cam', UMaterialExpressionCameraVectorWS);
  Time = () => this.Once('t', UMaterialExpressionTime);
  Scalar(Name: string, Value: number, Group = 'Toon'): UMaterialExpression {
    return this.Add(UMaterialExpressionScalarParameter, (e) => Object.assign(e, { ParameterName: Name, DefaultValue: Value, Group }));
  }
  Vector(Name: string, Value: FLinearColor, Group = 'Toon'): UMaterialExpression {
    return this.Add(UMaterialExpressionVectorParameter, (e) => Object.assign(e, { ParameterName: Name, DefaultValue: Value, Group }));
  }
  Texture(Name: string, T: UTexture2D): UMaterialExpression {
    return this.Add(UMaterialExpressionTextureObjectParameter, (e) => Object.assign(e, { ParameterName: Name, Texture: T, Group: 'Textures' }));
  }
  /** 0 at the opaque surface behind a translucent pixel … 1 when it is `Distance` cm or more away. */
  Depth(Distance: number): UMaterialExpression {
    return this.Add(UMaterialExpressionDepthFade, (e) => (e.FadeDistanceDefault = Distance));
  }
  /** Weight of a landscape layer. */
  Layer(Name: string): UMaterialExpression {
    return this.Add(UMaterialExpressionLandscapeLayerSample, (e) => (e.ParameterName = Name));
  }
  /** A Custom node of `N` components; `Inputs` = pin name → expression (or [expression, output index], e.g. 5 = RGBA of a vector parameter). */
  Custom(Description: string, N: 1 | 2 | 3 | 4, Code: string, Inputs: Record<string, UMaterialExpression | [UMaterialExpression, number]>): UMaterialExpression {
    const c = this.M.CreateExpression(UMaterialExpressionCustom, -620 + (this.CustomRow % 2) * 260, -400 + this.CustomRow++ * 230);
    c.Description = Description;
    c.Code = Code.trim();
    c.OutputType = `CMOT_Float${N}` as ECustomMaterialOutputType;
    c.Inputs = Object.keys(Inputs).map((InputName) => Object.assign(new FCustomInput(), { InputName }));
    for (const [k, e] of Object.entries(Inputs)) {
      if (Array.isArray(e)) this.M.ConnectExpression(e[0], e[1], c, k);
      else this.M.ConnectExpression(e, 0, c, k);
    }
    return c;
  }
  /** A parameter of the world collection (vector: rgba, scalar: x). */
  World(Name: string, Fallback: FLinearColor | number): UMaterialExpression {
    const C = FGraph.Collection;
    if (!C) return typeof Fallback === 'number' ? this.Scalar(Name, Fallback, 'World') : this.Vector(Name, Fallback, 'World');
    return this.Once(`mpc:${Name}`, UMaterialExpressionCollectionParameter, (e) => {
      e.Collection = C;
      e.ParameterName = Name;
      e.ParameterId = [...C.ScalarParameters, ...C.VectorParameters].find((p) => p.ParameterName === Name)?.Id ?? '';
    });
  }
  /** Direction towards the sun (or moon) in world space. */
  Sun = (Fallback: FLinearColor) => this.World('SunDirection', Fallback);
  SunColor = (Fallback: FLinearColor) => this.World('SunColor', Fallback);
  Out(e: UMaterialExpression, Property: EMaterialProperty): void {
    this.M.ConnectMaterialProperty(e, 0, Property);
  }
}

export interface FMeshPart {
  Geo: Geo;
  Material: UMaterialInterface;
  Slot: string;
}

export class FSampleKit {
  constructor(
    readonly Id: string,
    readonly Dir: string,
    readonly Root: string,
  ) {}
  Guid(Seed: string): string {
    return crypto.createHash('md5').update(`${this.Id}:${Seed}`).digest('hex');
  }
  WriteText(Rel: string, Text: string | Buffer | Uint8Array): void {
    const File = path.join(this.Dir, Rel);
    fs.mkdirSync(path.dirname(File), { recursive: true });
    fs.writeFileSync(File, Text);
  }
  FileOf(PackagePath: string, Ext: string): string {
    return `Content/${PackagePath.replace(/^\/Game\//, '')}${Ext}`;
  }
  /** New asset; a path that doesn't start with '/' is below the sample's content root. */
  NewAsset<T extends UObject>(Class: ConcreteConstructor<T>, Path: string): T {
    const PackagePath = Path.startsWith('/') ? Path : `${this.Root}/${Path}`;
    const o = NewObject(null, Class, PackagePath.slice(PackagePath.lastIndexOf('/') + 1));
    o._AssetGuid = this.Guid(PackagePath);
    o._AssetPath = PackagePath;
    return o;
  }
  /** Writes a map (level file) made from a world's actors and registers it. Returns its GUID. */
  SaveMap(Path: string, Json: { Actors?: unknown[] } & Record<string, unknown>): string {
    const PackagePath = Path.startsWith('/') ? Path : `${this.Root}/${Path}`;
    const Guid = this.Guid(PackagePath);
    const File = this.FileOf(PackagePath, '.umap.json');
    this.WriteText(File, JSON.stringify({ ...Json, Guid }, null, 2) + '\n');
    AssetRegistry.AddOrUpdate({ Guid, PackagePath, Class: 'World', File } as never);
    return Guid;
  }
  /** Writes the asset file and registers it, so references resolve in this process. */
  Save<T extends UObject>(Asset: T, Extra: Record<string, unknown> = {}): T {
    const Serialized = AssetRegistry.SerializeAsset(Asset);
    this.WriteText(this.FileOf(Asset._AssetPath!, '.uasset.json'), JSON.stringify({ ...Serialized, ...Extra }, null, 2) + '\n');
    AssetRegistry.AddOrUpdate({ Guid: Asset._AssetGuid!, PackagePath: Asset._AssetPath!, Class: Serialized.Class, File: this.FileOf(Asset._AssetPath!, '.uasset.json'), Json: Serialized, ...(Extra.Payload ? { Payload: `${path.posix.dirname(this.FileOf(Asset._AssetPath!, ''))}/${Extra.Payload}` } : {}) } as never);
    return Asset;
  }

  Texture(Path: string, Image: Img | { w: number; h: number; png(): Buffer }, Options: { bClamp?: boolean; bLinear?: boolean; bPixel?: boolean } = {}): UTexture2D {
    const T = this.NewAsset(UTexture2D, Path);
    this.WriteText(this.FileOf(T._AssetPath!, '.png'), Image.png());
    T.ImportedSizeX = Image.w;
    T.ImportedSizeY = Image.h;
    T.AddressX = T.AddressY = Options.bClamp ? TextureAddress.TA_Clamp : TextureAddress.TA_Wrap;
    if (Options.bLinear) T.SRGB = false;
    if (Options.bPixel) {
      // pixel art: nearest texels, no mips (a sheet's cells would bleed into each other)
      T.Filter = TextureFilter.TF_Nearest;
      T.MipGenSettings = TextureMipGenSettings.TMGS_NoMipmaps;
    }
    return this.Save(T, { Payload: `${T.GetName()}.png` });
  }

  /** A graph material: `Build` adds the nodes. Throws when it doesn't compile. */
  Material(Path: string, Setup: Partial<UMaterial>, Build: (G: FGraph) => void): UMaterial {
    const M = this.NewAsset(UMaterial, Path);
    M.MaterialGraphVersion = 1;
    M.ShadingModel = EMaterialShadingModel.MSM_Toon;
    Object.assign(M, Setup);
    Build(new FGraph(M));
    // stable expression ids (regenerating rewrites nothing); connections follow
    const Ids = new Map<string, string>();
    M.Expressions.forEach((e, i) => {
      const g = this.Guid(`${M._AssetPath}:${i}`);
      Ids.set(e.MaterialExpressionGuid, g);
      e.MaterialExpressionGuid = g;
    });
    for (const c of M.Connections) {
      c.OutputExpression = Ids.get(c.OutputExpression) ?? c.OutputExpression;
      if (c.InputExpression) c.InputExpression = Ids.get(c.InputExpression) ?? c.InputExpression;
    }
    M._MarkChanged();
    const r = M.GetCompiledMaterial();
    if (!r.bSuccess) throw new Error(`${Path}: ${r.Errors.map((e) => e.Message).join('; ')}`);
    return this.Save(M);
  }
  Instance(Path: string, Parent: UMaterialInterface, Values: Record<string, number | FLinearColor | UTexture2D>): UMaterialInstanceConstant {
    const I = this.NewAsset(UMaterialInstanceConstant, Path);
    I.Parent = Parent;
    for (const [ParameterName, ParameterValue] of Object.entries(Values)) {
      if (typeof ParameterValue === 'number') I.ScalarParameterValues.push(Object.assign(new FScalarParameterValue(), { ParameterName, ParameterValue }));
      else if (ParameterValue instanceof UTexture2D) I.TextureParameterValues.push(Object.assign(new FTextureParameterValue(), { ParameterName, ParameterValue }));
      else I.VectorParameterValues.push(Object.assign(new FVectorParameterValue(), { ParameterName, ParameterValue }));
    }
    return this.Save(I);
  }

  /** A static mesh with one slot per part (geometry in glTF space: metres, Y up, +Z = UE +Y). */
  Mesh(Path: string, Parts: FMeshPart[], Collision?: (G: FKAggregateGeom) => void): UStaticMesh {
    const M = this.NewAsset(UStaticMesh, Path);
    const Name = M.GetName();
    this.WriteText(
      this.FileOf(M._AssetPath!, '.glb'),
      writeGLB({ name: Name, meshes: [{ name: Name, primitives: Parts.map((p, i) => p.Geo.primitive(i)) }], materials: Parts.map((p) => ({ name: p.Slot })) }),
    );
    M.StaticMaterials = Parts.map((p) => Object.assign(new FStaticMaterial(), { MaterialSlotName: p.Slot, MaterialInterface: p.Material }));
    const mn = [Infinity, Infinity, Infinity];
    const mx = [-Infinity, -Infinity, -Infinity];
    for (const p of Parts)
      for (let i = 0; i < p.Geo.positions.length; i += 3)
        [0, 2, 1].forEach((k, a) => {
          const v = p.Geo.positions[i + k] * 100;
          mn[a] = Math.min(mn[a], v);
          mx[a] = Math.max(mx[a], v);
        });
    const E = new FVector((mx[0] - mn[0]) / 2, (mx[1] - mn[1]) / 2, (mx[2] - mn[2]) / 2);
    M.ExtendedBounds = new FBoxSphereBounds(new FVector((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2), E, E.Size());
    M.NumTriangles = Parts.reduce((n, p) => n + p.Geo.indices.length / 3, 0);
    M.NumVertices = Parts.reduce((n, p) => n + p.Geo.positions.length / 3, 0);
    M.bGenerateLightmapUVs = false;
    const G = new FKAggregateGeom();
    Collision?.(G);
    M.SimpleCollision = G;
    return this.Save(M, { Payload: `${Name}.glb` });
  }
}

// ---- level ------------------------------------------------------------------------------------------------------------------

export function Spawn<T extends AActor>(World: UWorld, Class: ConcreteConstructor<T>, Name: string, Location: FVector, Rotation = new FRotator(), Folder = ''): T {
  const p = new FActorSpawnParameters();
  p.bTransient = false;
  p.Name = Name;
  const a = World.SpawnActor(Class, Location, Rotation, p)!;
  a.SetActorLabel(Name);
  if (Folder) a.SetFolderPath(Folder);
  return a;
}

export interface FInstancedPart {
  Mesh: UStaticMesh;
  T: FTransform[];
  Materials?: UMaterialInterface[];
  bCollide?: boolean;
  bNoShadow?: boolean;
}
/** An actor whose components are hierarchical instanced meshes (one per mesh). */
export function InstancedActor(World: UWorld, Name: string, At: FVector, Folder: string, Parts: FInstancedPart[]): AActor {
  const a = Spawn(World, AActor, Name, At, new FRotator(), Folder);
  Parts.filter((P) => P.T.length).forEach((P, i) => {
    const c = a.AddComponentByClass(UHierarchicalInstancedStaticMeshComponent, false, undefined, i === 0 ? 'Root' : `Part${i}`);
    c.Mobility = EComponentMobility.Static;
    if (i === 0) a.SetActorLocation(At);
    c.SetStaticMesh(P.Mesh);
    if (P.Materials) c.OverrideMaterials = P.Materials;
    if (!P.bCollide) c.SetCollisionProfileName('NoCollision');
    if (P.bNoShadow) c.CastShadow = false;
    c.AddInstances(P.T, false, false);
  });
  return a;
}

export const At = (X: number, Y: number, Z: number, Yaw = 0, S: number | [number, number, number] = 1) =>
  new FTransform(new FRotator(0, Yaw, 0), new FVector(X, Y, Z), typeof S === 'number' ? new FVector(S, S, S) : new FVector(S[0], S[1], S[2]));
