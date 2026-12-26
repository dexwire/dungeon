// One input state fed by gamepad, keyboard + mouse, and touch.
// Everything downstream reads `move`, `look`, `zoom` and `pressed(action)`, so new devices only need changes here.

const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const PAD_ACTIONS = {
  jump: [PAD.A], fireShot: [PAD.LT], boltShot: [PAD.RT], fireBurst: [PAD.LB], boltBurst: [PAD.RB], dash: [PAD.X], swoop: [PAD.B],
  glide: [PAD.L3], focus: [PAD.Y], recenter: [PAD.R3], help: [PAD.BACK], pause: [PAD.START], quieter: [PAD.LEFT], louder: [PAD.RIGHT],
};
const KEY_ACTIONS = {
  jump: ['Space'], fireShot: ['KeyJ', 'KeyF'], boltShot: ['KeyK', 'KeyG'], fireBurst: ['Digit1', 'KeyU'], boltBurst: ['Digit2', 'KeyI'], bothBurst: ['Digit3', 'KeyO'], dash: ['KeyQ'], swoop: ['KeyE'],
  glide: ['KeyT'], focus: ['KeyV'], nextTarget: ['Tab'], portrait: ['KeyC'], recenter: ['KeyR'], help: ['KeyH'], pause: ['Escape', 'KeyP'], mute: ['KeyM'], quieter: ['Minus', 'NumpadSubtract'], louder: ['Equal', 'NumpadAdd'],
};

/** Radial dead zone with a soft response curve, so slow walks are easy to hold. */
export function stick(x, y, dead = 0.16, curve = 1.25) {
  const m = Math.hypot(x, y);
  if (m < dead) return [0, 0];
  const k = Math.pow(Math.min(1, (m - dead) / (0.96 - dead)), curve) / m;
  return [x * k, y * k];
}

export class Input {
  constructor(canvas) {
    this.move = { x: 0, y: 0 };        // -1..1, y forward
    this.look = { x: 0, y: 0 };        // radians this frame
    this.zoom = 0;
    this.flick = null;                 // { x, y } on the frame the look stick is flicked, y up; also a mouse or touch swipe
    this.airborne = false;             // set by the game: L3 glides in the air and holds the run on the ground
    this.run = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
    this.padName = '';
    this.onDevice = () => {};
    this.invertY = false;
    this._keys = new Set();
    this._hits = new Set();
    this._touchHeld = new Set();
    this._padPrev = []; this._padNew = [];
    this.padWay = 0;                   // the left stick or D-pad pushed up (-1) or down (1), for menus
    this._runLatch = false;
    this._mouse = [0, 0];
    this._swipe = null; this._flickReady = true;
    this._wheel = 0;
    this._touch = { stick: null, look: null, move: [0, 0] };

    addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      this._keys.add(e.code);
      for (const [a, codes] of Object.entries(KEY_ACTIONS)) if (codes.includes(e.code)) this._hits.add(a);
      if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault();
      this._use('keyboard');
    });
    addEventListener('keyup', (e) => this._keys.delete(e.code));
    addEventListener('blur', () => this._keys.clear());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this._wheel += Math.sign(e.deltaY) * 0.12; }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType !== 'touch' || e.clientX >= innerWidth * 0.42) this._swipe = { x: 0, y: 0 };
      if (e.pointerType === 'touch') {
        this._use('touch');
        const slot = e.clientX < innerWidth * 0.42 ? 'stick' : 'look';
        if (!this._touch[slot]) this._touch[slot] = { id: e.pointerId, x: e.clientX, y: e.clientY };
      } else { this._drag = true; this._use('keyboard'); }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        const { stick: s, look: l } = this._touch;
        if (s?.id === e.pointerId) this._touch.move = [(e.clientX - s.x) / 62, -(e.clientY - s.y) / 62];
        if (l?.id === e.pointerId) {
          this._mouse[0] += (e.clientX - l.x) * 1.5; this._mouse[1] += (e.clientY - l.y) * 1.5;
          l.x = e.clientX; l.y = e.clientY;
        }
      } else if (this._drag) { this._mouse[0] += e.movementX; this._mouse[1] += e.movementY; }
    });
    const up = (e) => {
      this._drag = false; if (this._touch.stick?.id !== e.pointerId) this._swipe = null;
      if (this._touch.stick?.id === e.pointerId) { this._touch.stick = null; this._touch.move = [0, 0]; }
      if (this._touch.look?.id === e.pointerId) this._touch.look = null;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    addEventListener('gamepadconnected', (e) => this._use('gamepad', e.gamepad.id));
    addEventListener('gamepaddisconnected', () => { this._padPrev = this._padNew = []; this.padWay = 0; this._use('keyboard'); });
  }

  _use(device, padName = this.padName) {
    if (device === this.device && padName === this.padName) return;
    this.device = device; this.padName = padName;
    this.onDevice(device, padName);
  }

  /** On-screen buttons call these. */
  trigger(action) { this._hits.add(action); this._touchHeld.add(action); }
  release(action) { this._touchHeld.delete(action); }

  pad() {
    for (const p of navigator.getGamepads?.() ?? []) if (p?.connected && p.axes.length >= 4) return p;
    return null;
  }

  rumble(strong, weak, ms) {
    this.pad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
  }

  update(dt) {
    const k = this._keys, on = (...c) => c.some((q) => k.has(q));
    let x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    let y = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    let m = Math.hypot(x, y);
    this.run = on('ShiftLeft', 'ShiftRight');
    if (m > 0) { const s = (this.run ? 1 : 0.68) / m; x *= s; y *= s; }

    this.look.x = this._mouse[0] * 0.0042;
    this.look.y = this._mouse[1] * 0.0036;
    this.zoom = this._wheel;
    this.flick = null; const w = this._swipe;
    if (w) { w.x += this._mouse[0]; w.y -= this._mouse[1]; const l = Math.hypot(w.x, w.y); if (l > 60) { this.flick = { x: w.x / l, y: w.y / l }; this._swipe = null; } }      // one per drag
    this._mouse = [0, 0]; this._wheel = 0;

    if (this._touch.stick) {
      const [tx, ty] = stick(...this._touch.move, 0.1, 1.2);
      const c = Math.max(1, Math.hypot(tx, ty)); x = tx / c; y = ty / c;
    }

    const p = this.pad();
    if (p) {
      const [lx, ly] = stick(p.axes[0], p.axes[1]);
      const [rx, ry] = stick(p.axes[2], p.axes[3], 0.13, 1.9);
      const down = p.buttons.map((b) => b.pressed || b.value > 0.35);
      const hit = (i) => down[i] && !this._padPrev[i];
      if (lx || ly || rx || ry || down.some(Boolean)) this._use('gamepad', p.id);
      if (lx || ly) { x = lx; y = -ly; } else this._runLatch = false;
      const tilt = Math.hypot(p.axes[2], p.axes[3]);
      if (tilt < 0.3) this._flickReady = true; else if (tilt > 0.6 && this._flickReady) { this._flickReady = false; this.flick = { x: p.axes[2] / tilt, y: -p.axes[3] / tilt }; }
      if (hit(PAD.L3) && !this.airborne) this._runLatch = !this._runLatch;
      if (this._runLatch) {
        this.run = true;
        m = Math.hypot(x, y); if (m > 0) { x /= m; y /= m; }
      }
      this.look.x += rx * 3.1 * dt;
      this.look.y += ry * 2.1 * dt;
      this.zoom += (down[PAD.DOWN] - down[PAD.UP]) * 1.1 * dt;
      for (const [a, bs] of Object.entries(PAD_ACTIONS)) if (bs.some(hit)) this._hits.add(a);
      this.padWay = down[PAD.UP] || p.axes[1] < -0.55 ? -1 : down[PAD.DOWN] || p.axes[1] > 0.55 ? 1 : 0;
      this._padNew = down.map((d, i) => d && !this._padPrev[i]); this._padPrev = down;
    }
    if (this.invertY) this.look.y *= -1;
    m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    this.move.x = x; this.move.y = y;
    this._now = this._hits; this._hits = new Set();
  }

  /** Swallow this frame's movement and buttons; the camera stays free. */
  still() { this.move.x = this.move.y = 0; this._now = new Set(); }

  /** Forget what was pressed or dragged since the last frame. */
  flush() { this._hits.clear(); this._mouse = [0, 0]; this._wheel = 0; }

  /** Whether a controller button, by its Xbox name, went down this frame. */
  padHit(name) { return !!this._padNew[PAD[name]]; }

  /** Any controller button down right now. */
  get padDown() { return this._padPrev.some(Boolean); }

  /** True while any button bound to the action stays down. */
  held(action) {
    return this._touchHeld.has(action) || (KEY_ACTIONS[action] ?? []).some((c) => this._keys.has(c)) || (PAD_ACTIONS[action] ?? []).some((i) => this._padPrev[i]);
  }

  pressed(action) { return this._now?.has(action) ?? false; }
}
