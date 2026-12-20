/**
 * The HD-2D camera: a camera actor looking north (+X) and down, following a target with critical damping; cutscenes and
 * battles move it to framed shots with eased blends; shake + tilt-shift depth of field on the camera's post-process.
 */
import { ACameraActor, FLinearColor, FRotator, FVector, FVector4, type UWorld } from '@undot/core';

export interface Shot {
  /** point looked at (cm) */
  x: number;
  y: number;
  z: number;
  /** distance from the point (cm) */
  dist: number;
  pitch: number;
  yaw: number;
  fov: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class CameraRig {
  readonly Actor: ACameraActor;
  /** the current shot (what is on screen) */
  readonly cur: Shot = { x: 0, y: 0, z: 0, dist: 2500, pitch: -32, yaw: 0, fov: 34 };
  /** follow mode: the shot the camera eases towards every frame */
  readonly follow: Shot = { x: 0, y: 0, z: 0, dist: 2500, pitch: -32, yaw: 0, fov: 34 };
  mode: 'follow' | 'blend' | 'fixed' = 'follow';
  private from: Shot = { ...this.cur };
  private to: Shot = { ...this.cur };
  private t = 1;
  private dur = 1;
  private onDone: (() => void) | null = null;
  private shakeT = 0;
  private shakeAmp = 0;
  private readonly Loc = new FVector();
  private readonly Rot = new FRotator();
  /** extra look-ahead in the walking direction (cm) */
  lead = { x: 0, y: 0 };

  constructor(world: UWorld) {
    this.Actor = world.SpawnActor(ACameraActor, new FVector(0, 0, 0), new FRotator(-30, 0, 0))!;
    const C = this.Actor.GetCameraComponent();
    C.SetFieldOfView(34);
    const P = C.PostProcessSettings as unknown as Record<string, unknown>;
    // tilt-shift: a shallow depth of field focused on the party (the HD-2D diorama look)
    P.bOverride_DepthOfFieldFocalDistance = true;
    P.bOverride_DepthOfFieldFstop = true;
    P.DepthOfFieldFstop = 2.2;
    P.DepthOfFieldFocalDistance = 1700;
    C.PostProcessBlendWeight = 1;
  }

  private lastGrade = '';
  /** Exposure / white balance / saturation of the camera (day-night and weather grading, battle tints). */
  setGrade(g: { exposure: number; temp: number; sat: number; contrast: number; tint: [number, number, number] }, extraSat = 0, vignette = 0.3): void {
    const key = `${g.exposure.toFixed(2)}|${Math.round(g.temp / 25)}|${(g.sat + extraSat).toFixed(2)}|${g.contrast.toFixed(2)}|${g.tint.map((v) => v.toFixed(2)).join(',')}|${vignette.toFixed(2)}`;
    if (key === this.lastGrade) return;
    this.lastGrade = key;
    const P = this.Actor.GetCameraComponent().PostProcessSettings as unknown as Record<string, unknown>;
    const s = g.sat + extraSat;
    Object.assign(P, {
      bOverride_AutoExposureBias: true,
      AutoExposureBias: g.exposure,
      bOverride_WhiteTemp: true,
      WhiteTemp: g.temp,
      bOverride_ColorSaturation: true,
      // the settings hold FVector4 / FLinearColor values (arrays read as NaN → a black image)
      ColorSaturation: new FVector4(s, s, s, 1),
      bOverride_ColorContrast: true,
      ColorContrast: new FVector4(g.contrast, g.contrast, g.contrast, 1),
      bOverride_SceneColorTint: true,
      SceneColorTint: new FLinearColor(g.tint[0], g.tint[1], g.tint[2], 1),
      bOverride_VignetteIntensity: true,
      VignetteIntensity: vignette,
      bOverride_BloomIntensity: true,
      BloomIntensity: 0.85,
    });
  }

  /** Snaps the camera onto the follow shot. */
  snap(): void {
    Object.assign(this.cur, this.follow);
    this.mode = 'follow';
    this.t = 1;
  }
  /** Moves to a shot over `time` seconds (0 = cut). */
  shotTo(s: Partial<Shot>, time: number): Promise<void> {
    this.from = { ...this.cur };
    this.to = { ...this.cur, ...s };
    this.dur = Math.max(0.0001, time);
    this.t = time <= 0 ? 1 : 0;
    this.mode = 'blend';
    if (time <= 0) Object.assign(this.cur, this.to);
    return new Promise((r) => {
      if (time <= 0) {
        this.mode = 'fixed';
        r();
      } else this.onDone = r;
    });
  }
  /** Back to following (eased). */
  release(time = 0.8): Promise<void> {
    const p = this.shotTo(this.follow, time);
    const done = p.then(() => {
      this.mode = 'follow';
    });
    return done;
  }
  shake(amount: number, time = 0.35): void {
    this.shakeAmp = Math.max(this.shakeAmp * (this.shakeT > 0 ? 1 : 0), amount);
    this.shakeT = Math.max(this.shakeT, time);
  }

  update(dt: number): void {
    if (this.mode === 'follow') {
      // critically damped follow (frame-rate independent)
      const k = 1 - Math.exp(-dt * 5.5);
      const kz = 1 - Math.exp(-dt * 3.5);
      this.cur.x += (this.follow.x + this.lead.x - this.cur.x) * k;
      this.cur.y += (this.follow.y + this.lead.y - this.cur.y) * k;
      this.cur.z += (this.follow.z - this.cur.z) * kz;
      for (const key of ['dist', 'pitch', 'yaw', 'fov'] as const) this.cur[key] += (this.follow[key] - this.cur[key]) * (1 - Math.exp(-dt * 2.5));
    } else if (this.mode === 'blend') {
      this.t = Math.min(1, this.t + dt / this.dur);
      const e = ease(this.t);
      for (const key of ['x', 'y', 'z', 'dist', 'pitch', 'yaw', 'fov'] as const) this.cur[key] = this.from[key] + (this.to[key] - this.from[key]) * e;
      if (this.t >= 1) {
        this.mode = 'fixed';
        const d = this.onDone;
        this.onDone = null;
        d?.();
      }
    }
    let sx = 0, sy = 0, sz = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const a = this.shakeAmp * Math.min(1, this.shakeT * 4);
      sx = (Math.random() - 0.5) * a;
      sy = (Math.random() - 0.5) * a;
      sz = (Math.random() - 0.5) * a * 0.6;
    }
    const c = this.cur;
    const p = (c.pitch * Math.PI) / 180, y = (c.yaw * Math.PI) / 180;
    // camera behind the target along the view direction
    this.Loc.X = c.x - Math.cos(p) * Math.cos(y) * c.dist + sx;
    this.Loc.Y = c.y - Math.cos(p) * Math.sin(y) * c.dist + sy;
    this.Loc.Z = c.z - Math.sin(p) * c.dist + sz;
    this.Rot.Pitch = c.pitch;
    this.Rot.Yaw = c.yaw;
    this.Rot.Roll = 0;
    this.Actor.SetActorLocationAndRotation(this.Loc, this.Rot);
    const C = this.Actor.GetCameraComponent();
    if (Math.abs(C.FieldOfView - c.fov) > 0.01) C.SetFieldOfView(c.fov);
    (C.PostProcessSettings as unknown as Record<string, unknown>).DepthOfFieldFocalDistance = c.dist;
  }

  /** World point (cm) → viewport CSS pixels (w x h), or null behind the camera. UE's FOV is horizontal. */
  project(x: number, y: number, z: number, w: number, h: number): [number, number] | null {
    const c = this.cur;
    const p = (c.pitch * Math.PI) / 180, yw = (c.yaw * Math.PI) / 180;
    const cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(yw), sy = Math.sin(yw);
    const fx = cp * cy, fy = cp * sy, fz = sp;
    const rx = -sy, ry = cy;
    const ux = -sp * cy, uy = -sp * sy, uz = cp;
    const dx = x - this.Loc.X, dy = y - this.Loc.Y, dz = z - this.Loc.Z;
    const d = dx * fx + dy * fy + dz * fz;
    if (d < 1) return null;
    const t = Math.tan((c.fov * Math.PI) / 360);
    const nx = (dx * rx + dy * ry) / (d * t);
    const ny = (dx * ux + dy * uy + dz * uz) / (d * t * (h / w));
    return [(nx * 0.5 + 0.5) * w, (0.5 - ny * 0.5) * h];
  }
}
