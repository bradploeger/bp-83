// Generic TI-style input screen: rows of number fields and option pickers (WINDOW, MODE, TVM Solver, tests...).
import { App, Screen } from "./app";
import { Action } from "./keys";
import { LineEditor, esc } from "./editor";
import { Tok, tokenize } from "../engine/tokens";
import { evalToks, fmtReal, num, TIError } from "../engine/calc";

export type Field =
  | { kind: "num"; label: string; get: () => number; set: (v: number) => void; solve?: () => void }
  | { kind: "toks"; label: string; get: () => Tok[]; set: (t: Tok[]) => void; solve?: () => void }
  | { kind: "choice"; label: string; options: string[]; get: () => number; set: (i: number) => void; wide?: boolean }
  | { kind: "button"; label: string; run: () => void }
  | { kind: "note"; label: string };

export class FormScreen implements Screen {
  el = document.createElement("div");
  fields: Field[] = [];
  sel = 0; opt = 0;
  ed: LineEditor | null = null; fresh = false;
  out: HTMLElement; body: HTMLElement;
  result: string = "";
  constructor(public app: App, public id: string, public title: string, public build: () => Field[], public hint = "") {
    this.el.className = "screen form";
    this.el.innerHTML = `<div class="fbody"></div><div class="fout"></div>`;
    this.body = this.el.querySelector(".fbody")!; this.out = this.el.querySelector(".fout")!;
    this.body.addEventListener("click", e => {
      const t = e.target as HTMLElement;
      const r = t.closest("[data-f]") as HTMLElement | null; if (!r) return;
      const i = +r.dataset.f!;
      const o = t.closest("[data-o]") as HTMLElement | null;
      if (o) { this.commit(); this.sel = i; const f = this.fields[i] as any; f.set(+o.dataset.o!); this.changed(); return; }
      if (t.closest(".solve")) { this.commit(); this.sel = i; (this.fields[i] as any).solve(); this.render(); return; }
      if (this.fields[i].kind === "button") { this.commit(); this.sel = i; (this.fields[i] as any).run(); return; }
      if (this.sel !== i) { this.commit(); this.sel = i; this.render(); }
    });
  }
  show() { this.fields = this.build(); this.sel = Math.min(this.sel, this.fields.length - 1); this.skipNotes(1); this.render(); }
  hide() { this.commit(); }
  changed() { this.app.save(); this.fields = this.build(); this.render(); }
  skipNotes(d: number) { let n = 0; while (this.fields[this.sel]?.kind === "note" && n++ < 50) this.sel = (this.sel + d + this.fields.length) % this.fields.length; }
  render() {
    const cur = this.fields[this.sel];
    this.body.innerHTML = this.fields.map((f, i) => {
      const on = i === this.sel ? " sel" : "";
      if (f.kind === "note") return `<div class="frow note" data-f="${i}">${esc(f.label)}</div>`;
      if (f.kind === "button") return `<div class="frow${on}" data-f="${i}"><button type="button" class="fbtn">${esc(f.label)}</button></div>`;
      if (f.kind === "choice") return `<div class="frow choice${on}${f.wide ? " wide" : ""}" data-f="${i}">${f.label ? `<span class="fl">${esc(f.label)}</span>` : ""}<span class="opts">${f.options.map((o, j) => `<button type="button" data-o="${j}" class="${j === f.get() ? "on" : ""}">${esc(o)}</button>`).join("")}</span></div>`;
      const val = f.kind === "num" ? safeFmt(f.get()) : f.get().map(t => t).join("");
      return `<div class="frow num${on}" data-f="${i}"><span class="fl">${esc(f.label)}</span><span class="fv" data-val>${f.kind === "num" ? esc(val) : ""}</span>${(f as any).solve ? `<button type="button" class="solve">Solve</button>` : ""}</div>`;
    }).join("");
    this.ed = null;
    if (cur && (cur.kind === "num" || cur.kind === "toks")) {
      const holder = this.body.querySelector(`[data-f="${this.sel}"] [data-val]`) as HTMLElement;
      holder.textContent = "";
      this.ed = new LineEditor(holder);
      this.ed.set(cur.kind === "num" ? tokenize(safeFmt(cur.get()).replace(/ᴇ/g, "ᴇ")) : cur.get());
      this.ed.focus(); this.fresh = cur.kind === "num";
    }
    // non-selected toks fields show their tokens
    this.fields.forEach((f, i) => {
      if (f.kind !== "toks" || i === this.sel) return;
      const h = this.body.querySelector(`[data-f="${i}"] [data-val]`) as HTMLElement; const e = new LineEditor(h); e.set(f.get());
    });
    this.out.innerHTML = this.result || (this.hint ? `<p class="fhint">${esc(this.hint)}</p>` : "");
    (this.body.querySelector(".sel") as HTMLElement | null)?.scrollIntoView({ block: "nearest" });
  }
  /** store the selected field's edit; returns false if the value didn't evaluate */
  commit(): boolean {
    const f = this.fields[this.sel]; if (!this.ed || !f) return true;
    if (f.kind === "toks") { f.set([...this.ed.toks]); this.app.save(); return true; }
    if (f.kind === "num") {
      if (!this.ed.toks.length) return true;
      try { const v = num(evalToks(this.ed.toks).value); if (v !== f.get()) { f.set(v); this.app.save(); } return true; }
      catch (e: any) { this.app.toast(`ERR:${e instanceof TIError ? e.kind : "SYNTAX"} — ${f.label.replace(/=$/, "")} needs a number.`); return false; }
    }
    return true;
  }
  move(d: number) {
    if (!this.commit()) return;
    this.fields = this.build();
    this.sel = (this.sel + d + this.fields.length) % this.fields.length; this.skipNotes(d); this.render();
  }
  insert(t: Tok[], typed = false) {
    const f = this.fields[this.sel];
    if (!this.ed || !f) return;
    if (this.fresh) { this.ed.clear(); this.fresh = false; }
    this.ed.insert(t, typed);
  }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    const f = this.fields[this.sel];
    switch (a.cmd) {
      case "UP": this.move(-1); return true;
      case "DOWN": this.move(1); return true;
      case "ENTER":
        if (f?.kind === "button") { this.commit(); f.run(); return true; }
        if (f?.kind === "choice") { this.move(1); return true; }
        this.move(1); return true;
      case "LEFT": case "RIGHT": {
        const d = a.cmd === "LEFT" ? -1 : 1;
        if (f?.kind === "choice") { const n = f.options.length; f.set((f.get() + d + n) % n); this.changed(); return true; }
        if (this.ed) { this.fresh = false; d < 0 ? this.ed.left() : this.ed.right(); }
        return true;
      }
      case "DEL": if (this.ed) { if (this.fresh) { this.ed.clear(); this.fresh = false; } else this.ed.backspace(); } return true;
      case "CLEAR": if (this.ed) { this.ed.clear(); this.fresh = false; } else if (this.result) { this.result = ""; this.render(); } return true;
      case "SOLVE": if (f && (f as any).solve) { this.commit(); (f as any).solve(); this.render(); } return true;
    }
    return false;
  }
}
function safeFmt(v: number) { try { return fmtReal(v, { notation: "Normal", float: -1 } as any); } catch { return String(v); } }
