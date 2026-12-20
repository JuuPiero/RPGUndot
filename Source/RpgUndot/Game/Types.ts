/**
 * Data types of The Frostbound Crown. Everything the designer writes (heroes, skills, items, enemies, encounters, shops,
 * recipes, quests, people, story scenes, clock and weather tables) is JSON in Source/RpgUndot/Data — these interfaces are
 * its schema (README ▸ Data formats). The logic modules in Game/ are engine-free (tested in Node: Tools/Tests).
 */

export type Element = 'Physical' | 'Fire' | 'Ice' | 'Storm' | 'Holy' | 'Shadow';
export const ELEMENTS: Element[] = ['Physical', 'Fire', 'Ice', 'Storm', 'Holy', 'Shadow'];
export type StatKey = 'HP' | 'MP' | 'Atk' | 'Def' | 'Mag' | 'Res' | 'Spd' | 'Luck';
export const STAT_KEYS: StatKey[] = ['HP', 'MP', 'Atk', 'Def', 'Mag', 'Res', 'Spd', 'Luck'];
export type Stats = Record<StatKey, number>;
export type Slot = 'Weapon' | 'Armor' | 'Charm';

export interface TreeNode {
  Id: string;
  /** a skill learned by this node */
  Skill?: string;
  /** permanent stat bonus */
  Stat?: Partial<Stats>;
  /** a named passive (see Battle: counter, crit, mpRegen, firstStrike, lastStand, …) */
  Passive?: string;
  Name?: string;
  Cost: number;
  Req: string[];
  /** grid position in the tree view (column, row) */
  At: [number, number];
}
export interface HeroDef {
  Name: string;
  Title: string;
  Sprite: string;
  Color: string;
  Weapon: 'sword' | 'grimoire' | 'staff' | 'bow';
  Base: Stats;
  Growth: Stats;
  Start: { Skills: string[]; Equip: Partial<Record<Slot, string>> };
  Tree: TreeNode[];
  Bio: string;
  /** element of a plain Attack */
  Attack: Element;
  /** pixel effect of a plain Attack */
  AttackFx: string;
}

export type Target = 'enemy' | 'enemies' | 'ally' | 'allies' | 'self' | 'ally_down' | 'random_enemy';
export type SkillKind = 'attack' | 'magic' | 'heal' | 'buff' | 'debuff' | 'revive' | 'item' | 'scan' | 'steal' | 'charge';
export interface StatusApply {
  Id: string;
  Chance: number;
  Turns: number;
}
export interface SkillDef {
  Name: string;
  /** hero id, 'enemy' or 'dual' */
  User: string;
  MP: number;
  Kind: SkillKind;
  Element: Element;
  /** multiplier of Atk (attack) / Mag (magic, heal) */
  Power: number;
  Target: Target;
  Hits?: number;
  Status?: StatusApply;
  /** statuses applied to the user's side (buffs) */
  Buff?: StatusApply[];
  /** removes harmful statuses */
  Cure?: boolean;
  /** fraction of max HP restored on revive / heal-percent */
  Percent?: number;
  /** extra stagger damage (break) */
  Stagger?: number;
  /** ignores this fraction of defence */
  Pierce?: number;
  /** pixel effect id (Sprites.json Fx) + Niagara burst */
  Fx: string;
  /** the user walks / dashes to the target (melee) */
  Melee?: boolean;
  /** dual techs: both heroes */
  Pair?: [string, string];
  /** dual techs: momentum cost */
  Momentum?: number;
  /** enemy: telegraphed one turn before ("charge") */
  Telegraph?: string;
  Desc: string;
}

export type ItemKind = 'consumable' | 'material' | 'weapon' | 'armor' | 'charm' | 'key';
export interface ItemDef {
  Name: string;
  Kind: ItemKind;
  Price: number;
  Desc: string;
  Icon: string;
  /** consumables: heal HP / MP, revive (fraction), cure, buff, damage (element) */
  Use?: { HP?: number; MP?: number; Revive?: number; Cure?: boolean; Status?: StatusApply; Damage?: number; Element?: Element; All?: boolean; Momentum?: number };
  /** equipment */
  Stats?: Partial<Stats>;
  For?: string[];
  /** equipment: element added to attacks / resisted */
  Element?: Element;
  Resist?: Element[];
  Passive?: string;
}

export interface EnemyMove {
  Skill: string;
  Weight: number;
  /** condition: 'hp<0.5', 'ally_hurt', 'turn%3=0', 'not_status:atk_up' */
  If?: string;
}
export interface EnemyPhase {
  /** HP fraction that starts this phase */
  At: number;
  Say?: string;
  Moves: EnemyMove[];
  /** becomes another enemy (new sheet, stats, full HP) */
  Become?: string;
  Buff?: StatusApply[];
}
export interface EnemyDef {
  Name: string;
  Sprite: string;
  Level: number;
  Stats: Stats;
  Weak: Element[];
  Resist?: Element[];
  Absorb?: Element[];
  Immune?: string[];
  /** break shield points */
  Shield: number;
  XP: number;
  Gold: number;
  Drops: { Item: string; Chance: number }[];
  Steal?: string;
  Moves: EnemyMove[];
  Phases?: EnemyPhase[];
  Boss?: boolean;
  /** field roaming: speed multiplier, aggro radius (m) */
  Roam?: { Speed: number; Aggro: number };
  Desc: string;
  /** night-only creature */
  Night?: boolean;
}
export interface EncounterGroup {
  Id: string;
  Enemies: string[];
  /** field symbol (the sprite that wanders) */
  Leader: string;
  Night?: boolean;
  Weight?: number;
}
export interface RegionEncounters {
  Groups: EncounterGroup[];
  /** symbol spawn points: road + fraction, or a place, + spread (m) */
  Spawns: { Road?: string; T?: number; Place?: string; Off?: [number, number]; Spread?: number; If?: string }[];
  Music: string;
  Battleground: string;
}

export interface ShopDef {
  Name: string;
  Keeper: string;
  Stock: { Item: string; If?: string }[];
  /** opening hours (game hours) */
  Open: [number, number];
}
export interface RecipeDef {
  Station: 'forge' | 'alchemy';
  Result: string;
  Count: number;
  Needs: [string, number][];
  Gold: number;
  If?: string;
}

export interface QuestStep {
  Text: string;
  /** guide target: 'place:<id>', 'npc:<id>', 'shrine:<id>' */
  Target?: string;
}
export interface QuestDef {
  Name: string;
  Kind: 'main' | 'side';
  Giver: string;
  Act?: number;
  Steps: Record<string, QuestStep>;
  Reward?: { XP?: number; Gold?: number; Items?: [string, number][] };
  Desc: string;
}

/** A schedule entry: where a person stands between two hours (place id + offset in metres), or 'home' (hidden). */
export interface ScheduleEntry {
  From: number;
  To: number;
  At: string;
  Off?: [number, number];
  Face?: 'front' | 'left' | 'right' | 'back';
  Wander?: number;
  /** entry used only while this condition holds */
  If?: string;
}
export interface NpcDef {
  Name: string;
  Sprite: string;
  /** portrait id (Portraits.json) */
  Portrait?: string;
  Schedule: ScheduleEntry[];
  /** talk: first matching entry runs its scene */
  Talk: { If?: string; Scene: string }[];
  /** only present while this condition holds */
  If?: string;
  Bark?: string[];
}

export interface ChestDef {
  At: string;
  Off: [number, number];
  Items: [string, number][];
  Gold?: number;
  If?: string;
  /** a guarded chest starts a battle first */
  Guard?: string;
}
export interface GatherDef {
  At: string;
  Off: [number, number];
  Item: string;
  Count: [number, number];
  Night?: boolean;
}
export interface ShrineDef {
  Name: string;
  At: string;
  /** flag set when the shrine is lit */
  Flag: string;
  /** while unlit: when this holds, interacting plays Scene (which lights it with the "shrine" verb) */
  If?: string;
  Scene?: string;
}
export interface TriggerDef {
  At: string;
  Off?: [number, number];
  Radius: number;
  If: string;
  Scene: string;
}

/** Story command (one key names the verb). See README ▸ Story format. */
export type StoryCmd = Record<string, unknown>;
export interface StoryFile {
  Scenes: Record<string, StoryCmd[]>;
}

export interface ClockData {
  /** real seconds per game hour */
  SecondsPerHour: number;
  StartHour: number;
  Phases: { Name: string; From: number; To: number }[];
  /** keyframes by hour: sun pitch / yaw (deg), sun / sky colours and intensities, fog, exposure, night factor */
  Keys: { Hour: number; SunPitch: number; SunYaw: number; Sun: [number, number, number]; SunI: number; SkyI: number; Fog: [number, number, number]; FogD: number; Exposure: number; Night: number; Lamps: number }[];
}
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow' | 'blizzard' | 'leafwind';
export interface WeatherLook {
  Clouds: number;
  CloudDensity: number;
  Fog: number;
  SunScale: number;
  SkyScale: number;
  Wet: number;
  Snow: number;
  Wind: number;
  Particles: string[];
  Ambience: string;
  Thunder?: boolean;
  Exposure?: number;
}
export interface WeatherData {
  Looks: Record<WeatherKind, WeatherLook>;
  /** per region: weights of each weather, hours between changes */
  Regions: Record<string, { Weights: Partial<Record<WeatherKind, number>>; Hours: [number, number] }>;
  /** blend time in real seconds */
  Blend: number;
}
