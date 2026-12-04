// A token line editor: no system keyboard, the BP-83 keypad (or a hardware keyboard) drives it.
import { Tok, label, mergeTyped } from "../engine/tokens";

export class LineEditor {
  toks: Tok[] = [];
  cur = 0;
  active = false;
  constructor(public el: HTMLElement, public onChange?: () => void) {
    el.classList.add("line");
    el.addEventListener("pointerup", e => {
      const t = (e.target as HTMLElement).closest("[data-i]") as HTMLElement | null;
      if (!t) { this.cur = this.toks.length; this.render(); return; }
      const i = +t.dataset.i!, r = t.getBoundingClientRect();
      this.cur = e.clientX > r.left + r.width / 2 ? i + 1 : i;
      this.render();
    });
  }
  set(t: Tok[]) { this.toks = [...t]; this.cur = this.toks.length; this.render(); }
  insert(ts: Tok[], typed = false) {
    this.toks.splice(this.cur, 0, ...ts); this.cur += ts.length;
    if (typed && ts.length === 1 && ts[0] === "(") { const m = mergeTyped(this.toks, this.cur); this.toks = m.toks; this.cur = m.cursor; }
    this.changed();
  }
  backspace() { if (this.cur > 0) { this.toks.splice(this.cur - 1, 1); this.cur--; this.changed(); } else if (this.toks.length) { this.toks.splice(0, 1); this.changed(); } }
  clear() { this.toks = []; this.cur = 0; this.changed(); }
  left() { if (this.cur > 0) { this.cur--; this.render(); return true; } return false; }
  right() { if (this.cur < this.toks.length) { this.cur++; this.render(); return true; } return false; }
  home() { this.cur = 0; this.render(); }
  end() { this.cur = this.toks.length; this.render(); }
  private changed() { this.render(); this.onChange?.(); }
  render() {
    let h = "";
    this.toks.forEach((t, i) => {
      if (this.active && i === this.cur) h += `<span class="caret"></span>`;
      h += `<span data-i="${i}">${esc(label(t))}</span>`;
    });
    if (this.active && this.cur === this.toks.length) h += `<span class="caret"></span>`;
    if (!this.toks.length && !this.active) h += `<span class="ph">&nbsp;</span>`;
    this.el.innerHTML = h;
    this.el.classList.toggle("active", this.active);
  }
  focus(on = true) { this.active = on; this.render(); }
}
/** escape for attributes */
export const escA = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** escape for element content; draws x̄ with an overline since monospace fonts render the combining macron poorly */
export const esc = (s: string) => escA(s).replace(/x̄/g, '<span class="xb">x</span>');
