/**
 * The Frostbound Crown, running: the title, the field, scenes, battles and menus over one Undot world. Owns the game
 * state, the clock, the camera rig, the atmosphere, effects and the UI, and is the story runner's host (every engine
 * verb of the story format is implemented here). Frame-driven: the player controller calls `tick(dt)`; async flows wait
 * with `wait(s)` / `nextFrame()`, which are resolved by the ticks (so they pause with the game).
 */
import type { APawn, UWorld } from '@undot/core';
import { Sfx } from '../Game/Audio';
import { Encounters, Enemies, Field as FieldData, Heroes, Items, Npcs, Quests, Scenes, StoryFiles, placeAt, type RegionDef } from '../Game/Data';
import { input } from '../Game/Input';
import { advanceClock, skipTo } from '../Game/Sky';
import { GameState, SaveStore } from '../Game/State';
import { addXp, clampHero, fullHeal } from '../Game/Stats';
import { StoryRunner, type StoryHost } from '../Game/Story';
import type { EncounterGroup, StoryCmd } from '../Game/Types';
import { Hud } from '../Ui/Hud';
import { Menus } from '../Ui/Menus';
import { esc, portraitUrl, Ui } from '../Ui/Ui';
import { Atmosphere } from './Atmosphere';
import { BattleStage } from './BattleStage';
import { CameraRig } from './CameraRig';
import { Field } from './Field';
import { FxSystem } from './Fx';
import { groundZ } from './Ground';
import { APixelSprite } from './PixelSprite';

const CM = 100;
export interface Settings {
  music: number;
  sfx: number;
  amb: number;
  textSpeed: number;
  waitMode: boolean;
  assist: boolean;
  timingWindow: number;
  battleSpeed: number;
}
const DEFAULT_SETTINGS: Settings = { music: 0.55, sfx: 0.75, amb: 0.7, textSpeed: 1, waitMode: true, assist: false, timingWindow: 1, battleSpeed: 1 };
const SETTINGS_KEY = 'frostbound:settings';

export type Mode = 'boot' | 'title' | 'field' | 'battle';

const ENDINGS: Record<string, [string, string]> = {
  shatter: ['The Crown Shattered', 'Malachar fell with his crown, and the winter broke with it.'],
  reach: ['The Hand Held Out', 'Rowan reached for the man inside the ice — and the Regent took his hand.'],
};

export class Game implements StoryHost {
  readonly ui: Ui;
  readonly rig: CameraRig;
  readonly fx: FxSystem;
  readonly atmo: Atmosphere;
  readonly field: Field;
  readonly stage: BattleStage;
  readonly story: StoryRunner;
  readonly menus: Menus;
  readonly hud: Hud;
  readonly saves = new SaveStore(typeof localStorage !== 'undefined' ? localStorage : new MemoryStorage());
  state = new GameState();
  settings: Settings = { ...DEFAULT_SETTINGS };
  mode: Mode = 'boot';
  /** a scene, interaction or menu flow is running (the field isn't free) */
  busy = 0;
  private frameWaiters: ((dt: number) => void)[] = [];
  private timers: { t: number; r: () => void }[] = [];
  private sceneActors = new Map<string, APixelSprite>();
  private lastBanner = new Map<string, number>();
  private realTime = 0;
  private titleT = 0;
  frameMs = 0;
  /** forced weather of the running scene */
  private sceneWeather = false;

  constructor(readonly world: UWorld, private pawn: APawn | null) {
    try {
      Object.assign(this.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}'));
    } catch {
      /* defaults */
    }
    input.attach();
    this.ui = new Ui(world);
    this.ui.textSpeed = this.settings.textSpeed;
    this.rig = new CameraRig(world);
    this.fx = new FxSystem(world);
    this.atmo = new Atmosphere(world);
    this.field = new Field(this);
    this.stage = new BattleStage(this);
    this.story = new StoryRunner(this);
    this.menus = new Menus(this);
    this.hud = new Hud(this);
    this.field.init(pawn);
    this.atmo.onThunder = () => this.ui.flash('#dfe8ff', 0.45, 0.35);
    Sfx.setVolumes(this.settings.music, this.settings.sfx, this.settings.amb);
  }

  saveSettings(): void {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    Sfx.setVolumes(this.settings.music, this.settings.sfx, this.settings.amb);
    this.ui.textSpeed = this.settings.textSpeed;
  }

  // ------------------------------------------------------------------------------------------------ frame
  nextFrame(): Promise<number> {
    return new Promise((r) => this.frameWaiters.push(r));
  }
  wait(seconds: number): Promise<void> {
    return new Promise((r) => this.timers.push({ t: seconds, r }));
  }
  /** Waits for Enter (after `min` seconds). */
  async waitConfirm(min = 0.3): Promise<void> {
    let t = 0;
    for (;;) {
      t += await this.nextFrame();
      if (t >= min && (input.down('ok') || input.down('back'))) {
        Sfx.play('confirm');
        return;
      }
    }
  }
  get free(): boolean {
    return this.mode === 'field' && this.busy === 0 && !this.ui.busy && !this.story.running;
  }

  tick(dt: number): void {
    const t0 = performance.now();
    dt = Math.min(dt, 0.1);
    this.realTime += dt;
    input.update();
    this.ui.update(dt);
    if (this.mode === 'field' && this.free) {
      advanceClock(this.state, dt);
      this.state.d.playTime += dt;
      if (input.down('menu')) void this.flow(() => this.menus.main());
      else if (input.down('journal')) void this.flow(() => this.menus.journal());
      else if (input.down('map')) void this.flow(() => this.menus.map());
      this.checkWarnings();
    } else if (this.mode === 'field' || this.mode === 'battle') this.state.d.playTime += dt;
    if (this.mode === 'title') {
      // a slow drift over the harbour behind the title
      this.titleT += dt;
      const [x, y, z] = placeAt('town_square').map((v) => v * CM);
      this.rig.cur.x = x + Math.cos(this.titleT * 0.05) * 1200 - 600;
      this.rig.cur.y = y + Math.sin(this.titleT * 0.05) * 1800;
      this.rig.cur.z = z + 300;
      this.rig.cur.yaw = 10 + Math.sin(this.titleT * 0.03) * 12;
      advanceClock(this.state, dt * 0.25);
    }
    if (this.mode === 'field' || this.mode === 'title') this.field.update(dt, this.free);
    this.stage.update(dt);
    for (const a of this.sceneActors.values()) a.Step(dt);
    const region = this.field.region?.Id ?? 'saltmarsh';
    this.atmo.update(dt, this.state, region, this.rig);
    const g = this.atmo.grade;
    this.rig.setGrade(g, this.mode === 'battle' ? 0.06 : 0, this.mode === 'battle' ? 0.42 : 0.3);
    this.rig.update(dt);
    this.fx.yaw = this.rig.cur.yaw;
    this.fx.update(dt);
    Sfx.update();
    this.hud.update(dt);
    // async flows waiting on this frame
    const fw = this.frameWaiters;
    this.frameWaiters = [];
    for (const f of fw) f(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const w = this.timers[i];
      w.t -= dt;
      if (w.t <= 0) {
        this.timers.splice(i, 1);
        w.r();
      }
    }
    this.frameMs = this.frameMs * 0.95 + (performance.now() - t0) * 0.05;
  }

  /** Runs an async flow with the field locked; errors are reported instead of breaking the loop. */
  async flow<T>(fn: () => Promise<T>): Promise<T | undefined> {
    this.busy++;
    try {
      return await fn();
    } catch (e) {
      console.error(e);
      this.ui.toast(`<span style="color:#f88">Error: ${esc(String((e as Error)?.message ?? e))}</span>`);
      return undefined;
    } finally {
      this.busy--;
      input.flush();
    }
  }

  // ------------------------------------------------------------------------------------------------ start / title
  async start(): Promise<void> {
    this.mode = 'title';
    this.ui.closeAll();
    await this.ui.fade(1, 0);
    this.state = new GameState();
    this.state.d.time = 17.2 * 60;
    this.field.teleportPlace('town_square', [0, 0]);
    this.field.setHidden(true);
    this.field.leader!.Visible = 0;
    this.rig.mode = 'fixed';
    Object.assign(this.rig.cur, { dist: 3200, pitch: -20, fov: 34 });
    this.atmo.snap(this.state, 'saltmarsh');
    this.field.refreshPeople(true);
    Sfx.music('title');
    void this.ui.fade(0, 1.6);
    for (;;) {
      const latest = this.saves.latest();
      const info = latest >= 0 ? this.saves.info(latest) : null;
      const choice = await this.ui.title(info ? `Lv ${info.level} · ${info.place}` : null);
      if (choice === 0 && latest >= 0) {
        const s = this.saves.load(latest);
        if (s) return this.loadGame(s);
      } else if (choice === 1) return this.newGame();
      else if (choice === 2) {
        const s = await this.menus.loadMenu();
        if (s) return this.loadGame(s);
      } else if (choice === 3) await this.menus.settings();
      this.ui.closeTitle();
    }
  }

  async newGame(): Promise<void> {
    this.ui.closeTitle();
    await this.ui.fade(1, 0.8);
    this.state = new GameState();
    fullHeal(this.state);
    this.enterField();
    const st = FieldData.Start;
    this.field.teleportPlace(st.At, st.Off);
    this.field.syncParty();
    this.atmo.snap(this.state, this.field.region?.Id ?? 'saltmarsh');
    void this.playScene('intro');
  }
  async loadGame(s: GameState): Promise<void> {
    this.ui.closeTitle();
    await this.ui.fade(1, 0.6);
    this.state = s;
    for (const [id, h] of Object.entries(s.d.heroes)) clampHero(h, id);
    this.enterField();
    const [x, y, z] = s.d.pos;
    if (x || y) this.field.teleport(x, y, z);
    else this.field.teleportPlace(FieldData.Start.At, FieldData.Start.Off);
    this.field.syncParty();
    this.atmo.snap(s, this.field.region?.Id ?? 'saltmarsh');
    this.field.refreshPeople(true);
    this.field.refreshObjects();
    this.rig.snap();
    this.restoreMusic();
    await this.ui.fade(0, 0.8);
    if (this.field.region) this.ui.banner(this.field.region.Name, `Day ${s.day}`);
  }
  private enterField(): void {
    this.mode = 'field';
    this.field.setHidden(false);
    this.field.leader!.Visible = 1;
    this.field.locked = false;
    this.rig.mode = 'follow';
    this.field.clearSymbols();
    this.field.refreshPeople(true);
    this.field.refreshObjects();
    this.rig.snap();
    Object.assign(this.rig.follow, { dist: 2500, pitch: -32, yaw: 0, fov: 34 });
    this.rig.snap();
  }

  async toTitle(): Promise<void> {
    await this.ui.fade(1, 0.8);
    this.ui.closeAll();
    this.mode = 'title';
    void this.start();
  }

  // ------------------------------------------------------------------------------------------------ region / music / warnings
  enteredRegion(r: RegionDef): void {
    const last = this.lastBanner.get(r.Id) ?? -999;
    if (this.realTime - last > 90) {
      this.ui.banner(r.Name, this.phaseName());
      this.lastBanner.set(r.Id, this.realTime);
    }
    this.restoreMusic();
  }
  phaseName(): string {
    const p = this.state.phase();
    return p === 'dawn' ? 'Dawn' : p === 'day' ? 'Daylight' : p === 'dusk' ? 'Dusk' : 'Night';
  }
  restoreMusic(): void {
    const r = this.field.region?.Id ?? 'saltmarsh';
    Sfx.music(Encounters.Regions[r]?.Music ?? 'field');
  }
  weatherKind(): string {
    return this.atmo.weather.kind;
  }
  weather(): string {
    return this.atmo.weather.kind;
  }
  private checkWarnings(): void {
    const s = this.state;
    if (s.isNight() && s.d.party.includes('cedric') && !s.flag('seen_night_warning') && s.flag('intro_done')) {
      s.set('seen_night_warning');
      void this.playScene('night_warning');
    } else if (this.atmo.weather.kind === 'blizzard' && s.d.party.includes('wren') && !s.flag('seen_blizzard_warning')) {
      s.set('seen_blizzard_warning');
      void this.playScene('blizzard_warning');
    }
  }

  // ------------------------------------------------------------------------------------------------ scenes
  async playScene(scene: string, _key = ''): Promise<void> {
    if (this.story.running) return;
    if (!Scenes[scene]) return;
    await this.flow(async () => {
      try {
        await this.story.play(scene);
      } finally {
        this.ui.setLetterbox(false);
        if (this.rig.mode !== 'follow') await this.rig.release(0.8);
        for (const a of this.sceneActors.values()) a.Destroy();
        this.sceneActors.clear();
        if (this.sceneWeather) {
          this.atmo.weather.forced = null;
          this.sceneWeather = false;
        }
        if (this.ui.faded) await this.ui.fade(0, 0.6);
        this.field.refreshPeople();
        this.field.refreshObjects();
      }
    });
  }

  /** Interaction with a field spot (talk / chest / gather / shrine). */
  async interact(kind: string, id: string): Promise<void> {
    await this.flow(async () => {
      const s = this.state;
      if (kind === 'npc') {
        const n = this.field.npc(id)!;
        const talk = n.def.Talk.find((t) => s.cond(t.If, this.weatherKind()));
        if (!talk) return;
        n.talking = true;
        const [px, py] = this.field.pos;
        n.sprite.Face(px - n.x, py - n.y);
        n.sprite.Play('idle');
        this.field.leader!.Face(n.x - px, n.y - py);
        this.field.facing = [(n.x - px) / Math.max(1, Math.hypot(n.x - px, n.y - py)), (n.y - py) / Math.max(1, Math.hypot(n.x - px, n.y - py))];
        Sfx.play('cursor');
        try {
          this.busy--;
          await this.playScene(talk.Scene);
        } finally {
          this.busy++;
          n.talking = false;
          n.sprite.FaceName(n.face);
        }
      } else if (kind === 'chest') await this.openChest(id);
      else if (kind === 'gather') this.gather(id);
      else if (kind === 'shrine') await this.shrine(id);
    });
  }

  private async openChest(id: string): Promise<void> {
    const s = this.state;
    const C = FieldData.Chests[id];
    if (C.Guard) {
      Sfx.play('growl');
      this.ui.toast('Something stirs beside the chest!');
      await this.wait(0.6);
      const B = Encounters.Bosses[C.Guard];
      const r = await this.stage.run({ enemies: B.Enemies, boss: B.Music === 'boss', music: B.Music, scale: B.Scale, canFlee: true });
      if (r !== 'win') {
        if (r === 'lose') await this.defeat();
        return;
      }
    }
    s.d.chests.push(id);
    Sfx.play('chest');
    const p = this.field.chests.get(id)!;
    p.SetMesh('/Game/Frostbound/Meshes/SM_ChestOpen');
    const l = p.GetActorLocation();
    this.fx.burst('NS_Sparkle', l.X, l.Y, l.Z + 60);
    this.fx.pixel('motes', l.X, l.Y, l.Z + 80, 1.4);
    const got: string[] = [];
    for (const [it, n] of C.Items) {
      s.give(it, n);
      got.push(`${Items[it].Name} ×${n}`);
    }
    if (C.Gold) {
      s.d.gold += C.Gold;
      got.push(`${C.Gold} gold`);
    }
    await this.ui.notice(`<h3>Treasure</h3>${got.map((x) => `<div>${esc(x)}</div>`).join('')}`);
  }
  private gather(id: string): void {
    const s = this.state;
    const G = FieldData.Gather[id];
    const n = G.Count[0] + Math.floor(Math.random() * (G.Count[1] - G.Count[0] + 1));
    s.give(G.Item, n);
    s.d.gathered[id] = s.d.time;
    Sfx.play('gather');
    const [x, y, z] = placeAt(G.At, G.Off).map((v) => v * CM);
    this.fx.pixel('motes', x, y, groundZ(this.world, x, y, z, z + 400) + 60, 1.2);
    this.field.leader!.Play('cast', true);
    this.ui.toast(`Gathered <em>${esc(Items[G.Item].Name)}</em> ×${n}`);
    this.field.refreshObjects();
  }
  private async shrine(id: string): Promise<void> {
    const s = this.state;
    const S = FieldData.Shrines[id];
    if (!s.flag(S.Flag)) {
      if (s.cond(S.If, this.weatherKind()) && S.Scene && Scenes[S.Scene]) await this.story.play(S.Scene);
      else await this.story.play(S.Scene && StoryFiles.Common.Scenes[S.Scene] ? S.Scene : 'shrine_cold');
      this.field.refreshObjects();
      return;
    }
    s.set('_last_shrine', id);
    await this.menus.shrine(id);
  }

  emote(sprite: APixelSprite, icon: string): void {
    const l = sprite.GetActorLocation();
    const [w, h] = this.ui.viewSize();
    const p = this.rig.project(l.X, l.Y, l.Z + 230, w, h);
    if (!p) return;
    const [x, y] = this.ui.toPanel(p[0], p[1]);
    this.ui.popup(x, y, icon, icon === '!' ? 'crit' : 'info');
  }

  // ------------------------------------------------------------------------------------------------ battles
  async symbolBattle(group: EncounterGroup, adv: 'party' | 'enemy' | undefined, sym: { key: string }): Promise<void> {
    if (this.busy) return;
    await this.flow(async () => {
      const r = await this.stage.run({ enemies: group.Enemies, advantage: adv, music: 'battle', canFlee: true });
      this.field.symbolDone(sym, r);
      if (r === 'lose') await this.defeat();
    });
  }
  /** Retreat to the last shrine after a lost field battle. */
  async defeat(): Promise<void> {
    const s = this.state;
    await this.ui.fade(1, 1);
    const shrine = String(s.flag('_last_shrine') ?? 'town');
    const S = FieldData.Shrines[shrine] ?? FieldData.Shrines.town;
    s.d.gold = Math.floor(s.d.gold * 0.75);
    fullHeal(s);
    this.field.teleportPlace(S.At, [-3, 0]);
    this.field.syncParty();
    this.atmo.snap(s, this.field.region?.Id ?? 'saltmarsh');
    this.rig.snap();
    this.restoreMusic();
    await this.ui.fade(0, 1);
    await this.story.play('defeat');
  }
  /** Game over: retry the battle, (field battles) retreat to the shrine, load or quit. */
  async gameOver(canRetreat: boolean): Promise<'retry' | 'retreat'> {
    for (;;) {
      const items = [{ label: 'Retry the battle' }, ...(canRetreat ? [{ label: 'Retreat to the last shrine' }] : []), { label: 'Load a save' }, { label: 'Return to the title' }];
      const el = this.ui.panelBox('<h3 style="text-align:center;font-size:40px;letter-spacing:.3em;color:#a33">Defeat</h3><div style="text-align:center">The cold closes in…</div>', 440, 170, 400, undefined, false);
      const i = await this.ui.list({ items, x: 640, y: 420, anchor: 'c', cancel: false, width: 360 });
      el.remove();
      const k = items[i].label;
      if (k.startsWith('Retry')) return 'retry';
      if (k.startsWith('Retreat')) return 'retreat';
      if (k.startsWith('Load')) {
        const s = await this.menus.loadMenu();
        if (s) {
          await this.stageAbort();
          void this.loadGame(s);
          return new Promise(() => {}); // the old flow is abandoned
        }
      } else {
        await this.stageAbort();
        void this.toTitle();
        return new Promise(() => {});
      }
    }
  }
  private async stageAbort(): Promise<void> {
    this.busy = 0;
    this.ui.closeAll();
  }

  // ------------------------------------------------------------------------------------------------ story host
  say(speaker: string, mood: string, text: string): Promise<void> {
    const name = speaker === 'narrator' ? '' : speaker === '?' ? '???' : Heroes[speaker]?.Name ?? Npcs[speaker]?.Name ?? Enemies[speaker]?.Name ?? speaker;
    const pid = Heroes[speaker] ? speaker : Npcs[speaker]?.Portrait ?? (Enemies[speaker] ? speaker : '');
    return this.ui.say(name, pid ? portraitUrl(pid, mood) : null, text);
  }
  choose(options: string[]): Promise<number> {
    return this.ui.choose(options);
  }
  async battle(group: string): Promise<'win' | 'lose' | 'fled'> {
    const B = Encounters.Bosses[group];
    this.ui.setLetterbox(false);
    const r = await this.stage.run({ enemies: B.Enemies, boss: B.Music === 'boss' || B.Music === 'final', music: B.Music, scale: B.Scale, canFlee: false, story: true });
    return r;
  }
  notify(kind: 'item' | 'gold' | 'quest' | 'join' | 'leave' | 'xp', a: string, b?: number | string): void {
    const s = this.state;
    switch (kind) {
      case 'item':
        Sfx.play('chest');
        this.ui.toast(`Received <em>${esc(Items[a].Name)}</em>${Number(b) > 1 ? ` ×${b}` : ''}`);
        break;
      case 'gold':
        Sfx.play('coin');
        this.ui.toast(Number(b) >= 0 ? `+${b} gold` : `${b} gold`);
        break;
      case 'quest': {
        const Q = Quests[a];
        if (b === 'done') {
          Sfx.play('quest');
          this.ui.toast(`Quest complete: <em>${esc(Q.Name)}</em>`);
          const R = Q.Reward;
          if (R) {
            if (R.Gold) s.d.gold += R.Gold;
            for (const [it, n] of R.Items ?? []) s.give(it, n);
            if (R.XP) this.giveXp(R.XP);
            const parts = [R.XP ? `${R.XP} XP` : '', R.Gold ? `${R.Gold} gold` : '', ...(R.Items ?? []).map(([it, n]) => `${Items[it].Name} ×${n}`)].filter(Boolean);
            if (parts.length) this.ui.toast(`Reward: ${esc(parts.join(' · '))}`);
          }
        } else {
          Sfx.play(b === 'new' ? 'quest' : 'page');
          this.ui.toast(`${b === 'new' ? 'New quest' : 'Quest updated'}: <em>${esc(Q.Name)}</em>`);
        }
        break;
      }
      case 'join': {
        clampHero(s.d.heroes[a], a);
        fullHeal(s);
        Sfx.play('levelup');
        this.ui.toast(`<em>${esc(Heroes[a].Name)}</em> joins the party!`);
        this.field.syncParty();
        break;
      }
      case 'leave':
        this.ui.toast(`${esc(Heroes[a].Name)} leaves the party.`);
        this.field.syncParty();
        break;
      case 'xp':
        this.giveXp(Number(b));
        break;
    }
  }
  giveXp(xp: number): void {
    const s = this.state;
    for (const id of s.d.party) {
      const ups = addXp(s.d.heroes[id], id, xp);
      for (const u of ups) {
        Sfx.play('levelup');
        this.ui.toast(`<em>${esc(Heroes[u.hero].Name)}</em> reached level ${u.level}!`);
      }
    }
  }

  /** World position (cm, feet) of a story target: place:<id>, npc:<id>, player, or a hero / NPC / scene actor id. */
  posOf(target: string, off?: [number, number]): [number, number, number] | null {
    const o = off ?? [0, 0];
    if (target.startsWith('place:')) {
      const [x, y, z] = placeAt(target.slice(6), o).map((v) => v * CM);
      return [x, y, groundZ(this.world, x, y, z, z + 500)];
    }
    if (target.startsWith('road:')) {
      const [x, y, z] = placeAt(target, o).map((v) => v * CM);
      return [x, y, groundZ(this.world, x, y, z, z + 500)];
    }
    const sp = this.spriteOf(target.startsWith('npc:') ? target.slice(4) : target);
    if (sp) {
      const l = sp.GetActorLocation();
      return [l.X + o[0] * CM, l.Y + o[1] * CM, l.Z];
    }
    return null;
  }
  spriteOf(id: string): APixelSprite | null {
    if (id === 'player') return this.field.leader;
    const sa = this.sceneActors.get(id);
    if (sa) return sa;
    const n = this.field.npc(id);
    if (n && n.shown) return n.sprite;
    const pi = this.state.d.party.indexOf(id);
    if (pi === 0) return this.field.leader;
    if (pi > 0) return this.field.followers[pi - 1] ?? null;
    if (n) return n.sprite;
    return null;
  }

  async run(verb: string, c: StoryCmd): Promise<void> {
    const s = this.state;
    const v = c[verb] as never as string;
    const num = (k: string, d: number) => (typeof c[k] === 'number' ? (c[k] as number) : d);
    switch (verb) {
      case 'cam': {
        const time = num('time', 1);
        this.ui.setLetterbox(true);
        if (v === 'follow') {
          await this.rig.release(time);
          return;
        }
        const p = this.posOf(v === 'player' ? 'player' : v, c.off as [number, number] | undefined);
        if (!p) return;
        // people are framed from higher up, so whoever stands south of them (the party) doesn't hide them
        const person = v.startsWith('npc:') || this.sceneActors.has(v);
        await this.rig.shotTo({ x: p[0], y: p[1], z: p[2] + (person ? 110 : 90), dist: num('dist', v === 'player' ? 1500 : this.rig.cur.dist), pitch: num('pitch', person ? -38 : -26), yaw: num('yaw', 0) }, time);
        return;
      }
      case 'move': {
        const sp = this.spriteOf(v);
        const p = this.posOf(String(c.to), c.off as [number, number] | undefined);
        if (!sp || !p) return;
        await this.moveSprite(v, sp, p, num('time', 1));
        return;
      }
      case 'face': {
        const sp = this.spriteOf(v);
        if (sp) sp.FaceName(String(c.dir ?? c.to ?? 'front'));
        return;
      }
      case 'actor': {
        const sp = this.world.SpawnActor(APixelSprite, null)!;
        sp.SetSheet(String(c.sheet ?? v));
        const p = this.posOf(String(c.at ?? 'player'), c.off as [number, number] | undefined);
        if (p) sp.MoveTo(p[0], p[1], p[2]);
        if (c.face) sp.FaceName(String(c.face));
        this.sceneActors.set(v, sp);
        return;
      }
      case 'remove': {
        const a = this.sceneActors.get(v);
        if (a) {
          a.Destroy();
          this.sceneActors.delete(v);
        } else this.field.removeNpc(v);
        return;
      }
      case 'anim': {
        const sp = this.spriteOf(v);
        sp?.Play(String(c.name ?? c.play ?? 'idle'), true);
        return;
      }
      case 'emote': {
        const sp = this.spriteOf(v);
        if (sp) this.emote(sp, String(c.icon ?? '!'));
        Sfx.play('chime');
        await this.wait(0.5);
        return;
      }
      case 'fx': {
        const p = this.posOf(String(c.at ?? 'player'), c.off as [number, number] | undefined);
        if (!p) return;
        this.fx.pixel(v, p[0], p[1], p[2] + 90, 2.2);
        const el = { fire: 'Fire', ice: 'Ice', storm: 'Storm', holy: 'Holy', shadow: 'Shadow', slash: 'Physical' }[v] as never;
        if (el) this.fx.hit(el, p[0], p[1], p[2] + 90);
        if (v === 'heal') this.fx.burst('NS_Heal', p[0], p[1], p[2] + 10);
        Sfx.play(v === 'heal' ? 'heal' : v === 'slash' ? 'swing' : v);
        await this.wait(0.4);
        return;
      }
      case 'sfx':
        Sfx.play(v);
        return;
      case 'music':
        Sfx.music(v);
        return;
      case 'fade':
        await this.ui.fade(v === 'out' ? 1 : 0, num('time', 1));
        return;
      case 'wait':
        await this.wait(Number(v) || 1);
        return;
      case 'banner':
        this.ui.banner(v, String(c.sub ?? ''));
        await this.wait(1.2);
        return;
      case 'title':
        this.ui.banner(v, 'A Tale of Aldmere');
        await this.wait(2.5);
        return;
      case 'shop':
        await this.menus.shop(v);
        return;
      case 'craft':
        await this.menus.craft(v as 'forge' | 'alchemy');
        return;
      case 'rest':
        await this.rest(v);
        return;
      case 'teleport': {
        const p = this.posOf(v, c.off as [number, number] | undefined);
        if (!p) return;
        this.field.teleport(p[0], p[1], p[2]);
        this.rig.snap();
        return;
      }
      case 'time':
        skipTo(s, Number(v));
        this.atmo.snap(s, this.field.region?.Id ?? 'saltmarsh');
        this.field.refreshPeople(true);
        return;
      case 'weather':
        this.atmo.weather.forced = v as never;
        this.sceneWeather = true;
        if (this.ui.faded) this.atmo.snap(s, this.field.region?.Id ?? 'saltmarsh');
        return;
      case 'ending':
        await this.ending();
        return;
      case 'shake':
        this.rig.shake(Number(v) * 18, 0.5 + Number(v) * 0.3);
        if (Number(v) >= 1) Sfx.play('thunder');
        return;
      case 'shrine': {
        const S = FieldData.Shrines[v];
        s.set(S.Flag);
        s.set('_last_shrine', v);
        Sfx.play('shrine');
        const p = this.posOf(`place:${S.At}`);
        if (p) {
          this.fx.burst('NS_Break', p[0], p[1], p[2] + 150, 1.2);
          this.fx.pixel('circle_holy', p[0], p[1], p[2] + 30, 3.2, { loopFor: 1.8 });
        }
        this.ui.flash('#ffd27a', 0.6, 0.8);
        this.field.refreshObjects();
        this.ui.toast(`<em>${esc(S.Name)}</em> rekindled — rest, save and travel here.`);
        await this.wait(1);
        return;
      }
      case 'save':
        this.autosave();
        return;
      case 'flash':
        this.ui.flash(v === 'warm' ? '#ffcf7a' : '#ffffff', 0.85, 0.8);
        return;
      case 'credits':
        await this.credits();
        return;
      case 'follow':
        this.field.snapFollowers();
        return;
      case 'party':
        await this.menus.party();
        return;
      case 'heal': {
        fullHeal(s);
        const [x, y, z] = this.field.pos;
        this.fx.burst('NS_Heal', x, y, z + 10);
        Sfx.play('heal');
        return;
      }
    }
  }

  private async moveSprite(id: string, sp: APixelSprite, to: [number, number, number], time: number): Promise<void> {
    const from = sp.GetActorLocation();
    const fx = from.X, fy = from.Y, fz = from.Z;
    sp.Face(to[0] - fx, to[1] - fy);
    sp.Play(Math.hypot(to[0] - fx, to[1] - fy) / time > 600 ? 'run' : 'walk');
    let t = 0;
    while (t < time) {
      t += await this.nextFrame();
      const k = Math.min(1, t / time);
      sp.MoveTo(fx + (to[0] - fx) * k, fy + (to[1] - fy) * k, fz + (to[2] - fz) * k);
      if (id === 'player') this.field.pos = [fx + (to[0] - fx) * k, fy + (to[1] - fy) * k, fz + (to[2] - fz) * k];
    }
    sp.Play('idle');
    if (id === 'player') this.field.teleport(to[0], to[1], to[2]);
    const n = this.field.npc(id);
    if (n) {
      n.x = to[0];
      n.y = to[1];
      n.z = to[2];
    }
  }

  // ------------------------------------------------------------------------------------------------ rest / time / save
  async rest(kind: string): Promise<void> {
    const s = this.state;
    if (kind === 'silent') {
      fullHeal(s);
      return;
    }
    await this.ui.fade(1, 1.2);
    Sfx.play('save');
    const to = kind === 'evening' ? 18 : 7;
    skipTo(s, to);
    fullHeal(s);
    this.atmo.snap(s, this.field.region?.Id ?? 'saltmarsh');
    this.field.refreshPeople(true);
    this.field.refreshObjects();
    await this.wait(0.8);
    await this.ui.fade(0, 1.2);
    this.ui.toast(`Rested until ${String(to).padStart(2, '0')}:00 — the party is fully restored.`);
  }
  /** Lets the clock run fast (shrine "wait"): the sky visibly turns. */
  async fastForward(toHour: number, seconds = 3): Promise<void> {
    const s = this.state;
    const start = s.d.time;
    let dh = toHour - s.hour;
    if (dh <= 0) dh += 24;
    const end = start + dh * 60;
    this.ui.setLetterbox(true);
    let t = 0;
    while (t < seconds) {
      t += await this.nextFrame();
      const k = Math.min(1, t / seconds);
      s.d.time = start + (end - start) * (k * k * (3 - 2 * k));
      this.field.refreshPeople();
    }
    s.d.time = end;
    this.ui.setLetterbox(false);
    this.field.refreshPeople(true);
    this.field.refreshObjects();
  }
  placeName(): string {
    return this.field.region?.Name ?? 'Aldmere';
  }
  autosave(slot = 0): void {
    this.state.d.pos = [...this.field.pos];
    this.saves.save(slot, this.state, this.placeName());
    Sfx.play('save');
    this.ui.toast(slot === 0 ? 'Progress saved (autosave).' : `Saved to slot ${slot}.`);
  }

  // ------------------------------------------------------------------------------------------------ ending / credits
  private async ending(): Promise<void> {
    const s = this.state;
    const [name, line] = ENDINGS[String(s.flag('ending') ?? 'shatter')] ?? ENDINGS.shatter;
    const h = Math.floor(s.d.playTime / 3600), m = Math.floor((s.d.playTime % 3600) / 60);
    await this.ui.fade(1, 1.5);
    const scr = this.ui.screen();
    scr.style.background = '#000';
    this.ui.panelBox(
      `<div style="text-align:center"><div style="font-size:18px;letter-spacing:.4em;color:#e2c178">THE END</div>
       <h3 style="font-size:40px;margin:10px 0;color:#f6e2a8">${esc(name)}</h3><div style="font-style:italic">${esc(line)}</div>
       <div style="margin-top:18px;font-size:15px;color:#cdbf9f">Play time ${h}h ${String(m).padStart(2, '0')}m · Day ${s.day} · Battles won ${s.d.stats.wins}
       · Perfect timings ${s.d.stats.perfect} · Breaks ${s.d.stats.breaks} · Chests ${s.d.chests.length} / ${Object.keys(FieldData.Chests).length}
       · Side quests ${Object.entries(s.d.quests).filter(([k, q]) => q.done && Quests[k].Kind === 'side').length} / ${Object.values(Quests).filter((q) => q.Kind === 'side').length}</div>
       ${s.flag('ending') === 'shatter' && !s.flag('isolde_trust') ? '<div style="margin-top:12px;font-size:14px;color:#9c8e70">Another ending waits for those who trust Isolde with her secret.</div>' : ''}</div>`,
      240,
      200,
      800,
      undefined,
      false,
      scr,
    );
    await this.ui.fade(0, 1);
    await this.waitConfirm(2);
    await this.ui.fade(1, 1);
    scr.remove();
  }
  private async credits(): Promise<void> {
    const html = `<h1>The Frostbound Crown</h1><div>A tale of Aldmere</div>
      <h2>Cast</h2><div>Rowan of Saltmarsh, squire</div><div>Isolde Varenne, scholar of the Isle</div><div>Brother Cedric of the Dawn</div><div>Wren, hunter of Ravenwood</div><div>Malachar, the Frost Regent</div>
      <h2>Saltmarsh Harbour</h2>${Object.values(Npcs).filter((n) => !n.Name.startsWith('Villager')).map((n) => `<div>${esc(n.Name)}</div>`).join('')}
      <h2>World</h2><div>Landscape, foliage, sky, clouds and water — generated by the Aldmere world tools</div><div>Pixel characters, portraits and effects — drawn by code, frame by frame</div>
      <h2>Music</h2><div>Harp, lute, recorder, strings and choir — composed in code for Web Audio</div>
      <h2>Engine</h2><div>Undot</div>
      <h2 style="margin-top:80px">Thank you for playing</h2>`;
    Sfx.music('ending');
    void this.ui.fade(0, 1.5);
    await this.ui.credits(html, 46);
  }

  /** The frame time of the game's own work (ms, smoothed) — shown by the debug overlay (F3). */
  debugInfo(): string {
    return `${this.frameMs.toFixed(2)} ms game · ${this.state.hour.toFixed(2)} h · ${this.atmo.weather.kind} · ${this.field.region?.Id}`;
  }
}

class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
}
