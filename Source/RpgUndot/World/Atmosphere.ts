/**
 * Day / night and weather on the level: the clock's keyframes (Game/Sky.ts) and the region's weather blend drive the sun
 * (it becomes the moon at night), the sky light, height fog, volumetric clouds, the world parameter collection read by
 * every material (Night, Wet, SnowCover, Wind, SunDirection, SunColor), the camera's grading, the lamps tagged
 * NightLight (on at dusk, fires flicker), Niagara weather that follows the camera, thunder and the ambience mix.
 */
import {
  AActor,
  ADirectionalLight,
  AExponentialHeightFog,
  APointLight,
  ASkyLight,
  AVolumetricCloud,
  FLinearColor,
  FRotator,
  FVector,
  LoadObject,
  UCLASS,
  UGameplayStatics,
  UKismetMaterialLibrary,
  UMaterialParameterCollection,
  UNiagaraComponent,
  UNiagaraFunctionLibrary,
  UNiagaraSystem,
  USceneComponent,
  type UPointLightComponent,
  type UWorld,
} from '@undot/core';
import { Sfx } from '../Game/Audio';
import { clockAt, WeatherSim, type LookValues } from '../Game/Sky';
import type { GameState } from '../Game/State';
import type { CameraRig } from './CameraRig';

@UCLASS()
export class AWeatherAnchor extends AActor {
  readonly Root: USceneComponent;
  constructor() {
    super();
    this.Root = this.CreateDefaultSubobject(USceneComponent, 'Root');
    this.RootComponent = this.Root;
  }
}

interface Lamp {
  c: UPointLightComponent;
  base: number;
  kind: string;
  x: number;
  y: number;
  on: boolean;
  last: number;
  seed: number;
}

const PARTICLES: Record<string, string> = { rain: 'NS_Rain', snow: 'NS_Snow', blizzard: 'NS_Blizzard', leaves: 'NS_Leaves', mist: 'NS_Mist', motes: 'NS_Motes', fireflies: 'NS_Fireflies' };
const COAST = new Set(['saltmarsh', 'coast']);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Atmosphere {
  readonly weather = new WeatherSim();
  sun: ADirectionalLight | null;
  sky: ASkyLight | null;
  fog: AExponentialHeightFog | null;
  clouds: AVolumetricCloud | null;
  mpc: UMaterialParameterCollection | null;
  lamps: Lamp[] = [];
  anchor: AWeatherAnchor;
  systems = new Map<string, UNiagaraComponent | null>();
  look!: LookValues;
  night = 0;
  /** fraction 0..1 of thunder light left */
  private bolt = 0;
  private nextBolt = 10;
  private sunRot = new FRotator();
  private lastSun = [999, 999, -1, '', -1];
  private tmpV = new FVector();
  private c1 = new FLinearColor(1, 1, 1, 1);
  private c2 = new FLinearColor(1, 1, 1, 1);
  private lastFog = '';
  private lastCloud = '';
  private lastMpc = '';
  private baseFog = 0.005;
  /** set by the battle / interiors: multiplies the lamp switch-on (1 = clock) */
  onThunder: (() => void) | null = null;
  /** exposure / grading pushed to the camera */
  grade = { exposure: 0, temp: 6500, sat: 1, contrast: 1.03, tint: [1, 1, 1] as [number, number, number] };

  constructor(private world: UWorld) {
    this.sun = UGameplayStatics.GetActorOfClass(world, ADirectionalLight);
    this.sky = UGameplayStatics.GetActorOfClass(world, ASkyLight);
    this.fog = UGameplayStatics.GetActorOfClass(world, AExponentialHeightFog);
    this.clouds = UGameplayStatics.GetActorOfClass(world, AVolumetricCloud);
    if (this.fog) this.baseFog = this.fog.GetComponent().FogDensity;
    this.mpc = LoadObject(UMaterialParameterCollection, '/Game/Frostbound/Materials/MPC_World');
    for (const a of UGameplayStatics.GetAllActorsWithTag(world, 'NightLight')) {
      if (!(a instanceof APointLight)) continue;
      const c = a.PointLightComponent as UPointLightComponent;
      const p = a.GetActorLocation();
      this.lamps.push({ c, base: c.Intensity, kind: a.Tags[1] ?? 'lamp', x: p.X, y: p.Y, on: true, last: -1, seed: Math.random() * 100 });
    }
    this.anchor = world.SpawnActor(AWeatherAnchor, null)!;
  }

  private particle(name: string, on: boolean): void {
    let c = this.systems.get(name);
    if (c === undefined) {
      if (!on) return;
      const sys = LoadObject(UNiagaraSystem, `/Game/Frostbound/Fx/${PARTICLES[name]}`);
      c = sys ? UNiagaraFunctionLibrary.SpawnSystemAttached(sys, this.anchor.Root, '', null, null, false, false, true) : null;
      this.systems.set(name, c);
      return;
    }
    if (!c) return;
    if (on && !c.IsActive()) c.Activate(true);
    else if (!on && c.IsActive()) c.Deactivate();
  }

  /** Jumps to the current time / weather (after loading or a time skip behind a fade). */
  snap(s: GameState, region: string): void {
    this.weather.snap(s, region);
    this.lastSun[0] = 999;
  }

  update(dt: number, s: GameState, region: string, rig: CameraRig, indoorsDim = 0): void {
    const k = clockAt(s.hour);
    const L = (this.look = this.weather.update(s, region, dt));
    this.night = k.Night;

    // ---- thunder
    if (L.Thunder > 0.5) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.nextBolt = 7 + Math.random() * 14;
        this.bolt = 1;
        Sfx.thunder(Math.random());
        this.onThunder?.();
      }
    }
    this.bolt = Math.max(0, this.bolt - dt * 2.5);

    // ---- sun / moon
    const cloudDim = lerp(1, L.SunScale, 1);
    const sunI = k.SunI * cloudDim + this.bolt * 6;
    if (this.sun) {
      const C = this.sun.GetComponent();
      const pitch = Math.round(k.SunPitch * 4) / 4, yaw = Math.round(k.SunYaw * 4) / 4;
      if (pitch !== this.lastSun[0] || yaw !== this.lastSun[1]) {
        this.lastSun[0] = pitch;
        this.lastSun[1] = yaw;
        this.sunRot.Pitch = pitch;
        this.sunRot.Yaw = yaw;
        this.sunRot.Roll = 0;
        this.sun.SetActorRotation(this.sunRot);
        this.c1.R = -Math.cos((pitch * Math.PI) / 180) * Math.cos((yaw * Math.PI) / 180);
        this.c1.G = -Math.cos((pitch * Math.PI) / 180) * Math.sin((yaw * Math.PI) / 180);
        this.c1.B = -Math.sin((pitch * Math.PI) / 180);
        this.c1.A = 0;
        if (this.mpc) UKismetMaterialLibrary.SetVectorParameterValue(this.world, this.mpc, 'SunDirection', this.c1);
      }
      const qi = Math.round(sunI * 20) / 20;
      if (qi !== this.lastSun[2]) {
        this.lastSun[2] = qi;
        C.SetIntensity(qi);
      }
      // overcast skies wash the sun colour towards grey
      const grey = 1 - L.SunScale;
      this.c2.R = lerp(k.Sun[0], 0.8, grey * 0.6);
      this.c2.G = lerp(k.Sun[1], 0.82, grey * 0.6);
      this.c2.B = lerp(k.Sun[2], 0.88, grey * 0.6);
      this.c2.A = 1;
      if (this.bolt > 0) {
        this.c2.R = lerp(this.c2.R, 0.8, this.bolt);
        this.c2.G = lerp(this.c2.G, 0.85, this.bolt);
        this.c2.B = lerp(this.c2.B, 1, this.bolt);
      }
      const key = `${this.c2.R.toFixed(2)},${this.c2.G.toFixed(2)},${this.c2.B.toFixed(2)}`;
      if (key !== this.lastSun[3]) {
        this.lastSun[3] = key;
        C.SetLightColor(this.c2, false);
        if (this.mpc) UKismetMaterialLibrary.SetVectorParameterValue(this.world, this.mpc, 'SunColor', this.c2);
      }
    }
    if (this.sky) {
      const si = Math.round(k.SkyI * L.SkyScale * (1 - indoorsDim * 0.3) * 20) / 20;
      if (si !== this.lastSun[4]) {
        this.lastSun[4] = si;
        this.sky.GetLightComponent().SetIntensity(si);
      }
    }

    // ---- fog + clouds
    if (this.fog) {
      const F = this.fog.GetComponent();
      const d = this.baseFog * (k.FogD / 0.014) * L.Fog;
      const key = `${d.toFixed(5)}|${k.Fog.map((v) => v.toFixed(2)).join(',')}`;
      if (key !== this.lastFog) {
        this.lastFog = key;
        F.SetFogDensity(d);
        F.SetFogInscatteringColor(new FLinearColor(k.Fog[0] * lerp(1, 0.85, 1 - L.SkyScale), k.Fog[1] * lerp(1, 0.88, 1 - L.SkyScale), k.Fog[2], 1));
        F.SetFogMaxOpacity(Math.min(0.97, 0.75 + (L.Fog - 1) * 0.05));
      }
    }
    if (this.clouds) {
      const C = this.clouds.VolumetricCloudComponent;
      const key = `${L.Clouds.toFixed(2)}|${L.CloudDensity.toFixed(2)}`;
      if (key !== this.lastCloud) {
        this.lastCloud = key;
        C.SetCloudCoverage(L.Clouds);
        C.SetCloudDensity(L.CloudDensity);
      }
    }

    // ---- material world parameters
    if (this.mpc) {
      const snowBase = region === 'frostspine' || region === 'ravenhold' ? 0.75 : 0;
      const vals: [string, number][] = [['Night', k.Night], ['Wet', L.Wet], ['SnowCover', Math.max(snowBase, L.Snow * (snowBase ? 1 : 0.55))], ['Wind', L.Wind]];
      const key = vals.map(([, v]) => v.toFixed(2)).join(',');
      if (key !== this.lastMpc) {
        this.lastMpc = key;
        for (const [n, v] of vals) UKismetMaterialLibrary.SetScalarParameterValue(this.world, this.mpc, n, v);
      }
    }

    // ---- lamps: switched on by the clock (+ cloudy days), fires flicker, only those near the camera do per-frame work
    const lampsOn = Math.min(1, k.Lamps + (1 - L.SunScale) * 0.35 * (1 - k.Night));
    const t = performance.now() / 1000;
    const cx = rig.cur.x, cy = rig.cur.y;
    for (const l of this.lamps) {
      const want = lampsOn > 0.03;
      if (want !== l.on) {
        l.on = want;
        l.c.SetVisibility(want);
      }
      if (!want) continue;
      const near = Math.abs(l.x - cx) < 6000 && Math.abs(l.y - cy) < 6000;
      let i = l.base * lampsOn;
      if (near && l.kind === 'fire') i *= 0.85 + 0.15 * Math.sin(t * 9 + l.seed) * Math.sin(t * 5.3 + l.seed * 2);
      if (l.kind === 'beacon' && s.flag('beacon_lit') !== true) i = 0;
      const q = Math.round(i * 10) / 10;
      if (q !== l.last && (near || Math.abs(q - l.last) > 0.5)) {
        l.last = q;
        l.c.SetIntensity(q);
      }
    }

    // ---- camera grading
    const dusk = Math.max(0, 1 - Math.abs(s.hour - 18.3) / 1.6) + Math.max(0, 1 - Math.abs(s.hour - 5.8) / 1.2) * 0.7;
    this.grade.exposure = k.Exposure + L.Exposure - 0.2;
    this.grade.temp = lerp(lerp(6500, 7600, Math.min(1, dusk)), 5200, k.Night);
    this.grade.sat = lerp(1.06, 0.82, Math.max(k.Night * 0.8, (1 - L.SkyScale) * 0.6));
    this.grade.contrast = lerp(1.04, 1.1, k.Night);
    this.grade.tint = [lerp(1, 0.76, k.Night), lerp(1, 0.86, k.Night), 1];

    // ---- weather particles around the camera's target
    this.tmpV.X = rig.cur.x;
    this.tmpV.Y = rig.cur.y;
    this.tmpV.Z = rig.cur.z;
    this.anchor.SetActorLocation(this.tmpV);
    const P = { ...L.particles };
    P.fireflies = (P.fireflies ?? 0) + k.Night * (1 - L.Wet) * (1 - L.Snow) * (region === 'frostspine' || region === 'ravenhold' ? 0 : 1);
    if (k.Night > 0.5) P.motes = 0;
    for (const n of Object.keys(PARTICLES)) this.particle(n, (P[n] ?? 0) > 0.35);

    // ---- ambience
    const A = L.ambience;
    const wet = (A.rain ?? 0) + (A.storm ?? 0);
    Sfx.ambience({
      rain: wet,
      wind: (A.wind ?? 0) * 0.6 + (A.gust ?? 0) * 0.8 + (A.blizzard ?? 0) + (A.snow ?? 0) * 0.45 + (A.storm ?? 0) * 0.7 + (A.breeze ?? 0) * 0.25,
      sea: COAST.has(region) ? 0.8 : 0,
      fire: 0,
      night: k.Night * (1 - wet) * (region === 'frostspine' || region === 'ravenhold' ? 0.2 : 1),
      birds: (1 - k.Night) * ((A.breeze ?? 0) + (A.gust ?? 0) * 0.5 + (A.still ?? 0) * 0.3) * (region === 'frostspine' || region === 'ravenhold' ? 0.2 : 1),
      quiet: !!A.still,
    });
  }
}
