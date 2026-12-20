/**
 * Day / night and weather, engine-free: the clock's keyframes (Clock.json) interpolated by hour, and a weather machine
 * per region (Weather.json weights, changes every few game hours, saved) blended over `Blend` real seconds whenever the
 * weather changes or the party walks into another region. World/Atmosphere.ts applies the result to the level.
 */
import { Clock, Weather } from './Data';
import type { GameState } from './State';
import type { WeatherKind, WeatherLook } from './Types';

export type ClockKey = (typeof Clock.Keys)[number];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Keyframe values at an hour (wraps around midnight). */
export function clockAt(hour: number): ClockKey {
  const K = Clock.Keys;
  const h = ((hour % 24) + 24) % 24;
  let i = K.length - 1;
  for (let k = 0; k < K.length; k++) if (K[k].Hour <= h) i = k;
  const a = K[i], b = K[(i + 1) % K.length];
  const span = (b.Hour - a.Hour + 24) % 24 || 24;
  const t = smooth(((h - a.Hour + 24) % 24) / span);
  return {
    Hour: h,
    SunPitch: lerp(a.SunPitch, b.SunPitch, t),
    SunYaw: lerp(a.SunYaw, b.SunYaw, t),
    Sun: [0, 1, 2].map((j) => lerp(a.Sun[j], b.Sun[j], t)) as [number, number, number],
    SunI: lerp(a.SunI, b.SunI, t),
    SkyI: lerp(a.SkyI, b.SkyI, t),
    Fog: [0, 1, 2].map((j) => lerp(a.Fog[j], b.Fog[j], t)) as [number, number, number],
    FogD: lerp(a.FogD, b.FogD, t),
    Exposure: lerp(a.Exposure, b.Exposure, t),
    Night: lerp(a.Night, b.Night, t),
    Lamps: lerp(a.Lamps, b.Lamps, t),
  };
}

/** Advances the clock by real seconds (time scale from Clock.json). */
export function advanceClock(s: GameState, realSeconds: number): void {
  s.d.time += (realSeconds / Clock.SecondsPerHour) * 60;
}
/** Skips to the next given hour (inn rest, cutscenes). */
export function skipTo(s: GameState, hour: number): void {
  const now = s.hour;
  let dh = hour - now;
  if (dh <= 0) dh += 24;
  s.d.time += dh * 60;
}
export function clockText(s: GameState): string {
  const h = Math.floor(s.hour), m = Math.floor((s.hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m - (m % 10)).padStart(2, '0')}`;
}

/** Deterministic weather roll (seeded by region and game hour) so tests and reloads agree. */
function roll(region: string, minute: number): number {
  let h = 2166136261;
  const s = `${region}:${Math.floor(minute / 60)}`;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}
export function pickWeather(region: string, minute: number): WeatherKind {
  const R = Weather.Regions[region] ?? Weather.Regions.mirrormere;
  const entries = Object.entries(R.Weights) as [WeatherKind, number][];
  const total = entries.reduce((n, [, w]) => n + w, 0);
  let r = roll(region, minute) * total;
  for (const [k, w] of entries) if ((r -= w) <= 0) return k;
  return entries[0][0];
}

export type LookValues = Omit<WeatherLook, 'Particles' | 'Ambience' | 'Thunder'> & { Exposure: number; Thunder: number; particles: Record<string, number>; ambience: Record<string, number> };
function lookValues(L: WeatherLook): LookValues {
  return {
    Clouds: L.Clouds, CloudDensity: L.CloudDensity, Fog: L.Fog, SunScale: L.SunScale, SkyScale: L.SkyScale, Wet: L.Wet, Snow: L.Snow, Wind: L.Wind, Exposure: L.Exposure ?? 0, Thunder: L.Thunder ? 1 : 0,
    particles: Object.fromEntries(L.Particles.map((p) => [p, 1])), ambience: { [L.Ambience]: 1 },
  };
}
function mixLook(a: LookValues, b: LookValues, t: number): LookValues {
  const keys = ['Clouds', 'CloudDensity', 'Fog', 'SunScale', 'SkyScale', 'Wet', 'Snow', 'Wind', 'Exposure', 'Thunder'] as const;
  const o = {} as LookValues;
  for (const k of keys) o[k] = lerp(a[k], b[k], t);
  o.particles = {};
  o.ambience = {};
  for (const [k, v] of Object.entries(a.particles)) o.particles[k] = (o.particles[k] ?? 0) + v * (1 - t);
  for (const [k, v] of Object.entries(b.particles)) o.particles[k] = (o.particles[k] ?? 0) + v * t;
  for (const [k, v] of Object.entries(a.ambience)) o.ambience[k] = (o.ambience[k] ?? 0) + v * (1 - t);
  for (const [k, v] of Object.entries(b.ambience)) o.ambience[k] = (o.ambience[k] ?? 0) + v * t;
  return o;
}

/** The weather of the current region with a smooth cross-fade on every change. */
export class WeatherSim {
  private from: LookValues | null = null;
  private to: LookValues | null = null;
  private t = 1;
  kind: WeatherKind = 'clear';
  region = '';
  /** forced by a scene (null = natural) */
  forced: WeatherKind | null = null;
  current!: LookValues;

  /** Current weather kind of a region (rolls a new one when its time is up). */
  regionWeather(s: GameState, region: string): WeatherKind {
    let w = s.d.weather[region];
    if (!w || s.d.time >= w.until) {
      const R = Weather.Regions[region] ?? Weather.Regions.mirrormere;
      const kind = pickWeather(region, s.d.time);
      const hours = R.Hours[0] + roll(region + ':len', s.d.time) * (R.Hours[1] - R.Hours[0]);
      w = s.d.weather[region] = { kind, until: s.d.time + hours * 60 };
    }
    return w.kind as WeatherKind;
  }
  update(s: GameState, region: string, dt: number): LookValues {
    const kind = this.forced ?? this.regionWeather(s, region);
    if (!this.to) {
      this.to = lookValues(Weather.Looks[kind]);
      this.kind = kind;
      this.region = region;
      this.t = 1;
    } else if (kind !== this.kind) {
      // start a cross-fade from whatever is on screen now
      this.from = this.current;
      this.to = lookValues(Weather.Looks[kind]);
      this.kind = kind;
      this.t = 0;
    }
    this.region = region;
    this.t = Math.min(1, this.t + dt / Weather.Blend);
    this.current = this.from && this.t < 1 ? mixLook(this.from, this.to, smooth(this.t)) : this.to;
    return this.current;
  }
  /** Jumps to the current weather without a blend (loading a save, after a time skip behind a fade). */
  snap(s: GameState, region: string): void {
    this.to = null;
    this.update(s, region, 0);
  }
}
