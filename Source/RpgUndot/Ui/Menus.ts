/**
 * Menu screens: the field menu (items, skill trees, equipment, status, journal, bestiary, save / load, settings),
 * shops, crafting stations and Ember Shrines (rest, save, fast travel, wait for a time of day).
 */
import { Sfx } from '../Game/Audio';
import { Enemies, Field as FieldData, Heroes, Items, Quests, Recipes, regionAt, Shops, Skills, World } from '../Game/Data';
import { KEY_LABELS, input } from '../Game/Input';
import { clockText } from '../Game/Sky';
import { GameState, xpToNext } from '../Game/State';
import { canEquip, equip, fullHeal, heroStats, learn, nodeLabel, nodeState, SLOT_OF } from '../Game/Stats';
import { STAT_KEYS, type Slot, type Stats } from '../Game/Types';
import type { Game } from '../World/Game';
import { esc, portraitUrl, rich, type ListItem, type Modal } from './Ui';

export const PASSIVES: Record<string, string> = {
  counter: 'Riposte — sometimes strikes back when hit.',
  lastStand: 'Last Stand — once per battle, survives a fatal blow with 1 HP.',
  mpRegen: 'Mana Font — recovers 3 MP every turn.',
  healBoost: 'Warm Hands — healing is 25% stronger.',
  autoRegen: "Dawn's Grace — recovers a little HP every turn.",
  crit: 'Keen Eye — critical hits are more likely.',
  firstStrike: 'Ambusher — the party acts sooner at the start of battle.',
  goldUp: 'Fortune — 25% more gold from battles.',
  hpDrain: 'Thirst — attacks restore a little HP.',
  blockBoost: 'Bulwark — blocks reduce more damage.',
};
const KIND_TABS: [string, (k: string) => boolean][] = [
  ['Consumables', (k) => k === 'consumable'],
  ['Materials', (k) => k === 'material'],
  ['Equipment', (k) => k === 'weapon' || k === 'armor' || k === 'charm'],
  ['Key Items', (k) => k === 'key'],
];
const ICON_GLYPH: Record<string, string> = { consumable: '⚗', material: '❖', weapon: '⚔', armor: '⛨', charm: '❂', key: '✉' };

const fmtTime = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;

export class Menus {
  constructor(private g: Game) {}

  private get s(): GameState {
    return this.g.state;
  }

  private partyCard(): string {
    const s = this.s;
    return s.d.party
      .map((id) => {
        const h = s.d.heroes[id];
        const m = heroStats(h, id).max;
        return `<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px">
          <img src="${portraitUrl(id) ?? ''}" style="width:72px;height:72px;image-rendering:pixelated;border:2px solid #8a6a32;border-radius:4px;background:#2a2030">
          <div style="flex:1"><div style="display:flex;justify-content:space-between"><b style="font-variant:small-caps;font-size:19px">${esc(Heroes[id].Name)}</b><span>Lv ${h.level}${h.sp ? ` · <em>${h.sp} SP</em>` : ''}</span></div>
          <div style="font-size:13px;color:#6b4a22">${esc(Heroes[id].Title)}</div>
          <div class="num" style="font-size:14px">HP ${h.hp} / ${m.HP} · MP ${h.mp} / ${m.MP} · Next ${xpToNext(h.level) - h.xp} XP</div>
          <div class="fb-bar hp"><i style="width:${(h.hp / m.HP) * 100}%"></i></div></div></div>`;
      })
      .join('');
  }

  // ------------------------------------------------------------------------------------------------ main menu
  async main(): Promise<void> {
    const g = this.g, s = this.s;
    Sfx.play('page');
    const scr = g.ui.screen();
    let index = 0;
    try {
      for (;;) {
        const card = g.ui.panelBox(
          `${this.partyCard()}<div style="border-top:1px solid #8a6a32;padding-top:8px;display:flex;justify-content:space-between;font-size:15px">
            <span>⛁ <b>${s.d.gold}</b> gold</span><span>${esc(g.placeName())}</span><span>${clockText(s)} · Day ${s.day}</span><span>Played ${fmtTime(s.d.playTime)}</span></div>`,
          380,
          60,
          600,
          undefined,
          true,
          scr,
        );
        const items: ListItem[] = [
          { label: 'Items' },
          { label: 'Skills', tag: s.d.party.some((p) => s.d.heroes[p].sp > 0) ? 'SP' : undefined },
          { label: 'Equipment' },
          { label: 'Status' },
          { label: 'Journal' },
          { label: 'Map' },
          { label: 'Bestiary' },
          { label: 'Save' },
          { label: 'Load' },
          { label: 'Settings' },
          { label: 'Quit to Title' },
        ];
        const i = await g.ui.list({ title: 'Menu', items, x: 90, y: 60, width: 240, index, parent: scr, onKey: (k) => k === 'menu' });
        card.remove();
        if (i < 0) return;
        index = i;
        if (i === 0) await this.items(scr);
        else if (i === 1) await this.skills(scr);
        else if (i === 2) await this.equipment(scr);
        else if (i === 3) await this.status(scr);
        else if (i === 4) await this.journal(scr);
        else if (i === 5) await this.map(scr);
        else if (i === 6) await this.bestiary(scr);
        else if (i === 7) await this.saveMenu();
        else if (i === 8) {
          const st = await this.loadMenu();
          if (st) {
            scr.remove();
            await g.loadGame(st);
            return;
          }
        } else if (i === 9) await this.settings();
        else if (i === 10) {
          const c = await g.ui.choose(['Quit to the title (unsaved progress is lost)', 'Keep playing'], 1);
          if (c === 0) {
            scr.remove();
            await g.toTitle();
            return;
          }
        }
      }
    } finally {
      scr.remove();
    }
  }

  // ------------------------------------------------------------------------------------------------ items
  async items(parent?: HTMLElement): Promise<void> {
    const g = this.g, s = this.s;
    let tab = 0, index = 0;
    for (;;) {
      const ids = Object.keys(s.d.items).filter((it) => KIND_TABS[tab][1](Items[it].Kind)).sort((a, b) => Items[a].Name.localeCompare(Items[b].Name));
      const items: ListItem[] = ids.map((it) => ({ label: `${ICON_GLYPH[Items[it].Kind] ?? ''} ${Items[it].Name}`, right: `×${s.count(it)}`, desc: this.itemDesc(it) }));
      if (!items.length) items.push({ label: '(nothing)', disabled: true });
      const i = await g.ui.list({ title: `◂ ${KIND_TABS[tab][0]} ▸`, items, x: 90, y: 60, width: 560, rows: 12, index, showDesc: true, parent, onKey: (k) => k === 'l' || k === 'r' });
      if (i === -3 || i === -4) {
        tab = (tab + (i === -3 ? -1 : 1) + KIND_TABS.length) % KIND_TABS.length;
        index = 0;
        continue;
      }
      if (i < 0) return;
      index = i;
      const it = ids[i];
      if (Items[it].Kind !== 'consumable') continue;
      const U = Items[it].Use ?? {};
      if (U.Damage || U.Status || U.Momentum) {
        g.ui.toast('That can only be used in battle.');
        Sfx.play('buzz');
        continue;
      }
      const who = await g.ui.list({ title: `Use ${Items[it].Name} on…`, items: s.d.party.map((p) => ({ label: Heroes[p].Name, right: `${s.d.heroes[p].hp} / ${heroStats(s.d.heroes[p], p).max.HP}` })), x: 680, y: 120, width: 360, parent });
      if (who < 0) continue;
      const targets = U.All ? s.d.party : [s.d.party[who]];
      let used = false;
      for (const p of targets) {
        const h = s.d.heroes[p], m = heroStats(h, p).max;
        if (U.Revive && h.hp <= 0) {
          h.hp = Math.round(m.HP * U.Revive);
          used = true;
        }
        if (U.HP && h.hp > 0 && h.hp < m.HP) {
          h.hp = Math.min(m.HP, h.hp + U.HP);
          used = true;
        }
        if (U.MP && h.mp < m.MP) {
          h.mp = Math.min(m.MP, h.mp + U.MP);
          used = true;
        }
      }
      if (used) {
        s.take(it);
        Sfx.play('heal');
        const [x, y, z] = g.field.pos;
        g.fx.burst('NS_Heal', x, y, z + 10);
      } else Sfx.play('buzz');
    }
  }
  itemDesc(it: string): string {
    const I = Items[it];
    let d = I.Desc;
    if (I.Stats) d += ` <em>${Object.entries(I.Stats).map(([k, v]) => `${k} ${v! > 0 ? '+' : ''}${v}`).join(' ')}</em>`;
    if (I.Element) d += ` · ${I.Element}`;
    if (I.Resist) d += ` · Resists ${I.Resist.join(', ')}`;
    if (I.Passive) d += ` · ${PASSIVES[I.Passive]?.split(' — ')[0] ?? I.Passive}`;
    if (I.For) d += ` · ${I.For.map((h) => Heroes[h].Name).join(', ')}`;
    return d;
  }

  // ------------------------------------------------------------------------------------------------ skill trees
  async skills(parent?: HTMLElement): Promise<void> {
    const g = this.g, s = this.s;
    let hi = 0;
    const box = g.ui.panelBox('', 90, 40, 1100, 640, true, parent);
    let sel = 0;
    const render = () => {
      const id = s.d.party[hi];
      const H = Heroes[id], h = s.d.heroes[id];
      const T = H.Tree;
      const X = (c: number) => 120 + c * 130, Y = (r: number) => 100 + r * 86;
      const lines = T.flatMap((n) => n.Req.map((r) => {
        const p = T.find((t) => t.Id === r)!;
        const lit = h.nodes.includes(n.Id) && h.nodes.includes(r);
        return `<line x1="${X(p.At[0])}" y1="${Y(p.At[1])}" x2="${X(n.At[0])}" y2="${Y(n.At[1])}" stroke="${lit ? '#c8962a' : '#8a6a32'}" stroke-width="${lit ? 4 : 2}" stroke-dasharray="${lit ? '' : '5 5'}"/>`;
      }));
      const nodes = T.map((n, i) => {
        const st = nodeState(h, id, n.Id);
        return `<div class="fb-node ${st}${i === sel ? ' sel' : ''}" style="left:${X(n.At[0])}px;top:${Y(n.At[1])}px">${esc(nodeLabel(n.Id, id))}</div>`;
      });
      const n = T[sel];
      const st = nodeState(h, id, n.Id);
      const what = n.Skill ? `<b>${esc(Skills[n.Skill].Name)}</b> — ${esc(Skills[n.Skill].Desc)} <em>${Skills[n.Skill].MP} MP · ${Skills[n.Skill].Element}</em>` : n.Passive ? esc(PASSIVES[n.Passive] ?? n.Passive) : `<b>${esc(n.Name ?? '')}</b> — ${Object.entries(n.Stat ?? {}).map(([k, v]) => `${k} +${v}`).join(', ')}`;
      box.innerHTML = `<h3>◂ ${esc(H.Name)} ▸ <span style="float:right;font-size:17px;color:#3a2614">Skill points: <em>${h.sp}</em></span></h3>
        <div class="fb-tree" style="height:520px"><svg width="700" height="560">${lines.join('')}</svg>${nodes.join('')}
        <div style="position:absolute;left:720px;top:30px;width:330px;font-size:16px;line-height:1.5"><div style="font-variant:small-caps;color:#8b1a1a;font-size:20px">${esc(nodeLabel(n.Id, id))}</div>
        <div>${what}</div><div style="margin-top:10px">${st === 'learned' ? '<b style="color:#4a7a2a">Learned</b>' : st === 'available' ? `Cost <em>${n.Cost} SP</em> — Enter to learn` : `Requires: ${n.Req.map((r) => esc(nodeLabel(r, id))).join(', ')}`}</div>
        <div style="margin-top:24px;font-size:13px;color:#6b4a22">${esc(H.Bio)}</div>
        <div style="margin-top:14px;font-size:13px;color:#6b4a22">Arrows move · Enter learn · ${KEY_LABELS.l} / ${KEY_LABELS.r} hero · Esc back</div></div></div>`;
    };
    render();
    await new Promise<void>((resolve) => {
      const m: Modal = {
        el: box,
        input: () => {
          const id = s.d.party[hi];
          const T = Heroes[id].Tree;
          const move = (dx: number, dy: number) => {
            const c = T[sel].At;
            let best = -1, bd = 1e9;
            T.forEach((n, i) => {
              if (i === sel) return;
              const ex = n.At[0] - c[0], ey = n.At[1] - c[1];
              const along = ex * dx + ey * dy;
              if (along <= 0) return;
              const d = along + Math.abs(ex * dy + ey * dx) * 2;
              if (d < bd) {
                bd = d;
                best = i;
              }
            });
            if (best >= 0) {
              sel = best;
              Sfx.play('cursor');
              render();
            }
          };
          if (g.ui.repeat('up')) move(0, -1);
          else if (g.ui.repeat('down')) move(0, 1);
          else if (g.ui.repeat('left')) move(-1, 0);
          else if (g.ui.repeat('right')) move(1, 0);
          else if (input.down('l') || input.down('r')) {
            hi = (hi + (input.down('l') ? -1 : 1) + s.d.party.length) % s.d.party.length;
            sel = 0;
            Sfx.play('page');
            render();
          } else if (input.down('ok')) {
            const h = s.d.heroes[id];
            if (learn(h, id, T[sel].Id)) {
              Sfx.play('levelup');
              g.ui.toast(`${esc(Heroes[id].Name)} learned <em>${esc(nodeLabel(T[sel].Id, id))}</em>`);
            } else Sfx.play('buzz');
            render();
          } else if (input.down('back')) {
            Sfx.play('cancel');
            g.ui.pop(m);
            resolve();
          }
        },
        close: () => box.remove(),
      };
      g.ui.push(m);
    });
  }

  // ------------------------------------------------------------------------------------------------ equipment
  async equipment(parent?: HTMLElement): Promise<void> {
    const g = this.g, s = this.s;
    let hi = 0, slotI = 0;
    for (;;) {
      const id = s.d.party[hi], h = s.d.heroes[id];
      const st = heroStats(h, id).max;
      const card = g.ui.panelBox(`<h3>${esc(Heroes[id].Name)}</h3><div class="st">${STAT_KEYS.map((k) => `<b>${k}</b><span class="num">${st[k]}</span>`).join('')}</div>`, 680, 60, 420, undefined, true, parent);
      const slots: Slot[] = ['Weapon', 'Armor', 'Charm'];
      const i = await g.ui.list({ title: `◂ ${Heroes[id].Name} ▸`, items: slots.map((sl) => ({ label: sl, right: h.equip[sl] ? Items[h.equip[sl]!].Name : '—', desc: h.equip[sl] ? this.itemDesc(h.equip[sl]!) : '' })), x: 90, y: 60, width: 520, showDesc: true, index: slotI, parent, onKey: (k) => k === 'l' || k === 'r' });
      card.remove();
      if (i === -3 || i === -4) {
        hi = (hi + (i === -3 ? -1 : 1) + s.d.party.length) % s.d.party.length;
        continue;
      }
      if (i < 0) return;
      slotI = i;
      const slot = slots[i];
      const opts = Object.keys(s.d.items).filter((it) => canEquip(it, id) && SLOT_OF[Items[it].Kind] === slot);
      const list: ListItem[] = opts.map((it) => ({ label: Items[it].Name, right: this.diff(id, slot, it), desc: this.itemDesc(it) }));
      if (slot !== 'Weapon' && h.equip[slot]) list.push({ label: '(remove)', desc: 'Take it off.' });
      if (!list.length) {
        g.ui.toast(`Nothing else ${esc(Heroes[id].Name)} can wear there.`);
        continue;
      }
      const k = await g.ui.list({ title: slot, items: list, x: 680, y: 300, width: 520, showDesc: true, rows: 7, parent });
      if (k < 0) continue;
      if (equip(s, id, slot, k < opts.length ? opts[k] : null)) Sfx.play('anvil');
    }
  }
  private diff(id: string, slot: Slot, item: string): string {
    const h = this.s.d.heroes[id];
    const before = heroStats(h, id).max;
    const after = heroStats({ ...h, equip: { ...h.equip, [slot]: item } }, id).max;
    return (Object.keys(before) as (keyof Stats)[])
      .filter((k) => after[k] !== before[k])
      .map((k) => `<span style="color:${after[k] > before[k] ? '#9fe06a' : '#f07048'}">${k}${after[k] > before[k] ? '+' : ''}${after[k] - before[k]}</span>`)
      .join(' ');
  }

  // ------------------------------------------------------------------------------------------------ status
  async status(parent?: HTMLElement): Promise<void> {
    const g = this.g, s = this.s;
    let hi = 0;
    for (;;) {
      const id = s.d.party[hi], h = s.d.heroes[id], H = Heroes[id];
      const st = heroStats(h, id);
      const box = g.ui.panelBox(
        `<div style="display:flex;gap:22px"><img src="${portraitUrl(id, 'happy') ?? ''}" style="width:200px;height:200px;image-rendering:pixelated;border:2px solid #8a6a32;border-radius:6px;background:#2a2030">
        <div style="flex:1"><h3>${esc(H.Name)} <small style="color:#6b4a22">— ${esc(H.Title)}</small></h3><div>Level ${h.level} · XP ${h.xp} / ${xpToNext(h.level)} · ${h.sp} SP</div>
        <div class="st" style="margin-top:8px">${STAT_KEYS.map((k) => `<b>${k}</b><span class="num">${st.max[k]}</span>`).join('')}</div>
        <div style="margin-top:8px">Attack element: <em>${st.attackElement}</em>${st.resist.length ? ` · Resists: ${st.resist.join(', ')}` : ''}</div>
        <div>Equipment: ${(['Weapon', 'Armor', 'Charm'] as Slot[]).map((sl) => (h.equip[sl] ? esc(Items[h.equip[sl]!].Name) : '—')).join(' · ')}</div></div></div>
        <div style="margin-top:12px"><b>Skills:</b> ${st.skills.map((k) => `${esc(Skills[k].Name)} <small>(${Skills[k].MP})</small>`).join(', ') || '—'}</div>
        <div><b>Passives:</b> ${st.passives.map((p) => esc(PASSIVES[p]?.split(' — ')[0] ?? p)).join(', ') || '—'}</div>
        <div style="margin-top:10px;font-style:italic;color:#6b4a22">${esc(H.Bio)}</div><div style="margin-top:10px;font-size:13px">${KEY_LABELS.l} / ${KEY_LABELS.r}: next hero · Esc: back</div>`,
        140,
        60,
        1000,
        undefined,
        true,
        parent,
      );
      const r = await this.waitKeys(box, ['l', 'r', 'back', 'left', 'right']);
      box.remove();
      if (r === 'back') return;
      hi = (hi + (r === 'l' || r === 'left' ? -1 : 1) + s.d.party.length) % s.d.party.length;
      Sfx.play('page');
    }
  }
  private waitKeys(el: HTMLElement, keys: ('l' | 'r' | 'back' | 'ok' | 'left' | 'right' | 'up' | 'down')[]): Promise<string> {
    return new Promise((resolve) => {
      const m: Modal = {
        el,
        input: () => {
          for (const k of keys)
            if (input.down(k)) {
              this.g.ui.pop(m);
              resolve(k);
              return;
            }
        },
        close: () => {},
      };
      this.g.ui.push(m);
    });
  }

  // ------------------------------------------------------------------------------------------------ journal
  async journal(parent?: HTMLElement): Promise<void> {
    const g = this.g, s = this.s;
    const own = !parent;
    const scr = parent ?? g.ui.screen();
    let tab = 0;
    const tabs = ['Main Story', 'Side Quests', 'Completed'];
    try {
      for (;;) {
        const ids = Object.keys(s.d.quests).filter((q) => {
          const st = s.d.quests[q], Q = Quests[q];
          return tab === 2 ? st.done : !st.done && (tab === 0 ? Q.Kind === 'main' : Q.Kind === 'side');
        });
        let box: HTMLElement | null = null;
        const show = (i: number) => {
          box?.remove();
          const q = ids[i];
          if (!q) return;
          const Q = Quests[q], st = s.d.quests[q];
          const steps = Object.keys(Q.Steps);
          const log = [...st.log, ...(st.done ? [] : [st.step])];
          box = g.ui.panelBox(
            `<h3>${esc(Q.Name)}</h3><div style="font-style:italic;margin-bottom:8px">${esc(Q.Desc)}</div>${log.map((k) => `<div style="${k === st.step && !st.done ? 'color:#8b1a1a' : 'color:#6b4a22;text-decoration:line-through'}">${k === st.step && !st.done ? '❧ ' : '✓ '}${esc(Q.Steps[k]?.Text ?? '')}</div>`).join('')}
            ${st.done ? '<div style="color:#4a7a2a;margin-top:6px">Completed.</div>' : ''}${Q.Reward ? `<div style="margin-top:10px;font-size:14px">Reward: ${[Q.Reward.XP ? `${Q.Reward.XP} XP` : '', Q.Reward.Gold ? `${Q.Reward.Gold} gold` : '', ...(Q.Reward.Items ?? []).map(([it, n]) => `${esc(Items[it].Name)} ×${n}`)].filter(Boolean).join(' · ')}</div>` : ''}
            ${s.d.tracked === q ? '<div style="margin-top:8px;color:#8b1a1a">✦ Tracked</div>' : !st.done ? '<div style="margin-top:8px;font-size:13px">Enter: track this quest</div>' : ''}<div style="font-size:12px;color:#8a6a32;margin-top:4px">${steps.length} steps</div>`,
            560,
            60,
            620,
            undefined,
            true,
            scr,
          );
        };
        const items: ListItem[] = ids.map((q) => ({ label: Quests[q].Name, tag: s.d.tracked === q ? '✦' : undefined }));
        if (!items.length) items.push({ label: '(none)', disabled: true });
        const i = await g.ui.list({ title: `◂ ${tabs[tab]} ▸`, items, x: 90, y: 60, width: 430, rows: 13, parent: scr, onMove: show, onKey: (k) => k === 'l' || k === 'r' });
        (box as HTMLElement | null)?.remove();
        if (i === -3 || i === -4) {
          tab = (tab + (i === -3 ? -1 : 1) + 3) % 3;
          continue;
        }
        if (i < 0) return;
        if (ids[i] && !s.d.quests[ids[i]].done) {
          s.d.tracked = ids[i];
          Sfx.play('quest');
        }
      }
    } finally {
      if (own) scr.remove();
    }
  }

  // ------------------------------------------------------------------------------------------------ map
  /** A parchment map of Aldmere drawn from World.json: regions, lakes, roads, shrines, the party and the quest goal. */
  async map(parent?: HTMLElement): Promise<void> {
    const g = this.g, s = this.s;
    const W = 1100, H = 640;
    const box = g.ui.panelBox('', 90, 40, W, H, true, parent);
    // world metres → map pixels (north = X is up, east = Y is right)
    const pts: [number, number][] = [...Object.values(World.Places).map((p) => [p.X, p.Y] as [number, number]), ...Object.values(World.Roads).flat().map((p) => [p[0], p[1]] as [number, number])];
    const minX = Math.min(...pts.map((p) => p[0])) - 40, maxX = Math.max(...pts.map((p) => p[0])) + 40;
    const minY = Math.min(...pts.map((p) => p[1])) - 60, maxY = Math.max(...pts.map((p) => p[1])) + 60;
    const k = Math.min((W - 80) / (maxY - minY), (H - 110) / (maxX - minX));
    const ox = 40 + ((W - 80) - (maxY - minY) * k) / 2, oy = 70 + ((H - 110) - (maxX - minX) * k) / 2;
    const px = (x: number, y: number): [number, number] => [ox + (y - minY) * k, oy + (maxX - x) * k];
    const svg: string[] = [];
    for (const [name, A] of Object.entries(World.Areas)) {
      const [cx, cy] = px(A.X, A.Y);
      const water = name === 'Mere' || name === 'Tarn';
      svg.push(`<ellipse cx="${cx}" cy="${cy}" rx="${(A.RY ?? A.R ?? 20) * k}" ry="${(A.RX ?? A.R ?? 20) * k}" fill="${water ? 'rgba(70,120,160,.45)' : 'rgba(120,80,40,.12)'}" stroke="${water ? '#3d6a8a' : '#8a6a32'}" stroke-width="1.5"${water ? '' : ' stroke-dasharray="4 4"'}/>`);
    }
    for (const r of World.Roads ? Object.values(World.Roads) : []) svg.push(`<polyline points="${r.map((p) => px(p[0], p[1]).join(',')).join(' ')}" fill="none" stroke="#7a5426" stroke-width="3" stroke-linecap="round" stroke-dasharray="7 5" opacity=".75"/>`);
    // the snow line of the Frostspine (materials whiten everything north of X 150 m)
    const [, sy] = px(150, 0);
    svg.push(`<rect x="16" y="56" width="${W - 32}" height="${Math.max(0, sy - 56)}" rx="6" fill="rgba(230,240,255,.4)"/>`);
    // markers (shrines, quest goal, party) that names must not cover
    const avoid: [number, number][] = Object.values(FieldData.Shrines).filter((S) => World.Places[S.At]).map((S) => px(World.Places[S.At].X, World.Places[S.At].Y));
    const target = g.hud.questTarget();
    if (target) avoid.push(px(target[0] / 100, target[1] / 100));
    avoid.push(px(g.field.pos[0] / 100, g.field.pos[1] / 100));
    // a region's name sits above the middle of the places / roads inside it; it moves up / down until it touches no
    // other name and no marker
    const placed: [number, number, number][] = [];
    const labels = World.Regions.map((r) => {
      const inside = pts.filter((p) => regionAt(p[0], p[1]).Id === r.Id);
      const at = r.At ?? (inside.length ? [inside.reduce((a, p) => a + p[0], 0) / inside.length, inside.reduce((a, p) => a + p[1], 0) / inside.length] : [0, 0]);
      const [x, y0] = px(at[0], at[1]);
      const half = r.Name.length * 5.5 + 8;
      const free = (y: number) => !placed.some(([x2, y2, h2]) => Math.abs(x2 - x) < half + h2 && Math.abs(y2 - y) < 24)
        && !avoid.some(([ax, ay]) => Math.abs(ax - x) < half + 14 && ay > y - 16 && ay < y + 38);
      let y = y0 - 34;
      for (const d of [-34, -58, 22, -82, 46, -106, 70]) if (free(y0 + d)) { y = y0 + d; break; }
      placed.push([x, y, half]);
      const here = g.field.region?.Id === r.Id;
      return `<div style="position:absolute;left:${x}px;top:${y}px;transform:translateX(-50%);font-variant:small-caps;letter-spacing:.1em;font-size:${here ? 19 : 16}px;color:${here ? '#8b1a1a' : '#5a3a18'};white-space:nowrap;text-shadow:0 1px 0 #f3e3bd">${esc(r.Name)}</div>`;
    });
    const marks: string[] = [];
    for (const S of Object.values(FieldData.Shrines)) {
      const p = World.Places[S.At];
      if (!p) continue;
      const [x, y] = px(p.X, p.Y);
      const lit = !!s.flag(S.Flag);
      marks.push(`<div title="${esc(S.Name)}" style="position:absolute;left:${x - 9}px;top:${y - 9}px;width:18px;height:18px;border-radius:50%;background:${lit ? 'radial-gradient(#fff6c0,#f0a030 60%,#8a3a10)' : '#7d7466'};border:2px solid #3a2614;box-shadow:${lit ? '0 0 10px #ffb040' : 'none'}"></div>`);
    }
    if (target) {
      const [x, y] = px(target[0] / 100, target[1] / 100);
      marks.push(`<div style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-100%);font-size:26px;color:#c8962a;text-shadow:0 0 6px #fff,0 2px 0 #3a2614">◆</div>`);
    }
    const [hx, hy] = px(g.field.pos[0] / 100, g.field.pos[1] / 100);
    marks.push(`<img src="${portraitUrl(s.d.party[0]) ?? ''}" style="position:absolute;left:${hx - 17}px;top:${hy - 17}px;width:34px;height:34px;image-rendering:pixelated;border:2px solid #8b1a1a;border-radius:50%;background:#2a2030;box-shadow:0 2px 6px rgba(0,0,0,.5)">`);
    const q = s.d.tracked ? Quests[s.d.tracked] : null;
    box.innerHTML = `<h3>The Kingdom of Aldmere <span style="float:right;font-size:15px;color:#3a2614">${esc(g.placeName())} · ${clockText(s)} · Day ${s.day}</span></h3>
      <div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none"><svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${svg.join('')}</svg>${labels.join('')}${marks.join('')}</div>
      <div style="position:absolute;left:24px;bottom:14px;font-size:14px;color:#5a3a18">${q ? `◆ ${esc(q.Name)}` : 'No quest tracked'} · <span style="color:#f0a030">●</span> lit shrine · <span style="color:#7d7466">●</span> cold shrine · Esc back</div>`;
    Sfx.play('page');
    await new Promise<void>((resolve) => {
      const m: Modal = {
        el: box,
        input: () => {
          if (input.down('back') || input.down('ok') || input.down('map') || input.down('menu')) {
            Sfx.play('cancel');
            g.ui.pop(m);
            resolve();
          }
        },
        close: () => box.remove(),
      };
      g.ui.push(m);
    });
  }

  // ------------------------------------------------------------------------------------------------ bestiary
  async bestiary(parent?: HTMLElement): Promise<void> {
    const g = this.g, s = this.s;
    const ids = Object.keys(Enemies).filter((e) => s.d.bestiary[e]);
    let box: HTMLElement | null = null;
    const show = (i: number) => {
      box?.remove();
      const id = ids[i];
      if (!id) return;
      const E = Enemies[id], b = s.d.bestiary[id];
      const known = b.defeated > 0;
      box = g.ui.panelBox(
        `<h3>${esc(E.Name)}${E.Boss ? ' <small style="color:#8b1a1a">(boss)</small>' : ''}</h3><div>Level ${E.Level} · Seen ${b.seen} · Defeated ${b.defeated}${E.Night ? ' · <em>Night only</em>' : ''}</div>
        <div style="font-style:italic;margin:8px 0">${esc(E.Desc)}</div>
        <div>HP ${known ? E.Stats.HP : '???'} · Shield ${E.Shield}</div>
        <div>Weak: ${E.Weak.map((w) => (b.revealed.includes(w) ? `<em>${w}</em>` : '???')).join(', ') || '—'}</div>
        ${known ? `<div>Resists: ${(E.Resist ?? []).join(', ') || '—'}${E.Absorb?.length ? ` · Absorbs: ${E.Absorb.join(', ')}` : ''}</div><div>Drops: ${E.Drops.map((d) => esc(Items[d.Item].Name)).join(', ') || '—'}${E.Steal ? ` · Steal: ${esc(Items[E.Steal].Name)}` : ''}</div><div>XP ${E.XP} · Gold ${E.Gold}</div>` : '<div style="color:#6b4a22">Defeat one to learn more.</div>'}`,
        560,
        60,
        620,
        undefined,
        true,
        parent,
      );
    };
    const items: ListItem[] = ids.map((id) => ({ label: Enemies[id].Name, right: s.d.bestiary[id].defeated ? '✓' : '' }));
    if (!items.length) items.push({ label: '(no creatures met yet)', disabled: true });
    await g.ui.list({ title: `Bestiary ${ids.length} / ${Object.keys(Enemies).length}`, items, x: 90, y: 60, width: 430, rows: 13, parent, onMove: show });
    (box as HTMLElement | null)?.remove();
  }

  // ------------------------------------------------------------------------------------------------ save / load
  private slotItems(withAuto: boolean): ListItem[] {
    const out: ListItem[] = [];
    for (let i = withAuto ? 0 : 1; i <= 3; i++) {
      const inf = this.g.saves.info(i);
      out.push({
        label: i === 0 ? 'Autosave' : `Slot ${i}`,
        right: inf ? `Lv ${inf.level} · ${esc(inf.place)} · Day ${inf.day} · ${fmtTime(inf.playTime)}` : '— empty —',
        desc: inf ? `${inf.party.map((p) => Heroes[p]?.Name ?? p).join(', ')} · saved ${new Date(inf.savedAt).toLocaleString('en-GB')}` : '',
        disabled: !withAuto ? false : !inf,
      });
    }
    return out;
  }
  async saveMenu(): Promise<void> {
    const g = this.g;
    const i = await g.ui.list({ title: 'Save', items: this.slotItems(false), x: 640, y: 330, anchor: 'c', width: 640, showDesc: true });
    if (i < 0) return;
    const slot = i + 1;
    if (g.saves.info(slot)) {
      const c = await g.ui.choose(['Overwrite', 'Cancel'], 1);
      if (c !== 0) return;
    }
    g.autosave(slot);
  }
  async loadMenu(): Promise<GameState | null> {
    const g = this.g;
    const i = await g.ui.list({ title: 'Load', items: this.slotItems(true), x: 640, y: 330, anchor: 'c', width: 640, showDesc: true });
    if (i < 0) return null;
    return g.saves.load(i);
  }

  // ------------------------------------------------------------------------------------------------ settings
  async settings(): Promise<void> {
    const g = this.g, S = g.settings;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const rows = () => [
      { label: 'Music volume', right: pct(S.music) },
      { label: 'Sound effects', right: pct(S.sfx) },
      { label: 'Ambience', right: pct(S.amb) },
      { label: 'Text speed', right: S.textSpeed >= 3 ? 'Instant' : S.textSpeed >= 1.5 ? 'Fast' : S.textSpeed >= 1 ? 'Normal' : 'Slow' },
      { label: 'Battle mode', right: S.waitMode ? 'Wait' : 'Active', desc: 'Wait: gauges pause while you choose a command. Active: time keeps flowing.' },
      { label: 'Timed hits', right: S.assist ? 'Assisted' : 'Manual', desc: 'Assisted: a missed press still counts as a Good hit / block.' },
      { label: 'Timing window', right: S.timingWindow >= 1.4 ? 'Wide' : S.timingWindow <= 0.8 ? 'Tight' : 'Normal' },
      { label: 'Battle speed', right: `${S.battleSpeed.toFixed(2)}×` },
      { label: 'Controls', desc: Object.entries(KEY_LABELS).map(([a, k]) => `${a}: ${k}`).join(' · ') },
      { label: 'Done' },
    ];
    const step = (i: number, d: number): boolean => {
      const c = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v * 100) / 100));
      if (i === 0) S.music = c(S.music + d * 0.05, 0, 1);
      else if (i === 1) S.sfx = c(S.sfx + d * 0.05, 0, 1);
      else if (i === 2) S.amb = c(S.amb + d * 0.05, 0, 1);
      else if (i === 3) S.textSpeed = [0.6, 1, 1.6, 3][Math.max(0, Math.min(3, [0.6, 1, 1.6, 3].indexOf(S.textSpeed) + d))] ?? 1;
      else if (i === 4) S.waitMode = !S.waitMode;
      else if (i === 5) S.assist = !S.assist;
      else if (i === 6) S.timingWindow = [0.75, 1, 1.5][Math.max(0, Math.min(2, [0.75, 1, 1.5].indexOf(S.timingWindow) + d))] ?? 1;
      else if (i === 7) S.battleSpeed = c(S.battleSpeed + d * 0.25, 0.5, 2);
      else return false;
      g.saveSettings();
      Sfx.play('cursor');
      h.widget.setItems(rows());
      return true;
    };
    const h = g.ui.listHandle({ title: 'Settings', items: rows(), x: 640, y: 340, anchor: 'c', width: 560, showDesc: true, onSide: step });
    for (;;) {
      const i = await h.done;
      if (i < 0 || i === 9) return;
      if (!step(i, 1)) return;
      return this.settings();
    }
  }

  // ------------------------------------------------------------------------------------------------ party (story verb)
  async party(): Promise<void> {
    const box = this.g.ui.panelBox(this.partyCard(), 340, 80, 600);
    await this.waitKeys(box, ['ok', 'back']);
    box.remove();
  }

  // ------------------------------------------------------------------------------------------------ shops
  async shop(id: string): Promise<void> {
    const g = this.g, s = this.s;
    const S = Shops[id];
    if (!S) return;
    const h = s.hour;
    const open = S.Open[0] <= S.Open[1] ? h >= S.Open[0] && h < S.Open[1] : h >= S.Open[0] || h < S.Open[1];
    if (!open) {
      await g.say(S.Keeper, 'neutral', `We're closed for the night. Come back after ${String(Math.floor(S.Open[0])).padStart(2, '0')}:00.`);
      return;
    }
    Sfx.play('coin');
    const scr = g.ui.screen();
    try {
      for (;;) {
        const top = await g.ui.list({ title: S.Name, items: [{ label: 'Buy' }, { label: 'Sell' }, { label: 'Leave' }], x: 90, y: 60, width: 260, parent: scr });
        if (top < 0 || top === 2) return;
        if (top === 0) await this.buy(S.Stock.filter((x) => s.cond(x.If, g.weatherKind())).map((x) => x.Item), scr);
        else await this.sell(scr);
      }
    } finally {
      scr.remove();
    }
  }
  private async buy(stock: string[], parent: HTMLElement): Promise<void> {
    const g = this.g, s = this.s;
    let index = 0;
    for (;;) {
      const gold = g.ui.panelBox(`⛁ <b>${s.d.gold}</b> gold`, 1010, 60, 180, undefined, true, parent);
      const items: ListItem[] = stock.map((it) => {
        const I = Items[it];
        const who = SLOT_OF[I.Kind] ? s.d.party.filter((p) => canEquip(it, p)).map((p) => `${Heroes[p].Name}: ${this.diff(p, SLOT_OF[I.Kind], it) || '='}`).join(' · ') : '';
        return { label: `${ICON_GLYPH[I.Kind] ?? ''} ${I.Name}`, right: `${I.Price} G · own ${s.owned(it)}`, desc: `${this.itemDesc(it)}${who ? `<br>${who}` : ''}`, disabled: s.d.gold < I.Price };
      });
      const i = await g.ui.list({ title: 'Buy', items, x: 380, y: 60, width: 600, rows: 10, showDesc: true, index, parent });
      gold.remove();
      if (i < 0) return;
      index = i;
      const it = stock[i];
      if (s.d.gold >= Items[it].Price) {
        s.d.gold -= Items[it].Price;
        s.give(it);
        Sfx.play('coin');
      }
    }
  }
  private async sell(parent: HTMLElement): Promise<void> {
    const g = this.g, s = this.s;
    let index = 0;
    for (;;) {
      const ids = Object.keys(s.d.items).filter((it) => Items[it].Kind !== 'key' && Items[it].Price > 0);
      if (!ids.length) {
        g.ui.toast('Nothing to sell.');
        return;
      }
      const i = await g.ui.list({ title: `Sell — ⛁ ${s.d.gold}`, items: ids.map((it) => ({ label: Items[it].Name, right: `${Math.floor(Items[it].Price / 2)} G ×${s.count(it)}`, desc: this.itemDesc(it) })), x: 380, y: 60, width: 600, rows: 10, showDesc: true, index, parent });
      if (i < 0) return;
      index = Math.min(i, ids.length - 2);
      s.take(ids[i]);
      s.d.gold += Math.floor(Items[ids[i]].Price / 2);
      Sfx.play('coin');
    }
  }

  // ------------------------------------------------------------------------------------------------ crafting
  async craft(station: 'forge' | 'alchemy'): Promise<void> {
    const g = this.g, s = this.s;
    const scr = g.ui.screen();
    let index = 0;
    try {
      for (;;) {
        const ids = Object.keys(Recipes).filter((r) => Recipes[r].Station === station && s.cond(Recipes[r].If, g.weatherKind()));
        const can = (r: string) => Recipes[r].Needs.every(([it, n]) => s.count(it) >= n) && s.d.gold >= Recipes[r].Gold;
        const items: ListItem[] = ids.map((r) => {
          const R = Recipes[r];
          return {
            label: `${Items[R.Result].Name}${R.Count > 1 ? ` ×${R.Count}` : ''}`,
            right: R.Gold ? `${R.Gold} G` : '',
            desc: `${R.Needs.map(([it, n]) => `<span style="color:${s.count(it) >= n ? '#9fe06a' : '#f07048'}">${esc(Items[it].Name)} ${s.count(it)}/${n}</span>`).join(' · ')}<br>${this.itemDesc(R.Result)}`,
            disabled: !can(r),
          };
        });
        if (!items.length) items.push({ label: '(no recipes yet)', disabled: true });
        const i = await g.ui.list({ title: station === 'forge' ? "Bram's Forge" : "Morwen's Cauldron", items, x: 640, y: 340, anchor: 'c', width: 680, rows: 9, showDesc: true, index, parent: scr });
        if (i < 0) return;
        index = i;
        const R = Recipes[ids[i]];
        for (const [it, n] of R.Needs) s.take(it, n);
        s.d.gold -= R.Gold;
        s.give(R.Result, R.Count);
        Sfx.play(station === 'forge' ? 'anvil' : 'magic');
        g.ui.flash(station === 'forge' ? '#ffb060' : '#a0ff9a', 0.35, 0.4);
        g.ui.toast(`Crafted <em>${esc(Items[R.Result].Name)}</em>${R.Count > 1 ? ` ×${R.Count}` : ''}`);
      }
    } finally {
      scr.remove();
    }
  }

  // ------------------------------------------------------------------------------------------------ shrines
  async shrine(id: string): Promise<void> {
    const g = this.g, s = this.s;
    const S = FieldData.Shrines[id];
    Sfx.play('shrine');
    for (;;) {
      const i = await g.ui.list({ title: S.Name, items: [{ label: 'Rest', desc: 'Restore the party.' }, { label: 'Save' }, { label: 'Travel', desc: 'Walk the ember-roads to another lit shrine.' }, { label: 'Wait', desc: 'Sit by the flame until another hour.' }, { label: 'Leave' }], x: 1110, y: 520, anchor: 'br', width: 300, showDesc: true, parchment: true });
      if (i < 0 || i === 4) return;
      if (i === 0) {
        await g.story.play('shrine_lit');
        fullHeal(s);
      } else if (i === 1) await this.saveMenu();
      else if (i === 2) {
        const lit = Object.entries(FieldData.Shrines).filter(([k, x]) => k !== id && s.flag(x.Flag));
        if (!lit.length) {
          g.ui.toast('No other shrine burns yet.');
          continue;
        }
        const k = await g.ui.list({ title: 'Travel to…', items: lit.map(([, x]) => ({ label: x.Name })), x: 1110, y: 520, anchor: 'br', width: 380 });
        if (k < 0) continue;
        const [to, T] = lit[k];
        await g.ui.fade(1, 0.8);
        s.set('_last_shrine', to);
        g.field.teleportPlace(T.At, [-3, 0]);
        g.field.syncParty();
        g.rig.snap();
        g.atmo.snap(s, g.field.region?.Id ?? 'saltmarsh');
        g.field.refreshPeople(true);
        g.field.refreshObjects();
        g.restoreMusic();
        await g.wait(0.4);
        await g.ui.fade(0, 0.8);
        g.ui.banner(g.field.region?.Name ?? '', T.Name);
        return;
      } else if (i === 3) {
        const opts: [string, number][] = [['Until dawn (06:00)', 6], ['Until noon (12:00)', 12], ['Until dusk (18:00)', 18], ['Until night (22:00)', 22]];
        const k = await g.ui.list({ title: 'Wait…', items: opts.map(([l]) => ({ label: l })), x: 1110, y: 520, anchor: 'br', width: 300 });
        if (k < 0) continue;
        await g.fastForward(opts[k][1], 3.2);
        return;
      }
    }
  }
}
