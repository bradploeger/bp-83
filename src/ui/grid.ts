// STAT list editor (L1–L6) and MATRX editor ([A]–[J]): spreadsheet grids edited with the keypad.
import { App, Screen } from "./app";
import { Action } from "./keys";
import { LineEditor, esc } from "./editor";
import { Tok, tokenize, sub } from "../engine/tokens";
import { S, evalToks, num, list, fmtReal, TIError, is2D } from "../engine/calc";

const short = (v: number) => (v === undefined || v === null ? "" : fmtReal(v, S.mode, 6));

export class ListEditor implements Screen {
  id = "listedit"; title = "STAT Edit"; el = document.createElement("div");
  c = 0; r = 0; ed: LineEditor; fresh = true; names = ["L1", "L2", "L3", "L4", "L5", "L6"];
  grid: HTMLElement; lbl: HTMLElement;
  constructor(public app: App) {
    this.el.className = "screen lists";
    this.el.innerHTML = `<div class="lgrid"></div><div class="lline"><span class="llbl"></span><div class="led"></div></div>`;
    this.grid = this.el.querySelector(".lgrid")!; this.lbl = this.el.querySelector(".llbl")!;
    this.ed = new LineEditor(this.el.querySelector(".led")!);
    this.ed.focus();
    this.grid.addEventListener("click", e => {
      const t = (e.target as HTMLElement).closest("[data-c]") as HTMLElement | null; if (!t) return;
      this.c = +t.dataset.c!; this.r = +t.dataset.r!; this.load();
    });
  }
  show() { this.load(); }
  cur() { return S.lists[this.names[this.c]]; }
  load() {
    const L = this.cur();
    if (this.r > L.length) this.r = L.length;
    this.ed.set(this.r >= 0 && this.r < L.length ? tokenize(fmtReal(L[this.r])) : []);
    this.fresh = true; this.render();
  }
  render() {
    const n = Math.max(...this.names.map(k => S.lists[k].length)) + 1;
    const rows = Math.max(n, 8);
    this.grid.innerHTML = `<table><thead><tr>${this.names.map((k, j) => `<th data-c="${j}" data-r="-1" class="${this.c === j && this.r === -1 ? "sel" : ""}">L${sub(j + 1)}</th>`).join("")}</tr></thead><tbody>${Array.from({ length: rows }, (_, i) => `<tr>${this.names.map((k, j) => {
      const L = S.lists[k], has = i < L.length, can = i <= L.length;
      return `<td data-c="${j}" data-r="${i}" class="${this.c === j && this.r === i ? "sel" : ""}${can ? "" : " dim"}">${has ? esc(short(L[i])) : i === L.length ? "<span class='new'>·</span>" : ""}</td>`;
    }).join("")}</tr>`).join("")}</tbody></table>`;
    this.lbl.textContent = this.r === -1 ? `L${sub(this.c + 1)} =` : `L${sub(this.c + 1)}(${this.r + 1}) =`;
    (this.grid.querySelector(".sel") as HTMLElement | null)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  store(): boolean {
    if (this.fresh && this.r >= 0) return true;
    const k = this.names[this.c];
    try {
      if (this.r === -1) {
        if (!this.ed.toks.length) return true;
        S.lists[k] = list(evalToks(this.ed.toks).value);
      } else {
        if (!this.ed.toks.length) return true;
        const v = num(evalToks(this.ed.toks).value);
        const L = [...S.lists[k]]; L[this.r] = v; S.lists[k] = L;
      }
      this.app.save(); return true;
    } catch (e: any) { this.app.toast(`ERR:${e instanceof TIError ? e.kind : "SYNTAX"}`); return false; }
  }
  insert(t: Tok[], typed = false) { if (this.fresh) { this.ed.clear(); this.fresh = false; } this.ed.insert(t, typed); }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    switch (a.cmd) {
      case "ENTER": if (this.store()) { this.r = Math.min(this.r + 1, this.cur().length); this.load(); } return true;
      case "UP": if (this.store()) { this.r = Math.max(-1, this.r - 1); this.load(); } return true;
      case "DOWN": if (this.store()) { this.r = Math.min(this.r + 1, this.cur().length); this.load(); } return true;
      case "LEFT": if (!this.fresh && this.ed.left()) return true; if (this.store()) { this.c = (this.c + 5) % 6; this.load(); } return true;
      case "RIGHT": if (!this.fresh && this.ed.right()) return true; if (this.store()) { this.c = (this.c + 1) % 6; this.load(); } return true;
      case "DEL":
        if (!this.fresh) { this.ed.backspace(); return true; }
        if (this.r >= 0 && this.r < this.cur().length) { const L = [...this.cur()]; L.splice(this.r, 1); S.lists[this.names[this.c]] = L; this.app.save(); this.load(); }
        return true;
      case "CLEAR":
        if (this.r === -1) { S.lists[this.names[this.c]] = []; this.app.save(); this.load(); } else { this.ed.clear(); this.fresh = false; }
        return true;
      case "INS": { if (this.r >= 0) { const L = [...this.cur()]; L.splice(this.r, 0, 0); S.lists[this.names[this.c]] = L; this.app.save(); this.load(); } return true; }
    }
    return false;
  }
}

export class MatrixEditor implements Screen {
  id = "matedit"; title = "Matrix"; el = document.createElement("div");
  name = "matA"; r = 0; c = 0; ed: LineEditor; fresh = true; onDims = 0; // 0 = editing cells, 1 rows, 2 cols
  grid: HTMLElement; lbl: HTMLElement; dims: HTMLElement;
  constructor(public app: App) {
    this.el.className = "screen mats";
    this.el.innerHTML = `<div class="mdims"></div><div class="mgrid"></div><div class="lline"><span class="llbl"></span><div class="led"></div></div>`;
    this.grid = this.el.querySelector(".mgrid")!; this.lbl = this.el.querySelector(".llbl")!; this.dims = this.el.querySelector(".mdims")!;
    this.ed = new LineEditor(this.el.querySelector(".led")!); this.ed.focus();
    this.grid.addEventListener("click", e => {
      const t = (e.target as HTMLElement).closest("[data-r]") as HTMLElement | null; if (!t) return;
      if (!this.store()) return; this.onDims = 0; this.r = +t.dataset.r!; this.c = +t.dataset.c!; this.load();
    });
    this.dims.addEventListener("click", e => {
      const t = (e.target as HTMLElement).closest("[data-d]") as HTMLElement | null; if (!t) return;
      if (!this.store()) return; this.onDims = +t.dataset.d!; this.load();
    });
  }
  edit(name: string) { this.name = name; this.r = 0; this.c = 0; this.onDims = S.mats[name] ? 0 : 1; if (!S.mats[name]) S.mats[name] = [[0]]; this.title = `MATRIX[${name.slice(3)}]`; this.app.open(this.id); }
  m() { return S.mats[this.name]; }
  show() { this.load(); this.app.renderStatus(); }
  load() {
    const m = this.m();
    if (this.onDims) this.ed.set(tokenize(String(this.onDims === 1 ? m.length : m[0].length)));
    else this.ed.set(tokenize(fmtReal(m[this.r][this.c])));
    this.fresh = true; this.render();
  }
  render() {
    const m = this.m();
    this.dims.innerHTML = `[${this.name.slice(3)}] <button type="button" data-d="1" class="${this.onDims === 1 ? "sel" : ""}">${m.length}</button> × <button type="button" data-d="2" class="${this.onDims === 2 ? "sel" : ""}">${m[0].length}</button>`;
    this.grid.innerHTML = `<table>${m.map((row, i) => `<tr>${row.map((v, j) => `<td data-r="${i}" data-c="${j}" class="${!this.onDims && i === this.r && j === this.c ? "sel" : ""}">${esc(short(v))}</td>`).join("")}</tr>`).join("")}</table>`;
    this.lbl.textContent = this.onDims ? (this.onDims === 1 ? "rows =" : "columns =") : `${this.r + 1},${this.c + 1} =`;
    (this.grid.querySelector(".sel") as HTMLElement | null)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  store(): boolean {
    if (this.fresh) return true;
    try {
      const v = num(evalToks(this.ed.toks).value);
      const m = this.m().map(r => [...r]);
      if (this.onDims) {
        const n = Math.round(v); if (n < 1 || n > 99) throw new TIError("INVALID DIM");
        if (this.onDims === 1) { while (m.length < n) m.push(new Array(m[0].length).fill(0)); m.length = n; }
        else m.forEach(r => { while (r.length < n) r.push(0); r.length = n; });
        this.r = Math.min(this.r, m.length - 1); this.c = Math.min(this.c, m[0].length - 1);
      } else m[this.r][this.c] = v;
      S.mats[this.name] = m; this.app.save(); return true;
    } catch (e: any) { this.app.toast(`ERR:${e instanceof TIError ? e.kind : "SYNTAX"}`); return false; }
  }
  insert(t: Tok[], typed = false) { if (this.fresh) { this.ed.clear(); this.fresh = false; } this.ed.insert(t, typed); }
  nav(dr: number, dc: number) {
    if (!this.store()) return;
    const m = this.m();
    if (this.onDims) { if (dc) this.onDims = this.onDims === 1 ? 2 : 1; else if (dr > 0) { this.onDims = 0; this.r = 0; this.c = 0; } }
    else {
      if (dr < 0 && this.r === 0) { this.onDims = 1; }
      else { this.c += dc; if (this.c >= m[0].length) { this.c = 0; this.r++; } if (this.c < 0) { this.c = m[0].length - 1; this.r--; } this.r = Math.max(0, Math.min(m.length - 1, this.r + dr)); }
    }
    this.load();
  }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    switch (a.cmd) {
      case "ENTER": this.nav(0, 1); return true;
      case "UP": this.nav(-1, 0); return true;
      case "DOWN": this.nav(1, 0); return true;
      case "LEFT": if (!this.fresh && this.ed.left()) return true; this.nav(0, -1); return true;
      case "RIGHT": if (!this.fresh && this.ed.right()) return true; this.nav(0, 1); return true;
      case "DEL": if (!this.fresh) this.ed.backspace(); return true;
      case "CLEAR": this.ed.clear(); this.fresh = false; return true;
    }
    return false;
  }
}
export { is2D };
