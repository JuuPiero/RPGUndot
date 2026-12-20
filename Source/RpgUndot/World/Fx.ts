/**
 * Visual effects: pixel-art effect sheets (T_PixelFx: slashes, spells, circles, level-up…) drawn on camera-facing planes
 * from a pool, Niagara bursts (NS_Hit<Element>, NS_Break, NS_Heal, NS_LevelUp, NS_Dust…) and ground rings (target
 * markers). Everything is fire-and-forget: `fx.pixel('slash', x, y, z)`, `fx.burst('NS_HitFire', x, y, z)`.
 */
import {
  AActor,
  FLinearColor,
  FRotator,
  FVector,
  LoadObject,
  UCLASS,
  UMaterialInstanceDynamic,
  UMaterialInterface,
  UNiagaraComponent,
  UNiagaraFunctionLibrary,
  UNiagaraSystem,
  USceneComponent,
  UStaticMesh,
  UStaticMeshComponent,
  type UWorld,
} from '@undot/core';
import SpritesJson from '../Data/Sprites.json';
import type { Element } from '../Game/Types';

const FxData = (SpritesJson as unknown as { Fx: { Tex: string; Cell: number; Cols: number; Rows: number; Effects: Record<string, { Row: number; Add: boolean }> } }).Fx;
export const FX_NAMES = Object.keys(FxData.Effects);

@UCLASS()
export class APixelFx extends AActor {
  readonly Root: USceneComponent;
  readonly Quad: UStaticMeshComponent;
  Mid: UMaterialInstanceDynamic | null = null;
  Add = true;
  Row = 0;
  T = -1;
  Fps = 16;
  Frames = 8;
  Loop = false;
  Life = 0;
  readonly Cell = new FLinearColor(0, 0, 1, 1);
  private lastFrame = -1;
  constructor() {
    super();
    this.Root = this.CreateDefaultSubobject(USceneComponent, 'Root');
    this.RootComponent = this.Root;
    this.Quad = this.CreateDefaultSubobject(UStaticMeshComponent, 'Quad');
    this.Quad.SetupAttachment(this.Root);
    this.Quad.SetStaticMesh(LoadObject(UStaticMesh, '/Engine/BasicShapes/Plane'));
    this.Quad.SetCollisionProfileName('NoCollision');
    this.Quad.SetCastShadow(false);
    this.Quad.SetRelativeRotation(new FRotator(90, 0, 0));
  }
  Setup(add: boolean): void {
    this.Add = add;
    this.Mid = this.Quad.CreateDynamicMaterialInstance(0, LoadObject(UMaterialInterface, add ? '/Game/Frostbound/Fx/M_PixelFxAdd' : '/Game/Frostbound/Fx/M_PixelFx'));
    this.Cell.B = 1 / FxData.Cols;
    this.Cell.A = 1 / FxData.Rows;
  }
  Start(row: number, size: number, flip: boolean, tint: FLinearColor | null, intensity: number, loopFor = 0): void {
    this.Row = row;
    this.T = 0;
    this.Loop = loopFor > 0;
    this.Life = loopFor;
    this.lastFrame = -1;
    this.Quad.SetRelativeScale3D(new FVector(size, size, 1));
    this.Mid?.SetScalarParameterValue('Flip', flip ? 1 : 0);
    this.Mid?.SetVectorParameterValue('Tint', tint ?? new FLinearColor(1, 1, 1, 1));
    this.Mid?.SetScalarParameterValue('Intensity', intensity);
    this.Mid?.SetScalarParameterValue('Opacity', 1);
    this.Quad.SetVisibility(true);
  }
  /** Returns false once finished. */
  Step(dt: number): boolean {
    if (this.T < 0) return false;
    this.T += dt;
    let f = Math.floor(this.T * this.Fps);
    if (this.Loop) {
      f %= this.Frames;
      if (this.T >= this.Life) return this.Stop();
      const fade = Math.min(1, (this.Life - this.T) * 3);
      this.Mid?.SetScalarParameterValue('Opacity', fade);
    } else if (f >= this.Frames) return this.Stop();
    if (f !== this.lastFrame) {
      this.lastFrame = f;
      this.Cell.R = f;
      this.Cell.G = this.Row;
      this.Mid?.SetVectorParameterValue('Cell', this.Cell);
    }
    return true;
  }
  Stop(): boolean {
    this.T = -1;
    this.Quad.SetVisibility(false);
    return false;
  }
}

/** A thin glowing ground circle (M_GroundRing). */
@UCLASS()
export class AGroundRing extends AActor {
  readonly Quad: UStaticMeshComponent;
  Mid: UMaterialInstanceDynamic | null = null;
  constructor() {
    super();
    this.Quad = this.CreateDefaultSubobject(UStaticMeshComponent, 'Quad');
    this.RootComponent = this.Quad;
    this.Quad.SetStaticMesh(LoadObject(UStaticMesh, '/Engine/BasicShapes/Plane'));
    this.Quad.SetCollisionProfileName('NoCollision');
    this.Quad.SetCastShadow(false);
  }
  Init(color: FLinearColor, size: number, intensity = 2): void {
    if (!this.Mid) this.Mid = this.Quad.CreateDynamicMaterialInstance(0, LoadObject(UMaterialInterface, '/Game/Frostbound/Fx/M_GroundRing'));
    this.Mid?.SetVectorParameterValue('Color', color);
    this.Mid?.SetScalarParameterValue('Intensity', intensity);
    this.SetActorScale3D(new FVector(size, size, 1));
  }
  Show(on: boolean): void {
    this.Quad.SetVisibility(on);
  }
}

const HIT_SYSTEM: Record<Element, string> = { Physical: 'NS_HitPhysical', Fire: 'NS_HitFire', Ice: 'NS_HitIce', Storm: 'NS_HitStorm', Holy: 'NS_HitHoly', Shadow: 'NS_HitShadow' };

export class FxSystem {
  private pool: APixelFx[] = [];
  private active: APixelFx[] = [];
  private systems = new Map<string, UNiagaraSystem | null>();
  private readonly v = new FVector();
  private readonly r = new FRotator();
  /** camera yaw: the planes face it */
  yaw = 0;
  constructor(private world: UWorld) {}

  system(name: string): UNiagaraSystem | null {
    let s = this.systems.get(name);
    if (s === undefined) {
      s = LoadObject(UNiagaraSystem, `/Game/Frostbound/Fx/${name}`);
      this.systems.set(name, s);
    }
    return s;
  }
  has(name: string): boolean {
    return !!FxData.Effects[name];
  }
  /** Plays a pixel effect centred at (x, y, z) cm; size in metres. */
  pixel(name: string, x: number, y: number, z: number, size = 1.6, o: { flip?: boolean; tint?: FLinearColor; intensity?: number; loopFor?: number; fps?: number } = {}): APixelFx | null {
    const E = FxData.Effects[name];
    if (!E) return null;
    let a = this.pool.find((p) => p.Add === E.Add);
    if (a) this.pool.splice(this.pool.indexOf(a), 1);
    else {
      a = this.world.SpawnActor(APixelFx, null)!;
      a.Setup(E.Add);
    }
    a.Fps = o.fps ?? 16;
    this.v.X = x - 40; // a little towards the camera so it draws over the sprite
    this.v.Y = y;
    this.v.Z = z;
    this.r.Yaw = this.yaw;
    this.r.Pitch = 0;
    this.r.Roll = 0;
    a.SetActorLocationAndRotation(this.v, this.r);
    a.Start(E.Row, size, !!o.flip, o.tint ?? null, o.intensity ?? (E.Add ? 2.4 : 1.2), o.loopFor ?? 0);
    this.active.push(a);
    return a;
  }
  /** A Niagara one-shot at (x, y, z) cm. */
  burst(name: string, x: number, y: number, z: number, scale = 1): UNiagaraComponent | null {
    const s = this.system(name);
    if (!s) return null;
    this.v.X = x;
    this.v.Y = y;
    this.v.Z = z;
    return UNiagaraFunctionLibrary.SpawnSystemAtLocation(this.world, s, new FVector(x, y, z), null, scale === 1 ? null : new FVector(scale, scale, scale), true, true);
  }
  hit(element: Element, x: number, y: number, z: number, scale = 1): void {
    this.burst(HIT_SYSTEM[element] ?? 'NS_HitPhysical', x, y, z, scale);
  }
  ring(color: FLinearColor, size: number): AGroundRing {
    const r = this.world.SpawnActor(AGroundRing, null)!;
    r.Init(color, size);
    return r;
  }
  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i];
      if (!a.Step(dt)) {
        this.active.splice(i, 1);
        this.pool.push(a);
      }
    }
  }
}
