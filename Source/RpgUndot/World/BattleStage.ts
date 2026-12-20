/**
 * Battles happen where the party stands (no separate arena): heroes step to the right of the screen, the foes appear on
 * the left, the camera swoops into a low side shot. The rules are Game/Battle.ts; this file is the show: ATB command
 * menus, target picking, timed-hit / block cues, melee dashes, spell circles, Niagara + pixel effects, hit-stop, shake,
 * knockback, damage numbers, breaks, boss phase lines and transformations, victory / level-ups and game over.
 */
import { FLinearColor, FVector } from '@undot/core';
import { Sfx } from '../Game/Audio';
import { Battle, STATUS_NAMES, type Action, type BattleEvent, type Combatant, type Grade, type Rewards } from '../Game/Battle';
import { Enemies, Heroes, Items, Skills } from '../Game/Data';
import { input } from '../Game/Input';
import { addXp, type LevelUp } from '../Game/Stats';
import type { Element } from '../Game/Types';
import { esc, portraitUrl, type ListItem, type Modal } from '../Ui/Ui';
import type { AGroundRing } from './Fx';
import { groundZ } from './Ground';
import { APixelSprite, Sheets } from './PixelSprite';
import type { Game } from './Game';

export interface BattleSetup {
  enemies: string[];
  boss?: boolean;
  advantage?: 'party' | 'enemy';
  music?: string;
  scale?: { HP?: number; Atk?: number; Spd?: number; Shield?: number };
  canFlee?: boolean;
  /** story battles: no retreat to the shrine on defeat */
  story?: boolean;
}

interface Unit {
  c: Combatant;
  sprite: APixelSprite;
  hx: number;
  hy: number;
  hz: number;
  tag: HTMLElement | null;
  height: number;
  /** knockback offset (cm, decays) */
  kb: number;
  fading: boolean;
}

const ELEMENT_COLOR: Record<Element, string> = { Physical: '#e8e0d0', Fire: '#ff8a4a', Ice: '#8ad8ff', Storm: '#c8a8ff', Holy: '#ffe08a', Shadow: '#c070ff' };
const ELEMENT_ICON: Record<Element, string> = { Physical: '⚔', Fire: '🜂', Ice: '❄', Storm: 'ϟ', Holy: '✶', Shadow: '☾' };
const CIRCLE: Record<Element, string> = { Physical: 'circle_blood', Fire: 'circle_blood', Ice: 'circle_frost', Storm: 'circle_arcane', Holy: 'circle_holy', Shadow: 'circle_arcane' };

/** A modal that hands every frame to a function (cues, pickers); `done` closes it. */
class FnModal implements Modal {
  constructor(public el: HTMLElement, private fn: (dt: number) => void, private onClose: () => void = () => {}) {}
  input(dt: number): void {
    this.fn(dt);
  }
  close(): void {
    this.onClose();
  }
}

export class BattleStage {
  active = false;
  b: Battle | null = null;
  units = new Map<string, Unit>();
  private root: HTMLElement;
  private partyEl!: HTMLElement;
  private enemyEl!: HTMLElement;
  private momentumEl!: HTMLElement;
  private nameEl: HTMLElement | null = null;
  private helpEl!: HTMLElement;
  private cx = 0;
  private cy = 0;
  private cz = 0;
  private freeze = 0;
  private menuOpen = false;
  private ring: AGroundRing | null = null;
  private ring2: AGroundRing[] = [];
  private setup: BattleSetup | null = null;
  private selTargets = new Set<string>();
  private snapshot: string | null = null;

  constructor(private g: Game) {
    this.root = g.ui.battle;
  }

  // ------------------------------------------------------------------------------------------------ run
  async run(setup: BattleSetup): Promise<'win' | 'lose' | 'fled'> {
    const g = this.g;
    this.snapshot = JSON.stringify(g.state.d);
    for (;;) {
      const r = await this.fight(setup);
      if (r !== 'lose') return r;
      const choice = await g.gameOver(!setup.story);
      if (choice === 'retry') {
        g.state.d = JSON.parse(this.snapshot);
        continue;
      }
      return 'lose';
    }
  }

  private async fight(setup: BattleSetup): Promise<'win' | 'lose' | 'fled'> {
    const g = this.g;
    this.setup = setup;
    const b = (this.b = new Battle(g.state, setup.enemies, { boss: setup.boss, advantage: setup.advantage, scale: setup.scale, canFlee: setup.canFlee }));
    b.speed = g.settings.battleSpeed;
    this.active = true;
    g.field.locked = true;
    g.field.setHidden(true);
    // ---- the arena: where the party stands
    const [px, py, pz] = g.field.pos;
    this.cx = px;
    this.cy = py;
    this.cz = pz;
    Sfx.play('encounter');
    Sfx.music(setup.music ?? (setup.boss ? 'boss' : 'battle'));
    g.ui.flash('#ffffff', 0.7, 0.4);
    g.rig.shake(18, 0.3);
    const W = g.world;
    // heroes reuse the field sprites (leader + followers)
    const heroSprites = [g.field.leader!, ...g.field.followers];
    b.heroes.forEach((h, i) => {
      const sp = heroSprites[i];
      // a diagonal line on the right, the front hero nearest the camera
      const hx = this.cx + 60 - i * 70, hy = this.cy + 160 + i * 88;
      const hz = groundZ(W, hx, hy, this.cz, this.cz + 400);
      sp.Visible = 1;
      sp.Facing = 'l';
      sp.Play(h.hp > 0 ? 'ready' : 'down');
      this.units.set(h.uid, { c: h, sprite: sp, hx, hy, hz, tag: null, height: sp.BodyHeight(), kb: 0, fading: false });
      void this.walkTo(this.units.get(h.uid)!, hx, hy, 0.45, true);
    });
    b.enemies.forEach((e, i) => {
      const sp = W.SpawnActor(APixelSprite, null)!;
      const big = Enemies[e.key].Boss ? 1.25 : 1;
      sp.SetSheet(e.sprite, big);
      const n = b.enemies.length;
      const hx = this.cx + (n === 1 ? 20 : 110 - i * (200 / Math.max(1, n - 1))), hy = this.cy - 210 - (i % 2) * 130 - (big > 1 ? 90 : 0);
      const hz = groundZ(W, hx, hy, this.cz, this.cz + 400);
      sp.Facing = 'r';
      sp.Visible = 0;
      sp.MoveTo(hx, hy, hz);
      sp.Play('idle');
      this.units.set(e.uid, { c: e, sprite: sp, hx, hy, hz, tag: null, height: sp.BodyHeight(), kb: 0, fading: false });
    });
    // ---- camera swoop
    g.rig.mode = 'fixed';
    await g.rig.shotTo({ x: this.cx - 60, y: this.cy + 40, z: this.cz + 120, dist: 3000, pitch: -38, yaw: 0, fov: 34 }, 0.0001);
    void g.rig.shotTo({ x: this.cx - 170, y: this.cy + 80, z: this.cz + 100, dist: setup.boss ? 2300 : 2050, pitch: -22, yaw: 0, fov: 34 }, 1.1);
    this.buildUi();
    for (const u of this.units.values())
      if (u.c.side === 'enemy') {
        g.fx.burst('NS_Dust', u.hx, u.hy, u.hz + 30, 1.4);
        void this.fadeIn(u);
      }
    await g.wait(0.6);
    g.ui.banner(setup.advantage === 'party' ? 'First Strike!' : setup.advantage === 'enemy' ? 'Ambushed!' : setup.boss ? b.enemies[0].name : 'Battle', setup.boss ? Enemies[b.enemies[0].key].Desc.split('.')[0] : '');
    await g.wait(0.7);
    // ---- the fight
    while (!b.outcome) {
      if (b.queue.length && !this.menuOpen) {
        await this.perform(b.queue[0]);
        continue;
      }
      if (b.ready.length && !this.menuOpen) void this.command(b.ready[0]);
      const dt = await g.nextFrame();
      b.tick(dt, this.menuOpen && g.settings.waitMode);
      this.refreshUi();
    }
    const outcome = b.outcome;
    while (g.ui.busy) g.ui.closeAll();
    this.menuOpen = false;
    let rewards: Rewards | null = null;
    if (outcome === 'win') rewards = b.finish();
    else b.finish();
    if (outcome === 'win') await this.victory(rewards!);
    else if (outcome === 'fled') {
      Sfx.play('cancel');
      for (const u of this.units.values()) if (u.c.side === 'hero') void this.walkTo(u, u.hx + 0, u.hy + 400, 0.5, false);
      await g.wait(0.6);
    } else {
      Sfx.music('gameover');
      await g.wait(1.6);
    }
    await this.teardown(outcome !== 'lose');
    return outcome;
  }

  private async teardown(back: boolean): Promise<void> {
    const g = this.g;
    if (back) await g.ui.fade(1, 0.35);
    this.root.innerHTML = '';
    this.root.classList.add('hidden');
    this.ring?.Destroy();
    this.ring = null;
    for (const r of this.ring2) r.Destroy();
    this.ring2 = [];
    for (const u of this.units.values()) if (u.c.side === 'enemy') u.sprite.Destroy();
    this.units.clear();
    this.active = false;
    this.b = null;
    g.field.setHidden(false);
    g.field.locked = false;
    g.field.syncParty();
    g.field.teleport(this.cx, this.cy, this.cz);
    g.field.grace = 2.5;
    g.rig.snap();
    g.restoreMusic();
    if (back) await g.ui.fade(0, 0.45);
  }

  // ------------------------------------------------------------------------------------------------ ui
  private buildUi(): void {
    const r = this.root;
    r.classList.remove('hidden');
    r.innerHTML = `<div class="fb-frame fb-bparty"></div><div class="fb-frame fb-enemies"></div>
      <div class="fb-momentum"><span>Momentum</span><div class="fb-bar"><i style="width:0%"></i></div></div><div class="fb-help"></div>`;
    this.partyEl = r.querySelector('.fb-bparty')!;
    this.enemyEl = r.querySelector('.fb-enemies')!;
    this.momentumEl = r.querySelector('.fb-momentum')!;
    this.helpEl = r.querySelector('.fb-help')!;
    for (const u of this.units.values()) {
      if (u.c.side !== 'enemy') continue;
      const t = document.createElement('div');
      t.className = 'fb-etag';
      r.appendChild(t);
      u.tag = t;
    }
    this.refreshUi();
  }
  private refreshUi(): void {
    const b = this.b;
    if (!b || !this.partyEl) return;
    this.partyEl.innerHTML = b.heroes
      .map((h) => {
        const hp = h.hp / h.max.HP, mp = h.mp / Math.max(1, h.max.MP), atb = h.atb / 100;
        const st = h.statuses.filter((s) => !s.id.startsWith('_')).map((s) => STATUS_NAMES[s.id] ?? s.id).join(', ');
        return `<div class="fb-brow${b.ready[0] === h ? ' ready' : ''}${h.hp <= 0 ? ' down' : ''}"><span>${esc(h.name)}${st ? `<br><small style="color:#ffb86a">${esc(st)}</small>` : ''}</span>
          <span><span class="v num">${h.hp} / ${h.max.HP}</span><div class="fb-bar hp${hp < 0.3 ? ' low' : ''}"><i style="width:${hp * 100}%"></i></div></span>
          <span><span class="v num">${h.mp} / ${h.max.MP}</span><div class="fb-bar mp"><i style="width:${mp * 100}%"></i></div></span>
          <span><div class="fb-bar atb${atb >= 1 ? ' full' : ''}"><i style="width:${Math.min(1, atb) * 100}%"></i></div></span></div>`;
      })
      .join('');
    this.enemyEl.innerHTML = b.enemies
      .filter((e) => e.hp > 0)
      .map((e) => `<div class="fb-erow${e.broken ? ' broken' : ''}"><span>${esc(e.name)}</span><span class="sh">${e.broken ? 'BREAK' : '◆'.repeat(Math.max(0, e.shield))}</span></div>`)
      .join('');
    const m = b.momentum;
    this.momentumEl.classList.toggle('full', m >= 100);
    (this.momentumEl.querySelector('i') as HTMLElement).style.width = `${Math.min(100, m)}%`;
  }
  /** Floating tags over the foes (position follows the camera every frame). */
  private placeTags(): void {
    const [w, h] = this.g.ui.viewSize();
    for (const u of this.units.values()) {
      if (!u.tag) continue;
      const c = u.c;
      if (c.hp <= 0) {
        u.tag.classList.add('hidden');
        continue;
      }
      const loc = u.sprite.GetActorLocation();
      const p = this.g.rig.project(loc.X, loc.Y, loc.Z + u.height + 20, w, h);
      if (!p) continue;
      const [x, y] = this.g.ui.toPanel(p[0], p[1]);
      u.tag.style.left = `${x}px`;
      u.tag.style.top = `${y}px`;
      const hp = c.hp / c.max.HP;
      const weak = c.revealed.map((e) => ELEMENT_ICON[e]).join(' ');
      const html = `<div class="nm">${esc(c.name)}</div>${c.charging ? `<div class="charge">${esc(Skills[c.charging].Name)}!</div>` : ''}
        <div class="shd">${c.broken ? '<b style="color:#ff5a3a">BREAK</b>' : '◆'.repeat(Math.max(0, c.shield)) + '<span style="opacity:.3">' + '◆'.repeat(Math.max(0, c.shieldMax - c.shield)) + '</span>'}</div>
        <div class="fb-bar hp"><i style="width:${hp * 100}%"></i></div>${weak ? `<div class="wk">Weak ${weak}</div>` : ''}`;
      if (u.tag.innerHTML !== html) u.tag.innerHTML = html;
      u.tag.classList.toggle('sel', this.selTargets.has(c.uid));
      u.tag.classList.remove('hidden');
    }
  }
  private actName(text: string, kind: '' | 'enemy' | 'dual' = ''): void {
    this.nameEl?.remove();
    const el = document.createElement('div');
    el.className = `fb-actname ${kind}`;
    el.textContent = text;
    this.root.appendChild(el);
    this.nameEl = el;
  }
  private clearName(): void {
    this.nameEl?.remove();
    this.nameEl = null;
  }
  /** Panel position of a unit's point (0 = feet, 1 = head). */
  private screenOf(u: Unit, k = 0.6): [number, number] {
    const [w, h] = this.g.ui.viewSize();
    const l = u.sprite.GetActorLocation();
    const p = this.g.rig.project(l.X, l.Y, l.Z + u.height * k, w, h) ?? [w / 2, h / 2];
    return this.g.ui.toPanel(p[0], p[1]);
  }
  private pop(u: Unit, text: string, cls = ''): void {
    const [x, y] = this.screenOf(u, 0.75);
    this.g.ui.popup(x, y, text, cls);
  }

  /** Per frame (sprites, tags, knockback); called by the game while a battle runs. */
  update(dt: number): void {
    if (!this.active) return;
    const fdt = this.freeze > 0 ? 0 : dt;
    this.freeze = Math.max(0, this.freeze - dt);
    for (const u of this.units.values()) {
      if (u.kb !== 0) {
        u.kb *= Math.exp(-dt * 10);
        if (Math.abs(u.kb) < 1) u.kb = 0;
        const l = u.sprite.GetActorLocation();
        if (!this.moving.has(u)) u.sprite.MoveTo(l.X, u.hy + u.kb, l.Z);
      }
      u.sprite.Step(fdt);
    }
    this.placeTags();
  }

  // ------------------------------------------------------------------------------------------------ movement helpers
  private moving = new Set<Unit>();
  private async walkTo(u: Unit, x: number, y: number, time: number, run: boolean): Promise<void> {
    const g = this.g;
    const s = u.sprite.GetActorLocation();
    const sx = s.X, sy = s.Y, sz = s.Z;
    const tz = groundZ(g.world, x, y, sz, sz + 400);
    this.moving.add(u);
    if (Math.hypot(x - sx, y - sy) > 10) {
      u.sprite.Face(x - sx, y - sy);
      u.sprite.Play(run ? 'run' : 'walk');
    }
    let t = 0;
    while (t < time) {
      t += await g.nextFrame();
      const k = Math.min(1, t / time);
      const e = k * k * (3 - 2 * k);
      u.sprite.MoveTo(sx + (x - sx) * e, sy + (y - sy) * e, sz + (tz - sz) * e);
    }
    this.moving.delete(u);
  }
  private async fadeIn(u: Unit): Promise<void> {
    for (let t = 0; t < 0.6; ) {
      t += await this.g.nextFrame();
      u.sprite.Visible = Math.min(1, t / 0.6);
    }
  }
  private settle(u: Unit): void {
    u.sprite.Facing = u.c.side === 'hero' ? 'l' : 'r';
    u.sprite.Play(u.c.hp <= 0 ? 'down' : u.c.side === 'hero' ? (u.c.hp < u.c.max.HP * 0.25 ? 'guard' : 'ready') : 'idle', true);
  }

  // ------------------------------------------------------------------------------------------------ commands
  private async command(hero: Combatant): Promise<void> {
    const g = this.g, b = this.b!;
    this.menuOpen = true;
    const u = this.units.get(hero.uid)!;
    this.ring2.forEach((r) => r.Destroy());
    this.ring2 = [];
    const mark = g.fx.ring(new FLinearColor(1, 0.85, 0.4, 1), 1.3);
    mark.SetActorLocation(new FVector(u.hx, u.hy, u.hz + 4));
    this.ring2.push(mark);
    Sfx.play('cursor');
    u.sprite.Play('ready');
    try {
      for (;;) {
        if (hero.hp <= 0 || !hero.waiting || b.outcome) return;
        const duals = b.duals(hero);
        const items: ListItem[] = [
          { label: 'Attack', desc: `Strike with ${Heroes[hero.key].Weapon === 'bow' ? 'the bow' : 'the weapon'} (${hero.attackElement}).` },
          { label: 'Skills', desc: 'Abilities from the skill tree. Cost MP.', disabled: !hero.skills.length },
          { label: 'Dual Tech', desc: 'A combined technique with a companion. Costs a full Momentum gauge (fill it with Perfect timing).', disabled: !duals.some((d) => b.usable(hero, d)), tag: duals.length ? `${Math.floor(b.momentum)}%` : undefined },
          { label: 'Items', desc: 'Use something from the satchel.', disabled: !Object.keys(g.state.d.items).some((i) => Items[i].Kind === 'consumable') },
          { label: 'Guard', desc: 'Raise your guard: damage taken is reduced until your next turn, which comes sooner.' },
          { label: 'Flee', desc: b.canFlee ? 'Try to escape.' : 'There is no escape from this fight!', disabled: !b.canFlee },
        ];
        this.helpEl.innerHTML = `${esc(hero.name)}'s turn · <b>L / R</b> switch hero`;
        const i = await g.ui.list({ title: hero.name, items, x: 1262, y: 528, anchor: 'br', width: 250, cancel: false, onKey: (k) => k === 'l' || k === 'r' });
        if (i <= -2) {
          b.cycleReady();
          return;
        }
        if (i === 0) {
          const t = await this.pickTarget(hero, 'attack');
          if (!t) continue;
          b.command(hero, 'attack', t);
          return;
        }
        if (i === 1 || i === 2) {
          const list = i === 1 ? hero.skills : duals;
          const k = await g.ui.list({
            title: i === 1 ? 'Skills' : 'Dual Techs',
            items: list.map((s) => {
              const S = Skills[s];
              return { label: S.Name, right: S.User === 'dual' ? `${S.Momentum ?? 100}% ⚡` : `${S.MP} MP`, desc: `<em>${S.Element}</em> · ${S.Desc}${S.Pair ? ` (with ${Heroes[S.Pair.find((p) => p !== hero.key)!].Name})` : ''}`, disabled: !b.usable(hero, s) };
            }),
            x: 1262,
            y: 528,
            anchor: 'br',
            width: 470,
            showDesc: true,
            rows: 7,
          });
          if (k < 0) continue;
          const skill = list[k];
          const t = await this.pickTarget(hero, skill);
          if (t === undefined) continue;
          b.command(hero, skill, t);
          return;
        }
        if (i === 3) {
          const ids = Object.keys(g.state.d.items).filter((it) => Items[it].Kind === 'consumable');
          const k = await g.ui.list({ title: 'Items', items: ids.map((it) => ({ label: Items[it].Name, right: `×${g.state.count(it)}`, desc: Items[it].Desc })), x: 1262, y: 528, anchor: 'br', width: 420, showDesc: true, rows: 7 });
          if (k < 0) continue;
          const t = await this.pickTarget(hero, 'attack', ids[k]);
          if (t === undefined) continue;
          b.command(hero, 'attack', t, ids[k]);
          return;
        }
        if (i === 4) {
          b.guard(hero);
          Sfx.play('block');
          u.sprite.Play('guard');
          this.pop(u, 'Guard', 'info');
          return;
        }
        if (i === 5) {
          if (b.flee(hero)) {
            this.pop(u, 'Escaped!', 'info');
          } else {
            this.pop(u, "Can't escape!", 'miss');
            Sfx.play('buzz');
          }
          return;
        }
      }
    } finally {
      this.helpEl.textContent = '';
      this.ring2.forEach((r) => r.Destroy());
      this.ring2 = [];
      this.menuOpen = false;
    }
  }

  /** Target picking: undefined = cancelled, null = no single target (all / self). */
  private async pickTarget(hero: Combatant, skill: string, item?: string): Promise<Combatant | null | undefined> {
    const g = this.g, b = this.b!;
    const mode = item ? b.itemTarget(item) : Skills[skill].Target;
    const pool = b.targetsFor(hero, skill, item);
    if (!pool.length) {
      Sfx.play('buzz');
      return undefined;
    }
    const all = mode === 'enemies' || mode === 'allies' || mode === 'random_enemy';
    if (mode === 'self') return null;
    let i = 0;
    if (pool[0].side === 'enemy') {
      // start on a foe weak to this element
      const el = item ? (Items[item].Use?.Element ?? 'Physical') : skill === 'attack' ? hero.attackElement : Skills[skill].Element;
      const w = pool.findIndex((p) => p.revealed.includes(el));
      if (w >= 0) i = w;
    }
    const el = document.createElement('div');
    const showSel = () => {
      this.selTargets = new Set(all ? pool.map((p) => p.uid) : [pool[i].uid]);
      for (const r of this.ring2) r.Destroy();
      this.ring2 = [];
      for (const c of all ? pool : [pool[i]]) {
        const u = this.units.get(c.uid)!;
        const r = g.fx.ring(c.side === 'enemy' ? new FLinearColor(1, 0.35, 0.25, 1) : new FLinearColor(0.4, 1, 0.6, 1), c.side === 'enemy' && c.boss ? 2.6 : 1.5);
        const l = u.sprite.GetActorLocation();
        l.Z += 4;
        r.SetActorLocation(l);
        this.ring2.push(r);
      }
      const c = pool[i];
      const S = item ? null : Skills[skill];
      const elx = item ? null : skill === 'attack' ? hero.attackElement : S!.Element;
      const weak = elx && c.side === 'enemy' && c.revealed.includes(elx);
      this.helpEl.innerHTML = all ? `All ${pool[0].side === 'enemy' ? 'foes' : 'allies'} · <b>Enter</b> confirm` : `${esc(c.name)}${weak ? ' — <b style="color:#ff9a4a">WEAK</b>' : ''}${c.side === 'hero' ? ` — ${c.hp} / ${c.max.HP} HP` : ''} · <b>Enter</b> confirm · <b>Esc</b> back`;
    };
    showSel();
    return new Promise((resolve) => {
      const m = new FnModal(el, () => {
        if (!all && (g.ui.repeat('left') || g.ui.repeat('up'))) {
          i = (i - 1 + pool.length) % pool.length;
          Sfx.play('cursor');
          showSel();
        } else if (!all && (g.ui.repeat('right') || g.ui.repeat('down'))) {
          i = (i + 1) % pool.length;
          Sfx.play('cursor');
          showSel();
        } else if (input.down('ok')) {
          Sfx.play('confirm');
          g.ui.pop(m);
          resolve(all ? null : pool[i]);
        } else if (input.down('back')) {
          Sfx.play('cancel');
          g.ui.pop(m);
          resolve(undefined);
        }
      }, () => {
        this.selTargets.clear();
        for (const r of this.ring2) r.Destroy();
        this.ring2 = [];
        this.helpEl.textContent = '';
      });
      g.ui.push(m);
    });
  }

  // ------------------------------------------------------------------------------------------------ timing
  /**
   * A timed-hit / block cue at `u`: the outer ring closes on the inner one in `time` seconds; pressing as they meet is
   * Perfect, close is Good. Assisted timing (Settings) turns a miss into Good.
   */
  private async cue(u: Unit, time: number, block: boolean): Promise<Grade> {
    const g = this.g;
    const [x, y] = this.screenOf(u, 0.55);
    const outer = document.createElement('div');
    outer.className = `fb-cue${block ? ' block' : ''}`;
    const inner = document.createElement('div');
    inner.className = `fb-cue inner${block ? ' block' : ''}`;
    for (const e of [outer, inner]) {
      e.style.left = `${x}px`;
      e.style.top = `${y}px`;
      this.root.appendChild(e);
    }
    let t = 0, grade: Grade | null = null;
    const PERFECT = 0.075 * g.settings.timingWindow, GOOD = 0.17 * g.settings.timingWindow;
    while (t < time + GOOD && grade === null) {
      const dt = await g.nextFrame();
      t += dt;
      const k = Math.max(0, 1 - t / time);
      outer.style.transform = `scale(${0.38 + k * 2.2})`;
      outer.style.opacity = String(Math.min(1, t * 6));
      if (input.down('ok')) {
        const d = Math.abs(t - time);
        grade = d <= PERFECT ? 'perfect' : d <= GOOD ? 'good' : 'none';
      }
    }
    outer.remove();
    inner.remove();
    if (grade === null || grade === 'none') grade = g.settings.assist ? 'good' : 'none';
    if (grade === 'perfect') {
      Sfx.play('perfect');
      this.pop(u, block ? 'Perfect Block!' : 'Perfect!', 'perfect');
      g.state.d.stats.perfect++;
    } else if (grade === 'good') this.pop(u, block ? 'Block' : 'Good', 'good');
    // the rest of the wait to the impact (an early press doesn't speed the hit up)
    if (t < time) await g.wait(time - t);
    return grade;
  }

  // ------------------------------------------------------------------------------------------------ actions
  private async perform(a: Action): Promise<void> {
    const g = this.g, b = this.b!;
    const c = a.actor;
    const u = this.units.get(c.uid)!;
    const begin = b.begin(a);
    if (begin.length) await this.show(begin, a);
    if (a.skip) {
      this.pop(u, a.skip === 'broken' ? 'Recovering' : a.skip === 'sleep' ? 'Asleep…' : 'Paralysed!', 'info');
      await g.wait(0.6);
    } else if (a.chargeOnly) {
      this.actName(`${c.name} is gathering power…`, 'enemy');
      Sfx.play('charge');
      const l = u.sprite.GetActorLocation();
      g.fx.burst('NS_Aura', l.X, l.Y, l.Z + 20);
      g.fx.pixel(CIRCLE[Skills[a.skill].Element], l.X, l.Y, l.Z + 30, 2.4, { loopFor: 1.2 });
      u.sprite.Play('cast', true);
      await g.wait(1.3);
      this.clearName();
    } else if (c.hp > 0 && !b.outcome) await this.animate(a);
    const end = b.end(a);
    if (end.length) await this.show(end, a);
    this.clearName();
    for (const x of this.units.values()) if (x.c.hp > 0 && !this.moving.has(x)) this.settle(x);
    this.refreshUi();
  }

  private async animate(a: Action): Promise<void> {
    const g = this.g, b = this.b!;
    const c = a.actor;
    const u = this.units.get(c.uid)!;
    const S = Skills[a.skill];
    const hero = c.side === 'hero';
    const item = a.item ? Items[a.item] : null;
    const dual = S.User === 'dual' && a.partner;
    const ranged = !item && (a.skill === 'attack' ? hero && Heroes[c.key].Weapon === 'bow' : !S.Melee);
    const melee = !item && !ranged && (S.Kind === 'attack');
    const targets = a.targets.length ? a.targets : b.alive(hero ? 'enemy' : 'hero');
    const first = targets.find((t) => t.hp > 0) ?? targets[0];
    const tu = first ? this.units.get(first.uid) : undefined;
    // ---- name + camera
    if (item) this.actName(item.Name);
    else if (a.skill !== 'attack') this.actName(S.Name, dual ? 'dual' : hero ? '' : 'enemy');
    if (dual) {
      Sfx.play('dual');
      g.ui.flash('#ffd27a', 0.55, 0.5);
      g.rig.shake(10, 0.3);
      void g.rig.shotTo({ dist: 1150, pitch: -12 }, 0.5);
    }
    // ---- wind-up
    if (melee && tu) {
      const side = hero ? 1 : -1;
      const mx = tu.hx, my = tu.hy + side * (tu.c.side === 'enemy' && tu.c.boss ? 230 : 140);
      if (hero) Sfx.play('step');
      await this.walkTo(u, mx, my, hero ? 0.28 : 0.32, true);
      if (dual) {
        const pu = this.units.get(a.partner!.uid)!;
        void this.walkTo(pu, mx + 120, my + side * 60, 0.28, true);
      }
      u.sprite.Facing = hero ? 'l' : 'r';
    } else {
      u.sprite.Play(item ? 'cast' : a.skill === 'attack' && ranged ? 'attack' : 'cast', true);
      if (!item && a.skill !== 'attack') {
        const l = u.sprite.GetActorLocation();
        Sfx.play('magic');
        g.fx.pixel(CIRCLE[S.Element], l.X, l.Y, l.Z + 10, hero ? 2.2 : 2.8, { loopFor: 0.9, intensity: 2.8 });
        if (dual) {
          const pu = this.units.get(a.partner!.uid)!;
          pu.sprite.Play('cast', true);
          const pl = pu.sprite.GetActorLocation();
          g.fx.pixel(CIRCLE[S.Element], pl.X, pl.Y, pl.Z + 10, 2.2, { loopFor: 0.9 });
        }
        await g.wait(dual ? 0.7 : 0.45);
      } else await g.wait(0.25);
    }
    // ---- hits
    const hits = Math.max(1, a.hits);
    for (let i = 0; i < hits && !b.outcome; i++) {
      const live = a.targets.filter((t) => t.hp > 0);
      const target = live[0] ?? b.alive(hero ? 'enemy' : 'hero')[0];
      if (!target && S.Kind !== 'revive' && !(item?.Use?.Revive)) break;
      const tUnit = target ? this.units.get(target.uid)! : u;
      // the swing starts; the player times the impact
      if (melee) u.sprite.Play('attack', true);
      else if (i > 0) u.sprite.Play(ranged ? 'attack' : 'cast', true);
      const harmful = S.Kind === 'attack' || S.Kind === 'magic' || S.Kind === 'debuff';
      let grade: Grade = 'none';
      if (item) grade = 'none';
      else if (hero) grade = await this.cue(tUnit, i === 0 ? 0.5 : 0.36, false);
      else if (harmful && target?.side === 'hero') grade = await this.cue(tUnit, i === 0 ? 0.55 : 0.38, true);
      else await g.wait(0.35);
      // projectile / effect at the target
      this.impactFx(a, S, target ? targets.filter((t) => t.hp > 0 || S.Kind === 'revive') : [], ranged, item?.Use?.Element);
      const ev = b.hit(a, i, grade);
      await this.show(ev, a);
      if (i < hits - 1) await g.wait(0.12);
    }
    await g.wait(0.25);
    // ---- return
    if (melee) {
      await this.walkTo(u, u.hx, u.hy, 0.3, true);
      if (dual) {
        const pu = this.units.get(a.partner!.uid)!;
        await this.walkTo(pu, pu.hx, pu.hy, 0.3, true);
      }
    }
    if (dual) void g.rig.shotTo({ dist: this.setup?.boss ? 2300 : 2050, pitch: -22 }, 0.6);
    this.clearName();
  }

  private impactFx(a: Action, S: (typeof Skills)[string], targets: Combatant[], ranged: boolean, itemEl?: Element): void {
    const g = this.g;
    const hero = a.actor.side === 'hero';
    const el: Element = itemEl ?? (a.skill === 'attack' ? a.actor.attackElement : S.Element);
    const fxName = a.item ? (itemEl ? itemEl.toLowerCase() : 'heal') : a.skill === 'attack' ? a.actor.attackFx : S.Fx;
    for (const t of targets.slice(0, 5)) {
      const tu = this.units.get(t.uid);
      if (!tu) continue;
      const l = tu.sprite.GetActorLocation();
      const z = l.Z + tu.height * 0.5;
      g.fx.pixel(g.fx.has(fxName) ? fxName : 'hit', l.X, l.Y, z, Math.max(1.4, tu.height / 110), { flip: !hero });
      if (S.Kind === 'heal' || S.Kind === 'revive' || (a.item && !itemEl)) g.fx.burst('NS_Heal', l.X, l.Y, l.Z + 10);
      else if (S.Kind === 'buff') g.fx.burst('NS_Sparkle', l.X, l.Y, z);
      else g.fx.hit(el, l.X, l.Y, z, t.boss ? 1.5 : 1);
    }
    if (ranged) Sfx.play(a.skill === 'attack' || S.Fx === 'arrow' ? 'arrow' : el === 'Fire' ? 'fire' : el === 'Ice' ? 'ice' : el === 'Storm' ? 'storm' : el === 'Holy' ? 'holy' : el === 'Shadow' ? 'shadow' : 'magic');
  }

  // ------------------------------------------------------------------------------------------------ events
  private async show(ev: BattleEvent[], a: Action): Promise<void> {
    const g = this.g;
    let wait = 0;
    for (const e of ev) {
      switch (e.t) {
        case 'damage': {
          const u = this.units.get(e.target.uid)!;
          this.pop(u, String(e.amount), e.crit ? 'crit' : e.weak ? 'weak' : '');
          if (e.weak) this.pop(u, 'WEAK', 'weak');
          if (e.resist) this.pop(u, 'Resist', 'miss');
          u.sprite.FlashOnce(e.target.side === 'hero' ? new FLinearColor(1, 0.25, 0.2, 1) : new FLinearColor(1, 1, 1, 1), 0.16);
          if (e.target.hp > 0) u.sprite.Play('hurt', true);
          u.kb = (e.target.side === 'enemy' ? -1 : 1) * (e.crit ? 70 : 38) * (e.target.boss ? 0.4 : 1);
          this.freeze = Math.max(this.freeze, e.crit ? 0.13 : 0.07);
          g.rig.shake(e.crit ? 16 : e.target.side === 'hero' ? 9 : 6, 0.22);
          Sfx.play(e.crit ? 'crit' : e.grade === 'perfect' && a.actor.side === 'enemy' ? 'block' : 'hit');
          if (e.target.side === 'hero' && e.amount > e.target.max.HP * 0.3) g.ui.flash('#ff3020', 0.18, 0.3);
          wait = Math.max(wait, 0.3);
          break;
        }
        case 'heal': {
          const u = this.units.get(e.target.uid)!;
          this.pop(u, `+${e.amount}`, e.mp ? 'mp' : 'heal');
          u.sprite.FlashOnce(new FLinearColor(0.4, 1, 0.5, 1), 0.25);
          Sfx.play('heal');
          wait = Math.max(wait, 0.3);
          break;
        }
        case 'absorb': {
          const u = this.units.get(e.target.uid)!;
          this.pop(u, `Absorb +${e.amount}`, 'heal');
          break;
        }
        case 'miss':
          this.pop(this.units.get(e.target.uid)!, 'Miss', 'miss');
          Sfx.play('miss');
          break;
        case 'status':
          if (!e.id.startsWith('_') && e.id !== 'guard') this.pop(this.units.get(e.target.uid)!, `${e.on ? '' : '− '}${STATUS_NAMES[e.id] ?? e.id}`, 'info');
          break;
        case 'break': {
          const u = this.units.get(e.target.uid)!;
          this.pop(u, 'BREAK!', 'break');
          const l = u.sprite.GetActorLocation();
          g.fx.burst('NS_Break', l.X, l.Y, l.Z + u.height * 0.5, 1.4);
          Sfx.play('break');
          g.rig.shake(22, 0.4);
          g.ui.flash('#ffe0a0', 0.35, 0.3);
          this.freeze = 0.18;
          g.state.d.stats.breaks++;
          wait = Math.max(wait, 0.6);
          break;
        }
        case 'recover':
          this.pop(this.units.get(e.target.uid)!, 'Recovered', 'info');
          break;
        case 'down': {
          const u = this.units.get(e.target.uid)!;
          if (e.target.side === 'enemy') {
            Sfx.play('ko');
            u.sprite.Play('down', true);
            void this.dissolve(u);
          } else {
            Sfx.play('ko');
            u.sprite.Play('down', true);
            this.pop(u, 'K.O.', 'miss');
          }
          wait = Math.max(wait, 0.5);
          break;
        }
        case 'revive': {
          const u = this.units.get(e.target.uid)!;
          u.sprite.Play('ready', true);
          this.pop(u, 'Revived', 'heal');
          break;
        }
        case 'say': {
          const u = this.units.get(e.who.uid)!;
          u.sprite.Play('cast', true);
          const pt = portraitUrl(e.who.key, 'angry');
          if (pt) await g.ui.say(e.who.name, pt, e.text);
          else {
            this.actName(`“${e.text}”`, 'enemy');
            await g.wait(2.2);
            this.clearName();
          }
          break;
        }
        case 'charge':
          this.actName(e.text, 'enemy');
          await g.wait(1.2);
          break;
        case 'transform': {
          const u = this.units.get(e.target.uid)!;
          Sfx.play('roar');
          g.ui.flash('#c0e0ff', 0.9, 1.0);
          g.rig.shake(26, 0.8);
          const l = u.sprite.GetActorLocation();
          g.fx.burst('NS_Break', l.X, l.Y, l.Z + 100, 2);
          await g.wait(0.4);
          u.sprite.SetSheet(Enemies[e.into].Sprite, 1.25);
          u.sprite.Facing = 'r';
          const S = Sheets[Enemies[e.into].Sprite];
          u.height = S.Cell * 2.4 * S.Scale * 1.25 * 0.9;
          u.sprite.Play('idle', true);
          Sfx.music('final');
          g.ui.banner(Enemies[e.into].Name, 'The true form');
          await g.wait(1.2);
          break;
        }
        case 'reveal':
          this.pop(this.units.get(e.target.uid)!, `Weak: ${e.element}`, 'weak');
          break;
        case 'scan': {
          const t = e.target;
          g.ui.toast(`<em>${esc(t.name)}</em> — HP ${t.hp}/${t.max.HP} · Weak: ${t.weak.join(', ') || 'none'}${t.resist.length ? ` · Resists: ${t.resist.join(', ')}` : ''}${t.absorb.length ? ` · Absorbs: ${t.absorb.join(', ')}` : ''}`);
          break;
        }
        case 'steal':
          this.pop(this.units.get(e.target.uid)!, e.item ? `Stole ${Items[e.item].Name}!` : 'Nothing to steal', e.item ? 'info' : 'miss');
          if (e.item) Sfx.play('coin');
          break;
        case 'counter': {
          const u = this.units.get(e.who.uid)!;
          u.sprite.Play('attack', true);
          this.pop(this.units.get(e.target.uid)!, `Counter ${e.amount}`, 'weak');
          Sfx.play('swing');
          break;
        }
        case 'laststand':
          this.pop(this.units.get(e.target.uid)!, 'Last Stand!', 'perfect');
          Sfx.play('chime');
          break;
        case 'momentum':
          if (e.value >= 100) {
            Sfx.play('chime');
            this.helpEl.innerHTML = '<b style="color:#ffd77a">Momentum full — a Dual Tech is ready!</b>';
          }
          break;
      }
    }
    this.refreshUi();
    if (wait) await g.wait(wait);
  }

  private async dissolve(u: Unit): Promise<void> {
    if (u.fading) return;
    u.fading = true;
    const l = u.sprite.GetActorLocation();
    this.g.fx.burst('NS_HitShadow', l.X, l.Y, l.Z + u.height * 0.4, 0.8);
    for (let t = 0; t < 0.8; ) {
      t += await this.g.nextFrame();
      u.sprite.Visible = Math.max(0, 1 - t / 0.8);
    }
    this.g.fx.burst('NS_Dust', l.X, l.Y, l.Z + 20);
  }

  // ------------------------------------------------------------------------------------------------ victory
  private async victory(r: Rewards): Promise<void> {
    const g = this.g, b = this.b!;
    Sfx.music('victory');
    const s = g.state;
    for (const u of this.units.values()) if (u.c.side === 'hero' && u.c.hp > 0) u.sprite.Play('victory', true);
    void g.rig.shotTo({ x: this.cx - 40, y: this.cy + 330, z: this.cz + 100, dist: 1100, pitch: -12 }, 1.2);
    // hunts
    if (s.quest('s_hunt') && s.cond('quest:s_hunt=hunt')) {
      const wolves = b.enemies.filter((e) => e.key === 'frost_wolf').length;
      if (wolves) {
        const n = Number(s.flag('wolves_hunted') ?? 0) + wolves;
        s.set('wolves_hunted', n);
        g.ui.toast(n >= 5 ? '<em>The Lodge Hunt</em> — the pack is broken. Return to Brannoc.' : `<em>The Lodge Hunt</em> — frost wolves ${Math.min(5, n)} / 5`);
      }
    }
    const ups: LevelUp[] = [];
    for (const h of b.heroes) {
      const hs = s.d.heroes[h.key];
      ups.push(...addXp(hs, h.key, h.hp > 0 ? r.xp : Math.round(r.xp / 2)));
    }
    await g.wait(0.8);
    const lines = [`<div>Experience <em>${r.xp}</em> · Gold <em>${r.gold}</em></div>`];
    if (r.items.length) lines.push(`<div>${r.items.map(([it, n]) => `${esc(Items[it].Name)} ×${n}`).join(' · ')}</div>`);
    for (const up of ups) {
      lines.push(`<div style="color:#ffd77a">${esc(Heroes[up.hero].Name)} reached level ${up.level}! <small style="color:#cdbf9f">${Object.entries(up.gains).map(([k, v]) => `${k} +${v}`).join(' ')}</small></div>`);
      const u = [...this.units.values()].find((x) => x.c.key === up.hero && x.c.side === 'hero');
      if (u) {
        const l = u.sprite.GetActorLocation();
        g.fx.burst('NS_LevelUp', l.X, l.Y, l.Z + 10);
        g.fx.pixel('levelup', l.X, l.Y, l.Z + 90, 2);
      }
    }
    if (ups.length) {
      Sfx.play('levelup');
      lines.push('<div style="font-size:14px;color:#cdbf9f">Skill points gained — spend them in the menu (Skills).</div>');
    }
    const el = document.createElement('div');
    el.className = 'fb-frame fb-parch fb-result';
    el.innerHTML = `<h2>Victory</h2>${lines.join('')}`;
    this.root.appendChild(el);
    await g.waitConfirm(0.6);
    el.remove();
  }
}

export { ELEMENT_COLOR };
