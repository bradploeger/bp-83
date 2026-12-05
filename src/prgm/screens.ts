// PRGM screens: the program I/O screen (the TI-83's 16×8 home screen while a program runs),
// the program editor, and the name prompt for new programs.
import { App, Screen } from "../ui/app";
import { Action } from "../ui/keys";
import { LineEditor, esc } from "../ui/editor";
import { Tok, label, strText } from "../engine/tokens";
import { S, TIError } from "../engine/calc";
import { Runner, IO, DispItem, ProgramError } from "./interp";

const COLS = 16, ROWS = 8;
/** TI-83 getKey codes: row × 10 + column; the arrows have their own numbers */
export const KEYCODE: Record<string, number> = {
  "Y=": 11, WINDOW: 12, ZOOM: 13, TRACE: 14, GRAPH: 15, "2ND": 21, MODE: 22, DEL: 23, LEFT: 24, UP: 25, RIGHT: 26,
  ALPHA: 31, "XTθn": 32, STAT: 33, DOWN: 34, MATH: 41, MATRX: 42, PRGM: 43, VARS: 44, CLEAR: 45,
  "x⁻¹": 51, SIN: 52, COS: 53, TAN: 54, "^": 55, "x²": 61, ",": 62, "(": 63, ")": 64, "÷": 65,
  LOG: 71, "7": 72, "8": 73, "9": 74, "×": 75, LN: 81, "4": 82, "5": 83, "6": 84, "−": 85,
  STO: 91, "1": 92, "2": 93, "3": 94, "+": 95, "0": 102, ".": 103, "(−)": 104, ENTER: 105,
};
export const validName = (s: string) => /^[A-Zθ][A-Zθ0-9]{0,7}$/.test(s);

export class RunScreen implements Screen, IO {
  id = "prgmio"; title = "Program"; el = document.createElement("div");
  grid: string[][] = []; row = 0;
  gridEl: HTMLElement; bar: HTMLElement; menuEl: HTMLElement;
  runner: Runner; name = ""; done = true;
  waitInput: ((t: Tok[]) => void) | null = null; inputEd: LineEditor | null = null;
  waitPause: (() => void) | null = null;
  waitMenu: { resolve: (i: number) => void; n: number; sel: number; title: string; items: string[] } | null = null;
  error: ProgramError | null = null;
  constructor(public app: App, public openEditor: (name: string, line: number) => void) {
    this.el.className = "screen prgmio";
    this.el.innerHTML = `<div class="tgrid" aria-live="polite"></div><div class="tmenu" hidden></div><div class="tbar"></div>`;
    this.gridEl = this.el.querySelector(".tgrid")!; this.bar = this.el.querySelector(".tbar")!; this.menuEl = this.el.querySelector(".tmenu")!;
    this.runner = new Runner(this);
    this.clrHome();
    this.bar.addEventListener("click", e => {
      const b = (e.target as HTMLElement).closest("[data-act]") as HTMLElement | null; if (!b) return;
      const a = b.dataset.act!;
      if (a === "break") this.runner.stop(), this.release();
      if (a === "go") this.waitPause?.();
      if (a === "enter") this.submitInput();
      if (a === "quit") this.quit();
      if (a === "goto" && this.error) this.openEditor(this.error.prog, this.error.line);
      if (a === "again") this.start(this.name);
    });
    this.menuEl.addEventListener("click", e => { const li = (e.target as HTMLElement).closest("[data-i]") as HTMLElement | null; if (li && this.waitMenu) this.pickMenu(+li.dataset.i!); });
    new ResizeObserver(() => this.fit()).observe(this.el);
  }
  fit() {
    const w = this.el.clientWidth - 20, h = this.el.clientHeight - 64;
    const size = Math.max(11, Math.min(w / COLS / 0.6, h / ROWS / 1.3, 34));
    this.gridEl.style.fontSize = size + "px";
  }
  show() { this.title = this.name ? `prgm${this.name}` : "Program"; this.app.renderStatus(); this.fit(); this.renderGrid(); this.renderBar(); }

  /* ---------- running ---------- */
  async start(name: string) {
    if (!S.progs[name]) { this.app.toast(`There's no program named ${name}.`); return; }
    this.name = name; this.done = false; this.error = null; this.clrHome();
    this.app.open(this.id);
    this.app.prgmKeys = (id: string) => this.key(id);
    this.renderBar();
    try { await this.runner.run(name); this.finish(null); }
    catch (e: any) { this.finish(e instanceof ProgramError ? e : new ProgramError(e?.kind || "SYNTAX", e?.message || String(e), name, 0)); }
  }
  finish(e: ProgramError | null) {
    this.release();
    this.done = true; this.error = e;
    if (!e) {
      // like the TI-83: "Done" on the next line, then the home screen takes over when you press a key
      this.disp([{ text: "Done", right: true }]);
      if (this.app.cur.id !== this.id && this.app.cur.id !== "graph" && this.app.cur.id !== "table") this.app.open(this.id);
    } else this.app.open(this.id);
    this.app.save();
    this.renderBar();
    this.onFinish?.(this.name, e);
  }
  onFinish: ((name: string, e: ProgramError | null) => void) | null = null;
  release() { this.app.prgmKeys = null; this.waitInput = null; this.waitPause = null; this.waitMenu = null; this.inputEd = null; this.menuEl.hidden = true; }
  quit() { this.release(); this.app.quit(); }

  /** keys while a program runs: return true if the program took the key */
  key(id: string): boolean {
    if (id === "ON") { this.runner.stop(); this.waitPause?.(); this.waitInput?.([]); this.waitMenu?.resolve(0); return true; }
    if (this.waitInput) return false; // typing an answer: normal keys, 2nd and ALPHA work
    if (this.waitMenu) {
      const m = this.waitMenu;
      if (id === "UP") { m.sel = (m.sel - 1 + m.n) % m.n; this.renderMenu(); }
      else if (id === "DOWN") { m.sel = (m.sel + 1) % m.n; this.renderMenu(); }
      else if (id === "ENTER") this.pickMenu(m.sel);
      else if (/^[1-7]$/.test(id) && +id <= m.n) this.pickMenu(+id - 1);
      return true;
    }
    if (this.waitPause && id === "ENTER") { this.waitPause(); return true; }
    const code = KEYCODE[id]; if (code) this.runner.key(code);
    return true;
  }

  /* ---------- IO for the interpreter ---------- */
  clrHome() { this.grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(" ")); this.row = 0; this.renderGrid(); }
  line(text: string, right: boolean) {
    if (this.row >= ROWS) { this.grid.shift(); this.grid.push(new Array(COLS).fill(" ")); this.row = ROWS - 1; }
    let t = text.length > COLS ? text.slice(0, COLS - 1) + "…" : text;
    if (right) t = t.padStart(COLS);
    this.grid[this.row] = t.padEnd(COLS).split("").slice(0, COLS);
    this.row++;
  }
  disp(items: DispItem[]) { for (const i of items) this.line(i.text, i.right); this.renderGrid(); }
  output(r: number, c: number, text: string) {
    let rr = r - 1, cc = c - 1;
    for (const ch of text) { if (rr >= ROWS) break; this.grid[rr][cc] = ch; if (++cc >= COLS) { cc = 0; rr++; } }
    this.renderGrid();
  }
  input(prompt: string): Promise<Tok[]> {
    this.showHome();
    return new Promise(res => {
      this.waitInput = (t: Tok[]) => {
        this.waitInput = null;
        const ed = this.inputEd; this.inputEd = null;
        this.line(prompt + strText(t), false); this.renderGrid(); this.renderBar();
        void ed; res(t);
      };
      this.inputPrompt = prompt;
      this.renderBar();
    });
  }
  inputPrompt = "";
  submitInput() { if (this.waitInput && this.inputEd) this.waitInput([...this.inputEd.toks]); }
  pause(): Promise<void> { return new Promise(res => { this.waitPause = () => { this.waitPause = null; this.renderBar(); res(); }; this.renderBar(); }); }
  menu(title: string, items: string[]): Promise<number> {
    this.showHome();
    return new Promise(res => { this.waitMenu = { resolve: (i: number) => { this.waitMenu = null; this.menuEl.hidden = true; res(i); }, n: items.length, sel: 0, title, items }; this.renderMenu(); });
  }
  pickMenu(i: number) { this.waitMenu?.resolve(i); }
  showHome() { if (this.app.cur.id !== this.id) this.app.open(this.id); }
  showGraph() { if (this.app.cur.id !== "graph") this.app.open("graph"); else (this.app.cur as any).draw?.(); }
  showTable() { if (this.app.cur.id !== "table") this.app.open("table"); }
  yield() { this.renderGrid(); return new Promise<void>(r => setTimeout(r, 0)); }

  /* ---------- drawing the screen ---------- */
  renderGrid() {
    if (this.el.hidden) return;
    this.gridEl.innerHTML = this.grid.map(r => `<div>${esc(r.join(""))}</div>`).join("");
  }
  renderMenu() {
    const m = this.waitMenu; if (!m) return;
    this.menuEl.hidden = false;
    this.menuEl.innerHTML = `<div class="mt">${esc(m.title)}</div><ol>${m.items.map((t, i) => `<li data-i="${i}" class="${i === m.sel ? "sel" : ""}"><b>${i + 1}:</b>${esc(t)}</li>`).join("")}</ol>`;
  }
  renderBar() {
    let h = "";
    if (this.waitInput) {
      h = `<div class="tin"><span>${esc(this.inputPrompt)}</span><div class="ted"></div><button type="button" data-act="enter" class="pri">Enter</button></div>`;
    } else if (!this.done) {
      h = this.waitPause ? `<span class="tst">Paused</span><button type="button" data-act="go" class="pri">Continue</button>` : `<span class="tst run">Running prgm${esc(this.name)}</span>`;
      h += `<button type="button" data-act="break">Break</button>`;
    } else if (this.error) {
      h = `<div class="terr"><b>ERR:${esc(this.error.kind)}</b><span>${esc(friendlyMsg(this.error))}</span></div><button type="button" data-act="quit">Quit</button><button type="button" data-act="goto" class="pri">Goto</button>`;
    } else if (this.name) {
      h = `<span class="tst">prgm${esc(this.name)} finished</span><button type="button" data-act="again">Run again</button><button type="button" data-act="quit" class="pri">Home</button>`;
    }
    this.bar.innerHTML = h;
    this.bar.classList.toggle("err", !!this.error && this.done);
    if (this.waitInput) { this.inputEd = new LineEditor(this.bar.querySelector(".ted")!); this.inputEd.focus(); }
  }

  /* ---------- Screen ---------- */
  insert(t: Tok[], typed = false) {
    if (this.inputEd) { this.inputEd.insert(t, typed); return; }
    if (this.done) { this.app.quit(); this.app.cur.insert?.(t, typed); }
  }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    if (this.inputEd) {
      switch (a.cmd) {
        case "ENTER": this.submitInput(); return true;
        case "DEL": this.inputEd.backspace(); return true;
        case "CLEAR": this.inputEd.clear(); return true;
        case "LEFT": this.inputEd.left(); return true;
        case "RIGHT": this.inputEd.right(); return true;
        case "UP": case "DOWN": return true;
      }
      return false;
    }
    if (!this.done) return true;
    switch (a.cmd) {
      case "ENTER": if (!this.error) this.start(this.name); else this.openEditor(this.error.prog, this.error.line); return true;
      case "CLEAR": this.clrHome(); this.quit(); return true;
    }
    return false;
  }
}
function friendlyMsg(e: TIError) {
  return e.message && e.message !== e.kind ? e.message : "Goto opens the program at the line that stopped it.";
}

/* ---------- program editor ---------- */
export class ProgramEditor implements Screen {
  id = "prgmedit"; title = "PROGRAM"; el = document.createElement("div");
  name = ""; eds: LineEditor[] = []; sel = 0; list: HTMLElement;
  constructor(public app: App) {
    this.el.className = "screen prgmedit";
    this.el.innerHTML = `<ol class="plines"></ol>`;
    this.list = this.el.querySelector(".plines")!;
    this.list.addEventListener("pointerdown", e => {
      const li = (e.target as HTMLElement).closest("[data-l]") as HTMLElement | null;
      if (li && +li.dataset.l! !== this.sel) this.focus(+li.dataset.l!, false);
    });
  }
  edit(name: string, line = 0) {
    this.name = name; if (!S.progs[name]) S.progs[name] = [[]];
    this.title = `PROGRAM:${name}`; this.sel = Math.max(0, Math.min(line, S.progs[name].length - 1));
    this.app.open(this.id);
  }
  lines() { return S.progs[this.name]; }
  show() { this.build(); this.app.renderStatus(); }
  build() {
    const L = this.lines();
    this.list.innerHTML = L.map((_, i) => `<li data-l="${i}"><span class="pc">:</span><div class="ple"></div></li>`).join("");
    this.eds = L.map((t, i) => { const ed = new LineEditor(this.list.querySelector(`[data-l="${i}"] .ple`) as HTMLElement, () => this.changed(i)); ed.set(t); return ed; });
    this.focus(this.sel);
  }
  changed(i: number) { this.lines()[i] = [...this.eds[i].toks]; this.app.save(); }
  focus(i: number, toEnd = true) {
    this.eds[this.sel]?.focus(false);
    this.sel = Math.max(0, Math.min(i, this.eds.length - 1));
    const ed = this.eds[this.sel]; ed.focus(); if (toEnd) ed.end();
    (this.list.querySelector(`[data-l="${this.sel}"]`) as HTMLElement)?.scrollIntoView({ block: "nearest" });
  }
  insert(t: Tok[], typed = false) { this.eds[this.sel].insert(t, typed); }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    const L = this.lines(), ed = this.eds[this.sel];
    switch (a.cmd) {
      case "ENTER": { // split the line at the cursor
        const rest = ed.toks.slice(ed.cur); L[this.sel] = ed.toks.slice(0, ed.cur); L.splice(this.sel + 1, 0, rest);
        this.sel++; this.build(); this.eds[this.sel].home(); this.app.save(); return true;
      }
      case "DEL":
        if (ed.cur > 0) { ed.backspace(); return true; }
        if (this.sel > 0) { // join with the line above
          const prev = L[this.sel - 1], at = prev.length; L[this.sel - 1] = [...prev, ...L[this.sel]]; L.splice(this.sel, 1);
          this.sel--; this.build(); const e2 = this.eds[this.sel]; e2.cur = at; e2.render(); this.app.save();
        } else if (!ed.toks.length && L.length > 1) { L.splice(0, 1); this.build(); this.app.save(); }
        return true;
      case "CLEAR": ed.clear(); return true;
      case "UP": if (this.sel > 0) this.focus(this.sel - 1); return true;
      case "DOWN": if (this.sel < L.length - 1) this.focus(this.sel + 1); return true;
      case "LEFT": if (!ed.left() && this.sel > 0) this.focus(this.sel - 1); return true;
      case "RIGHT": if (!ed.right() && this.sel < L.length - 1) { this.focus(this.sel + 1, false); this.eds[this.sel].home(); } return true;
      case "XTθn": ed.insert([{ Func: "X", Par: "T", Pol: "θ", Seq: "n" }[S.mode.graph]]); return true;
    }
    return false;
  }
}

/* ---------- name prompt for PRGM ▸ NEW ---------- */
export class NameScreen implements Screen {
  id = "prgmname"; title = "PROGRAM"; el = document.createElement("div");
  ed: LineEditor; onDone: (name: string) => void = () => {};
  constructor(public app: App) {
    this.el.className = "screen prgmname";
    this.el.innerHTML = `<div class="nrow"><span>Name=</span><div class="ned"></div><button type="button" class="ok">Create</button></div><p class="fhint">Up to 8 letters, θ or digits, starting with a letter. ALPHA is locked on.</p>`;
    this.ed = new LineEditor(this.el.querySelector(".ned")!);
    this.el.querySelector(".ok")!.addEventListener("click", () => this.submit());
  }
  ask(onDone: (name: string) => void) { this.onDone = onDone; this.ed.clear(); this.app.open(this.id); }
  show() { this.ed.focus(); this.app.alpha = true; this.app.alock = true; this.app.renderMods(); }
  hide() { this.app.alpha = false; this.app.alock = false; this.app.renderMods(); }
  text() { return this.ed.toks.map(t => label(t).toUpperCase()).join(""); }
  submit() {
    const n = this.text();
    if (!validName(n)) { this.app.toast("A name is 1–8 letters, θ or digits, and starts with a letter."); return; }
    this.hide(); this.onDone(n);
  }
  insert(t: Tok[]) { if (this.ed.toks.length < 8) this.ed.insert(t); }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    switch (a.cmd) {
      case "ENTER": this.submit(); return true;
      case "DEL": this.ed.backspace(); return true;
      case "CLEAR": this.ed.clear(); return true;
      case "LEFT": this.ed.left(); return true;
      case "RIGHT": this.ed.right(); return true;
    }
    return false;
  }
}
export { TIError };
