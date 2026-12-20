/**
 * Battle rules (engine-free; the view in World/BattleStage.ts animates them, Tools/Tests check them):
 *  - Active Time Battle: every combatant's gauge fills with its speed; a full hero gauge waits for a command (Wait mode
 *    pauses every gauge while a command menu is open), a full enemy gauge picks a move from its table.
 *  - Timed hits: each hit of a hero action is graded by the player's button timing (perfect ×1.35, good ×1.1); each enemy
 *    hit on a hero can be blocked (perfect ×0.5, good ×0.8). Perfects fill the shared Momentum gauge.
 *  - Elements and Break: weaknesses (revealed when hit, or by Study) deal ×1.5 and chip the foe's shield; an empty shield
 *    breaks it — it loses its next turn and takes ×1.5 until it recovers.
 *  - Dual techs: two party members together, paid with a full Momentum gauge (both gauges reset).
 *  - Statuses, telegraphed charge moves, boss phases (new move tables, lines, transformations).
 * Randomness goes through `rng` (seeded in tests).
 */
import { Enemies, Heroes, Items, Skills } from './Data';
import { heroStats } from './Stats';
import type { GameState } from './State';
import { type Element, type EnemyDef, type EnemyMove, type SkillDef, type Stats, type StatusApply } from './Types';

export type Side = 'hero' | 'enemy';
export type Grade = 'perfect' | 'good' | 'none';
export interface Status {
  id: string;
  turns: number;
}
export interface Combatant {
  uid: string;
  side: Side;
  key: string;
  name: string;
  sprite: string;
  level: number;
  max: Stats;
  hp: number;
  mp: number;
  atb: number;
  statuses: Status[];
  shield: number;
  shieldMax: number;
  /** turns left broken (0 = not broken) */
  broken: boolean;
  weak: Element[];
  resist: Element[];
  absorb: Element[];
  immune: string[];
  revealed: Element[];
  scanned: boolean;
  passives: string[];
  attackElement: Element;
  attackFx: string;
  skills: string[];
  slot: number;
  turn: number;
  /** enemy: current move table, phase index, telegraphed move */
  moves: EnemyMove[];
  phase: number;
  charging: string | null;
  boss: boolean;
  lastStandUsed: boolean;
  /** true while it waits for a player command */
  waiting: boolean;
}
export interface Action {
  actor: Combatant;
  skill: string;
  item?: string;
  targets: Combatant[];
  /** dual tech partner */
  partner?: Combatant;
  hits: number;
  /** enemies: this turn only announces a charge */
  chargeOnly?: boolean;
  skip?: 'sleep' | 'shock' | 'broken';
}
export type BattleEvent =
  | { t: 'damage'; target: Combatant; amount: number; crit: boolean; weak: boolean; resist: boolean; grade: Grade; element: Element }
  | { t: 'heal'; target: Combatant; amount: number; mp?: boolean }
  | { t: 'miss'; target: Combatant }
  | { t: 'absorb'; target: Combatant; amount: number }
  | { t: 'status'; target: Combatant; id: string; on: boolean }
  | { t: 'break'; target: Combatant }
  | { t: 'recover'; target: Combatant }
  | { t: 'down'; target: Combatant }
  | { t: 'revive'; target: Combatant }
  | { t: 'say'; who: Combatant; text: string }
  | { t: 'charge'; who: Combatant; text: string }
  | { t: 'transform'; target: Combatant; into: string }
  | { t: 'reveal'; target: Combatant; element: Element }
  | { t: 'scan'; target: Combatant }
  | { t: 'steal'; target: Combatant; item: string | null }
  | { t: 'counter'; who: Combatant; target: Combatant; amount: number }
  | { t: 'laststand'; target: Combatant }
  | { t: 'momentum'; value: number };

export const HARMFUL = new Set(['burn', 'poison', 'chill', 'shock', 'blind', 'sleep', 'weak', 'mark']);
export const STATUS_NAMES: Record<string, string> = {
  burn: 'Burn', poison: 'Poison', chill: 'Chill', shock: 'Shock', blind: 'Blind', sleep: 'Sleep', weak: 'Weaken', mark: 'Marked',
  atk_up: 'Attack Up', def_up: 'Defence Up', res_up: 'Resist Up', haste: 'Haste', regen: 'Regen', barrier: 'Barrier', taunt: 'Taunt', guard: 'Guard',
};

export interface BattleOptions {
  boss?: boolean;
  /** the party struck first (back attack on a field symbol) / was ambushed */
  advantage?: 'party' | 'enemy';
  rng?: () => number;
  canFlee?: boolean;
  /** story battles scale their foes (Encounters.json Bosses ▸ Scale) */
  scale?: { HP?: number; Atk?: number; Spd?: number; Shield?: number };
}

export interface Rewards {
  xp: number;
  gold: number;
  items: [string, number][];
}

export class Battle {
  heroes: Combatant[] = [];
  enemies: Combatant[] = [];
  momentum = 0;
  queue: Action[] = [];
  /** heroes whose gauge is full, in order, waiting for a command */
  ready: Combatant[] = [];
  outcome: 'win' | 'lose' | 'fled' | null = null;
  readonly rng: () => number;
  readonly canFlee: boolean;
  /** time scale of the gauges (Settings ▸ Battle speed) */
  speed = 1;
  constructor(
    readonly state: GameState,
    enemyIds: string[],
    readonly opts: BattleOptions = {},
  ) {
    this.rng = opts.rng ?? Math.random;
    this.canFlee = opts.canFlee ?? !opts.boss;
    state.d.party.forEach((id, i) => this.heroes.push(this.makeHero(id, i)));
    enemyIds.forEach((id, i) => this.enemies.push(this.makeEnemy(id, i)));
    // the opening: a slight random start, first strike / ambush shift the gauges
    const first = this.heroes.some((h) => h.passives.includes('firstStrike'));
    for (const h of this.heroes) h.atb = this.rng() * 30 + (opts.advantage === 'party' ? 55 : 0) + (first ? 35 : 0) - (opts.advantage === 'enemy' ? 20 : 0);
    for (const e of this.enemies) e.atb = this.rng() * 30 + (opts.advantage === 'enemy' ? 55 : 0) - (opts.advantage === 'party' ? 25 : 0);
    for (const c of this.all()) c.atb = Math.max(0, Math.min(95, c.atb));
    for (const e of this.enemies) {
      const b = state.d.bestiary[e.key] ?? (state.d.bestiary[e.key] = { seen: 0, defeated: 0, revealed: [] });
      b.seen++;
      e.revealed = b.revealed.filter((x) => e.weak.includes(x as Element)) as Element[];
    }
  }

  private makeHero(id: string, slot: number): Combatant {
    const h = this.state.d.heroes[id];
    const st = heroStats(h, id);
    const H = Heroes[id];
    return {
      uid: `h:${id}`, side: 'hero', key: id, name: H.Name, sprite: H.Sprite, level: h.level, max: st.max, hp: Math.min(h.hp, st.max.HP), mp: Math.min(h.mp, st.max.MP), atb: 0, statuses: [],
      shield: 0, shieldMax: 0, broken: false, weak: [], resist: st.resist, absorb: [], immune: [], revealed: [], scanned: true, passives: st.passives,
      attackElement: st.attackElement, attackFx: H.AttackFx, skills: st.skills, slot, turn: 0, moves: [], phase: 0, charging: null, boss: false, lastStandUsed: false, waiting: false,
    };
  }
  private makeEnemy(id: string, slot: number): Combatant {
    const E = Enemies[id];
    if (!E) throw new Error(`unknown enemy ${id}`);
    const dup = this.enemies.filter((e) => e.key === id).length;
    const total = 0;
    void total;
    return {
      uid: `e:${slot}`, side: 'enemy', key: id, name: E.Name + (dup ? ` ${String.fromCharCode(65 + dup)}` : ''), sprite: E.Sprite, level: E.Level, max: this.scaled(E.Stats), hp: this.scaled(E.Stats).HP, mp: E.Stats.MP, atb: 0, statuses: [],
      shield: E.Shield + (this.opts.scale?.Shield ?? 0), shieldMax: E.Shield + (this.opts.scale?.Shield ?? 0), broken: false, weak: [...E.Weak], resist: [...(E.Resist ?? [])], absorb: [...(E.Absorb ?? [])], immune: [...(E.Immune ?? [])], revealed: [], scanned: false, passives: [],
      attackElement: 'Physical', attackFx: 'hit', skills: [], slot, turn: 0, moves: E.Moves, phase: 0, charging: null, boss: !!E.Boss, lastStandUsed: false, waiting: false,
    };
  }

  private scaled(s: Stats): Stats {
    const k = this.opts.scale ?? {};
    return { ...s, HP: Math.round(s.HP * (k.HP ?? 1)), Atk: Math.round(s.Atk * (k.Atk ?? 1)), Mag: Math.round(s.Mag * (k.Atk ?? 1)), Spd: Math.round(s.Spd * (k.Spd ?? 1)) };
  }

  all(): Combatant[] {
    return [...this.heroes, ...this.enemies];
  }
  alive(side: Side): Combatant[] {
    return (side === 'hero' ? this.heroes : this.enemies).filter((c) => c.hp > 0);
  }
  has(c: Combatant, id: string): boolean {
    return c.statuses.some((s) => s.id === id);
  }
  stat(c: Combatant, k: 'Atk' | 'Def' | 'Mag' | 'Res' | 'Spd'): number {
    let v = c.max[k];
    if (k === 'Atk' && this.has(c, 'atk_up')) v *= 1.3;
    if ((k === 'Atk' || k === 'Mag') && this.has(c, 'weak')) v *= 0.7;
    if (k === 'Def' && this.has(c, 'def_up')) v *= 1.4;
    if (k === 'Def' && this.has(c, 'mark')) v *= 0.65;
    if (k === 'Res' && this.has(c, 'res_up')) v *= 1.4;
    if (k === 'Def' && this.has(c, 'guard')) v *= 1.5;
    return v;
  }
  /** Gauge fill per second. */
  fillRate(c: Combatant): number {
    let r = (this.stat(c, 'Spd') + 22) * 0.55;
    if (this.has(c, 'haste')) r *= 1.5;
    if (this.has(c, 'chill')) r *= 0.6;
    return r * this.speed;
  }

  // ---- time ---------------------------------------------------------------------------------------------------------
  /** Advances the gauges; `paused` = wait mode with a menu open. Returns combatants whose turn came this tick. */
  tick(dt: number, paused: boolean): Combatant[] {
    const came: Combatant[] = [];
    if (this.outcome || paused) return came;
    for (const c of this.all()) {
      if (c.hp <= 0 || c.waiting || this.queue.some((a) => a.actor === c)) continue;
      c.atb += this.fillRate(c) * dt;
      if (c.atb < 100) continue;
      c.atb = 100;
      came.push(c);
      this.turnCame(c);
    }
    return came;
  }
  private turnCame(c: Combatant): void {
    c.turn++;
    if (c.broken) {
      // a broken foe spends this turn recovering
      this.queue.push({ actor: c, skill: 'attack', targets: [], hits: 0, skip: 'broken' });
      return;
    }
    if (this.has(c, 'sleep')) {
      this.queue.push({ actor: c, skill: 'attack', targets: [], hits: 0, skip: 'sleep' });
      return;
    }
    if (this.has(c, 'shock') && this.rng() < 0.4) {
      this.queue.push({ actor: c, skill: 'attack', targets: [], hits: 0, skip: 'shock' });
      return;
    }
    if (c.side === 'hero') {
      c.waiting = true;
      this.ready.push(c);
    } else this.queue.push(this.enemyAction(c));
  }

  // ---- commands -----------------------------------------------------------------------------------------------------
  /** Can this hero use this skill now (MP, momentum, partner)? */
  usable(c: Combatant, skill: string): boolean {
    const S = Skills[skill];
    if (!S) return false;
    if (S.User === 'dual') {
      const partner = this.partnerOf(c, skill);
      return !!partner && this.momentum >= (S.Momentum ?? 100);
    }
    return c.mp >= S.MP;
  }
  partnerOf(c: Combatant, skill: string): Combatant | null {
    const S = Skills[skill];
    if (!S.Pair || !S.Pair.includes(c.key)) return null;
    const other = S.Pair[0] === c.key ? S.Pair[1] : S.Pair[0];
    const p = this.heroes.find((h) => h.key === other && h.hp > 0);
    return p ?? null;
  }
  duals(c: Combatant): string[] {
    return Object.keys(Skills).filter((k) => Skills[k].User === 'dual' && Skills[k].Pair!.includes(c.key) && this.heroes.some((h) => h.key === Skills[k].Pair!.find((p) => p !== c.key)));
  }
  /** Valid targets of a skill / item for a hero. */
  targetsFor(c: Combatant, skill: string, item?: string): Combatant[] {
    const T = item ? this.itemTarget(item) : Skills[skill].Target;
    const foes = c.side === 'hero' ? this.enemies : this.heroes;
    const friends = c.side === 'hero' ? this.heroes : this.enemies;
    switch (T) {
      case 'enemy':
      case 'enemies':
      case 'random_enemy':
        return foes.filter((f) => f.hp > 0);
      case 'ally':
      case 'allies':
        return friends.filter((f) => f.hp > 0);
      case 'ally_down':
        return friends.filter((f) => f.hp <= 0);
      case 'self':
        return [c];
    }
    return [];
  }
  itemTarget(item: string): SkillDef['Target'] {
    const U = Items[item].Use ?? {};
    if (U.Damage) return U.All ? 'enemies' : 'enemy';
    if (U.Revive) return 'ally_down';
    if (U.Momentum) return 'self';
    return U.All ? 'allies' : 'ally';
  }
  command(c: Combatant, skill: string, target: Combatant | null, item?: string): Action {
    const S = Skills[skill];
    const targetMode = item ? this.itemTarget(item) : S.Target;
    let targets: Combatant[] = [];
    const pool = this.targetsFor(c, skill, item);
    if (targetMode === 'enemies' || targetMode === 'allies') targets = pool;
    else if (targetMode === 'self') targets = [c];
    else if (targetMode === 'random_enemy') targets = pool;
    else targets = target ? [target] : pool.slice(0, 1);
    const a: Action = { actor: c, skill, item, targets, hits: item ? 1 : S.Hits ?? 1 };
    if (S.User === 'dual') {
      a.partner = this.partnerOf(c, skill)!;
      this.momentum -= S.Momentum ?? 100;
      a.partner.atb = 0;
      a.partner.waiting = false;
      this.ready = this.ready.filter((r) => r !== a.partner);
      this.queue = this.queue.filter((q) => q.actor !== a.partner);
    } else if (!item) c.mp -= S.MP;
    if (item) this.state.take(item);
    c.waiting = false;
    this.ready = this.ready.filter((r) => r !== c);
    this.queue.push(a);
    return a;
  }
  /** Guard: halves damage until the hero's next turn, a quicker next turn. */
  guard(c: Combatant): void {
    this.addStatus(c, { id: 'guard', turns: 1 });
    c.waiting = false;
    c.atb = 35;
    this.ready = this.ready.filter((r) => r !== c);
  }
  /** Flee attempt; on failure the hero loses the turn. */
  flee(c: Combatant): boolean {
    c.waiting = false;
    c.atb = 0;
    this.ready = this.ready.filter((r) => r !== c);
    if (!this.canFlee) return false;
    const mySpd = Math.max(...this.alive('hero').map((h) => this.stat(h, 'Spd')));
    const theirs = Math.max(...this.alive('enemy').map((e) => this.stat(e, 'Spd')));
    if (this.rng() < 0.55 + (mySpd - theirs) * 0.03) {
      this.outcome = 'fled';
      return true;
    }
    return false;
  }
  /** Moves a waiting hero to the back of the ready list (switch who acts first). */
  cycleReady(): void {
    if (this.ready.length > 1) this.ready.push(this.ready.shift()!);
  }

  // ---- enemy AI -----------------------------------------------------------------------------------------------------
  private checkIf(c: Combatant, cond?: string): boolean {
    if (!cond) return true;
    if (cond.startsWith('hp<')) return c.hp / c.max.HP < Number(cond.slice(3));
    if (cond.startsWith('not_status:')) return !this.has(c, cond.slice(11));
    if (cond === 'ally_hurt') return this.alive(c.side).some((a) => a.hp / a.max.HP < 0.5);
    const m = /^turn%(\d+)=(\d+)$/.exec(cond);
    if (m) return c.turn % Number(m[1]) === Number(m[2]);
    return true;
  }
  enemyAction(c: Combatant): Action {
    // a charged move fires now
    if (c.charging) {
      const skill = c.charging;
      c.charging = null;
      return { actor: c, skill, targets: this.pickTargets(c, skill), hits: Skills[skill].Hits ?? 1 };
    }
    const moves = c.moves.filter((m) => this.checkIf(c, m.If));
    const total = moves.reduce((n, m) => n + m.Weight, 0);
    let r = this.rng() * total;
    let pick = moves[0];
    for (const m of moves) {
      r -= m.Weight;
      if (r <= 0) {
        pick = m;
        break;
      }
    }
    const S = Skills[pick.Skill];
    if (S.Telegraph) {
      c.charging = pick.Skill;
      return { actor: c, skill: pick.Skill, targets: [], hits: 0, chargeOnly: true };
    }
    return { actor: c, skill: pick.Skill, targets: this.pickTargets(c, pick.Skill), hits: S.Hits ?? 1 };
  }
  private pickTargets(c: Combatant, skill: string): Combatant[] {
    const S = Skills[skill];
    const foes = this.alive(c.side === 'enemy' ? 'hero' : 'enemy');
    const friends = this.alive(c.side);
    if (S.Target === 'self') return [c];
    if (S.Target === 'allies') return friends;
    if (S.Target === 'ally') return [friends.sort((a, b) => a.hp / a.max.HP - b.hp / b.max.HP)[0] ?? c];
    if (S.Target === 'enemies') return foes;
    if (!foes.length) return [];
    const taunt = foes.find((f) => this.has(f, 'taunt'));
    if (taunt && this.rng() < 0.75) return [taunt];
    // slightly favour the wounded
    const w = foes.map((f) => 1 + (1 - f.hp / f.max.HP));
    let r = this.rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < foes.length; i++) if ((r -= w[i]) <= 0) return [foes[i]];
    return [foes[foes.length - 1]];
  }

  // ---- resolution ---------------------------------------------------------------------------------------------------
  /** Takes the next action to animate (and its start-of-turn effects: damage over time, recover from break / sleep). */
  begin(a: Action): BattleEvent[] {
    const ev: BattleEvent[] = [];
    const c = a.actor;
    if (a.skip === 'broken') {
      c.broken = false;
      c.shield = c.shieldMax;
      ev.push({ t: 'recover', target: c });
      return ev;
    }
    // damage / healing over time at the start of the bearer's turn
    if (this.has(c, 'burn') || this.has(c, 'poison')) {
      const dot = Math.max(1, Math.round(c.max.HP * (this.has(c, 'burn') ? 0.06 : 0.05) * (c.boss ? 0.35 : 1)));
      c.hp = Math.max(0, c.hp - dot);
      ev.push({ t: 'damage', target: c, amount: dot, crit: false, weak: false, resist: false, grade: 'none', element: this.has(c, 'burn') ? 'Fire' : 'Shadow' });
      if (c.hp <= 0) ev.push(...this.fallen(c));
    }
    if (c.hp > 0 && (this.has(c, 'regen') || c.passives.includes('autoRegen'))) {
      const h = Math.round(c.max.HP * (this.has(c, 'regen') ? 0.08 : 0.04));
      c.hp = Math.min(c.max.HP, c.hp + h);
      ev.push({ t: 'heal', target: c, amount: h });
    }
    if (c.hp > 0 && c.passives.includes('mpRegen')) {
      c.mp = Math.min(c.max.MP, c.mp + 3);
    }
    if (this.has(c, 'guard')) this.removeStatus(c, 'guard');
    return ev;
  }

  /** Damage / effect of one hit of an action on its targets, graded by the player's timing. */
  hit(a: Action, index: number, grade: Grade): BattleEvent[] {
    const ev: BattleEvent[] = [];
    const c = a.actor;
    const S = Skills[a.skill];
    let targets = a.targets.filter((t) => (S.Kind === 'revive' || (a.item && Items[a.item].Use?.Revive) ? t.hp <= 0 : t.hp > 0));
    if (!a.item && S.Target === 'random_enemy') {
      const pool = this.alive(c.side === 'hero' ? 'enemy' : 'hero');
      targets = pool.length ? [pool[Math.floor(this.rng() * pool.length)]] : [];
    } else if (!targets.length && (S.Target === 'enemy' || (a.item && this.itemTarget(a.item) === 'enemy'))) {
      // the chosen foe fell: retarget the nearest living one
      const pool = this.alive(c.side === 'hero' ? 'enemy' : 'hero');
      targets = pool.slice(0, 1);
      a.targets = targets;
    }
    if (c.side === 'hero' && grade === 'perfect') this.addMomentum(8, ev);
    for (const t of targets) {
      if (a.item) ev.push(...this.useItem(c, t, a.item));
      else ev.push(...this.applySkill(c, t, S, a, index, grade));
    }
    return ev;
  }

  private useItem(c: Combatant, t: Combatant, item: string): BattleEvent[] {
    const ev: BattleEvent[] = [];
    const U = Items[item].Use ?? {};
    if (U.Revive && t.hp <= 0) {
      t.hp = Math.max(1, Math.round(t.max.HP * U.Revive));
      ev.push({ t: 'revive', target: t });
    }
    if (U.HP && t.hp > 0) {
      const h = Math.min(U.HP, t.max.HP - t.hp);
      t.hp += h;
      ev.push({ t: 'heal', target: t, amount: h });
    }
    if (U.MP && t.hp > 0) {
      const m = Math.min(U.MP, t.max.MP - t.mp);
      t.mp += m;
      ev.push({ t: 'heal', target: t, amount: m, mp: true });
    }
    if (U.Cure) ev.push(...this.cure(t));
    if (U.Momentum) this.addMomentum(U.Momentum, ev);
    if (U.Damage) {
      const el = U.Element ?? 'Physical';
      ev.push(...this.dealDamage(c, t, U.Damage * (1 + c.level * 0.04), el, 'none', 1, false));
    }
    return ev;
  }

  private applySkill(c: Combatant, t: Combatant, S: SkillDef, a: Action, index: number, grade: Grade): BattleEvent[] {
    const ev: BattleEvent[] = [];
    const heal = c.passives.includes('healBoost') ? 1.25 : 1;
    switch (S.Kind) {
      case 'attack':
      case 'magic': {
        const element: Element = a.skill === 'attack' ? c.attackElement : S.Element;
        const phys = S.Kind === 'attack';
        const atk = phys ? this.stat(c, 'Atk') : this.stat(c, 'Mag');
        const def = phys ? this.stat(t, 'Def') * (1 - (S.Pierce ?? 0)) : this.stat(t, 'Res');
        const pairBoost = a.partner ? 1 + this.stat(a.partner, phys ? 'Mag' : 'Atk') / Math.max(1, atk) * 0.35 : 1;
        const raw = atk * S.Power * (phys ? 2 : 2.1) * (50 / (50 + def)) * pairBoost;
        ev.push(...this.dealDamage(c, t, raw, element, grade, (S.Stagger ?? 0) + 1, phys, S.Melee));
        if (t.hp > 0 && S.Status && index === a.hits - 1) ev.push(...this.tryStatus(t, S.Status, c));
        if (S.Buff && index === a.hits - 1) for (const b of S.Buff) for (const ally of c.side === 'hero' ? this.alive('hero') : [c]) ev.push(...this.tryStatus(ally, b, c));
        if (c.passives.includes('hpDrain') && phys) {
          const last = ev.filter((e) => e.t === 'damage').pop() as { amount: number } | undefined;
          if (last) {
            const h = Math.round(last.amount * 0.15);
            c.hp = Math.min(c.max.HP, c.hp + h);
            if (h > 0) ev.push({ t: 'heal', target: c, amount: h });
          }
        }
        if (a.skill === 'drain') {
          const last = ev.find((e) => e.t === 'damage') as { amount: number } | undefined;
          if (last) {
            c.hp = Math.min(c.max.HP, c.hp + Math.round(last.amount * 0.6));
            ev.push({ t: 'heal', target: c, amount: Math.round(last.amount * 0.6) });
          }
        }
        break;
      }
      case 'heal': {
        if (S.Cure) ev.push(...this.cure(t));
        const amount = Math.round((this.stat(c, 'Mag') * S.Power * 2 + 12) * heal * (grade === 'perfect' ? 1.2 : 1));
        if (S.Power > 0) {
          const h = Math.min(amount, t.max.HP - t.hp);
          t.hp += h;
          ev.push({ t: 'heal', target: t, amount: h });
        }
        if (S.Buff) for (const b of S.Buff) ev.push(...this.tryStatus(t, b, c));
        break;
      }
      case 'revive': {
        if (t.hp <= 0) {
          t.hp = Math.max(1, Math.round(t.max.HP * (S.Percent ?? 0.3) * heal));
          t.atb = 0;
          ev.push({ t: 'revive', target: t });
        }
        break;
      }
      case 'buff':
        for (const b of S.Buff ?? []) ev.push(...this.tryStatus(t, b, c));
        break;
      case 'debuff':
        if (S.Status) {
          const r = this.tryStatus(t, S.Status, c);
          ev.push(...(r.length ? r : [{ t: 'miss', target: t } as BattleEvent]));
        }
        break;
      case 'scan':
        t.scanned = true;
        for (const w of t.weak) this.reveal(t, w, ev);
        ev.push({ t: 'scan', target: t });
        break;
      case 'steal': {
        const E = Enemies[t.key];
        const has = E?.Steal && !t.statuses.some((s) => s.id === '_stolen');
        if (has && this.rng() < 0.55 + c.max.Luck * 0.01) {
          this.state.give(E.Steal!);
          t.statuses.push({ id: '_stolen', turns: 999 });
          ev.push({ t: 'steal', target: t, item: E.Steal! });
        } else ev.push({ t: 'steal', target: t, item: null });
        break;
      }
    }
    return ev;
  }

  private reveal(t: Combatant, el: Element, ev: BattleEvent[]): void {
    if (t.side !== 'enemy' || t.revealed.includes(el)) return;
    t.revealed.push(el);
    const b = this.state.d.bestiary[t.key];
    if (b && !b.revealed.includes(el)) b.revealed.push(el);
    ev.push({ t: 'reveal', target: t, element: el });
  }

  private dealDamage(c: Combatant, t: Combatant, raw: number, element: Element, grade: Grade, stagger: number, phys: boolean, melee = false): BattleEvent[] {
    const ev: BattleEvent[] = [];
    if (phys && this.has(c, 'blind') && this.rng() < 0.5) return [{ t: 'miss', target: t }];
    if (phys && this.rng() < 0.03) return [{ t: 'miss', target: t }];
    let dmg = raw * (0.92 + this.rng() * 0.16);
    const critChance = phys ? c.max.Luck / 220 + (c.passives.includes('crit') ? 0.15 : 0) : 0;
    const crit = this.rng() < critChance;
    if (crit) dmg *= 1.5;
    const weak = t.weak.includes(element);
    const resist = t.resist.includes(element);
    if (t.absorb.includes(element)) {
      const h = Math.round(dmg * 0.5);
      t.hp = Math.min(t.max.HP, t.hp + h);
      return [{ t: 'absorb', target: t, amount: h }];
    }
    if (weak) dmg *= 1.5;
    if (resist) dmg *= 0.5;
    if (t.broken) dmg *= 1.5;
    if (this.has(t, 'barrier')) dmg *= 0.6;
    // timing: heroes' strikes / blocks
    if (c.side === 'hero') dmg *= grade === 'perfect' ? 1.35 : grade === 'good' ? 1.1 : 1;
    else if (t.side === 'hero') {
      const block = t.passives.includes('blockBoost') ? 0.35 : 0.5;
      dmg *= grade === 'perfect' ? block : grade === 'good' ? 0.8 : 1;
      if (grade === 'perfect') this.addMomentum(10, ev);
    }
    let amount = Math.max(1, Math.round(dmg));
    if (t.side === 'hero' && t.hp - amount <= 0 && t.passives.includes('lastStand') && !t.lastStandUsed && t.hp > 1) {
      t.lastStandUsed = true;
      amount = t.hp - 1;
      ev.push({ t: 'laststand', target: t });
    }
    t.hp = Math.max(0, t.hp - amount);
    ev.push({ t: 'damage', target: t, amount, crit, weak, resist, grade, element });
    if (weak) {
      this.reveal(t, element, ev);
      if (c.side === 'hero') this.addMomentum(5, ev);
    }
    // shield / break (weakness hits only)
    if (t.side === 'enemy' && weak && !t.broken && t.hp > 0) {
      t.shield = Math.max(0, t.shield - stagger - (grade === 'perfect' ? 1 : 0));
      if (t.shield === 0) {
        t.broken = true;
        t.atb = 0;
        t.charging = null;
        this.state.d.stats.breaks++;
        this.addMomentum(20, ev);
        ev.push({ t: 'break', target: t });
      }
    }
    if (this.has(t, 'sleep') && t.hp > 0) {
      this.removeStatus(t, 'sleep');
      ev.push({ t: 'status', target: t, id: 'sleep', on: false });
    }
    if (t.hp <= 0) ev.push(...this.fallen(t));
    else if (t.side === 'enemy') ev.push(...this.checkPhase(t));
    // counter (Riposte): melee hits on a hero may be answered
    if (t.side === 'hero' && t.hp > 0 && melee && t.passives.includes('counter') && c.hp > 0 && this.rng() < 0.3) {
      const back = Math.max(1, Math.round(this.stat(t, 'Atk') * 1.2 * (50 / (50 + this.stat(c, 'Def')))));
      c.hp = Math.max(0, c.hp - back);
      ev.push({ t: 'counter', who: t, target: c, amount: back });
      if (c.hp <= 0) ev.push(...this.fallen(c));
    }
    return ev;
  }

  private addMomentum(n: number, ev: BattleEvent[]): void {
    const v = Math.min(100, this.momentum + n);
    if (v !== this.momentum) {
      this.momentum = v;
      ev.push({ t: 'momentum', value: v });
    }
  }

  /** 0 HP: a foe with a transformation still ahead transforms instead of falling (an overkill can't skip a phase). */
  private fallen(t: Combatant): BattleEvent[] {
    if (t.side === 'enemy' && (Enemies[t.key].Phases ?? []).slice(t.phase).some((p) => p.Become)) {
      t.hp = 1;
      return this.checkPhase(t);
    }
    return this.downed(t);
  }
  private downed(t: Combatant): BattleEvent[] {
    t.hp = 0;
    t.statuses = t.statuses.filter((s) => s.id === '_stolen');
    t.atb = 0;
    t.charging = null;
    t.waiting = false;
    this.ready = this.ready.filter((r) => r !== t);
    this.queue = this.queue.filter((q) => q.actor !== t);
    return [{ t: 'down', target: t }];
  }

  private checkPhase(t: Combatant): BattleEvent[] {
    const E = Enemies[t.key];
    const P = E.Phases ?? [];
    const ev: BattleEvent[] = [];
    while (t.phase < P.length && t.hp / t.max.HP <= P[t.phase].At) {
      const ph = P[t.phase++];
      if (ph.Say) ev.push({ t: 'say', who: t, text: ph.Say });
      if (ph.Become) {
        this.transform(t, ph.Become);
        ev.push({ t: 'transform', target: t, into: ph.Become });
        break;
      }
      if (ph.Moves.length) t.moves = ph.Moves;
      for (const b of ph.Buff ?? []) ev.push(...this.tryStatus(t, b, t));
    }
    return ev;
  }
  private transform(t: Combatant, into: string): void {
    const E: EnemyDef = Enemies[into];
    Object.assign(t, {
      key: into, name: E.Name, sprite: E.Sprite, level: E.Level, max: this.scaled(E.Stats), hp: this.scaled(E.Stats).HP, mp: E.Stats.MP, statuses: [], shield: E.Shield + (this.opts.scale?.Shield ?? 0), shieldMax: E.Shield + (this.opts.scale?.Shield ?? 0), broken: false,
      weak: [...E.Weak], resist: [...(E.Resist ?? [])], absorb: [...(E.Absorb ?? [])], immune: [...(E.Immune ?? [])], revealed: [], scanned: false, moves: E.Moves, phase: 0, charging: null, atb: 40,
    });
    const b = this.state.d.bestiary[into] ?? (this.state.d.bestiary[into] = { seen: 0, defeated: 0, revealed: [] });
    b.seen++;
  }

  tryStatus(t: Combatant, s: StatusApply, by: Combatant): BattleEvent[] {
    if (t.hp <= 0 || t.immune.includes(s.Id)) return [];
    const harmful = HARMFUL.has(s.Id);
    let chance = s.Chance;
    if (harmful && t.side !== by.side) chance *= t.boss ? 0.5 : 1;
    if (harmful) chance *= 1 + (by.max.Luck - t.max.Luck) * 0.01;
    if (this.rng() >= chance) return [];
    this.addStatus(t, { id: s.Id, turns: s.Turns });
    return [{ t: 'status', target: t, id: s.Id, on: true }];
  }
  addStatus(t: Combatant, s: Status): void {
    const e = t.statuses.find((x) => x.id === s.id);
    if (e) e.turns = Math.max(e.turns, s.turns);
    else t.statuses.push({ ...s });
  }
  removeStatus(t: Combatant, id: string): void {
    t.statuses = t.statuses.filter((s) => s.id !== id);
  }
  private cure(t: Combatant): BattleEvent[] {
    const ev: BattleEvent[] = [];
    for (const s of t.statuses.filter((x) => HARMFUL.has(x.id))) ev.push({ t: 'status', target: t, id: s.id, on: false });
    t.statuses = t.statuses.filter((x) => !HARMFUL.has(x.id));
    return ev;
  }

  /** After an action: statuses of the actor age, gauge resets, victory / defeat. */
  end(a: Action): BattleEvent[] {
    const ev: BattleEvent[] = [];
    const c = a.actor;
    c.atb = a.skip === 'broken' ? 30 : 0;
    if (!a.chargeOnly && !a.skip) {
      for (const s of c.statuses) if (s.id !== 'guard' && s.id !== '_stolen') s.turns--;
    } else if (a.skip) for (const s of c.statuses) if (s.id === 'sleep' || s.id === 'shock') s.turns--;
    for (const s of c.statuses.filter((x) => x.turns <= 0)) ev.push({ t: 'status', target: c, id: s.id, on: false });
    c.statuses = c.statuses.filter((x) => x.turns > 0);
    if (a.partner) a.partner.atb = 0;
    this.queue = this.queue.filter((q) => q !== a);
    this.checkEnd();
    return ev;
  }
  checkEnd(): void {
    if (this.outcome) return;
    if (!this.alive('enemy').length) this.outcome = 'win';
    else if (!this.alive('hero').length) this.outcome = 'lose';
  }

  /** Writes HP / MP back to the save and computes the rewards of a win. */
  finish(): Rewards {
    for (const h of this.heroes) {
      const s = this.state.d.heroes[h.key];
      s.hp = Math.max(this.outcome === 'win' ? 1 : 0, h.hp);
      s.mp = h.mp;
    }
    const r: Rewards = { xp: 0, gold: 0, items: [] };
    this.state.d.stats.battles++;
    if (this.outcome !== 'win') return r;
    this.state.d.stats.wins++;
    const goldUp = this.heroes.some((h) => h.passives.includes('goldUp')) ? 1.25 : 1;
    for (const e of this.enemies) {
      const E = Enemies[e.key];
      r.xp += E.XP;
      r.gold += Math.round(E.Gold * goldUp);
      const b = this.state.d.bestiary[e.key];
      if (b) b.defeated++;
      for (const d of E.Drops) if (this.rng() < d.Chance) {
        const have = r.items.find((x) => x[0] === d.Item);
        if (have) have[1]++;
        else r.items.push([d.Item, 1]);
      }
    }
    this.state.d.gold += r.gold;
    for (const [it, n] of r.items) this.state.give(it, n);
    return r;
  }
}
