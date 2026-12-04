// Y= editor for Func (with Plotline's equations and mod-p curves), Par, Pol and Seq modes.
import { App, Screen } from "./app";
import { Action } from "./keys";
import { LineEditor, esc, escA } from "./editor";
import { Tok, tokenize, sub } from "../engine/tokens";
import { S, compileGraph, clearCompileCache } from "../engine/calc";

type Row = { label: string; get: () => Tok[]; set: (t: Tok[]) => void; on?: () => boolean; toggle?: () => void; color?: string; check?: boolean };
const COLORS = ["--c1", "--c2", "--c3", "--c4", "--c5", "--c6"];
const EXAMPLES = ["a sin(bx)", "x^3 - kx", "y^2 = x^3 + ax + b", "y^2 = x^3 + 2x + 3 (mod 97)", "x^2 + y^2 = 9", "y = mod(x, 3)"];

export class YEq implements Screen {
  id = "yeq"; title = "Y="; el = document.createElement("div");
  rows: Row[] = []; eds: LineEditor[] = []; sel = 0; mode = "";
  constructor(public app: App) {
    this.el.className = "screen yeq";
    this.el.addEventListener("click", e => {
      const t = e.target as HTMLElement;
      const pl = t.closest("[data-plot]") as HTMLElement | null;
      if (pl) { const p = S.plots[+pl.dataset.plot!]; p.on = !p.on; pl.classList.toggle("on", p.on); app.save(); return; }
      const sw = t.closest(".swatch") as HTMLElement | null;
      if (sw) { const r = this.rows[+sw.dataset.r!]; r.toggle?.(); sw.setAttribute("aria-pressed", String(r.on!())); clearCompileCache(); app.save(); return; }
      const ex = t.closest("[data-ex]") as HTMLElement | null;
      if (ex && S.mode.graph === "Func") {
        let i = this.rows.findIndex(r => !r.get().length); if (i < 0) i = this.sel;
        this.focus(i); this.eds[i].set(tokenize(ex.dataset.ex!)); this.commit(i); return;
      }
      const row = t.closest("[data-row]") as HTMLElement | null;
      if (row && +row.dataset.row! !== this.sel) this.focus(+row.dataset.row!);
    });
  }
  build() {
    const m = S.mode.graph; this.mode = m;
    const R: Row[] = [];
    if (m === "Func") S.func.forEach((r, i) => R.push({ label: `Y${sub((i + 1) % 10)}`, get: () => S.func[i].toks, set: t => (S.func[i].toks = t), on: () => S.func[i].on, toggle: () => (S.func[i].on = !S.func[i].on), color: COLORS[i % 6], check: true }));
    if (m === "Par") S.par.forEach((r, i) => {
      R.push({ label: `X${sub(i + 1)}ᴛ`, get: () => S.par[i].x, set: t => (S.par[i].x = t), on: () => S.par[i].on, toggle: () => (S.par[i].on = !S.par[i].on), color: COLORS[i % 6] });
      R.push({ label: `Y${sub(i + 1)}ᴛ`, get: () => S.par[i].y, set: t => (S.par[i].y = t) });
    });
    if (m === "Pol") S.pol.forEach((r, i) => R.push({ label: `r${sub(i + 1)}`, get: () => S.pol[i].toks, set: t => (S.pol[i].toks = t), on: () => S.pol[i].on, toggle: () => (S.pol[i].on = !S.pol[i].on), color: COLORS[i % 6] }));
    if (m === "Seq") {
      R.push({ label: "nMin", get: () => tokenize(String(S.win.nMin)), set: t => { const v = parseFloat(t.join("")); if (isFinite(v)) S.win.nMin = Math.round(v); } });
      (["u", "v", "w"] as const).forEach((nm, i) => {
        R.push({ label: `${nm}(n)`, get: () => S.seq[nm].toks, set: t => (S.seq[nm].toks = t), on: () => S.seq[nm].on, toggle: () => (S.seq[nm].on = !S.seq[nm].on), color: COLORS[i % 6] });
        R.push({ label: `${nm}(nMin)`, get: () => S.seq[nm].init, set: t => (S.seq[nm].init = t) });
      });
    }
    this.rows = R;
    const plots = m === "Func" ? `<div class="plots">${S.plots.map((p, i) => `<button type="button" data-plot="${i}" class="${p.on ? "on" : ""}">Plot${i + 1}</button>`).join("")}</div>` : "";
    this.el.innerHTML = plots + `<ul class="yrows">${R.map((r, i) => `
      <li class="yrow" data-row="${i}" style="--c:var(${r.color || "--muted"})">
        ${r.toggle ? `<button class="swatch" type="button" data-r="${i}" aria-pressed="${r.on!()}" aria-label="Graph ${r.label} on or off"></button>` : `<span class="swatch-sp"></span>`}
        <span class="ylbl">${esc(r.label)}=</span><div class="yed"></div>
        <div class="yerr" hidden></div></li>`).join("")}</ul>` +
      (m === "Func" ? `<div class="examples"><span>Try:</span>${EXAMPLES.map(x => `<button type="button" data-ex="${escA(x)}">${esc(x)}</button>`).join("")}<p>Any letter other than X and Y becomes a slider on the graph. An equation in X and Y draws a curve; end it with (mod p), from MATH ▸ NUM, to plot whole-number solutions.</p></div>` : "");
    this.eds = R.map((r, i) => {
      const ed = new LineEditor(this.el.querySelector(`[data-row="${i}"] .yed`) as HTMLElement, () => this.commit(i));
      ed.set(r.get()); return ed;
    });
    this.sel = Math.min(this.sel, R.length - 1);
    R.forEach((_, i) => this.showErr(i));
    this.eds[this.sel]?.focus();
  }
  show() { if (this.mode !== S.mode.graph) this.sel = 0; this.build(); }
  commit(i: number) {
    const r = this.rows[i]; r.set([...this.eds[i].toks]);
    if (S.mode.graph === "Seq" && r.label === "nMin") return;
    clearCompileCache(); this.showErr(i); this.app.save();
  }
  showErr(i: number) {
    const r = this.rows[i], el = this.el.querySelector(`[data-row="${i}"] .yerr`) as HTMLElement; if (!el) return;
    const t = r.get(); let msg = "";
    if (t.length && r.label !== "nMin") { const c = compileGraph(t); if (c.err) msg = c.err; }
    el.textContent = msg; el.hidden = !msg;
    const row = this.el.querySelector(`[data-row="${i}"]`) as HTMLElement;
    row.classList.toggle("eqn", t.includes("="));
  }
  focus(i: number) {
    this.eds[this.sel]?.focus(false);
    this.sel = (i + this.rows.length) % this.rows.length;
    this.eds[this.sel].focus();
    (this.el.querySelector(`[data-row="${this.sel}"]`) as HTMLElement)?.scrollIntoView({ block: "nearest" });
  }
  insert(t: Tok[], typed = false) { this.eds[this.sel].insert(t, typed); }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    const ed = this.eds[this.sel];
    switch (a.cmd) {
      case "UP": this.focus(this.sel - 1); return true;
      case "DOWN": case "ENTER": this.focus(this.sel + 1); return true;
      case "LEFT": ed.left(); return true;
      case "RIGHT": ed.right(); return true;
      case "DEL": ed.backspace(); return true;
      case "CLEAR": ed.clear(); return true;
      case "XTθn": ed.insert([{ Func: "X", Par: "T", Pol: "θ", Seq: "n" }[S.mode.graph]]); return true;
    }
    return false;
  }
}
