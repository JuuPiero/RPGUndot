/**
 * Engine-free tests of The Frostbound Crown's data and rules: node Tools/test.mjs
 *   - data references (items, skills, enemies, quests, places, sprites, portraits, scenes)
 *   - story: every scene validated (verbs, speakers, places, conditions) and executed against a fake host,
 *     plus a scripted walkthrough of the whole main line to the ending
 *   - English only: no Vietnamese characters in any player-visible string
 *   - clock (keyframes, wrap at midnight, time skips), weather (deterministic rolls, cross-fades), save round trip
 *   - battles: every boss group beaten by a simple AI at its expected level; ATB / timed-hit / break rules
 */
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Encounters, Enemies, Field, Heroes, Items, Npcs, Quests, Recipes, Scenes, Shops, Skills, StoryFiles, Weather, World, placeAt, regionAt } from '../../Source/RpgUndot/Game/Data';
import { GameState, SaveStore, newGame, newHero } from '../../Source/RpgUndot/Game/State';
import { StoryRunner, validateStory, type StoryHost } from '../../Source/RpgUndot/Game/Story';
import { WeatherSim, advanceClock, clockAt, clockText, pickWeather, skipTo } from '../../Source/RpgUndot/Game/Sky';
import { Battle, type Combatant } from '../../Source/RpgUndot/Game/Battle';
import { addXp, fullHeal, heroStats, learn, nodeState } from '../../Source/RpgUndot/Game/Stats';
import type { StoryCmd } from '../../Source/RpgUndot/Game/Types';

declare const __PROJECT_ROOT__: string;
const ROOT = __PROJECT_ROOT__;
let failures = 0, passes = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) passes++;
  else {
    failures++;
    console.log(`  FAIL ${name}${detail ? ': ' + detail : ''}`);
  }
}
function section(name: string): void {
  console.log(`- ${name}`);
}
function rngOf(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------------------------------
section('data references');
{
  const sprites = JSON.parse(fs.readFileSync(path.join(ROOT, 'Source/RpgUndot/Data/Sprites.json'), 'utf8'));
  const portraits = JSON.parse(fs.readFileSync(path.join(ROOT, 'Source/RpgUndot/Data/Portraits.json'), 'utf8'));
  const sheet = (id: string) => !!sprites.Sheets[id];
  const item = (where: string, id: string) => check(`${where} item ${id}`, !!Items[id]);
  for (const [id, H] of Object.entries(Heroes)) {
    check(`hero ${id} sprite`, sheet(H.Sprite));
    check(`hero ${id} portrait`, !!portraits[id]);
    for (const s of H.Start.Skills ?? []) check(`hero ${id} start skill ${s}`, !!Skills[s]);
    for (const it of Object.values(H.Start.Equip)) item(`hero ${id} equip`, it!);
    for (const n of H.Tree) {
      if (n.Skill) check(`hero ${id} node ${n.Id} skill`, !!Skills[n.Skill]);
      for (const r of n.Req) check(`hero ${id} node ${n.Id} req ${r}`, H.Tree.some((t) => t.Id === r));
    }
    check(`hero ${id} fx`, !!sprites.Fx.Effects[H.AttackFx] || H.AttackFx === 'hit', H.AttackFx);
  }
  for (const [id, S] of Object.entries(Skills)) {
    check(`skill ${id} fx`, !!sprites.Fx.Effects[S.Fx], S.Fx);
    if (S.User !== 'any' && S.User !== 'enemy' && S.User !== 'dual') check(`skill ${id} user`, !!Heroes[S.User], S.User);
  }
  for (const [id, E] of Object.entries(Enemies)) {
    check(`enemy ${id} sprite`, sheet(E.Sprite), E.Sprite);
    for (const m of E.Moves) check(`enemy ${id} move ${m.Skill}`, !!Skills[m.Skill]);
    for (const p of E.Phases ?? []) {
      for (const m of p.Moves ?? []) check(`enemy ${id} phase move ${m.Skill}`, !!Skills[m.Skill]);
      if (p.Become) check(`enemy ${id} becomes ${p.Become}`, !!Enemies[p.Become]);
    }
    for (const d of E.Drops) item(`enemy ${id} drop`, d.Item);
    if (E.Steal) item(`enemy ${id} steal`, E.Steal);
  }
  for (const [rid, R] of Object.entries(Encounters.Regions)) {
    for (const g of R.Groups) for (const e of g.Enemies) check(`region ${rid} enemy ${e}`, !!Enemies[e]);
    check(`region ${rid} known`, World.Regions.some((r) => r.Id === rid), rid);
  }
  for (const [sid, S] of Object.entries(Shops)) {
    check(`shop ${sid} keeper`, !!Npcs[S.Keeper], S.Keeper);
    for (const it of S.Stock) item(`shop ${sid}`, it.Item);
  }
  for (const [rid, R] of Object.entries(Recipes)) {
    item(`recipe ${rid} result`, R.Result);
    for (const [it] of R.Needs) item(`recipe ${rid} needs`, it);
  }
  for (const [qid, Q] of Object.entries(Quests)) {
    for (const [st, S] of Object.entries(Q.Steps)) {
      const [kind, key] = S.Target.split(':');
      const ok = kind === 'place' ? !!World.Places[key] : kind === 'npc' ? !!Npcs[key] : kind === 'shrine' ? !!Field.Shrines[key] : false;
      check(`quest ${qid}.${st} target ${S.Target}`, ok);
    }
    for (const [it] of Q.Reward?.Items ?? []) item(`quest ${qid} reward`, it);
  }
  for (const [nid, N] of Object.entries(Npcs)) {
    check(`npc ${nid} sprite`, sheet(N.Sprite), N.Sprite);
    if (N.Portrait) check(`npc ${nid} portrait`, !!portraits[N.Portrait], N.Portrait);
    for (const e of N.Schedule) check(`npc ${nid} schedule place ${e.At}`, !!placeAt(e.At, e.Off ?? [0, 0]));
  }
  for (const [cid, C] of Object.entries(Field.Chests)) {
    check(`chest ${cid} place`, !!placeAt(C.At, C.Off));
    for (const [it] of C.Items) item(`chest ${cid}`, it);
    if (C.Guard) check(`chest ${cid} guard`, !!Encounters.Bosses[C.Guard]);
  }
  for (const [gid, G] of Object.entries(Field.Gather)) {
    check(`gather ${gid} place`, !!placeAt(G.At, G.Off));
    item(`gather ${gid}`, G.Item);
  }
  for (const [tid, T] of Object.entries(Field.Triggers)) {
    check(`trigger ${tid} place`, !!placeAt(T.At, T.Off ?? [0, 0]));
    check(`trigger ${tid} scene`, !!Scenes[T.Scene], T.Scene);
  }
  for (const [sid, S] of Object.entries(Field.Shrines)) {
    check(`shrine ${sid} place`, !!World.Places[S.At]);
    if (S.Scene) check(`shrine ${sid} scene`, !!Scenes[S.Scene], S.Scene);
  }
  check('start place', !!placeAt(Field.Start.At, Field.Start.Off));
  // scene ids unique across story files
  const seen = new Map<string, string>();
  for (const [file, f] of Object.entries(StoryFiles)) for (const id of Object.keys(f.Scenes)) {
    check(`scene ${id} unique`, !seen.has(id), `${seen.get(id)} and ${file}`);
    seen.set(id, file);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
section('story validation');
{
  const extra = ['malachar'];
  const actors = ['player', ...Object.keys(Heroes), ...Object.keys(Npcs)];
  const errors = validateStory(extra, Object.keys(World.Places), actors);
  for (const e of errors) check('story', false, e);
  check('story errors', errors.length === 0);
}

// ---------------------------------------------------------------------------------------------------------------------
section('english only');
{
  // Vietnamese letters: ă â đ ê ô ơ ư and every precomposed tone mark (U+1EA0..U+1EF9), plus combining tones
  const VI = /[ăâđêôơưĂÂĐÊÔƠƯ\u1EA0-\u1EF9\u0300\u0301\u0303\u0309\u0323]/;
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(json|ts)$/.test(e.name) && e.name !== 'Portraits.json') files.push(p);
    }
  };
  walk(path.join(ROOT, 'Source'));
  files.push(path.join(ROOT, 'Data/World.json'));
  for (const f of files) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    lines.forEach((l, i) => {
      if (VI.test(l)) check(`english only ${path.relative(ROOT, f)}:${i + 1}`, false, l.trim().slice(0, 80));
    });
  }
  check('english only scanned files', files.length > 10);
}

// ---------------------------------------------------------------------------------------------------------------------
/** A fake host: records host verbs, answers choices by a policy, wins battles. */
class FakeHost implements StoryHost {
  verbs: string[] = [];
  lines = 0;
  choicePolicy: (opts: string[]) => number = () => 0;
  battles: string[] = [];
  battleResult: 'win' | 'lose' | 'fled' = 'win';
  constructor(readonly state: GameState) {}
  weather(): string {
    return 'clear';
  }
  async say(): Promise<void> {
    this.lines++;
  }
  async choose(opts: string[]): Promise<number> {
    if (!opts.length) throw new Error('choice with no available options');
    return this.choicePolicy(opts);
  }
  async battle(group: string): Promise<'win' | 'lose' | 'fled'> {
    this.battles.push(group);
    return this.battleResult;
  }
  async run(verb: string, cmd: StoryCmd): Promise<void> {
    this.verbs.push(verb);
    if (verb === 'shrine') this.state.set(Field.Shrines[String(cmd.shrine)].Flag);
    if (verb === 'time') skipTo(this.state, Number(cmd.time));
  }
  notify(): void {}
}

section('story execution');
await (async () => {
  // every scene runs against a fresh state with every choice index the scene offers
  for (const id of Object.keys(Scenes)) {
    for (let pick = 0; pick < 3; pick++) {
      const s = new GameState();
      s.set('isolde_trust');
      s.set('rowan_doubted_isolde');
      const h = new FakeHost(s);
      h.choicePolicy = (o) => Math.min(pick, o.length - 1);
      try {
        await new StoryRunner(h).play(id);
        check(`scene ${id} runs`, true);
      } catch (e) {
        check(`scene ${id} runs (choice ${pick})`, false, String(e));
      }
    }
  }

  // the whole main line, driven by the data (npc talk lists, triggers, shrines) like the game does
  const s = new GameState();
  const h = new FakeHost(s);
  const runner = new StoryRunner(h);
  const talk = async (npc: string) => {
    const N = Npcs[npc];
    check(`walkthrough: ${npc} present`, s.cond(N.If), `${N.If}`);
    const t = N.Talk.find((x) => s.cond(x.If));
    await runner.play(t!.Scene);
    return t!.Scene;
  };
  const trigger = async (id: string) => {
    const T = Field.Triggers[id];
    check(`walkthrough: trigger ${id} armed`, s.cond(T.If), T.If);
    await runner.play(T.Scene);
  };
  const shrine = async (id: string) => {
    const S = Field.Shrines[id];
    check(`walkthrough: shrine ${id} ready`, !s.flag(S.Flag) && s.cond(S.If), S.If);
    await runner.play(S.Scene!);
    check(`walkthrough: shrine ${id} lit`, !!s.flag(S.Flag));
  };
  h.choicePolicy = (o) => o.length - 1; // the trusting / pact-free path: last options
  await runner.play('intro');
  check('walkthrough: see_elder', s.quest('main1')?.step === 'see_elder');
  await talk('elder');
  await talk('cedric_npc');
  check('walkthrough: cedric joined', s.d.party.includes('cedric'));
  await shrine('town');
  await talk('farmer');
  await trigger('stones');
  check('walkthrough: letter', s.count('seal_letter') === 1);
  await talk('elder');
  check('walkthrough: main1 done', !!s.quest('main1')?.done);
  await trigger('isle');
  await talk('isolde_npc');
  check('walkthrough: isolde joined', s.d.party.includes('isolde') && !!s.flag('shrine_isle'));
  await trigger('hollow');
  await talk('wren_npc');
  check('walkthrough: wren joined', s.d.party.length === 4);
  h.choicePolicy = () => 0; // accept Morwen's pact
  await talk('witch');
  check('walkthrough: morwen pact', !!s.flag('morwen_pact') && s.count('witch_charm') === 1);
  await trigger('ruins');
  check('walkthrough: dawn staff', s.count('dawn_staff') === 1);
  await shrine('crossroads');
  check('walkthrough: act 3', s.quest('main3')?.step === 'lodge');
  await trigger('pass');
  h.choicePolicy = () => 0;
  await talk('lodgekeeper');
  check('walkthrough: isolde trust', !!s.flag('isolde_trust'));
  check('walkthrough: tarn step', s.quest('main3')?.step === 'tarn');
  await trigger('tarn');
  check('walkthrough: crest', s.count('father_crest') === 1);
  await shrine('pass');
  check('walkthrough: ward broken', !!s.flag('ward_broken') && s.quest('main4')?.step === 'gate');
  await trigger('gate');
  await trigger('court');
  h.choicePolicy = (o) => o.length - 1; // "Isolde. Talk to him."
  await trigger('throne');
  check('walkthrough: game clear', !!s.flag('game_clear') && s.flag('ending') === 'reach' && !!s.flag('malachar_lives'));
  check('walkthrough: battles', h.battles.join(',') === 'tutorial,grimtusk,isle_ambush,hollow_fight,ruins_wights,snow_troll,keep_gargoyles,keep_guard,malachar', h.battles.join(','));
  check('walkthrough: ending + credits', h.verbs.includes('ending') && h.verbs.includes('credits'));
  check('walkthrough: elder epilogue', (await talk('elder')) === 'elder_end');

  // the other ending
  const s2 = new GameState();
  s2.setQuest('main4', 'throne');
  const h2 = new FakeHost(s2);
  await new StoryRunner(h2).play('throne');
  check('ending shatter without trust', s2.flag('ending') === 'shatter' && !s2.flag('malachar_lives'));

  // side quests through their talk lists
  const s3 = new GameState();
  s3.set('cedric_joined');
  s3.join('cedric');
  const h3 = new FakeHost(s3);
  const r3 = new StoryRunner(h3);
  const talk3 = async (npc: string) => r3.play(Npcs[npc].Talk.find((x) => s3.cond(x.If))!.Scene);
  await talk3('fisher');
  check('side: lighthouse find', s3.quest('s_lighthouse')?.step === 'find');
  s3.give('corwin_lens');
  await talk3('fisher');
  check('side: lighthouse night', s3.quest('s_lighthouse')?.step === 'night');
  skipTo(s3, 21);
  await talk3('fisher');
  check('side: beacon', !!s3.quest('s_lighthouse')?.done && !!s3.flag('beacon_lit'));
  await talk3('priestess');
  await talk3('farmer');
  await talk3('priestess');
  check('side: bell', !!s3.quest('s_bell')?.done);
  s3.setQuest('main1', 'farm');
  await talk3('smith');
  s3.give('iron_ore', 3);
  await talk3('smith');
  check('side: forge', !!s3.quest('s_forge')?.done && s3.count('iron_ore') === 0 && !!s3.flag('forge_open'));
  await talk3('child');
  check('side: cat search', s3.quest('s_cat')?.step === 'search');
})();

// ---------------------------------------------------------------------------------------------------------------------
section('clock');
{
  const a = clockAt(23.999), b = clockAt(0.001), c = clockAt(24), d = clockAt(0);
  check('clock wraps (continuous at midnight)', Math.abs(a.SunPitch - b.SunPitch) < 0.5 && Math.abs(a.Night - b.Night) < 0.01, `${a.SunPitch} vs ${b.SunPitch}`);
  check('clock 24 = 0', JSON.stringify(c) === JSON.stringify(d));
  check('clock -1 = 23', Math.abs(clockAt(-1).SunPitch - clockAt(23).SunPitch) < 1e-9);
  check('noon is day', clockAt(12).Night < 0.05 && clockAt(12).SunI > 2);
  check('midnight is night', clockAt(0).Night > 0.9 && clockAt(0).Lamps > 0.9);
  // continuity: no jumps between consecutive minutes
  let maxJump = 0;
  for (let m = 0; m < 1440; m++) maxJump = Math.max(maxJump, Math.abs(clockAt(m / 60).SunPitch - clockAt((m + 1) / 60).SunPitch));
  check('clock continuous', maxJump < 2, `max sun pitch jump ${maxJump.toFixed(2)} deg/min`);
  const s = new GameState();
  check('start hour', Math.abs(s.hour - Clock.StartHour) < 1e-9 && s.day === 1);
  advanceClock(s, Clock.SecondsPerHour * 20);
  check('advance wraps day', s.day === 2 && Math.abs(s.hour - ((Clock.StartHour + 20) % 24)) < 1e-6, `${s.day} ${s.hour}`);
  skipTo(s, 7);
  check('skip to 7', Math.abs(s.hour - 7) < 1e-6 && s.day === 2, `${s.day} ${s.hour}`);
  check('clock text', clockText(s) === '07:00', clockText(s));
  s.d.time = 2 * 1440 + 21 * 60;
  check('phase night', s.phase() === 'night' && s.cond('night') && !s.cond('day'));
  s.d.time = 2 * 1440 + 12 * 60;
  check('phase day', s.phase() === 'day' && s.cond('hour>=12') && s.cond('day=3'));
}

// ---------------------------------------------------------------------------------------------------------------------
section('weather');
{
  check('weather deterministic', pickWeather('frostspine', 600) === pickWeather('frostspine', 630));
  for (const [rid, R] of Object.entries(Weather.Regions)) for (const k of Object.keys(R.Weights)) check(`weather ${rid}.${k} has a look`, !!(Weather.Looks as Record<string, unknown>)[k]);
  // each region rolls only kinds it lists
  for (const rid of Object.keys(Weather.Regions)) {
    const kinds = new Set<string>();
    for (let m = 0; m < 1440 * 30; m += 60) kinds.add(pickWeather(rid, m));
    check(`weather ${rid} kinds`, [...kinds].every((k) => k in Weather.Regions[rid].Weights), [...kinds].join(','));
  }
  const s = new GameState();
  const w = new WeatherSim();
  w.forced = 'clear';
  w.snap(s, 'mirrormere');
  check('weather snap', w.current.Wet === Weather.Looks.clear.Wet);
  w.forced = 'storm';
  const half = w.update(s, 'mirrormere', Weather.Blend / 2);
  const mid = (Weather.Looks.clear.Clouds + Weather.Looks.storm.Clouds) / 2;
  check('weather blends halfway', Math.abs(half.Clouds - mid) < 0.02, `${half.Clouds} vs ${mid}`);
  check('weather particles cross-fade', Math.abs((half.particles.rain ?? 0) - 0.5) < 0.02 && (half.particles.motes ?? 0) > 0.4, JSON.stringify(half.particles));
  const end = w.update(s, 'mirrormere', Weather.Blend);
  check('weather blend ends', end.Clouds === Weather.Looks.storm.Clouds && end.Thunder === 1);
  // a change mid-blend starts from what is on screen (no pop)
  w.forced = 'clear';
  const a = w.update(s, 'mirrormere', Weather.Blend * 0.3);
  w.forced = 'snow';
  const b = w.update(s, 'mirrormere', 0.001);
  check('weather re-blend has no pop', Math.abs(a.Clouds - b.Clouds) < 0.01, `${a.Clouds} -> ${b.Clouds}`);
  // natural weather is saved per region and changes when its time is up
  w.forced = null;
  const k1 = w.regionWeather(s, 'frostspine');
  const until = s.d.weather.frostspine.until;
  check('weather saved', !!s.d.weather.frostspine && until > s.d.time && k1 === s.d.weather.frostspine.kind);
  const s2 = GameState.fromJson(s.toJson());
  check('weather round trip', s2.d.weather.frostspine.kind === k1 && s2.d.weather.frostspine.until === until);
}

// ---------------------------------------------------------------------------------------------------------------------
section('save');
{
  const s = new GameState();
  s.join('cedric', 3);
  s.give('hi_potion', 2);
  s.set('morwen_pact');
  s.setQuest('main1', 'farm');
  s.d.chests.push('town_alley');
  s.d.time = 3 * 1440 + 125;
  const mem = new Map<string, string>();
  const store = new SaveStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) });
  store.save(1, s, 'Saltmarsh');
  const l = store.load(1)!;
  check('save round trip', JSON.stringify({ ...l.d, savedAt: 0 }) === JSON.stringify({ ...s.d, savedAt: 0 }));
  check('save slot info', store.info(1)?.party.join() === 'rowan,cedric' && store.info(1)?.day === 4);
  check('save rejects junk', (() => { try { GameState.fromJson('{"x":1}'); return false; } catch { return true; } })());
  const old = JSON.parse(s.toJson());
  delete old.stats;
  check('save upgrades old', GameState.fromJson(JSON.stringify(old)).d.stats.battles === 0);
}

// ---------------------------------------------------------------------------------------------------------------------
section('progression');
{
  const h = newHero('rowan');
  const ups = addXp(h, 'rowan', 2000);
  check('levels from xp', h.level > 5 && ups.length === h.level - 1 && h.sp === (h.level - 1) * 2, `L${h.level} sp ${h.sp}`);
  const avail = Heroes.rowan.Tree.find((n) => n.Cost > 0 && nodeState(h, 'rowan', n.Id) === 'available')!;
  check('learn node', learn(h, 'rowan', avail.Id) && nodeState(h, 'rowan', avail.Id) === 'learned');
  const locked = Heroes.rowan.Tree.find((n) => nodeState(h, 'rowan', n.Id) === 'locked');
  check('locked node refused', !locked || !learn(h, 'rowan', locked.Id));
  for (const id of Object.keys(Heroes)) check(`hero ${id} tree reachable`, (() => {
    const x = newHero(id, 60);
    for (let pass = 0; pass < 20; pass++) for (const n of Heroes[id].Tree) learn(x, id, n.Id);
    return x.nodes.length === Heroes[id].Tree.length;
  })());
}

// ---------------------------------------------------------------------------------------------------------------------
section('battles');
/**
 * The main line's battles in story order: where they happen, who fights, the quest XP that follows. The party's level at
 * each is MODELLED, not guessed: the XP of the story battles and quests before it plus FIELD_FIGHTS day battles of the
 * battle's region (a player who fights what crosses their path, no grinding, no side quests). Until 2026-12 the levels
 * were hand-written and ~2 above that (Grimtusk at Lv 5, met at Lv 3: no win at all, even with perfect timing).
 */
const ROUTE: [battle: string, place: string, party: string[], questXp: number][] = [
  ['tutorial', 'shrine_town', ['rowan', 'cedric'], 0],
  ['grimtusk', 'stones', ['rowan', 'cedric'], 60],
  ['isle_ambush', 'isle_bridge', ['rowan', 'cedric'], 0],
  ['hollow_fight', 'hollow', ['rowan', 'cedric', 'isolde'], 0],
  ['ruins_wights', 'chapel_ruins', ['rowan', 'cedric', 'isolde', 'wren'], 200],
  ['snow_troll', 'tarn', ['rowan', 'cedric', 'isolde', 'wren'], 400],
  ['keep_gargoyles', 'keep_gate', ['rowan', 'cedric', 'isolde', 'wren'], 0],
  ['keep_guard', 'keep_court', ['rowan', 'cedric', 'isolde', 'wren'], 0],
  ['malachar', 'keep_throne', ['rowan', 'cedric', 'isolde', 'wren'], 0],
];
const FIELD_FIGHTS = 4;
/** Level of the party at each story battle: the route model above; optional guards at hand-picked levels. */
const EXPECT: Record<string, { level: number; party: string[]; story?: boolean }> = {
  crab_guard: { level: 3, party: ['rowan', 'cedric'] },
  ruins_guard: { level: 8, party: ['rowan', 'cedric', 'isolde', 'wren'] },
  tarn_guard: { level: 11, party: ['rowan', 'cedric', 'isolde', 'wren'] },
};
{
  const x = newHero('rowan', 1);
  const xpOf = (ids: string[]) => ids.reduce((n, e) => n + Enemies[e].XP, 0);
  for (const [battle, place, party, questXp] of ROUTE) {
    const [px, py] = placeAt(place);
    const groups = (Encounters.Regions[regionAt(px, py).Id]?.Groups ?? []).filter((g) => !g.Night);
    if (groups.length) addXp(x, 'rowan', Math.round((groups.reduce((n, g) => n + xpOf(g.Enemies), 0) / groups.length) * FIELD_FIGHTS));
    EXPECT[battle] = { level: x.level, party, story: true };
    addXp(x, 'rowan', xpOf(Encounters.Bosses[battle].Enemies) + questXp);
  }
}

/** Simple battle AI: heal the wounded, exploit weaknesses, use the strongest affordable skill. */
function heroChoice(b: Battle, c: Combatant): { skill: string; target: Combatant | null } {
  const allies = b.alive('hero');
  const hurt = allies.filter((a) => a.hp < a.max.HP * 0.45).sort((x, y) => x.hp / x.max.HP - y.hp / y.max.HP)[0];
  const usable = c.skills.filter((s) => b.usable(c, s));
  if (hurt) {
    const heal = usable.find((s) => Skills[s].Kind === 'heal');
    if (heal) return { skill: heal, target: hurt };
  }
  const foes = b.alive('enemy');
  let best = { skill: 'attack', target: foes[0] as Combatant | null, score: 1 };
  for (const s of ['attack', ...usable, ...b.duals(c).filter((d) => b.usable(c, d))]) {
    const S = Skills[s];
    if (S.Kind !== 'attack' && S.Kind !== 'magic') continue;
    for (const f of foes) {
      const el = s === 'attack' ? c.attackElement : S.Element;
      let score = S.Power * (S.Hits ?? 1) * (S.Target === 'enemies' ? foes.length * 0.8 : 1);
      if (f.weak.includes(el)) score *= 1.6;
      if (f.resist.includes(el)) score *= 0.4;
      if (f.absorb.includes(el)) score = -1;
      if (f.broken) score *= 1.3;
      score *= 1 + (1 - f.hp / f.max.HP) * 0.2;
      if (score > best.score) best = { skill: s, target: f, score };
    }
  }
  return best;
}
function simulate(group: string, level: number, party: string[], seed: number, grade: 'perfect' | 'good' | 'none'): { outcome: string; time: number; phases: number; actions: number; hpLeft: number } {
  const s = new GameState();
  s.d.party = [];
  for (const id of party) {
    s.d.heroes[id] = newHero(id, level);
    const h = s.d.heroes[id];
    for (let pass = 0; pass < 10; pass++) for (const n of [...Heroes[id].Tree].sort((x, y) => x.Cost - y.Cost)) learn(h, id, n.Id);
    s.d.party.push(id);
  }
  fullHeal(s);
  const G = Encounters.Bosses[group];
  const b = new Battle(s, G.Enemies, { boss: G.Music !== 'battle', rng: rngOf(seed), scale: G.Scale });
  let t = 0, phases = 0, actions = 0;
  while (!b.outcome && t < 900) {
    b.tick(0.1, false);
    t += 0.1;
    while (b.ready.length && !b.outcome) {
      const c = b.ready[0];
      const ch = heroChoice(b, c);
      b.command(c, ch.skill, ch.target);
      actions++;
    }
    while (b.queue.length && !b.outcome) {
      const a = b.queue[0];
      const ev = b.begin(a);
      if (!a.skip && !a.chargeOnly && a.actor.hp > 0) for (let i = 0; i < a.hits; i++) ev.push(...b.hit(a, i, grade));
      for (const e of ev) if (e.t === 'transform' || e.t === 'say') phases++;
      if (process.env.BATTLE_DEBUG === group) console.log(`      ${t.toFixed(1)} ${a.actor.name} ${a.skill}${a.chargeOnly ? ' (charge)' : ''}: ${ev.map((e) => ('amount' in e ? `${e.t} ${(e as { target: Combatant }).target.name} ${(e as { amount: number }).amount}` : e.t)).join(', ')}`);
      b.end(a);
    }
  }
  const hpLeft = b.heroes.reduce((n, h) => n + Math.max(0, h.hp), 0) / b.heroes.reduce((n, h) => n + h.max.HP, 0);
  b.finish();
  return { outcome: b.outcome ?? 'timeout', time: t, phases, actions, hpLeft };
}
{
  const table: string[] = [];
  for (const [group, E] of Object.entries(EXPECT)) {
    let wins = 0, winsNone = 0, time = 0, phases = 0, actions = 0, hpLeft = 0, hpLeftNone = 0;
    const N = 12;
    for (let seed = 1; seed <= N; seed++) {
      const r = simulate(group, E.level, E.party, seed, 'good');
      if (r.outcome === 'win') wins++;
      time += r.time;
      actions += r.actions;
      hpLeft += r.hpLeft;
      phases = Math.max(phases, r.phases);
      const rn = simulate(group, E.level, E.party, seed + 100, 'none');
      if (rn.outcome === 'win') winsNone++;
      hpLeftNone += rn.outcome === 'win' ? rn.hpLeft : 0;
    }
    const under = simulate(group, Math.max(1, E.level - 4), E.party, 7, 'none').outcome;
    table.push(`${group.padEnd(15)} L${String(E.level).padStart(2)} wins(good) ${wins}/${N}  wins(no timing) ${winsNone}/${N}  avg ${(time / N).toFixed(0)} s ${(actions / N).toFixed(0)} actions hp left ${((hpLeft / N) * 100).toFixed(0)}% (untimed ${((hpLeftNone / N) * 100).toFixed(0)}%)  under-levelled ${under}  phase events ${phases}`);
    check(`battle ${group} winnable at L${E.level} with good timing`, wins >= N * (E.story ? 0.9 : 0.75), `${wins}/${N}`);
    // a player who never times a press still gets through the story (the final boss asks for timing)
    if (E.story && group !== 'malachar') check(`battle ${group} fair without timing at L${E.level}`, winsNone >= N * 0.5, `${winsNone}/${N}`);
    const boss = Encounters.Bosses[group].Music !== 'battle';
    if (group !== 'tutorial') check(`battle ${group} not trivial`, actions / N >= (boss ? 15 : 4.5), `${(actions / N).toFixed(1)} hero actions`);
    if (boss) check(`battle ${group} timing matters`, winsNone < N || hpLeftNone / N < hpLeft / N - 0.05, `no-timing wins ${winsNone}/${N}, hp left ${((hpLeftNone / N) * 100).toFixed(0)}% vs ${((hpLeft / N) * 100).toFixed(0)}%`);
  }
  console.log(table.map((l) => '    ' + l).join('\n'));
  check('malachar has phases', simulate('malachar', 18, EXPECT.malachar.party, 3, 'good').phases >= 2);
}
{
  // an overkill can't skip a transformation: Malachar knocked from full HP straight to 0 becomes the Wraith
  const s = new GameState();
  s.d.party = ['rowan'];
  s.d.heroes.rowan = newHero('rowan', 18);
  fullHeal(s);
  const b = new Battle(s, ['malachar'], { boss: true, rng: rngOf(5) });
  const boss = b.enemies[0];
  const hero = b.heroes[0];
  hero.max.Atk = 99999;
  b.command(hero, 'attack', boss);
  const a = b.queue[0];
  const ev = b.begin(a);
  for (let i = 0; i < a.hits; i++) ev.push(...b.hit(a, i, 'perfect'));
  b.end(a);
  check('overkill on a boss with a transformation transforms it', ev.some((e) => e.t === 'transform') && boss.hp > 0 && !b.outcome, `${boss.name} ${boss.hp}`);
}
{
  // grading: perfect timing beats no timing in damage dealt
  const dmg = (grade: 'perfect' | 'none') => {
    const s = new GameState();
    fullHeal(s);
    const b = new Battle(s, ['grimtusk'], { rng: rngOf(5) });
    const a = b.command(b.heroes[0], 'attack', b.enemies[0]);
    const before = b.enemies[0].hp;
    b.begin(a);
    b.hit(a, 0, grade);
    return before - b.enemies[0].hp;
  };
  check('perfect hit > untimed', dmg('perfect') > dmg('none'), `${dmg('perfect')} vs ${dmg('none')}`);
  // break: weakness hits chip the shield; a broken foe skips its next turn
  const s = new GameState();
  s.join('isolde', 5);
  fullHeal(s);
  const b = new Battle(s, ['frost_wolf'], { rng: rngOf(9) });
  const wolf = b.enemies[0];
  const isolde = b.heroes[1];
  let guard = 0;
  while (!wolf.broken && wolf.hp > 0 && guard++ < 20) {
    isolde.mp = 99;
    const a = b.command(isolde, 'ember', wolf);
    b.begin(a);
    b.hit(a, 0, 'good');
    b.end(a);
  }
  check('weakness breaks', wolf.broken || wolf.hp <= 0, `shield ${wolf.shield}`);
  const st = heroStats(s.d.heroes.rowan, 'rowan');
  check('hero stats', st.max.HP > 0 && st.skills.length > 0);
  // ATB: speed fills faster
  const s2 = new GameState();
  s2.join('wren', 1);
  fullHeal(s2);
  const b2 = new Battle(s2, ['brine_slime'], { rng: rngOf(1) });
  check('ATB speed', b2.fillRate(b2.heroes[1]) > b2.fillRate(b2.heroes[0]));
}

console.log(`\n${passes} passed, ${failures} failed`);
if (failures) process.exitCode = 1;
void newGame;
