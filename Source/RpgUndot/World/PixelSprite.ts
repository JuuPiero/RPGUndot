/**
 * A pixel character in the 3D world (HD-2D): an upright plane drawing one frame of a sprite sheet (M_PixelSprite: masked,
 * cel-lit like the world, casts a sprite-shaped sun shadow) + a soft blob shadow on the ground that fades with height.
 * Sheets and animations come from Data/Sprites.json (written by Tools/Generator/Sprites.ts).
 *
 * The actor's location is the point between the feet. Sprites are moved by their owner (Field / BattleStage) and stepped
 * once per frame with `Step(dt)`.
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
  USceneComponent,
  UStaticMesh,
  UStaticMeshComponent,
  UTexture2D,
} from '@undot/core';
import SpritesJson from '../Data/Sprites.json';

export interface SheetAnim {
  Row: number;
  Frames: number;
  Fps: number;
  Loop: boolean;
}
export interface SheetDef {
  Tex: string;
  Cell: number;
  Cols: number;
  Rows: number;
  Foot: number;
  /** top of the body in the first idle frame (cell pixels from the top) */
  Top?: number;
  Scale: number;
  Anims: Record<string, SheetAnim>;
}
export const Sheets = (SpritesJson as unknown as { Sheets: Record<string, SheetDef> }).Sheets;

/** World centimetres per sprite pixel. */
export const CM_PER_PX = 2.4;
/** Upright sprites are seen from above (camera pitch): stretched a little so they keep their drawn proportions. */
export const HEIGHT_STRETCH = 1.12;

/** Facing of a character: 'f' front (towards the camera), 'b' back, 's' side (+ flip). */
export type Facing = 'f' | 'b' | 'l' | 'r';

const Textures = new Map<string, UTexture2D | null>();
function sheetTexture(path: string): UTexture2D | null {
  let t = Textures.get(path);
  if (t === undefined) {
    t = LoadObject(UTexture2D, path);
    Textures.set(path, t);
  }
  return t;
}

@UCLASS()
export class APixelSprite extends AActor {
  readonly Root: USceneComponent;
  readonly Body: UStaticMeshComponent;
  readonly Blob: UStaticMeshComponent;
  Mid: UMaterialInstanceDynamic | null = null;
  BlobMid: UMaterialInstanceDynamic | null = null;
  SheetId = '';
  Sheet: SheetDef | null = null;
  Anim = '';
  Time = 0;
  Frame = -1;
  Flip = false;
  Facing: Facing = 'f';
  /** last finished one-shot anim (attack, cast, hurt…) */
  Done = false;
  /** height of the feet above the ground below (blob shadow fade) */
  Lift = 0;
  /** 1 = drawn normally, < 1 dissolves away */
  Visible = 1;
  private FlashT = 0;
  private FlashColor = new FLinearColor(1, 1, 1, 1);
  private readonly Tmp = new FVector();
  private readonly CellColor = new FLinearColor(0, 0, 1, 1);
  private lastFlip = -1;
  private lastFade = -1;
  private lastFlash = -1;
  private lastBlob = -1;
  private extraScale = 1;

  constructor() {
    super();
    this.Root = this.CreateDefaultSubobject(USceneComponent, 'Root');
    this.RootComponent = this.Root;
    const plane = LoadObject(UStaticMesh, '/Engine/BasicShapes/Plane');
    this.Body = this.CreateDefaultSubobject(UStaticMeshComponent, 'Body');
    this.Body.SetupAttachment(this.Root);
    this.Body.SetStaticMesh(plane);
    this.Body.SetCollisionProfileName('NoCollision');
    // upright, facing the camera (which looks along +X): see SpriteTest in ENGINE_NOTES.md for how this was found
    this.Body.SetRelativeRotation(new FRotator(90, 0, 0));
    this.Blob = this.CreateDefaultSubobject(UStaticMeshComponent, 'Blob');
    this.Blob.SetupAttachment(this.Root);
    this.Blob.SetStaticMesh(plane);
    this.Blob.SetCollisionProfileName('NoCollision');
    this.Blob.SetCastShadow(false);
    this.Blob.SetRelativeLocation(new FVector(0, 0, 3));
  }

  /** Sets the sheet (Sprites.json id); `scale` multiplies the sheet's own scale. */
  /** Height of the drawn body above the feet (cm): where name tags / damage numbers go. */
  BodyHeight(): number {
    const S = this.Sheet;
    if (!S) return 180;
    const px = S.Foot + 1 - (S.Top ?? S.Cell * 0.1);
    return px * CM_PER_PX * S.Scale * this.extraScale * HEIGHT_STRETCH;
  }
  SetSheet(id: string, scale = 1): void {
    const S = Sheets[id];
    if (!S) throw new Error(`no sprite sheet ${id}`);
    this.extraScale = scale;
    if (!this.Mid) {
      this.Mid = this.Body.CreateDynamicMaterialInstance(0, LoadObject(UMaterialInterface, '/Game/Frostbound/Materials/M_PixelSprite'));
      this.BlobMid = this.Blob.CreateDynamicMaterialInstance(0, LoadObject(UMaterialInterface, '/Game/Frostbound/Fx/M_BlobShadow'));
    }
    this.SheetId = id;
    this.Sheet = S;
    this.Mid?.SetTextureParameterValue('Sheet', sheetTexture(S.Tex));
    const size = (S.Cell * CM_PER_PX * S.Scale * scale) / 100;
    // the plane is 100 x 100 cm; its local X runs up the sprite once rotated
    this.Body.SetRelativeScale3D(new FVector(size * HEIGHT_STRETCH, size, 1));
    // the feet (row Foot of the cell) sit on the actor origin
    this.Body.SetRelativeLocation(new FVector(0, 0, (S.Foot + 1 - S.Cell / 2) * CM_PER_PX * S.Scale * scale * HEIGHT_STRETCH));
    const w = Math.max(0.45, (S.Cell * S.Scale * scale) / 150);
    this.Blob.SetRelativeScale3D(new FVector(w * 0.55, w * 0.9, 1));
    this.Anim = '';
    this.Frame = -1;
    this.Play(this.has('idle_f') ? 'idle_f' : 'idle');
  }

  /** Anim names: humanoids have idle_f / idle_s / idle_b, walk_*, run_s, ready, attack, cast, hurt, guard, victory, down;
   *  monsters idle, walk, attack, cast, hurt, down. `Play` picks the facing variant when one exists. */
  has(name: string): boolean {
    return !!this.Sheet?.Anims[name];
  }
  /** Resolves an anim + facing to a sheet row name. */
  private resolve(name: string): string {
    const A = this.Sheet!.Anims;
    if (A[name]) return name;
    const dir = this.Facing === 'f' ? 'f' : this.Facing === 'b' ? 'b' : 's';
    if (A[`${name}_${dir}`]) return `${name}_${dir}`;
    if (A[`${name}_s`]) return `${name}_s`;
    if (name === 'run' && A.walk_s) return dir === 's' ? 'walk_s' : `walk_${dir}`;
    if (name.startsWith('walk') && A.walk) return 'walk';
    if (name.startsWith('run') && A.walk) return 'walk';
    if (name.startsWith('idle') && A.idle) return 'idle';
    if (name === 'ready' || name === 'guard' || name === 'victory') return A.idle ? 'idle' : 'idle_s';
    return A.idle_f ? 'idle_f' : 'idle';
  }
  Play(name: string, restart = false): void {
    if (!this.Sheet) return;
    const r = this.resolve(name);
    if (r === this.Anim && !restart) return;
    this.Anim = r;
    this.Time = 0;
    this.Done = false;
    this.Frame = -1;
  }
  /** Turns to a world direction (dx = +X north / away from the camera, dy = +Y east / screen right). */
  Face(dx: number, dy: number): void {
    if (Math.abs(dy) >= Math.abs(dx) * 0.8) this.Facing = dy > 0 ? 'r' : 'l';
    else this.Facing = dx > 0 ? 'b' : 'f';
  }
  FaceName(f: string): void {
    this.Facing = f === 'front' ? 'f' : f === 'back' ? 'b' : f === 'left' ? 'l' : 'r';
  }
  /** A colour flash (hits, heals) fading over `time` seconds. */
  FlashOnce(color: FLinearColor, time = 0.18): void {
    this.FlashColor.R = color.R;
    this.FlashColor.G = color.G;
    this.FlashColor.B = color.B;
    this.FlashT = time;
    this.Mid?.SetVectorParameterValue('FlashColor', this.FlashColor);
  }
  SetTint(c: FLinearColor): void {
    this.Mid?.SetVectorParameterValue('Tint', c);
  }
  SetGlow(v: number): void {
    this.Mid?.SetScalarParameterValue('Glow', v);
  }
  /** Feet position (cm). */
  MoveTo(x: number, y: number, z: number): void {
    this.Tmp.X = x;
    this.Tmp.Y = y;
    this.Tmp.Z = z;
    this.SetActorLocation(this.Tmp);
  }

  Step(dt: number): void {
    const S = this.Sheet;
    if (!S || !this.Mid) return;
    const A = S.Anims[this.Anim];
    if (!A) return;
    this.Time += dt;
    let f = Math.floor(this.Time * A.Fps);
    if (A.Loop) f %= A.Frames;
    else if (f >= A.Frames) {
      f = A.Frames - 1;
      this.Done = true;
    }
    if (f !== this.Frame) {
      this.Frame = f;
      this.CellColor.R = f;
      this.CellColor.G = A.Row;
      this.CellColor.B = 1 / S.Cols;
      this.CellColor.A = 1 / S.Rows;
      this.Mid.SetVectorParameterValue('Cell', this.CellColor);
    }
    // sheets are drawn facing right: 'l' mirrors (side rows only)
    const flip = this.Facing === 'l' ? 1 : 0;
    if (flip !== this.lastFlip) {
      this.lastFlip = flip;
      this.Mid.SetScalarParameterValue('Flip', flip);
    }
    if (this.FlashT > 0 || this.lastFlash !== 0) {
      this.FlashT = Math.max(0, this.FlashT - dt);
      const v = Math.min(1, this.FlashT * 6);
      if (v !== this.lastFlash) {
        this.lastFlash = v;
        this.Mid.SetScalarParameterValue('Flash', v);
      }
    }
    const fade = 1 - this.Visible;
    if (fade !== this.lastFade) {
      this.lastFade = fade;
      this.Mid.SetScalarParameterValue('Fade', fade);
      this.Body.SetVisibility(this.Visible > 0.001);
      this.Blob.SetVisibility(this.Visible > 0.001);
    }
    const blob = Math.max(0, 0.55 * (1 - this.Lift / 260)) * this.Visible;
    if (Math.abs(blob - this.lastBlob) > 0.01) {
      this.lastBlob = blob;
      this.BlobMid?.SetScalarParameterValue('Opacity', blob);
    }
    this.Blob.SetRelativeLocation(this.blobAt(-this.Lift + 3));
  }
  private readonly BlobV = new FVector();
  private blobAt(z: number): FVector {
    this.BlobV.Z = z;
    return this.BlobV;
  }
}
