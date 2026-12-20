/** The field HUD: party portraits + bars, the clock dial and weather, the tracked quest with its distance, a compass
 *  with the quest marker, gold, the region name, the interaction prompt and key hints. */
import { Field as FieldData, Heroes, Quests } from '../Game/Data';
import { KEY_LABELS, input } from '../Game/Input';
import { clockText } from '../Game/Sky';
import { heroStats } from '../Game/Stats';
import type { Game } from '../World/Game';
import { esc, portraitUrl } from './Ui';

const WEATHER_NAMES: Record<string, string> = { clear: 'Clear', cloudy: 'Overcast', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog', snow: 'Snowfall', blizzard: 'Blizzard', leafwind: 'Autumn wind' };

export class Hud {
  private el: HTMLElement;
  private party: HTMLElement;
  private time: HTMLElement;
  private dial: HTMLElement;
  private weather: HTMLElement;
  private quest: HTMLElement;
  private compass: HTMLElement;
  private gold: HTMLElement;
  private region: HTMLElement;
  private prompt: HTMLElement;
  private keys: HTMLElement;
  private dbg: HTMLElement;
  private t = 0;
  private last = '';
  showDebug = false;

  constructor(private g: Game) {
    const el = (this.el = g.ui.hud);
    el.innerHTML = `<div class="fb-party"></div>
      <div class="fb-clock"><div class="t"><span class="tm num"></span><span class="ph"></span><span class="fb-dial"><i></i></span></div><div class="w"></div></div>
      <div class="fb-quest"></div><div class="fb-compass"></div><div class="fb-gold num"></div><div class="fb-region"></div>
      <div class="fb-prompt hidden"></div><div class="fb-keys"></div>
      <div class="dbg hidden" style="position:absolute;left:18px;top:300px;font:12px monospace;color:#9f9;text-shadow:0 1px 1px #000"></div>`;
    const q = (s: string) => el.querySelector(s) as HTMLElement;
    this.party = q('.fb-party');
    this.time = q('.tm');
    this.dial = q('.fb-dial i');
    this.weather = q('.w');
    this.quest = q('.fb-quest');
    this.compass = q('.fb-compass');
    this.gold = q('.fb-gold');
    this.region = q('.fb-region');
    this.prompt = q('.fb-prompt');
    this.keys = q('.fb-keys');
    this.dbg = q('.dbg');
    el.classList.add('off');
    window.addEventListener('keydown', (e) => {
      if (e.code === 'F3') this.showDebug = !this.showDebug;
    });
  }

  /** Where the tracked quest points (cm), if anywhere. */
  questTarget(): [number, number] | null {
    const s = this.g.state;
    const q = s.d.tracked ? s.quest(s.d.tracked) : null;
    if (!q || q.done) return null;
    const T = Quests[s.d.tracked].Steps[q.step]?.Target;
    if (!T) return null;
    if (T.startsWith('shrine:')) {
      const p = this.g.posOf(`place:${FieldData.Shrines[T.slice(7)].At}`);
      return p ? [p[0], p[1]] : null;
    }
    const p = this.g.posOf(T);
    return p ? [p[0], p[1]] : null;
  }

  update(dt: number): void {
    const g = this.g, s = g.state;
    const on = g.mode === 'field' && !g.story.running && !g.stage.active && g.busy === 0 && !g.ui.busy;
    this.el.classList.toggle('off', !on);
    this.dbg.classList.toggle('hidden', !this.showDebug);
    if (this.showDebug) this.dbg.textContent = g.debugInfo();
    // the dial turns smoothly every frame (24 h = one turn, noon at the top)
    this.dial.style.transform = `rotate(${((s.hour - 12) / 24) * 360}deg)`;
    const spot = on ? g.field.spot : null;
    this.prompt.classList.toggle('hidden', !spot);
    if (spot) {
      const html = `<b>${input.lastDevice === 'pad' ? 'Ⓐ' : 'Enter'}</b> ${esc(spot.verb)} — ${esc(spot.label)}`;
      if (this.prompt.innerHTML !== html) this.prompt.innerHTML = html;
    }
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.1;
    if (g.mode !== 'field') return;
    // party
    const party = s.d.party
      .map((id) => {
        const h = s.d.heroes[id];
        const m = heroStats(h, id).max;
        const hp = h.hp / m.HP;
        return `<div class="fb-pm"><img src="${portraitUrl(id, hp < 0.3 ? 'sad' : 'neutral') ?? ''}"><div class="n"><span>${esc(Heroes[id].Name)}</span><span class="num">Lv ${h.level}</span></div>
          <div class="fb-bar hp${hp < 0.3 ? ' low' : ''}"><i style="width:${hp * 100}%"></i></div><div class="fb-bar mp"><i style="width:${(h.mp / Math.max(1, m.MP)) * 100}%"></i></div></div>`;
      })
      .join('');
    const key = party;
    if (key !== this.last) {
      this.last = key;
      this.party.innerHTML = party;
    }
    this.time.textContent = clockText(s);
    (this.time.nextElementSibling as HTMLElement).textContent = `${g.phaseName()} · Day ${s.day}`;
    this.weather.textContent = WEATHER_NAMES[g.weatherKind()] ?? '';
    this.gold.textContent = `⛁ ${s.d.gold} G`;
    this.region.textContent = g.field.region?.Name ?? '';
    // tracked quest + distance
    const tq = s.d.tracked ? s.quest(s.d.tracked) : null;
    const target = this.questTarget();
    const [px, py] = g.field.pos;
    if (tq && !tq.done) {
      const Q = Quests[s.d.tracked];
      const dist = target ? Math.round(Math.hypot(target[0] - px, target[1] - py) / 100) : -1;
      this.quest.innerHTML = `<div class="q">${Q.Kind === 'main' ? '✦ ' : ''}${esc(Q.Name)}</div><div class="s">${esc(Q.Steps[tq.step]?.Text ?? '')}</div>${dist >= 0 ? `<div class="d">${dist} m</div>` : ''}`;
    } else this.quest.innerHTML = '';
    // compass: ±100° around the camera's forward (north), the quest marker on it
    const yaw = g.rig.cur.yaw;
    let html = '';
    for (const [a, n] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W'], [45, '·'], [135, '·'], [225, '·'], [315, '·']] as [number, string][]) {
      let d = ((a - yaw + 540) % 360) - 180;
      if (Math.abs(d) > 100) continue;
      html += `<i style="left:${180 + d * 1.8}px;color:${n === '·' ? '#8c7a54' : '#f3e7c9'}">${n}</i>`;
    }
    if (target) {
      const a = (Math.atan2(target[1] - py, target[0] - px) * 180) / Math.PI;
      const d = Math.max(-100, Math.min(100, ((a - yaw + 540) % 360) - 180));
      html += `<i style="left:${180 + d * 1.8}px;color:#ffd77a;font-size:18px;top:0">◆</i>`;
    }
    this.compass.innerHTML = html;
    this.keys.textContent = `${KEY_LABELS.menu} Menu · ${KEY_LABELS.journal} Journal · ${KEY_LABELS.map} Map · ${KEY_LABELS.run} Run · ${KEY_LABELS.ok.split(' / ')[0]} Talk / Strike`;
  }
}
