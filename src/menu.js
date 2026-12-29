/**
 * The pause screen and the main menu: one list of choices over the game, worked with a controller, the keyboard, a mouse or a finger.
 * The game decides what is on it: show({ kind, title, note, items: [{ label, tag, act, sure }], back, at, dense }). An item with `sure` asks once more in those words before it acts, and `tag` is a few small words after the label.
 * at: which item is picked to begin with. dense: a longer list, set closer.
 */
const UP = ['ArrowUp', 'KeyW'], DOWN = ['ArrowDown', 'KeyS'], GO = ['Enter', 'NumpadEnter', 'Space'], BACK = ['Escape', 'KeyP', 'Backspace'];
const FIRST = 0.38, AGAIN = 0.16;                                         // a stick or D-pad kept over moves on after this long, then this often

export class Menu {
  /** onDevice: called when a key is used here, since the game does not hear it. sound(name): 'move' or 'go'. */
  constructor(el, { onKey = () => {}, sound = () => {} } = {}) {
    this.el = el; this.on = false; this.items = []; this.at = 0; this.asking = -1; this.sound = sound; this.way = 0; this.wait = 0;
    this.list = el.querySelector('ul');
    // while it is open the keys belong to it, and the game does not hear them
    addEventListener('keydown', (e) => {
      if (!this.on || e.ctrlKey || e.metaKey || e.altKey) return; const by = UP.includes(e.code) || (e.code === 'Tab' && e.shiftKey) ? -1 : DOWN.includes(e.code) || e.code === 'Tab' ? 1 : 0;
      if (!by && !GO.includes(e.code) && !BACK.includes(e.code)) return;
      e.preventDefault(); e.stopPropagation(); onKey();
      if (by) this.move(by); else if (!e.repeat) { if (GO.includes(e.code)) this.go(); else this.back?.(); }
    }, true);
    addEventListener('keyup', (e) => { if (this.on && e.code === 'Space') e.preventDefault(); }, true);
  }

  show({ kind, title, note = '', items, back = null, at = 0, dense = false }) {
    this.on = true; this.kind = kind; this.items = items; this.back = back; this.asking = -1; this.way = 2;      // 2: the stick has to come back to the middle first
    this.el.dataset.kind = kind; this.el.classList.toggle('dense', dense); this.el.querySelector('footer span:last-child').hidden = !back; this.el.querySelector('h1').textContent = title; const p = this.el.querySelector('p'); p.textContent = note; p.hidden = !note;
    this.list.replaceChildren(...items.map((it, i) => {
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; this._write(b, it); li.append(b);
      b.addEventListener('pointermove', () => { if (this.at !== i) this._pick(i); }); b.addEventListener('focus', () => { if (this.at !== i) this._pick(i); }); b.addEventListener('click', () => { this._pick(i); this.go(); }); return li;
    }));
    this.el.hidden = false; document.body.classList.add('menu'); this.el.scrollTop = 0; this._pick(at); if (at) this._reveal();
  }

  hide() { this.on = false; this.el.hidden = true; document.body.classList.remove('menu'); document.activeElement?.blur?.(); }

  _button(i) { return this.list.children[i]?.firstChild; }
  _write(b, { label, tag }) { b.textContent = label; if (tag) { const s = document.createElement('small'); s.textContent = tag; b.append(' ', s); } }
  /** Scrolls a list that is taller than the screen to the item picked, and all the way at either end. */
  _reveal() { const n = this.items.length; if (this.at === 0) this.el.scrollTop = 0; else if (this.at === n - 1) this.el.scrollTop = this.el.scrollHeight; else this._button(this.at).scrollIntoView({ block: 'nearest' }); }
  _pick(i) {
    if (this.asking >= 0 && this.asking !== i) { this._write(this._button(this.asking), this.items[this.asking]); this.asking = -1; }
    this._button(this.at)?.classList.remove('on'); this.at = i; const b = this._button(i); b.classList.add('on'); if (document.activeElement !== b) b.focus({ preventScroll: true });
  }

  move(by) { this._pick((this.at + by + this.items.length) % this.items.length); this._reveal(); this.sound('move'); }
  go() {
    const it = this.items[this.at]; this.sound('go');
    if (it.sure && this.asking !== this.at) { this.asking = this.at; this._button(this.at).textContent = it.sure; return; }
    it.act();
  }

  /** The controller. Call once a frame while it is open, after input.update. */
  drive(input, dt) {
    const y = input.padWay; if (!y) this.way = 0;
    else if (this.way !== 2) { if (y !== this.way) { this.way = y; this.wait = FIRST; this.move(y); } else if ((this.wait -= dt) <= 0) { this.wait = AGAIN; this.move(y); } }
    if (input.padHit('A')) this.go(); else if (input.padHit('B') || input.padHit('START')) this.back?.();
  }
}
