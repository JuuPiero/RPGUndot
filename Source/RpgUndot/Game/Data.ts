/** The game's data tables (JSON in Source/RpgUndot/Data), typed. */
import type { ChestDef, ClockData, EnemyDef, GatherDef, HeroDef, ItemDef, NpcDef, QuestDef, RecipeDef, RegionEncounters, ShopDef, ShrineDef, SkillDef, StoryCmd, TriggerDef, WeatherData } from './Types';
import HeroesJson from '../Data/Heroes.json';
import SkillsJson from '../Data/Skills.json';
import ItemsJson from '../Data/Items.json';
import EnemiesJson from '../Data/Enemies.json';
import EncountersJson from '../Data/Encounters.json';
import ShopsJson from '../Data/Shops.json';
import RecipesJson from '../Data/Recipes.json';
import QuestsJson from '../Data/Quests.json';
import NpcsJson from '../Data/Npcs.json';
import FieldJson from '../Data/Field.json';
import ClockJson from '../Data/Clock.json';
import WeatherJson from '../Data/Weather.json';
import WorldJson from '../../../Data/World.json';
import Act1 from '../Data/Story/Act1.json';
import Act2 from '../Data/Story/Act2.json';
import Act3 from '../Data/Story/Act3.json';
import Act4 from '../Data/Story/Act4.json';
import Side from '../Data/Story/Side.json';
import Common from '../Data/Story/Common.json';

export const Heroes = HeroesJson as unknown as Record<string, HeroDef>;
export const Skills = SkillsJson as unknown as Record<string, SkillDef>;
export const Items = ItemsJson as unknown as Record<string, ItemDef>;
export const Enemies = EnemiesJson as unknown as Record<string, EnemyDef>;
export const Encounters = EncountersJson as unknown as { Regions: Record<string, RegionEncounters>; Bosses: Record<string, { Enemies: string[]; Music: string; Battleground?: string; Scale?: { HP?: number; Atk?: number; Spd?: number; Shield?: number } }> };
export const Shops = ShopsJson as unknown as Record<string, ShopDef>;
export const Recipes = RecipesJson as unknown as Record<string, RecipeDef>;
export const Quests = QuestsJson as unknown as Record<string, QuestDef>;
export const Npcs = NpcsJson as unknown as Record<string, NpcDef>;
export const Field = FieldJson as unknown as { Chests: Record<string, ChestDef>; Gather: Record<string, GatherDef>; Shrines: Record<string, ShrineDef>; Triggers: Record<string, TriggerDef>; Start: { At: string; Off: [number, number] } };
export const Clock = ClockJson as unknown as ClockData;
export const Weather = WeatherJson as unknown as WeatherData;

export interface PlaceDef {
  X: number;
  Y: number;
  Z: number;
  Yaw?: number;
}
export interface RegionDef {
  Id: string;
  Name: string;
  At?: [number, number];
  R?: number;
  MinX?: number;
  MaxX?: number;
  MinY?: number;
  MaxY?: number;
}
export const World = WorldJson as unknown as { Map: string; Places: Record<string, PlaceDef>; Regions: RegionDef[]; Roads: Record<string, [number, number, number][]>; Areas: Record<string, { X: number; Y: number; R?: number; RX?: number; RY?: number; Z: number }> };

/** Every story scene by id (files are merged; ids are unique across files — the tests check). */
export const StoryFiles: Record<string, { Scenes: Record<string, StoryCmd[]> }> = { Act1, Act2, Act3, Act4, Side, Common } as never;
export const Scenes: Record<string, StoryCmd[]> = Object.assign({}, ...Object.values(StoryFiles).map((f) => f.Scenes));

/** Region of a world position (metres): circles first, then the half-planes, Mirrormere Vale otherwise. */
export function regionAt(x: number, y: number): RegionDef {
  const R = World.Regions;
  for (const r of R) if (r.At && r.R && Math.hypot(x - r.At[0], y - r.At[1]) <= r.R) return r;
  for (const r of R) {
    if (r.At) continue;
    if (r.MinX !== undefined && x < r.MinX) continue;
    if (r.MaxX !== undefined && x > r.MaxX) continue;
    if (r.MinY !== undefined && y < r.MinY) continue;
    if (r.MaxY !== undefined && y > r.MaxY) continue;
    if (r.MinX === undefined && r.MaxX === undefined && r.MinY === undefined && r.MaxY === undefined) continue;
    return r;
  }
  return R.find((r) => r.Id === 'mirrormere')!;
}

/** A point on a road at fraction t (0..1 along its points). */
export function roadPoint(name: string, t: number): [number, number, number] {
  const P = World.Roads[name];
  if (!P) throw new Error(`no road ${name}`);
  const f = Math.max(0, Math.min(1, t)) * (P.length - 1);
  const i = Math.min(P.length - 2, Math.floor(f));
  const k = f - i;
  return [P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k, P[i][2] + (P[i + 1][2] - P[i][2]) * k];
}

/** A place + offset (metres). `id` may also be a road spot "road:<Road>:<t>". */
export function placeAt(id: string, off: [number, number] = [0, 0]): [number, number, number] {
  if (id.startsWith('road:')) {
    const [, road, t] = id.split(':');
    const r = roadPoint(road, Number(t));
    return [r[0] + off[0], r[1] + off[1], r[2]];
  }
  const p = World.Places[id];
  if (!p) throw new Error(`no place ${id}`);
  return [p.X + off[0], p.Y + off[1], p.Z];
}
