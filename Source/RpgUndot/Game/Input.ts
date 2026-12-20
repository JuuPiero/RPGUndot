/**
 * Keyboard + gamepad actions of the game. The game reads its own keys (window listeners, capture phase) so menus work
 * whatever element has the focus; the engine's input bindings are not used. `update()` once per frame, then `down(a)` =
 * pressed this frame, `held(a)` = currently down. Settings ▸ Controls show the bindings.
 */
export type Action = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'menu' | 'run' | 'map' | 'journal' | 'l' | 'r';

export const KEYS: Record<Action, string[]> = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  ok: ['Enter', 'Space', 'KeyZ', 'KeyE'],
  back: ['Escape', 'Backspace', 'KeyX', 'KeyQ'],
  menu: ['Tab', 'KeyC', 'KeyM'],
  run: ['ShiftLeft', 'ShiftRight'],
  map: ['KeyJ'],
  journal: ['KeyL'],
  l: ['PageUp', 'Digit1'],
  r: ['PageDown', 'Digit3'],
};
/** Standard gamepad buttons per action (0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 8 back, 9 start, 12-15 d-pad). */
const PAD: Record<Action, number[]> = {
  up: [12], down: [13], left: [14], right: [15], ok: [0], back: [1], menu: [9, 3], run: [2], map: [8], journal: [], l: [4], r: [5],
};
export const KEY_LABELS: Record<Action, string> = {
  up: 'W / ↑', down: 'S / ↓', left: 'A / ←', right: 'D / →', ok: 'Enter / Space / Z', back: 'Esc / X', menu: 'Tab / C', run: 'Shift', map: 'J', journal: 'L', l: 'PgUp', r: 'PgDn',
};

class InputState {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  private prevPad = new Set<string>();
  private padNow = new Set<string>();
  private cur = new Set<Action>();
  private prev = new Set<Action>();
  /** left stick (x right, y up) */
  stick = { x: 0, y: 0 };
  lastDevice: 'keyboard' | 'pad' = 'keyboard';
  attached = false;

  attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.repeat) return;
        this.keys.add(e.code);
        this.pressed.add(e.code);
        this.lastDevice = 'keyboard';
        // keep the browser from scrolling / leaving the page with game keys
        if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace', 'PageUp', 'PageDown'].includes(e.code)) e.preventDefault();
      },
      true,
    );
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), true);
    window.addEventListener('blur', () => this.keys.clear());
  }

  update(): void {
    this.prev = this.cur;
    this.cur = new Set();
    for (const [a, codes] of Object.entries(KEYS) as [Action, string[]][]) for (const c of codes) if (this.keys.has(c) || this.pressed.has(c)) this.cur.add(a);
    this.pressed.clear();
    // gamepad
    this.stick.x = 0;
    this.stick.y = 0;
    this.prevPad = this.padNow;
    this.padNow = new Set();
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      for (const [a, btns] of Object.entries(PAD) as [Action, number[]][]) for (const b of btns) if (p.buttons[b]?.pressed) this.padNow.add(a);
      const x = p.axes[0] ?? 0, y = -(p.axes[1] ?? 0);
      if (Math.hypot(x, y) > 0.22) {
        this.stick.x = x;
        this.stick.y = y;
        if (y > 0.55) this.padNow.add('up');
        if (y < -0.55) this.padNow.add('down');
        if (x > 0.55) this.padNow.add('right');
        if (x < -0.55) this.padNow.add('left');
      }
      if (this.padNow.size) this.lastDevice = 'pad';
    }
    for (const a of this.padNow) this.cur.add(a as Action);
  }
  held(a: Action): boolean {
    return this.cur.has(a);
  }
  down(a: Action): boolean {
    return this.cur.has(a) && !this.prev.has(a);
  }
  /** Movement vector from keys / stick (x = right, y = up), length ≤ 1. */
  move(): { x: number; y: number } {
    let x = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0);
    let y = (this.held('up') ? 1 : 0) - (this.held('down') ? 1 : 0);
    if (this.stick.x || this.stick.y) {
      x = this.stick.x;
      y = this.stick.y;
    }
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }
  /** Clears pressed states (after a scene change, so one press isn't read twice). */
  flush(): void {
    this.prev = new Set(this.cur);
  }
}

export const input = new InputState();
