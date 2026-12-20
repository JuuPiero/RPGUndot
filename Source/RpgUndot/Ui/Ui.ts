/**
 * The game's whole UI as one DOM layer over the viewport (a 1280 x 720 panel scaled to fit): HUD, dialogue with portraits,
 * menus (every menu is a keyboard / gamepad / mouse list), banners, toasts, fades, letterbox, the title screen, battle
 * widgets and the credits. Modal widgets form a stack: only the top one reads input. Async API: `await ui.say(...)`.
 */
import { FVector2D, type UWorld } from '@undot/core';
import { Sfx } from '../Game/Audio';
import { input } from '../Game/Input';
import { CSS } from './Style';
import PortraitsJson from '../Data/Portraits.json';

const Portraits = PortraitsJson as unknown as Record<string, Record<string, string>>;
export function portraitUrl(id: string, mood = 'neutral'): string | null {
  const p = Portraits[id];
  if (!p) return null;
  return p[mood] ?? p.neutral ?? Object.values(p)[0] ?? null;
}

export interface ListItem {
  label: string;
  right?: string;
  desc?: string;
  disabled?: boolean;
  icon?: string;
  tag?: string;
}
export interface ListOpts {
  title?: string;
  items: ListItem[];
  x: number;
  y: number;
  width?: number;
  cancel?: boolean;
  index?: number;
  anchor?: 'tl' | 'tr' | 'bl' | 'br' | 'c';
  showDesc?: boolean;
  onMove?: (i: number) => void;
  onSide?: (i: number, dir: number) => boolean;
  rows?: number;
  parent?: HTMLElement;
  parchment?: boolean;
  /** extra keys handled while the list is on top (return true to close with -2 - code) */
  onKey?: (a: 'menu' | 'l' | 'r' | 'run') => boolean;
}

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** *word* → emphasis */
export const rich = (s: string) => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');

export interface Modal {
  input(dt: number): void;
  el: HTMLElement;
  close(): void;
}

export class ListWidget implements Modal {
  el: HTMLElement;
  index = 0;
  private itemsEl: HTMLElement;
  private descEl: HTMLElement | null = null;
  private top = 0;
  private rows: number;
  constructor(private ui: Ui, public opts: ListOpts, private resolve: (i: number) => void) {
    const el = document.createElement('div');
    el.className = `fb-frame fb-list${opts.parchment ? ' fb-parch' : ''}`;
    if (opts.width) el.style.width = `${opts.width}px`;
    if (opts.title) el.insertAdjacentHTML('beforeend', `<div class="fb-title">${esc(opts.title)}</div>`);
    this.itemsEl = document.createElement('div');
    el.appendChild(this.itemsEl);
    if (opts.showDesc) {
      this.descEl = document.createElement('div');
      this.descEl.className = 'fb-desc';
      el.appendChild(this.descEl);
    }
    this.el = el;
    this.rows = opts.rows ?? 11;
    this.index = Math.max(0, Math.min(opts.items.length - 1, opts.index ?? 0));
    if (opts.items[this.index]?.disabled && opts.index === undefined) {
      const ok = opts.items.findIndex((it) => !it.disabled);
      if (ok >= 0) this.index = ok;
    }
    this.place();
    (opts.parent ?? ui.panel).appendChild(el);
    this.render();
  }
  place(): void {
    const o = this.opts, s = this.el.style;
    s.left = s.right = s.top = s.bottom = s.transform = '';
    const a = o.anchor ?? 'tl';
    if (a === 'c') {
      s.left = `${o.x}px`;
      s.top = `${o.y}px`;
      s.transform = 'translate(-50%, -50%)';
      return;
    }
    if (a[1] === 'l') s.left = `${o.x}px`;
    else s.right = `${1280 - o.x}px`;
    if (a[0] === 't') s.top = `${o.y}px`;
    else s.bottom = `${720 - o.y}px`;
  }
  setItems(items: ListItem[]): void {
    this.opts.items = items;
    this.index = Math.max(0, Math.min(this.index, items.length - 1));
    this.render();
  }
  render(): void {
    const items = this.opts.items;
    if (this.index < this.top) this.top = this.index;
    if (this.index >= this.top + this.rows) this.top = this.index - this.rows + 1;
    this.itemsEl.innerHTML = '';
    if (this.top > 0) this.itemsEl.insertAdjacentHTML('beforeend', '<div class="fb-more">▲</div>');
    for (let i = this.top; i < Math.min(items.length, this.top + this.rows); i++) {
      const it = items[i];
      const d = document.createElement('div');
      d.className = `fb-li${i === this.index ? ' sel' : ''}${it.disabled ? ' disabled' : ''}`;
      d.innerHTML = `${it.icon ? `<img src="${it.icon}">` : ''}${it.tag ? `<span class="tag">${esc(it.tag)}</span>` : ''}<span>${rich(it.label)}</span>${it.right !== undefined ? `<span class="r">${rich(it.right)}</span>` : ''}`;
      d.addEventListener('pointerenter', () => {
        if (this.ui.top() !== this || this.index === i) return;
        this.index = i;
        this.moved(false);
      });
      d.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.ui.top() !== this) return;
        this.index = i;
        this.confirm();
      });
      this.itemsEl.appendChild(d);
    }
    if (this.top + this.rows < items.length) this.itemsEl.insertAdjacentHTML('beforeend', '<div class="fb-more">▼</div>');
    if (this.descEl) this.descEl.innerHTML = rich(items[this.index]?.desc ?? '');
  }
  private moved(sound = true): void {
    if (sound) Sfx.play('cursor');
    this.render();
    this.opts.onMove?.(this.index);
  }
  private confirm(): void {
    const it = this.opts.items[this.index];
    if (!it || it.disabled) {
      Sfx.play('buzz');
      return;
    }
    Sfx.play('confirm');
    this.ui.pop(this);
    this.resolve(this.index);
  }
  input(): void {
    const n = this.opts.items.length;
    if (n && this.ui.repeat('up')) {
      this.index = (this.index - 1 + n) % n;
      this.moved();
    } else if (n && this.ui.repeat('down')) {
      this.index = (this.index + 1) % n;
      this.moved();
    } else if (this.opts.onSide && (this.ui.repeat('left') || this.ui.repeat('right'))) {
      if (this.opts.onSide(this.index, input.held('left') ? -1 : 1)) this.render();
    } else if (input.down('ok')) this.confirm();
    else if (input.down('back') && this.opts.cancel !== false) {
      Sfx.play('cancel');
      this.ui.pop(this);
      this.resolve(-1);
    } else if (this.opts.onKey) {
      for (const k of ['menu', 'l', 'r', 'run'] as const)
        if (input.down(k) && this.opts.onKey(k)) {
          this.ui.pop(this);
          this.resolve(-2 - ['menu', 'l', 'r', 'run'].indexOf(k));
          return;
        }
    }
  }
  close(): void {
    this.el.remove();
  }
}

class DialogWidget implements Modal {
  el: HTMLElement;
  private shown = 0;
  private t = 0;
  private done = false;
  private textEl: HTMLElement;
  private nextEl: HTMLElement;
  private blip = 0;
  constructor(private ui: Ui, name: string, portrait: string | null, private full: string, private resolve: () => void) {
    const narr = !name;
    const el = document.createElement('div');
    el.id = 'fb-dialog';
    el.className = `fb-frame ${narr ? 'narr' : 'fb-parch'}${portrait ? '' : ' noportrait'}`;
    el.innerHTML = `${portrait ? `<img class="pt" src="${portrait}">` : ''}${name ? `<div class="name">${esc(name)}</div>` : ''}<div class="tx"></div><div class="next">▼</div>`;
    this.textEl = el.querySelector('.tx')!;
    this.nextEl = el.querySelector('.next')!;
    el.addEventListener('click', () => this.ui.top() === this && this.advance());
    ui.panel.appendChild(el);
    this.el = el;
    if (ui.instantText) this.shown = this.full.length;
    this.render();
  }
  private render(): void {
    this.done = this.shown >= this.full.length;
    this.textEl.innerHTML = rich(this.full.slice(0, this.shown)).replace(/\*[^*]*$/, '');
    this.nextEl.style.visibility = this.done ? 'visible' : 'hidden';
  }
  private advance(): void {
    if (!this.done) {
      this.shown = this.full.length;
      this.render();
      return;
    }
    Sfx.play('page');
    this.ui.pop(this);
    this.resolve();
  }
  input(dt: number): void {
    if (!this.done) {
      this.t += dt * 48 * this.ui.textSpeed;
      const n = Math.min(this.full.length, Math.floor(this.t));
      if (n !== this.shown) {
        this.shown = n;
        if ((this.blip = (this.blip + 1) % 3) === 0 && /\w/.test(this.full[n - 1] ?? '')) Sfx.play('step');
        this.render();
      }
    }
    if (input.down('ok') || (this.done && input.down('back'))) this.advance();
  }
  close(): void {
    this.el.remove();
  }
}

/** A modal that only waits for a confirm (results, notices). */
class WaitWidget implements Modal {
  constructor(public el: HTMLElement, private ui: Ui, private resolve: () => void, private minTime = 0.3) {}
  input(dt: number): void {
    this.minTime -= dt;
    if (this.minTime <= 0 && (input.down('ok') || input.down('back'))) {
      Sfx.play('confirm');
      this.ui.pop(this);
      this.resolve();
    }
  }
  close(): void {
    this.el.remove();
  }
}

export class Ui {
  readonly root: HTMLElement;
  readonly panel: HTMLElement;
  readonly hud: HTMLElement;
  readonly popups: HTMLElement;
  readonly battle: HTMLElement;
  textSpeed = 1;
  instantText = false;
  scale = 1;
  offX = 0;
  offY = 0;
  private stack: Modal[] = [];
  private held: Record<string, number> = {};
  private fadeEl: HTMLElement;
  private flashEl: HTMLElement;
  private bannerEl: HTMLElement;
  private toastsEl: HTMLElement;
  private letterbox: HTMLElement;
  /** the game viewport's overlay element the UI lives in (null = no viewport: the UI is detached) */
  private host: HTMLElement | null = null;
  private readonly viewSizeTmp = new FVector2D();

  constructor(private readonly world: UWorld) {
    if (!document.getElementById('fb-style')) {
      const st = document.createElement('style');
      st.id = 'fb-style';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    document.getElementById('fb-ui')?.remove();
    this.root = document.createElement('div');
    this.root.id = 'fb-ui';
    this.root.innerHTML = `<div id="fb-panel"><div id="fb-hud"></div><div id="fb-battle" class="hidden"></div><div id="fb-popups"></div><div id="fb-toasts"></div>
      <div id="fb-banner" class="hidden"><div class="b1"></div><div class="rule"></div><div class="b2"></div></div><div id="fb-letterbox"></div></div>
      <div id="fb-flash"></div><div id="fb-fade"></div>`;
    this.panel = this.root.querySelector('#fb-panel')!;
    this.hud = this.root.querySelector('#fb-hud')!;
    this.battle = this.root.querySelector('#fb-battle')!;
    this.popups = this.root.querySelector('#fb-popups')!;
    this.fadeEl = this.root.querySelector('#fb-fade')!;
    this.flashEl = this.root.querySelector('#fb-flash')!;
    this.bannerEl = this.root.querySelector('#fb-banner')!;
    this.toastsEl = this.root.querySelector('#fb-toasts')!;
    this.letterbox = this.root.querySelector('#fb-letterbox')!;
    this.layout();
  }

  /**
   * Keeps the UI in the world's game viewport: the engine's overlay element over the game view (`UWorld.GetGameViewport()`).
   * Play In Editor creates the viewport after BeginPlay and recreates it on eject / possess, so this runs every frame and
   * moves the UI when the element changes (without a viewport the UI is detached).
   */
  private syncHost(): void {
    const el = this.world.GetGameViewport()?.GetOverlayElement() ?? null;
    if (el === this.host) return;
    this.host = el;
    if (el) el.appendChild(this.root);
    else this.root.remove();
    this.scale = -1;
  }

  /** Fits the 1280 x 720 panel into the viewport (called every frame; cheap when unchanged). */
  layout(): void {
    this.syncHost();
    const [w, h] = this.viewSize();
    const s = Math.min(w / 1280, h / 720);
    const ox = (w - 1280 * s) / 2, oy = (h - 720 * s) / 2;
    if (s !== this.scale || ox !== this.offX || oy !== this.offY) {
      this.scale = s;
      this.offX = ox;
      this.offY = oy;
      this.panel.style.transform = `translate(${ox}px, ${oy}px) scale(${s})`;
    }
  }
  /** Viewport size in CSS pixels. */
  viewSize(): [number, number] {
    const vp = this.world.GetGameViewport();
    if (!vp) return [window.innerWidth, window.innerHeight];
    const s = vp.GetViewportSize(this.viewSizeTmp);
    return [s.X || window.innerWidth, s.Y || window.innerHeight];
  }

  get busy(): boolean {
    return this.stack.length > 0;
  }
  top(): Modal | null {
    return this.stack[this.stack.length - 1] ?? null;
  }
  pop(m: Modal): void {
    const i = this.stack.indexOf(m);
    if (i >= 0) this.stack.splice(i, 1);
    m.close();
    const t = this.top();
    if (t instanceof ListWidget) t.el.classList.remove('inactive');
  }
  push(m: Modal): void {
    const t = this.top();
    if (t instanceof ListWidget) t.el.classList.add('inactive');
    this.stack.push(m);
  }
  closeAll(): void {
    while (this.stack.length) this.stack.pop()!.close();
  }
  repeat(k: 'up' | 'down' | 'left' | 'right'): boolean {
    if (input.down(k)) {
      this.held[k] = 0.32;
      return true;
    }
    if (input.held(k)) {
      this.held[k] = (this.held[k] ?? 0.32) - this.dt;
      if (this.held[k] <= 0) {
        this.held[k] = 0.075;
        return true;
      }
    }
    return false;
  }
  private dt = 0.016;
  update(dt: number): void {
    this.dt = dt;
    this.layout();
    this.top()?.input(dt);
  }

  // ---------------------------------------------------------------- dialogue + lists
  say(name: string, portrait: string | null, text: string): Promise<void> {
    return new Promise((resolve) => this.push(new DialogWidget(this, name, portrait, text, resolve)));
  }
  list(opts: ListOpts): Promise<number> {
    return new Promise((resolve) => {
      const w = new ListWidget(this, opts, resolve);
      this.push(w);
      opts.onMove?.(w.index);
    });
  }
  listHandle(opts: ListOpts): { done: Promise<number>; widget: ListWidget } {
    let widget!: ListWidget;
    const done = new Promise<number>((resolve) => {
      widget = new ListWidget(this, opts, resolve);
      this.push(widget);
    });
    opts.onMove?.(widget.index);
    return { done, widget };
  }
  choose(options: string[], cancelIndex = -1): Promise<number> {
    return this.list({ items: options.map((label) => ({ label })), x: 1110, y: 520, anchor: 'br', cancel: cancelIndex >= 0, parchment: true }).then((i) => (i < 0 ? cancelIndex : i));
  }
  /** A framed panel of HTML (status pages, shop info…); remove it yourself. */
  panelBox(html: string, x: number, y: number, w: number, h?: number, parch = true, parent?: HTMLElement): HTMLElement {
    const el = document.createElement('div');
    el.className = `fb-frame fb-card${parch ? ' fb-parch' : ''}`;
    Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px` });
    if (h) el.style.height = `${h}px`;
    el.innerHTML = html;
    (parent ?? this.panel).appendChild(el);
    return el;
  }
  /** Shows a panel and waits for a confirm. */
  notice(html: string, x = 640, y = 300, w = 520): Promise<void> {
    const el = this.panelBox(html, x - w / 2, y, w);
    el.style.textAlign = 'center';
    el.style.animation = 'fbIn .2s ease-out';
    return new Promise((r) => this.push(new WaitWidget(el, this, r)));
  }
  /** A full-screen backdrop for menu screens. */
  screen(): HTMLElement {
    const s = document.createElement('div');
    s.className = 'fb-screen';
    this.panel.appendChild(s);
    return s;
  }

  // ---------------------------------------------------------------- feedback
  banner(text: string, sub = ''): void {
    const b = this.bannerEl;
    (b.querySelector('.b1') as HTMLElement).textContent = text;
    (b.querySelector('.b2') as HTMLElement).textContent = sub;
    b.classList.remove('hidden', 'show');
    void b.offsetWidth;
    b.classList.add('show');
  }
  toast(html: string): void {
    const t = document.createElement('div');
    t.className = 'fb-toast';
    t.innerHTML = html;
    this.toastsEl.appendChild(t);
    setTimeout(() => t.remove(), 3300);
    while (this.toastsEl.children.length > 5) this.toastsEl.firstElementChild?.remove();
  }
  fade(to: number, seconds = 0.5): Promise<void> {
    this.fadeEl.style.transition = `opacity ${seconds}s ease-in-out`;
    this.fadeEl.style.opacity = String(to);
    return new Promise((r) => setTimeout(r, seconds * 1000 + 30));
  }
  get faded(): boolean {
    return Number(this.fadeEl.style.opacity || 0) > 0.5;
  }
  flash(color = '#ffffff', strength = 0.8, time = 0.35): void {
    const f = this.flashEl;
    f.style.transition = 'none';
    f.style.background = color;
    f.style.opacity = String(strength);
    void f.offsetWidth;
    f.style.transition = `opacity ${time}s ease-out`;
    f.style.opacity = '0';
  }
  setLetterbox(on: boolean): void {
    this.letterbox.classList.toggle('on', on);
  }
  /** A number / word popping up at a panel point. */
  popup(x: number, y: number, text: string, cls = ''): void {
    const el = document.createElement('div');
    el.className = `fb-pop ${cls}`;
    el.textContent = text;
    el.style.left = `${x + (Math.random() - 0.5) * 26}px`;
    el.style.top = `${y}px`;
    this.popups.appendChild(el);
    setTimeout(() => el.remove(), 1150);
  }
  /** Screen (CSS px of the viewport) → panel coordinates. */
  toPanel(sx: number, sy: number): [number, number] {
    return [(sx - this.offX) / this.scale, (sy - this.offY) / this.scale];
  }

  // ---------------------------------------------------------------- title + credits
  title(continueLabel: string | null): Promise<number> {
    const t = document.createElement('div');
    t.id = 'fb-title';
    t.innerHTML = `<div class="the">THE</div><div class="logo">Frostbound Crown</div><div class="sub">A TALE OF ALDMERE</div>
      <div class="press">PRESS ENTER</div><div class="foot">Made with Undot · v1.0</div>`;
    this.panel.appendChild(t);
    return new Promise((resolve) => {
      const wait: Modal = {
        el: t,
        input: () => {
          if (!input.down('ok')) return;
          Sfx.unlock();
          Sfx.play('confirm');
          this.pop(wait);
          (t.querySelector('.press') as HTMLElement).classList.add('hidden');
          const items: ListItem[] = [];
          if (continueLabel) items.push({ label: 'Continue', right: continueLabel });
          items.push({ label: 'New Journey' }, { label: 'Load' }, { label: 'Settings' });
          void this.list({ items, x: 640, y: 520, anchor: 'c', cancel: false, width: 340 }).then((i) => {
            const key = items[i].label;
            resolve(key === 'Continue' ? 0 : key === 'New Journey' ? 1 : key === 'Load' ? 2 : 3);
          });
        },
        close: () => {},
      };
      t.addEventListener('click', () => {
        Sfx.unlock();
      });
      this.push(wait);
    });
  }
  closeTitle(): void {
    this.panel.querySelector('#fb-title')?.remove();
  }
  credits(html: string, seconds = 50): Promise<void> {
    const c = document.createElement('div');
    c.id = 'fb-credits';
    c.innerHTML = `<div class="roll" style="animation-duration:${seconds}s">${html}</div>`;
    this.panel.appendChild(c);
    return new Promise((r) => {
      let t = 0;
      const m: Modal = {
        el: c,
        input: (dt) => {
          t += dt;
          if (t > seconds + 1 || (t > 3 && input.down('ok'))) {
            this.pop(m);
            r();
          }
        },
        close: () => c.remove(),
      };
      this.push(m);
    });
  }
}
