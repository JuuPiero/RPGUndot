/** Derived hero stats (level growth + skill tree + equipment), levelling, the skill tree and equipment rules. */
import { Heroes, Items, Skills } from './Data';
import type { GameState, HeroState } from './State';
import { xpToNext } from './State';
import { STAT_KEYS, type Element, type Slot, type Stats } from './Types';

export interface HeroStats {
  max: Stats;
  passives: string[];
  resist: Element[];
  attackElement: Element;
  skills: string[];
}

export function baseStats(id: string, level: number): Stats {
  const H = Heroes[id];
  const s = {} as Stats;
  for (const k of STAT_KEYS) s[k] = Math.round(H.Base[k] + H.Growth[k] * (level - 1));
  return s;
}

export function heroStats(h: HeroState, id: string): HeroStats {
  const H = Heroes[id];
  const max = baseStats(id, h.level);
  const passives: string[] = [];
  const resist: Element[] = [];
  const skills: string[] = [];
  let attackElement: Element = H.Attack;
  for (const n of H.Tree) {
    if (!h.nodes.includes(n.Id)) continue;
    if (n.Stat) for (const [k, v] of Object.entries(n.Stat)) max[k as keyof Stats] += v!;
    if (n.Passive) passives.push(n.Passive);
    if (n.Skill) skills.push(n.Skill);
  }
  for (const slot of ['Weapon', 'Armor', 'Charm'] as Slot[]) {
    const it = h.equip[slot] ? Items[h.equip[slot]!] : null;
    if (!it) continue;
    if (it.Stats) for (const [k, v] of Object.entries(it.Stats)) max[k as keyof Stats] += v!;
    if (it.Passive) passives.push(it.Passive);
    if (it.Resist) resist.push(...it.Resist);
    if (it.Element && slot === 'Weapon') attackElement = it.Element;
  }
  for (const k of STAT_KEYS) max[k] = Math.max(k === 'HP' ? 1 : 0, max[k]);
  return { max, passives, resist, attackElement, skills };
}

/** Clamps HP / MP to the maximum (after equipment changes). */
export function clampHero(h: HeroState, id: string): void {
  const s = heroStats(h, id).max;
  h.hp = Math.min(h.hp, s.HP);
  h.mp = Math.min(h.mp, s.MP);
}
export function fullHeal(s: GameState): void {
  for (const [id, h] of Object.entries(s.d.heroes)) {
    const m = heroStats(h, id).max;
    h.hp = m.HP;
    h.mp = m.MP;
  }
}

export interface LevelUp {
  hero: string;
  level: number;
  gains: Partial<Stats>;
}
/** Adds XP to one hero; returns the levels gained (each +2 skill points, HP / MP grow with the maximum). */
export function addXp(h: HeroState, id: string, xp: number): LevelUp[] {
  const ups: LevelUp[] = [];
  h.xp += xp;
  while (h.level < 40 && h.xp >= xpToNext(h.level)) {
    h.xp -= xpToNext(h.level);
    const before = heroStats(h, id).max;
    h.level++;
    h.sp += 2;
    const after = heroStats(h, id).max;
    const gains: Partial<Stats> = {};
    for (const k of STAT_KEYS) if (after[k] !== before[k]) gains[k] = after[k] - before[k];
    h.hp += after.HP - before.HP;
    h.mp += after.MP - before.MP;
    ups.push({ hero: id, level: h.level, gains });
  }
  return ups;
}

// ---- skill tree ----
export type NodeState = 'learned' | 'available' | 'locked';
export function nodeState(h: HeroState, id: string, nodeId: string): NodeState {
  if (h.nodes.includes(nodeId)) return 'learned';
  const n = Heroes[id].Tree.find((t) => t.Id === nodeId)!;
  return n.Req.every((r) => h.nodes.includes(r)) ? 'available' : 'locked';
}
export function learn(h: HeroState, id: string, nodeId: string): boolean {
  const n = Heroes[id].Tree.find((t) => t.Id === nodeId);
  if (!n || nodeState(h, id, nodeId) !== 'available' || h.sp < n.Cost) return false;
  h.sp -= n.Cost;
  h.nodes.push(nodeId);
  return true;
}
export function nodeLabel(nodeId: string, hero: string): string {
  const n = Heroes[hero].Tree.find((t) => t.Id === nodeId)!;
  if (n.Skill) return Skills[n.Skill].Name;
  return n.Name ?? nodeId;
}

// ---- equipment ----
export const SLOT_OF: Record<string, Slot> = { weapon: 'Weapon', armor: 'Armor', charm: 'Charm' };
export function canEquip(item: string, hero: string): boolean {
  const it = Items[item];
  if (!it || !SLOT_OF[it.Kind]) return false;
  return !it.For || it.For.includes(hero);
}
/** Equips from the inventory (the old piece goes back); null unequips. */
export function equip(s: GameState, hero: string, slot: Slot, item: string | null): boolean {
  const h = s.d.heroes[hero];
  if (item && (!canEquip(item, hero) || SLOT_OF[Items[item].Kind] !== slot || s.count(item) < 1)) return false;
  if (slot === 'Weapon' && !item) return false;
  const old = h.equip[slot];
  if (item) s.take(item);
  if (old) s.give(old);
  if (item) h.equip[slot] = item;
  else delete h.equip[slot];
  clampHero(h, hero);
  return true;
}
