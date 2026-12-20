/**
 * The saved game: party, inventory, gold, flags, quests, opened chests, clock, weather, position. Plain JSON (one object),
 * written to localStorage slots ("frostbound:slot<N>", autosave = slot 0). `cond()` evaluates the condition
 * mini-language used by story scenes, NPC talk lists, shops and recipes (README ▸ Conditions).
 */
import { Clock, Heroes, Items, Quests } from './Data';
import type { Slot } from './Types';

export const SAVE_VERSION = 1;
export const SAVE_PREFIX = 'frostbound:slot';

export interface HeroState {
  level: number;
  xp: number;
  hp: number;
  mp: number;
  /** skill points to spend in the tree */
  sp: number;
  nodes: string[];
  equip: Partial<Record<Slot, string>>;
}
export interface QuestState {
  step: string;
  done: boolean;
  /** steps already passed (journal history) */
  log: string[];
}
export interface WeatherState {
  kind: string;
  /** game minute of the next change */
  until: number;
}
export interface SaveData {
  version: number;
  heroes: Record<string, HeroState>;
  party: string[];
  items: Record<string, number>;
  gold: number;
  flags: Record<string, number | string | boolean>;
  quests: Record<string, QuestState>;
  tracked: string;
  chests: string[];
  gathered: Record<string, number>;
  /** field symbols beaten (respawn the next day): id → day */
  beaten: Record<string, number>;
  /** game minutes since day 1, 00:00 */
  time: number;
  weather: Record<string, WeatherState>;
  pos: [number, number, number];
  playTime: number;
  bestiary: Record<string, { seen: number; defeated: number; revealed: string[] }>;
  stats: { battles: number; wins: number; perfect: number; breaks: number };
  savedAt?: number;
}

export function xpToNext(level: number): number {
  return Math.round(20 * Math.pow(level, 1.5) + 10);
}

export function newHero(id: string, level = 1): HeroState {
  const H = Heroes[id];
  const h: HeroState = { level: 1, xp: 0, hp: 99999, mp: 99999, sp: 0, nodes: H.Tree.filter((n) => n.Cost === 0 && n.Req.length === 0).map((n) => n.Id), equip: { ...H.Start.Equip } };
  for (let l = 1; l < level; l++) {
    h.level++;
    h.sp += 2;
  }
  return h;
}

export function newGame(): SaveData {
  return {
    version: SAVE_VERSION,
    heroes: { rowan: newHero('rowan') },
    party: ['rowan'],
    items: { potion: 3, antidote: 1 },
    gold: 120,
    flags: {},
    quests: {},
    tracked: '',
    chests: [],
    gathered: {},
    beaten: {},
    time: Clock.StartHour * 60,
    weather: {},
    pos: [0, 0, 0],
    playTime: 0,
    bestiary: {},
    stats: { battles: 0, wins: 0, perfect: 0, breaks: 0 },
  };
}

export class GameState {
  constructor(public d: SaveData = newGame()) {}

  // ---- clock ----
  get day(): number {
    return Math.floor(this.d.time / 1440) + 1;
  }
  get hour(): number {
    return (this.d.time / 60) % 24;
  }
  phase(): string {
    const h = this.hour;
    for (const p of Clock.Phases) if (p.From <= p.To ? h >= p.From && h < p.To : h >= p.From || h < p.To) return p.Name;
    return 'day';
  }
  isNight(): boolean {
    return this.phase() === 'night';
  }

  // ---- inventory ----
  count(item: string): number {
    return this.d.items[item] ?? 0;
  }
  give(item: string, n = 1): void {
    if (!Items[item]) throw new Error(`unknown item ${item}`);
    this.d.items[item] = Math.min(99, this.count(item) + n);
  }
  take(item: string, n = 1): boolean {
    if (this.count(item) < n) return false;
    const v = this.count(item) - n;
    if (v > 0) this.d.items[item] = v;
    else delete this.d.items[item];
    return true;
  }
  /** Total owned, including equipped copies. */
  owned(item: string): number {
    let n = this.count(item);
    for (const h of Object.values(this.d.heroes)) for (const e of Object.values(h.equip)) if (e === item) n++;
    return n;
  }

  // ---- flags / quests ----
  flag(name: string): number | string | boolean | undefined {
    return this.d.flags[name];
  }
  set(name: string, v: number | string | boolean = true): void {
    this.d.flags[name] = v;
  }
  quest(id: string): QuestState | undefined {
    return this.d.quests[id];
  }
  setQuest(id: string, step: string): void {
    if (!Quests[id]) throw new Error(`unknown quest ${id}`);
    if (!Quests[id].Steps[step]) throw new Error(`quest ${id} has no step ${step}`);
    const q = this.d.quests[id];
    if (!q) {
      this.d.quests[id] = { step, done: false, log: [] };
      if (!this.d.tracked || Quests[id].Kind === 'main') this.d.tracked = id;
    } else if (q.step !== step) {
      q.log.push(q.step);
      q.step = step;
    }
  }
  finishQuest(id: string): void {
    const q = this.d.quests[id];
    if (!q) this.d.quests[id] = { step: Object.keys(Quests[id].Steps).pop()!, done: true, log: [] };
    else q.done = true;
    if (this.d.tracked === id) this.d.tracked = Object.keys(this.d.quests).find((k) => !this.d.quests[k].done && Quests[k].Kind === 'main') ?? Object.keys(this.d.quests).find((k) => !this.d.quests[k].done) ?? '';
  }

  // ---- party ----
  join(id: string, level?: number): void {
    if (!this.d.heroes[id]) this.d.heroes[id] = newHero(id, level ?? Math.max(1, this.partyLevel() - 1));
    if (!this.d.party.includes(id)) this.d.party.push(id);
  }
  leave(id: string): void {
    this.d.party = this.d.party.filter((p) => p !== id);
  }
  partyLevel(): number {
    return Math.max(1, ...this.d.party.map((p) => this.d.heroes[p]?.level ?? 1));
  }

  /**
   * Condition mini-language: atoms joined by `&&` / `||` (`||` binds looser), `!` negates an atom.
   * Atoms: flag:x  flag:x=v  flag:x>=n  quest:id  quest:id=step  quest:id.done  item:id  item:id>=n  gold>=n  party:id
   * night day dawn dusk  hour>=n  hour<n  weather:kind  day>=n  true  false
   */
  cond(expr: string | undefined, weather = ''): boolean {
    if (!expr || !expr.trim()) return true;
    return expr.split('||').some((any) => any.split('&&').every((a) => this.atom(a.trim(), weather)));
  }
  private atom(a: string, weather: string): boolean {
    if (a.startsWith('!')) return !this.atom(a.slice(1).trim(), weather);
    if (a === 'true') return true;
    if (a === 'false') return false;
    if (a === 'night' || a === 'day' || a === 'dawn' || a === 'dusk') return this.phase() === a;
    const m = /^([a-z]+)(?::([A-Za-z0-9_]+))?(?:\.(done))?(?:(>=|<=|=|>|<)(-?[A-Za-z0-9_.]+))?$/.exec(a);
    if (!m) throw new Error(`bad condition atom "${a}"`);
    const [, kind, key, done, op, rhs] = m;
    const cmp = (v: number | string | boolean | undefined): boolean => {
      if (!op) return !!v;
      if (op === '=') return String(v ?? '') === rhs;
      const x = Number(v ?? 0), y = Number(rhs);
      return op === '>=' ? x >= y : op === '<=' ? x <= y : op === '>' ? x > y : x < y;
    };
    switch (kind) {
      case 'flag':
        return cmp(this.flag(key));
      case 'quest': {
        const q = this.quest(key);
        if (done) return !!q?.done;
        if (!op) return !!q;
        if (!q) return false;
        if (op === '=') return !q.done && q.step === rhs;
        // order comparison of steps: their index in the quest definition
        const steps = Object.keys(Quests[key].Steps);
        const i = q.done ? steps.length : steps.indexOf(q.step), j = steps.indexOf(rhs);
        return op === '>=' ? i >= j : op === '<' ? i < j : op === '>' ? i > j : i <= j;
      }
      case 'item':
        return op ? cmp(this.owned(key)) : this.owned(key) > 0;
      case 'gold':
        return cmp(this.d.gold);
      case 'party':
        return this.d.party.includes(key);
      case 'hour':
        return cmp(this.hour);
      case 'day':
        return cmp(this.day);
      case 'weather':
        return weather === key;
      default:
        throw new Error(`unknown condition "${a}"`);
    }
  }

  // ---- save / load ----
  toJson(): string {
    this.d.savedAt = Date.now();
    return JSON.stringify(this.d);
  }
  static fromJson(text: string): GameState {
    const d = JSON.parse(text) as SaveData;
    if (!d || typeof d !== 'object' || !d.heroes || !Array.isArray(d.party)) throw new Error('not a Frostbound Crown save');
    const base = newGame();
    // newer fields keep their defaults when an older save lacks them
    return new GameState({ ...base, ...d, stats: { ...base.stats, ...(d.stats ?? {}) } });
  }
}

export interface SlotInfo {
  slot: number;
  savedAt: number;
  level: number;
  party: string[];
  place: string;
  playTime: number;
  day: number;
}
/** Small storage facade (localStorage in the browser, a Map in tests). */
export class SaveStore {
  constructor(private store: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }) {}
  save(slot: number, s: GameState, place: string): void {
    s.set('_place', place);
    this.store.setItem(SAVE_PREFIX + slot, s.toJson());
  }
  load(slot: number): GameState | null {
    const t = this.store.getItem(SAVE_PREFIX + slot);
    if (!t) return null;
    try {
      return GameState.fromJson(t);
    } catch {
      return null;
    }
  }
  info(slot: number): SlotInfo | null {
    const s = this.load(slot);
    if (!s) return null;
    return { slot, savedAt: s.d.savedAt ?? 0, level: s.partyLevel(), party: s.d.party, place: String(s.flag('_place') ?? ''), playTime: s.d.playTime, day: s.day };
  }
  latest(): number {
    let best = -1, t = -1;
    for (let i = 0; i <= 3; i++) {
      const inf = this.info(i);
      if (inf && inf.savedAt > t) {
        t = inf.savedAt;
        best = i;
      }
    }
    return best;
  }
}
