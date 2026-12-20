/**
 * Story runner: executes the scenes of Data/Story/*.json (README ▸ Story format). A scene is a list of commands; each
 * command is an object whose first key is its verb:
 *   { "say": "elder", "mood": "sad", "text": "…" }          dialogue line (speaker = hero / NPC id / "narrator")
 *   { "choice": [{ "text": "…", "if": "cond", "do": [ … ] }] }
 *   { "if": "cond", "then": [ … ], "else": [ … ] }
 *   { "set": "flag", "to": v }   { "add": "flag", "by": n }   { "give": "item", "count": n }   { "take": "item", "count": n }
 *   { "gold": n }   { "quest": "id", "step": "s" }   { "quest": "id", "done": true }   { "join": "hero" }   { "leave": "hero" }
 *   { "xp": n }   { "heal": true }   { "goto": "scene" }   { "call": "scene" }   { "end": true }
 *   { "battle": "group", "lose": [ … ], "flee": [ … ] }    (group = Encounters.json Bosses id)
 * Everything else (camera, actors, effects, music, shops, rest, fades, banners, weather, time…) goes to the host, which
 * knows the engine. The runner itself is engine-free: Tools/Tests run every scene against a fake host.
 */
import { Encounters, Enemies, Heroes, Items, Npcs, Quests, Scenes, Skills } from './Data';
import type { GameState } from './State';
import type { StoryCmd } from './Types';

export interface StoryHost {
  readonly state: GameState;
  weather(): string;
  say(speaker: string, mood: string, text: string): Promise<void>;
  choose(options: string[]): Promise<number>;
  battle(group: string): Promise<'win' | 'lose' | 'fled'>;
  /** host verbs (cam, move, fx, music, shop, rest, fade, wait, banner, …) */
  run(verb: string, cmd: StoryCmd): Promise<void>;
  /** state changes the host may want to show (item get, quest update, party join) */
  notify(kind: 'item' | 'gold' | 'quest' | 'join' | 'leave' | 'xp', a: string, b?: number | string): void;
}

/** Verbs the host must implement (validated by the tests). */
export const HOST_VERBS = new Set([
  'cam', 'move', 'face', 'actor', 'remove', 'anim', 'emote', 'fx', 'sfx', 'music', 'fade', 'wait', 'banner', 'shop', 'craft', 'rest',
  'teleport', 'time', 'weather', 'ending', 'shake', 'shrine', 'save', 'flash', 'title', 'credits', 'follow', 'party', 'heal',
]);

class EndScene {}

export class StoryRunner {
  running = false;
  depth = 0;
  /** the command being run (debugging / tests) */
  current: StoryCmd | null = null;
  constructor(readonly host: StoryHost) {}

  async play(scene: string): Promise<void> {
    if (!Scenes[scene]) throw new Error(`unknown scene ${scene}`);
    this.running = true;
    try {
      await this.block(Scenes[scene]);
    } catch (e) {
      if (!(e instanceof EndScene)) throw e;
    } finally {
      this.running = false;
    }
  }

  private async block(cmds: StoryCmd[]): Promise<void> {
    for (const c of cmds) await this.exec(c);
  }

  private async exec(c: StoryCmd): Promise<void> {
    this.current = c;
    const s = this.host.state;
    const verb = Object.keys(c)[0];
    const v = c[verb] as never;
    switch (verb) {
      case 'say':
        return this.host.say(String(v), String(c.mood ?? 'neutral'), String(c.text ?? ''));
      case 'choice': {
        const opts = (v as { text: string; if?: string; do?: StoryCmd[] }[]).filter((o) => s.cond(o.if, this.host.weather()));
        const i = await this.host.choose(opts.map((o) => o.text));
        return this.block(opts[i]?.do ?? []);
      }
      case 'if':
        return this.block((s.cond(String(v), this.host.weather()) ? c.then : c.else) as StoryCmd[] ?? []);
      case 'set':
        s.set(String(v), (c.to as never) ?? true);
        return;
      case 'add':
        s.set(String(v), Number(s.flag(String(v)) ?? 0) + Number(c.by ?? 1));
        return;
      case 'give': {
        const n = Number(c.count ?? 1);
        s.give(String(v), n);
        this.host.notify('item', String(v), n);
        return;
      }
      case 'take':
        s.take(String(v), Number(c.count ?? 1));
        return;
      case 'gold':
        s.d.gold = Math.max(0, s.d.gold + Number(v));
        this.host.notify('gold', '', Number(v));
        return;
      case 'quest':
        if (c.done) {
          s.finishQuest(String(v));
          this.host.notify('quest', String(v), 'done');
        } else {
          const first = !s.quest(String(v));
          s.setQuest(String(v), String(c.step));
          this.host.notify('quest', String(v), first ? 'new' : 'update');
        }
        return;
      case 'join':
        s.join(String(v), c.level as number | undefined);
        this.host.notify('join', String(v));
        return;
      case 'leave':
        s.leave(String(v));
        this.host.notify('leave', String(v));
        return;
      case 'xp':
        this.host.notify('xp', '', Number(v));
        return;
      case 'goto':
        await this.play2(String(v));
        throw new EndScene();
      case 'call':
        return this.play2(String(v));
      case 'end':
        throw new EndScene();
      case 'battle': {
        const r = await this.host.battle(String(v));
        // a lost / fled story battle runs its block, then the scene stops (what follows assumes a win)
        if (r === 'lose' || r === 'fled') {
          const alt = (r === 'lose' ? c.lose : c.flee) as StoryCmd[] | undefined;
          if (alt) await this.block(alt);
          throw new EndScene();
        }
        if (r === 'win' && c.win) return this.block(c.win as StoryCmd[]);
        return;
      }
      default:
        if (!HOST_VERBS.has(verb)) throw new Error(`unknown story verb "${verb}"`);
        return this.host.run(verb, c);
    }
  }
  private async play2(scene: string): Promise<void> {
    if (!Scenes[scene]) throw new Error(`unknown scene ${scene}`);
    if (++this.depth > 40) throw new Error(`scene recursion at ${scene}`);
    try {
      await this.block(Scenes[scene]);
    } catch (e) {
      if (!(e instanceof EndScene)) throw e;
    } finally {
      this.depth--;
    }
  }
}

/** Static checks of every scene: verbs, scene / item / quest / step / hero / battle / speaker references, conditions. */
export function validateStory(extraSpeakers: string[] = [], places: string[] = [], actorIds: string[] = []): string[] {
  const errors: string[] = [];
  const speakers = new Set(['narrator', '?', ...Object.keys(Heroes), ...Object.keys(Npcs), ...extraSpeakers]);
  const condRe = /^(!?)(true|false|night|day|dawn|dusk|(flag|quest|item|party|weather):[A-Za-z0-9_]+(\.done)?((>=|<=|=|>|<)-?[A-Za-z0-9_.]+)?|(gold|hour|day)(>=|<=|=|>|<)-?\d+(\.\d+)?)$/;
  const checkCond = (where: string, c: unknown) => {
    if (c === undefined) return;
    for (const a of String(c).split(/\|\||&&/)) if (!condRe.test(a.trim())) errors.push(`${where}: bad condition atom "${a.trim()}"`);
    for (const m of String(c).matchAll(/item:([A-Za-z0-9_]+)/g)) if (!Items[m[1]]) errors.push(`${where}: unknown item ${m[1]} in condition`);
    for (const m of String(c).matchAll(/quest:([A-Za-z0-9_]+)(?:=([A-Za-z0-9_]+))?/g)) {
      if (!Quests[m[1]]) errors.push(`${where}: unknown quest ${m[1]} in condition`);
      else if (m[2] && !Quests[m[1]].Steps[m[2]]) errors.push(`${where}: quest ${m[1]} has no step ${m[2]}`);
    }
  };
  const walk = (where: string, cmds: unknown) => {
    if (!Array.isArray(cmds)) {
      errors.push(`${where}: not a command list`);
      return;
    }
    cmds.forEach((c: StoryCmd, i) => {
      const at = `${where}[${i}]`;
      const verb = Object.keys(c)[0];
      const v = c[verb];
      switch (verb) {
        case 'say':
          if (!speakers.has(String(v))) errors.push(`${at}: unknown speaker ${v}`);
          if (typeof c.text !== 'string' || !c.text) errors.push(`${at}: say without text`);
          break;
        case 'choice':
          for (const o of v as { text: string; if?: string; do?: unknown }[]) {
            if (!o.text) errors.push(`${at}: choice without text`);
            checkCond(at, o.if);
            walk(`${at}.${o.text}`, o.do ?? []);
          }
          break;
        case 'if':
          checkCond(at, v);
          walk(`${at}.then`, c.then ?? []);
          if (c.else) walk(`${at}.else`, c.else);
          break;
        case 'give':
        case 'take':
          if (!Items[String(v)]) errors.push(`${at}: unknown item ${v}`);
          break;
        case 'quest':
          if (!Quests[String(v)]) errors.push(`${at}: unknown quest ${v}`);
          else if (!c.done && !Quests[String(v)].Steps[String(c.step)]) errors.push(`${at}: quest ${v} has no step ${c.step}`);
          break;
        case 'join':
        case 'leave':
          if (!Heroes[String(v)]) errors.push(`${at}: unknown hero ${v}`);
          break;
        case 'goto':
        case 'call':
          if (!Scenes[String(v)]) errors.push(`${at}: unknown scene ${v}`);
          break;
        case 'battle':
          if (!Encounters.Bosses[String(v)]) errors.push(`${at}: unknown battle group ${v}`);
          for (const k of ['win', 'lose', 'flee']) if (c[k]) walk(`${at}.${k}`, c[k]);
          break;
        case 'set':
        case 'add':
        case 'gold':
        case 'xp':
        case 'heal':
        case 'end':
          break;
        default:
          if (!HOST_VERBS.has(verb)) errors.push(`${at}: unknown verb ${verb}`);
          for (const k of ['to', 'at', 'from']) {
            const p = c[k];
            if (typeof p === 'string' && places.length && p.startsWith('place:') && !places.includes(p.slice(6))) errors.push(`${at}: unknown place ${p}`);
          }
          if ((verb === 'move' || verb === 'face' || verb === 'remove' || verb === 'anim' || verb === 'emote') && actorIds.length) {
            const a = String(v);
            if (!actorIds.includes(a) && !Heroes[a] && !Npcs[a] && a !== 'player') errors.push(`${at}: unknown actor ${a}`);
          }
      }
    });
  };
  for (const [id, cmds] of Object.entries(Scenes)) walk(id, cmds);
  for (const [id, n] of Object.entries(Npcs)) {
    for (const t of n.Talk) {
      if (!Scenes[t.Scene]) errors.push(`npc ${id}: unknown scene ${t.Scene}`);
      checkCond(`npc ${id}`, t.If);
    }
    checkCond(`npc ${id}`, n.If);
  }
  for (const [id, b] of Object.entries(Encounters.Bosses)) for (const e of b.Enemies) if (!Enemies[e]) errors.push(`battle ${id}: unknown enemy ${e}`);
  for (const [id, sk] of Object.entries(Skills)) if (sk.Pair) for (const p of sk.Pair) if (!Heroes[p]) errors.push(`skill ${id}: unknown hero ${p}`);
  return errors;
}
