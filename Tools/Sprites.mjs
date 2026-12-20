// Character sprite previews: node Tools/Sprites.mjs [outDir] — renders every design's sheet and a 4x preview of a few
// frames next to each other (E:/App/TEMP/rpg/shots/chars-*.png by default). The game's textures are written by the
// Content generator from the same modules.
import fs from 'node:fs';
import path from 'node:path';
import { PX } from './Generator/kit/pixel/canvas.mjs';
import { scaled, sheet } from './Generator/kit/pixel/chibi.mjs';
import { CELL, drawFigure } from './Generator/kit/pixel/humanoid.mjs';
import { HERO_ANIMS } from './Generator/kit/pixel/anim.mjs';
import { HEROES } from './Generator/kit/pixel/heroes.mjs';

const out = process.argv[2] ?? 'E:/App/TEMP/rpg/shots';
const only = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const BG = [120, 170, 110];
const pick = ['idle_s:0', 'walk_s:1', 'walk_s:3', 'walk_s:5', 'idle_f:0', 'walk_f:2', 'idle_b:0', 'ready:0', 'attack:0', 'attack:2', 'cast:3', 'hurt:0', 'victory:1', 'down:0'];
const lineup = [];
for (const H of HEROES) {
  if (only && H.id !== only) continue;
  const frames = {};
  for (const A of HERO_ANIMS) frames[A.name] = A.make(H.anim ?? {}).map((p) => drawFigure(H, p));
  // full sheet (each animation one row)
  const rows = HERO_ANIMS.map((A) => frames[A.name]);
  const cells = [];
  for (const r of rows) for (let i = 0; i < 10; i++) cells.push(r[i] ?? null);
  fs.writeFileSync(path.join(out, `chars-${H.id}-sheet.png`), scaled(sheet(cells, 10, CELL, CELL, BG), 2).png());
  const sel = pick.map((s) => {
    const [a, i] = s.split(':');
    return frames[a][+i];
  });
  fs.writeFileSync(path.join(out, `chars-${H.id}.png`), scaled(sheet(sel, 7, CELL, CELL, BG), 4).png());
  lineup.push(frames.idle_s[0], frames.ready[0]);
}
if (lineup.length) fs.writeFileSync(path.join(out, 'chars-lineup.png'), scaled(sheet(lineup, lineup.length, CELL, CELL, BG), 4).png());
void PX;
console.log('sprites written to', out);
// zoomed faces (8x) for checking eyes / hair
for (const H of HEROES) {
  if (only && H.id !== only) continue;
  const fr = (process.env.ZOOM ?? 'idle_s:0,idle_f:0,ready:0').split(',').map((s) => {
    const [a, i] = s.split(':');
    return drawFigure(H, HERO_ANIMS.find((x) => x.name === a).make(H.anim ?? {})[+i]);
  });
  const crop = (f) => {
    const o = new PX(44, 44);
    o.rect(0, 0, 44, 44, BG);
    for (let y = 0; y < 44; y++) for (let x = 0; x < 44; x++) {
      const c = f.get(x + 18, y + 6);
      if (c) o.px(x, y, c);
    }
    return o;
  };
  fs.writeFileSync(path.join(out, `chars-${H.id}-zoom.png`), scaled(sheet(fr.map(crop), fr.length, 44, 44, BG), 8).png());
}
// portraits: 5 expressions per hero (96 x 96, previews at 2x)
{
  const { drawPortrait } = await import('./Generator/kit/pixel/humanoid.mjs');
  const { EXPRESSIONS } = await import('./Generator/kit/pixel/humanoid.mjs');
  const EXPR = Object.entries(EXPRESSIONS);
  const all = [];
  for (const H of HEROES) {
    if (only && H.id !== only) continue;
    for (const [, f] of EXPR) all.push(drawPortrait(H, f));
  }
  fs.writeFileSync(path.join(out, 'chars-portraits.png'), scaled(sheet(all, EXPR.length, 96, 96, [60, 54, 80]), 2).png());
}
// townsfolk, humanoid foes and Malachar
{
  const { FOLK, MALACHAR } = await import('./Generator/kit/pixel/folk.mjs');
  const { drawPortrait, EXPRESSIONS } = await import('./Generator/kit/pixel/humanoid.mjs');
  const cellOf = (D) => Math.round(CELL * Math.max(1, D.scale ?? 1));
  const fig = (D, name, i = 0) => drawFigure(D, HERO_ANIMS.find((x) => x.name === name).make(D.anim ?? {})[i], D.scale ?? 1, cellOf(D));
  const people = FOLK.filter((D) => !only || D.id === only);
  if (people.length) {
    const cells = [];
    for (const D of people) cells.push(fig(D, 'idle_s'), fig(D, 'idle_f'), fig(D, 'walk_s', 2));
    fs.writeFileSync(path.join(out, 'chars-folk.png'), scaled(sheet(cells, 9, CELL, CELL, BG), 3).png());
    const ports = people.filter((D) => !D.hero).map((D) => drawPortrait(D, EXPRESSIONS.neutral));
    fs.writeFileSync(path.join(out, 'chars-folk-portraits.png'), scaled(sheet(ports, 8, 96, 96, [60, 54, 80]), 2).png());
  }
  for (const D of [...FOLK.filter((x) => x.hero), MALACHAR]) {
    if (only && D.id !== only) continue;
    const c = cellOf(D);
    const fr = ['idle_s:0', 'idle_f:0', 'walk_s:2', 'ready:0', 'attack:0', 'attack:2', 'cast:3', 'hurt:0', 'down:0'].map((s) => {
      const [a, i] = s.split(':');
      return fig(D, a, +i);
    });
    fs.writeFileSync(path.join(out, `chars-${D.id}.png`), scaled(sheet(fr, 9, c, c, BG), 3).png());
  }
}
// monsters + bosses: one row per creature (idle 0, walk 1, attack 1-3, cast 2, hurt 0, down)
{
  const { MONSTERS, MONSTER_ANIMS, drawMonster } = await import('./Generator/kit/pixel/monsters.mjs');
  const rows = [];
  let maxC = 80;
  for (const D of MONSTERS) {
    if (only && D.id !== only) continue;
    const fr = ['idle:0', 'idle:2', 'walk:1', 'attack:1', 'attack:2', 'attack:3', 'cast:2', 'hurt:0', 'down:0'].map((s) => {
      const [a, i] = s.split(':');
      return drawMonster(D, MONSTER_ANIMS.find((x) => x.name === a).make()[+i]);
    });
    rows.push({ D, fr });
    maxC = Math.max(maxC, D.size ?? 80);
  }
  const small = rows.filter((r) => (r.D.size ?? 80) <= 96);
  const big = rows.filter((r) => (r.D.size ?? 80) > 96);
  if (small.length) fs.writeFileSync(path.join(out, 'chars-monsters.png'), scaled(sheet(small.flatMap((r) => r.fr), 9, 96, 96, BG), 2).png());
  if (big.length) fs.writeFileSync(path.join(out, 'chars-bosses.png'), scaled(sheet(big.flatMap((r) => r.fr), 9, 128, 128, BG), 2).png());
}
