/**
 * The field: the party walking the world (the possessed character moves with collision, its pixel sprite and the
 * followers trail behind it), people on their daily schedules, chests, gathering spots, Ember Shrines, story triggers
 * and the roaming monster symbols that start battles (strike first from behind / get ambushed).
 */
import { AActor, FRotator, FVector, LoadObject, UCLASS, UNiagaraComponent, UStaticMesh, UStaticMeshComponent, type APawn } from '@undot/core';
import { Sfx } from '../Game/Audio';
import { Encounters, Enemies, Field as FieldData, Heroes, Items, Npcs, placeAt, regionAt, roadPoint, type RegionDef } from '../Game/Data';
import { input } from '../Game/Input';
import type { EncounterGroup, NpcDef } from '../Game/Types';
import { groundZ } from './Ground';
import { APixelSprite } from './PixelSprite';
import type { Game } from './Game';

@UCLASS()
export class AProp extends AActor {
  readonly Mesh: UStaticMeshComponent;
  constructor() {
    super();
    this.Mesh = this.CreateDefaultSubobject(UStaticMeshComponent, 'Mesh');
    this.RootComponent = this.Mesh;
    this.Mesh.SetCollisionProfileName('NoCollision');
  }
  SetMesh(path: string): void {
    this.Mesh.SetStaticMesh(LoadObject(UStaticMesh, path));
  }
}

export interface FieldNpc {
  id: string;
  def: NpcDef;
  sprite: APixelSprite;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeY: number;
  wander: number;
  wanderT: number;
  tx: number;
  ty: number;
  face: string;
  shown: boolean;
  /** hidden by a scene ("remove") until its schedule entry changes */
  removed: string;
  entry: string;
  talking: boolean;
  barkT: number;
}
interface Spot {
  kind: 'npc' | 'chest' | 'gather' | 'shrine';
  id: string;
  x: number;
  y: number;
  z: number;
  label: string;
  verb: string;
  r: number;
}
interface Symbol {
  key: string;
  region: string;
  sx: number;
  sy: number;
  sz: number;
  spread: number;
  group: EncounterGroup | null;
  sprite: APixelSprite | null;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  t: number;
  /** game minute when it may appear again */
  until: number;
  stun: number;
  chasing: boolean;
  zT: number;
}

const CM = 100;
const FOOT = 90; // capsule half height

export class Field {
  pawn: APawn | null = null;
  leader: APixelSprite | null = null;
  followers: APixelSprite[] = [];
  trail: [number, number, number][] = [];
  npcs = new Map<string, FieldNpc>();
  chests = new Map<string, AProp>();
  gatherFx = new Map<string, UNiagaraComponent | null>();
  shrineFx = new Map<string, UNiagaraComponent | null>();
  symbols: Symbol[] = [];
  region: RegionDef | null = null;
  /** foot position of the leader (cm) */
  pos: [number, number, number] = [0, 0, 0];
  facing: [number, number] = [-1, 0];
  spot: Spot | null = null;
  /** seconds without symbol contact (after battles / fleeing) */
  grace = 0;
  private scheduleT = 0;
  private triggerT = 0;
  private lastHour = -1;
  private symbolT = 0;
  private strikeT = 0;
  private props: AProp[] = [];
  private barkEl: HTMLElement | null = null;
  private barkFor: FieldNpc | null = null;
  private barkLeft = 0;
  hidden = false;
  /** a scene / battle is moving the party: no input */
  locked = false;
  private moveTmp = new FVector();

  constructor(private g: Game) {}

  // ------------------------------------------------------------------------------------------------ set-up
  init(pawn: APawn | null): void {
    this.pawn = pawn;
    const W = this.g.world;
    this.leader = W.SpawnActor(APixelSprite, null)!;
    for (const [id, def] of Object.entries(Npcs)) {
      const sprite = W.SpawnActor(APixelSprite, null)!;
      sprite.SetSheet(def.Sprite);
      sprite.Visible = 0;
      sprite.Step(0);
      this.npcs.set(id, { id, def, sprite, x: 0, y: 0, z: 0, homeX: 0, homeY: 0, wander: 0, wanderT: 0, tx: 0, ty: 0, face: 'front', shown: false, removed: '', entry: '', talking: false, barkT: 4 + Math.random() * 8 });
    }
    for (const [id, c] of Object.entries(FieldData.Chests)) {
      const [x, y, z] = placeAt(c.At, c.Off).map((v) => v * CM);
      const p = W.SpawnActor(AProp, new FVector(x, y, groundZ(W, x, y, z, z + 400)), new FRotator(0, 90, 0))!;
      p.SetMesh('/Game/Frostbound/Meshes/SM_Chest');
      this.chests.set(id, p);
      this.props.push(p);
    }
    // monster symbol spawn points
    for (const [rid, R] of Object.entries(Encounters.Regions)) {
      R.Spawns.forEach((s, i) => {
        const p = s.Road ? roadPoint(s.Road, s.T ?? 0.5) : placeAt(s.Place!, s.Off ?? [0, 0]);
        const [x, y, z] = [p[0] * CM, p[1] * CM, p[2] * CM];
        this.symbols.push({ key: `${rid}:${i}`, region: rid, sx: x, sy: y, sz: z, spread: (s.Spread ?? 8) * CM, group: null, sprite: null, x, y, z, tx: x, ty: y, t: 0, until: 0, stun: 0, chasing: false, zT: 0 });
      });
    }
    this.barkEl = document.createElement('div');
    this.barkEl.className = 'fb-frame fb-parch hidden';
    Object.assign(this.barkEl.style, { padding: '4px 12px', fontSize: '15px', transform: 'translate(-50%, -100%)', pointerEvents: 'none', whiteSpace: 'nowrap' });
    this.g.ui.panel.appendChild(this.barkEl);
  }

  /** Rebuilds the party sprites from the save (after load / join / leave). */
  syncParty(): void {
    const s = this.g.state;
    const W = this.g.world;
    const party = s.d.party;
    this.leader!.SetSheet(Heroes[party[0]].Sprite);
    while (this.followers.length < party.length - 1) {
      const f = W.SpawnActor(APixelSprite, null)!;
      this.followers.push(f);
    }
    while (this.followers.length > party.length - 1) this.followers.pop()!.Destroy();
    this.followers.forEach((f, i) => {
      if (f.SheetId !== Heroes[party[i + 1]].Sprite) f.SetSheet(Heroes[party[i + 1]].Sprite);
      f.Visible = this.hidden ? 0 : 1;
    });
    this.snapFollowers();
  }
  snapFollowers(): void {
    const [x, y, z] = this.pos;
    this.trail = [];
    const bx = -this.facing[0], by = -this.facing[1];
    for (let i = 0; i < 40; i++) this.trail.push([x + bx * i * 30, y + by * i * 30, z]);
    this.formation = this.formationSlots();
    this.idleT = 1;
    this.followers.forEach((f, i) => {
      const p = this.formation![i] ?? this.trailAt((i + 1) * 140);
      f.MoveTo(p[0], p[1], p[2]);
      f.Facing = this.leader!.Facing;
      f.Play('idle');
    });
  }
  private idleT = 0;
  private formation: ([number, number, number] | null)[] | null = null;
  /** Spots behind the leader (its facing frame): two at the shoulders, the third further back; null = blocked (a wall,
   *  a fountain rim…), that follower keeps to the trail. */
  private formationSlots(): ([number, number, number] | null)[] {
    const [x, y, z] = this.pos;
    const fx = this.facing[0], fy = this.facing[1];
    const SLOTS: [number, number][] = [[115, -80], [115, 80], [215, 0]];
    return SLOTS.map(([back, side]) => {
      const sx = x - fx * back - fy * side, sy = y - fy * back + fx * side;
      const gz = groundZ(this.g.world, sx, sy, z, z + 300);
      return Math.abs(gz - z) > 45 ? null : [sx, sy, gz];
    });
  }
  private trailAt(dist: number): [number, number, number] {
    let acc = 0;
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc + d >= dist) {
        const k = (dist - acc) / Math.max(1, d);
        return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      }
      acc += d;
    }
    return this.trail[this.trail.length - 1] ?? this.pos;
  }

  /** Puts the party at a world point (cm, feet); z from the ground. */
  teleport(x: number, y: number, zHint?: number): void {
    const W = this.g.world;
    const z = groundZ(W, x, y, zHint ?? 0, (zHint ?? 0) + 600);
    this.pos = [x, y, z];
    if (this.pawn) {
      this.moveTmp.X = x;
      this.moveTmp.Y = y;
      this.moveTmp.Z = z + FOOT + 4;
      this.pawn.TeleportTo(this.moveTmp, new FRotator());
    }
    this.leader?.MoveTo(x, y, z);
    this.snapFollowers();
    this.region = regionAt(x / CM, y / CM);
    this.g.rig.follow.x = x;
    this.g.rig.follow.y = y;
    this.g.rig.follow.z = z + 80;
  }
  teleportPlace(place: string, off: [number, number] = [0, 0]): void {
    const p = placeAt(place, off);
    this.teleport(p[0] * CM, p[1] * CM, p[2] * CM);
  }

  setHidden(h: boolean): void {
    this.hidden = h;
    for (const n of this.npcs.values()) n.sprite.Visible = h ? 0 : n.shown ? 1 : 0;
    for (const s of this.symbols) if (s.sprite) s.sprite.Visible = h ? 0 : 1;
    for (const f of this.followers) f.Visible = h ? 0 : 1;
    if (this.barkEl) this.barkEl.classList.add('hidden');
  }

  // ------------------------------------------------------------------------------------------------ people
  private entryOf(n: FieldNpc) {
    const s = this.g.state, h = s.hour;
    if (!s.cond(n.def.If, this.g.weatherKind())) return null;
    for (const e of n.def.Schedule) {
      const inside = e.From <= e.To ? h >= e.From && h < e.To : h >= e.From || h < e.To;
      if (inside && s.cond(e.If, this.g.weatherKind())) return e;
    }
    return null;
  }
  /** Re-places the people whose schedule entry changed (every second of play, and after time skips). */
  refreshPeople(force = false): void {
    const W = this.g.world;
    for (const n of this.npcs.values()) {
      const e = this.entryOf(n);
      const key = e ? `${e.At}:${e.From}:${e.Off?.join(',') ?? ''}` : '';
      if (n.removed && n.removed !== key) n.removed = '';
      const show = !!e && e.At !== 'home' && !n.removed;
      if (key !== n.entry || force || show !== n.shown) {
        n.entry = key;
        if (show && e) {
          const [x, y, z] = placeAt(e.At, e.Off ?? [0, 0]).map((v) => v * CM);
          const gz = groundZ(W, x, y, z, z + 500);
          n.x = n.homeX = n.tx = x;
          n.y = n.homeY = n.ty = y;
          n.z = gz;
          n.wander = (e.Wander ?? 0) * CM;
          n.face = e.Face ?? 'front';
          n.sprite.FaceName(n.face);
          n.sprite.Play('idle');
          n.sprite.MoveTo(x, y, gz);
        }
        n.shown = show;
        n.sprite.Visible = show && !this.hidden ? 1 : 0;
      }
    }
  }
  npc(id: string): FieldNpc | undefined {
    return this.npcs.get(id);
  }
  removeNpc(id: string): void {
    const n = this.npcs.get(id);
    if (!n) return;
    n.removed = n.entry || 'x';
    n.shown = false;
    n.sprite.Visible = 0;
  }

  // ------------------------------------------------------------------------------------------------ chests / gather / shrines
  refreshObjects(): void {
    const s = this.g.state;
    for (const [id, p] of this.chests) {
      const C = FieldData.Chests[id];
      const open = s.d.chests.includes(id);
      const avail = s.cond(C.If, this.g.weatherKind());
      p.SetActorHiddenInGame(!avail && !open);
      p.SetMesh(open ? '/Game/Frostbound/Meshes/SM_ChestOpen' : '/Game/Frostbound/Meshes/SM_Chest');
    }
    for (const [id, G] of Object.entries(FieldData.Gather)) {
      const ok = this.gatherReady(id) && (!G.Night || s.isNight());
      let c = this.gatherFx.get(id);
      if (ok && c === undefined) {
        const [x, y, z] = placeAt(G.At, G.Off).map((v) => v * CM);
        c = this.g.fx.burst('NS_Sparkle', x, y, groundZ(this.g.world, x, y, z, z + 400) + 40);
        if (c) c.SetAutoDestroy(false);
        this.gatherFx.set(id, c);
      } else if (c) {
        if (ok && !c.IsActive()) c.Activate(true);
        if (!ok && c.IsActive()) c.Deactivate();
      }
    }
    for (const [id, S] of Object.entries(FieldData.Shrines)) {
      const lit = !!s.flag(S.Flag);
      let c = this.shrineFx.get(id);
      if (lit && c === undefined) {
        const [x, y, z] = placeAt(S.At).map((v) => v * CM);
        c = this.g.fx.burst('NS_ShrineFlame', x, y, groundZ(this.g.world, x, y, z, z + 500) + 150);
        if (c) c.SetAutoDestroy(false);
        this.shrineFx.set(id, c);
      } else if (c && !lit && c.IsActive()) c.Deactivate();
    }
  }
  gatherReady(id: string): boolean {
    const t = this.g.state.d.gathered[id];
    return t === undefined || this.g.state.d.time - t >= 24 * 60;
  }

  private spots(): Spot[] {
    const s = this.g.state, out: Spot[] = [];
    for (const n of this.npcs.values()) if (n.shown) out.push({ kind: 'npc', id: n.id, x: n.x, y: n.y, z: n.z, label: n.def.Name, verb: 'Talk', r: 230 });
    for (const [id, p] of this.chests) {
      if (s.d.chests.includes(id) || !s.cond(FieldData.Chests[id].If, this.g.weatherKind())) continue;
      const l = p.GetActorLocation();
      out.push({ kind: 'chest', id, x: l.X, y: l.Y, z: l.Z, label: 'Chest', verb: 'Open', r: 200 });
    }
    for (const [id, G] of Object.entries(FieldData.Gather)) {
      if (!this.gatherReady(id) || (G.Night && !s.isNight())) continue;
      const [x, y, z] = placeAt(G.At, G.Off).map((v) => v * CM);
      out.push({ kind: 'gather', id, x, y, z, label: Items[G.Item].Name, verb: 'Gather', r: 200 });
    }
    for (const [id, S] of Object.entries(FieldData.Shrines)) {
      const [x, y, z] = placeAt(S.At).map((v) => v * CM);
      out.push({ kind: 'shrine', id, x, y, z, label: S.Name, verb: s.flag(S.Flag) ? 'Rest' : 'Examine', r: 320 });
    }
    return out;
  }
  private nearestSpot(): Spot | null {
    const [px, py] = this.pos;
    let best: Spot | null = null, bd = 1e9;
    for (const sp of this.spots()) {
      const dx = sp.x - px, dy = sp.y - py;
      const d = Math.hypot(dx, dy);
      if (d > sp.r) continue;
      // prefer what the leader faces
      const facing = (dx * this.facing[0] + dy * this.facing[1]) / Math.max(1, d);
      const score = d - facing * 60;
      if (score < bd) {
        bd = score;
        best = sp;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------------------------------------ symbols
  private pickGroup(sym: Symbol): EncounterGroup | null {
    const R = Encounters.Regions[sym.region];
    const night = this.g.state.isNight();
    const groups = R.Groups.filter((g) => (g.Night ? night : true) && g.Enemies.every((e) => !Enemies[e].Night || night));
    if (!groups.length) return null;
    const total = groups.reduce((n, g) => n + (g.Weight ?? 1) * (g.Night && night ? 2 : 1), 0);
    let r = Math.random() * total;
    for (const g of groups) if ((r -= (g.Weight ?? 1) * (g.Night && night ? 2 : 1)) <= 0) return g;
    return groups[0];
  }
  private spawnIf(sym: Symbol): void {
    const s = this.g.state;
    const R = Encounters.Regions[sym.region];
    const spawn = R.Spawns[Number(sym.key.split(':')[1])];
    if (spawn?.If && !s.cond(spawn.If, this.g.weatherKind())) return;
    if (s.d.time < sym.until) return;
    sym.group = this.pickGroup(sym);
    if (!sym.group) return;
    const sp = this.g.world.SpawnActor(APixelSprite, null)!;
    sp.SetSheet(Enemies[sym.group.Leader].Sprite, 0.9);
    sym.sprite = sp;
    const a = Math.random() * Math.PI * 2, r = Math.random() * sym.spread;
    sym.x = sym.sx + Math.cos(a) * r;
    sym.y = sym.sy + Math.sin(a) * r;
    sym.z = groundZ(this.g.world, sym.x, sym.y, sym.sz, sym.sz + 600);
    sym.tx = sym.x;
    sym.ty = sym.y;
    sym.t = 0;
    sym.zT = 0;
    sym.chasing = false;
    sp.Visible = 0;
    sp.MoveTo(sym.x, sym.y, sym.z);
  }
  despawn(sym: Symbol, cooldownMinutes: number): void {
    if (sym.sprite) {
      const sp = sym.sprite;
      this.g.fx.burst('NS_Dust', sym.x, sym.y, sym.z + 30);
      sp.Destroy();
    }
    sym.sprite = null;
    sym.until = this.g.state.d.time + cooldownMinutes;
  }
  clearSymbols(): void {
    for (const s of this.symbols) if (s.sprite) {
      s.sprite.Destroy();
      s.sprite = null;
    }
  }
  private updateSymbols(dt: number): void {
    const [px, py] = this.pos;
    this.symbolT -= dt;
    const doSpawn = this.symbolT <= 0;
    if (doSpawn) this.symbolT = 1;
    for (const sym of this.symbols) {
      const far = Math.hypot(sym.sx - px, sym.sy - py);
      if (!sym.sprite) {
        if (doSpawn && far < 7000 && far > 1800) this.spawnIf(sym);
        continue;
      }
      if (far > 9000) {
        sym.sprite.Destroy();
        sym.sprite = null;
        continue;
      }
      const sp = sym.sprite;
      if (!this.hidden) sp.Visible = Math.min(1, sp.Visible + dt * 2);
      const E = Enemies[sym.group!.Leader];
      const speed = (E.Roam?.Speed ?? 1) * 260;
      const aggro = (E.Roam?.Aggro ?? 8) * CM;
      const d = Math.hypot(px - sym.x, py - sym.y);
      sym.stun = Math.max(0, sym.stun - dt);
      if (sym.stun > 0) {
        sp.Play('idle');
        continue;
      }
      let mx = 0, my = 0;
      if (!this.locked && this.grace <= 0 && d < aggro && Math.hypot(px - sym.sx, py - sym.sy) < sym.spread + aggro * 2) {
        if (!sym.chasing) {
          sym.chasing = true;
          this.g.emote(sp, '!');
          Sfx.play('growl');
        }
        mx = (px - sym.x) / d;
        my = (py - sym.y) / d;
        const v = speed * 1.6 * dt;
        sym.x += mx * v;
        sym.y += my * v;
      } else {
        sym.chasing = false;
        sym.t -= dt;
        if (sym.t <= 0) {
          sym.t = 2 + Math.random() * 3;
          const a = Math.random() * Math.PI * 2, r = Math.random() * sym.spread;
          sym.tx = sym.sx + Math.cos(a) * r;
          sym.ty = sym.sy + Math.sin(a) * r;
        }
        const dx = sym.tx - sym.x, dy = sym.ty - sym.y, dd = Math.hypot(dx, dy);
        if (dd > 20) {
          mx = dx / dd;
          my = dy / dd;
          sym.x += mx * speed * 0.6 * dt;
          sym.y += my * speed * 0.6 * dt;
        }
      }
      if (mx || my) {
        sp.Face(mx, my);
        sp.Play('walk');
        sym.zT -= dt;
        if (sym.zT <= 0) {
          sym.zT = 0.25;
          sym.z = groundZ(this.g.world, sym.x, sym.y, sym.z, sym.z + 300);
        }
      } else sp.Play('idle');
      sp.MoveTo(sym.x, sym.y, sym.z + (E.Sprite === 'bog_wisp' || E.Sprite === 'gloom_bat' || E.Sprite === 'ice_wraith' ? 60 + Math.sin(performance.now() / 300) * 15 : 0));
      // contact
      if (!this.locked && this.grace <= 0 && d < 120) {
        const toMx = (sym.x - px) / Math.max(1, d), toMy = (sym.y - py) / Math.max(1, d);
        const facing = toMx * this.facing[0] + toMy * this.facing[1];
        const adv = this.strikeT > 0 && facing > 0.2 ? 'party' : facing < -0.35 ? 'enemy' : undefined;
        void this.g.symbolBattle(sym.group!, adv, sym);
        return;
      }
    }
  }
  /** After a symbol battle. */
  symbolDone(sym: { key: string }, result: 'win' | 'lose' | 'fled'): void {
    const s = this.symbols.find((x) => x.key === sym.key);
    if (!s) return;
    if (result === 'win') this.despawn(s, 180);
    else {
      s.stun = 4;
      this.grace = 3;
    }
  }

  // ------------------------------------------------------------------------------------------------ per frame
  /** `free` = the player controls the party (no scene, menu or battle). */
  update(dt: number, free: boolean): void {
    const s = this.g.state;
    this.grace = Math.max(0, this.grace - dt);
    this.strikeT = Math.max(0, this.strikeT - dt);
    // ---- the leader follows the pawn
    const pawn = this.pawn;
    let speed = 0;
    if (pawn && !this.locked) {
      const mv = free ? input.move() : { x: 0, y: 0 };
      const run = input.held('run');
      const C = (pawn as unknown as { GetCharacterMovement?: () => { MaxWalkSpeed: number } }).GetCharacterMovement?.();
      if (C) C.MaxWalkSpeed = run ? 860 : 520;
      if (mv.x || mv.y) {
        this.moveTmp.X = mv.y;
        this.moveTmp.Y = mv.x;
        this.moveTmp.Z = 0;
        pawn.AddMovementInput(this.moveTmp, Math.min(1, Math.hypot(mv.x, mv.y)));
        const l = Math.hypot(mv.x, mv.y);
        this.facing = [mv.y / l, mv.x / l];
      }
      const p = pawn.GetActorLocation();
      const v = pawn.GetVelocity();
      speed = Math.hypot(v.X, v.Y);
      // safety: fell off the world
      if (p.Z < -50000) this.teleport(this.pos[0], this.pos[1], this.pos[2]);
      else this.pos = [p.X, p.Y, p.Z - FOOT];
      this.leader!.Face(this.facing[0], this.facing[1]);
      this.leader!.Play(speed > 640 ? 'run' : speed > 40 ? 'walk' : 'idle');
      this.leader!.MoveTo(this.pos[0], this.pos[1], this.pos[2]);
    }
    if (!this.locked) {
      this.g.rig.follow.x = this.pos[0];
      this.g.rig.follow.y = this.pos[1];
      this.g.rig.follow.z = this.pos[2] + 80;
      // look a little ahead of the walk (exponential easing: the same curve at any frame rate)
      const kl = 1 - Math.exp(-dt * 1.5);
      this.g.rig.lead.x += ((speed > 40 ? this.facing[0] * 160 : 0) - this.g.rig.lead.x) * kl;
      this.g.rig.lead.y += ((speed > 40 ? this.facing[1] * 220 : 0) - this.g.rig.lead.y) * kl;
    }
    // ---- followers trail
    const last = this.trail[0];
    if (!last || Math.hypot(this.pos[0] - last[0], this.pos[1] - last[1]) > 25) {
      this.trail.unshift([this.pos[0], this.pos[1], this.pos[2]]);
      if (this.trail.length > 80) this.trail.pop();
    }
    // walking: the followers trail the leader's path; standing still they settle into a loose formation behind
    this.idleT = speed > 40 ? 0 : this.idleT + dt;
    if (this.idleT > 0.6 && !this.formation) this.formation = this.formationSlots();
    else if (this.idleT === 0) this.formation = null;
    if (!this.locked) this.followers.forEach((f, i) => {
      const t = this.formation?.[i] ?? this.trailAt((i + 1) * 140);
      const cur = f.GetActorLocation();
      const dx = t[0] - cur.X, dy = t[1] - cur.Y;
      const d = Math.hypot(dx, dy);
      const k = 1 - Math.exp(-dt * 9);
      f.MoveTo(cur.X + dx * k, cur.Y + dy * k, cur.Z + (t[2] - cur.Z) * k);
      if (d > 8) {
        f.Face(dx, dy);
        f.Play(d * 9 > 640 ? 'run' : 'walk');
      } else if (d < 3) {
        f.Play('idle');
        if (this.formation) f.Facing = this.leader!.Facing;
      }
    });
    // ---- people
    this.scheduleT -= dt;
    if (this.scheduleT <= 0 || Math.floor(s.hour * 4) !== this.lastHour) {
      this.scheduleT = 1;
      this.lastHour = Math.floor(s.hour * 4);
      this.refreshPeople();
      this.refreshObjects();
    }
    for (const n of this.npcs.values()) {
      if (!n.shown || n.talking) continue;
      if (n.wander > 0) {
        n.wanderT -= dt;
        if (n.wanderT <= 0) {
          n.wanderT = 3 + Math.random() * 5;
          // a few tries for a spot on open ground (not up on a fountain rim, a stall or a wall)
          for (let k = 0; k < 4; k++) {
            const a = Math.random() * Math.PI * 2, r = Math.random() * n.wander;
            const tx = n.homeX + Math.cos(a) * r, ty = n.homeY + Math.sin(a) * r;
            if (Math.abs(groundZ(this.g.world, tx, ty, n.z, n.z + 400) - n.z) > 25) continue;
            n.tx = tx;
            n.ty = ty;
            break;
          }
        }
        const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy);
        if (d > 15) {
          const v = Math.min(d, 150 * dt);
          n.x += (dx / d) * v;
          n.y += (dy / d) * v;
          n.sprite.Face(dx, dy);
          n.sprite.Play('walk');
          n.sprite.MoveTo(n.x, n.y, n.z);
        } else n.sprite.Play('idle');
      }
    }
    // ---- barks: a short line from someone nearby now and then
    this.updateBarks(dt, free);
    // ---- interaction
    if (free && !this.locked) {
      this.spot = this.nearestSpot();
      if (input.down('ok')) {
        if (this.spot) void this.g.interact(this.spot.kind, this.spot.id);
        else {
          // a strike in the air: starts a battle with the advantage when it touches a symbol
          this.strikeT = 0.45;
          this.leader!.Play('attack', true);
          Sfx.play('swing');
          this.g.fx.pixel('slash', this.pos[0] + this.facing[0] * 90, this.pos[1] + this.facing[1] * 90, this.pos[2] + 90, 1.4, { flip: this.facing[1] < 0 });
        }
      }
    } else this.spot = null;
    // ---- region
    const r = regionAt(this.pos[0] / CM, this.pos[1] / CM);
    if (!this.region || r.Id !== this.region.Id) {
      this.region = r;
      if (free) this.g.enteredRegion(r);
    }
    // ---- triggers + symbols
    if (free && !this.locked) {
      this.triggerT -= dt;
      if (this.triggerT <= 0) {
        this.triggerT = 0.25;
        for (const [id, T] of Object.entries(FieldData.Triggers)) {
          const [x, y] = placeAt(T.At, T.Off ?? [0, 0]).map((v) => v * CM);
          if (Math.hypot(this.pos[0] - x, this.pos[1] - y) < T.Radius * CM && s.cond(T.If, this.g.weatherKind())) {
            void this.g.playScene(T.Scene, `trigger:${id}`);
            break;
          }
        }
      }
      this.updateSymbols(dt);
    } else for (const sym of this.symbols) if (sym.sprite && !this.hidden) sym.sprite.Play('idle');
    // ---- step sprites
    this.leader?.Step(dt);
    for (const f of this.followers) f.Step(dt);
    for (const n of this.npcs.values()) if (n.shown || n.sprite.Visible > 0) n.sprite.Step(dt);
    for (const sym of this.symbols) sym.sprite?.Step(dt);
  }

  private updateBarks(dt: number, free: boolean): void {
    const el = this.barkEl!;
    if (this.barkFor) {
      this.barkLeft -= dt;
      const n = this.barkFor;
      const [w, h] = this.g.ui.viewSize();
      const p = this.g.rig.project(n.x, n.y, n.z + 240, w, h);
      if (this.barkLeft <= 0 || !p || !free || !n.shown) {
        el.classList.add('hidden');
        this.barkFor = null;
      } else {
        const [x, y] = this.g.ui.toPanel(p[0], p[1]);
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.style.opacity = String(Math.min(1, this.barkLeft * 2));
      }
      return;
    }
    if (!free) return;
    for (const n of this.npcs.values()) {
      if (!n.shown || !n.def.Bark?.length) continue;
      const d = Math.hypot(n.x - this.pos[0], n.y - this.pos[1]);
      if (d > 900 || d < 150) continue;
      n.barkT -= dt;
      if (n.barkT > 0) continue;
      n.barkT = 14 + Math.random() * 14;
      this.barkFor = n;
      this.barkLeft = 3.6;
      el.textContent = n.def.Bark[Math.floor(Math.random() * n.def.Bark.length)];
      el.classList.remove('hidden');
      break;
    }
  }
}
