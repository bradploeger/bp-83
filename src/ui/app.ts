// App controller: screens, menus, the 2nd/ALPHA state machine and key dispatch.
import { Tok } from "../engine/tokens";
import { KEYS, KeyDef, Action, ALPHA_OF } from "./keys";
import { esc } from "./editor";
import { S } from "../engine/calc";
import { saveState } from "./persist";

export interface Screen {
  id: string; title: string; el: HTMLElement;
  onKey(a: Action): boolean;
  insert?(toks: Tok[], typed?: boolean): void;
  show?(): void; hide?(): void;
}
export type MItem = { label: string; ins?: Tok[]; run?: () => void; sub?: () => MTab[]; hint?: string };
export type MTab = { title: string; items: MItem[] };

const MARKS = "1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export class App {
  screens = new Map<string, Screen>();
  cur!: Screen;
  back: string[] = [];
  second = false; alpha = false; alock = false;
  menu: { tabs: MTab[]; tab: number; sel: number; target: Screen } | null = null;
  menuHandlers = new Map<string, () => MTab[]>();
  globalCmd = new Map<string, () => void>();
  host: HTMLElement; status: HTMLElement; keypad: HTMLElement; menuEl: HTMLElement; toastEl: HTMLElement;
  haptic: () => void = () => {};
  /** while a program runs, it sees key presses first (getKey, Pause, Menu, ON to break) */
  prgmKeys: ((id: string) => boolean) | null = null;

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="display">
        <div class="status"><span class="title"></span><span class="ind"></span>
          <button class="kbtoggle" type="button" aria-label="Collapse the keypad to its top row" aria-pressed="false">⌨</button></div>
        <div class="host"></div>
        <div class="menu" hidden></div>
        <div class="toast" hidden></div>
      </div>
      <div class="keypad" role="group" aria-label="Keypad"></div>`;
    this.host = root.querySelector(".host")!;
    this.status = root.querySelector(".status")!;
    this.keypad = root.querySelector(".keypad")!;
    this.menuEl = root.querySelector(".menu")!;
    this.toastEl = root.querySelector(".toast")!;
    // ⌨ collapses the keypad to its top row (Y= WINDOW ZOOM TRACE GRAPH) for a near full-screen display
    const tog = root.querySelector(".kbtoggle") as HTMLElement;
    const setCompact = (on: boolean) => {
      root.classList.toggle("kb-compact", on); tog.setAttribute("aria-pressed", String(on));
      tog.setAttribute("aria-label", on ? "Show the whole keypad" : "Collapse the keypad to its top row");
      if (!on) { this.second = false; this.alpha = false; this.alock = false; this.renderMods(); }
      try { localStorage.setItem("bp83-compact", on ? "1" : "0"); } catch {}
      window.dispatchEvent(new Event("resize"));
    };
    let saved = false; try { saved = localStorage.getItem("bp83-compact") === "1"; } catch {}
    setCompact(saved);
    tog.addEventListener("click", () => setCompact(!root.classList.contains("kb-compact")));
    this.buildKeypad();
    this.menuEl.addEventListener("click", e => {
      const tabB = (e.target as HTMLElement).closest("[data-tab]") as HTMLElement | null;
      if (tabB && this.menu) { this.menu.tab = +tabB.dataset.tab!; this.menu.sel = 0; this.renderMenu(); return; }
      const it = (e.target as HTMLElement).closest("[data-item]") as HTMLElement | null;
      if (it && this.menu) { this.menu.sel = +it.dataset.item!; this.pickMenu(); }
      if ((e.target as HTMLElement).closest(".mclose")) this.closeMenu();
    });
    document.addEventListener("keydown", e => this.hardKey(e));
  }

  add(s: Screen) { this.screens.set(s.id, s); s.el.hidden = true; this.host.appendChild(s.el); }
  open(id: string) {
    const s = this.screens.get(id); if (!s) return;
    if (this.cur && this.cur !== s) { this.cur.hide?.(); this.cur.el.hidden = true; }
    this.cur = s; s.el.hidden = false; s.show?.();
    document.body.dataset.screen = id;
    this.renderStatus();
  }
  quit() { this.closeMenu(); this.open("home"); }

  /* ---------- keypad ---------- */
  buildKeypad() {
    for (const k of KEYS) {
      if (k.id === "XTθn") this.keypad.insertAdjacentHTML("beforeend", `<div class="dpad" aria-label="Arrow keys">
        <button type="button" class="arr up" data-key="UP" aria-label="Up">▲</button>
        <button type="button" class="arr left" data-key="LEFT" aria-label="Left">◀</button>
        <button type="button" class="arr right" data-key="RIGHT" aria-label="Right">▶</button>
        <button type="button" class="arr down" data-key="DOWN" aria-label="Down">▼</button></div>`);
      const b = document.createElement("button");
      b.type = "button"; b.className = `key ${k.cls || ""}`; b.dataset.key = k.id;
      this.keyEls.set(k.id, b);
      this.keypad.appendChild(b);
      this.drawKey(b, k, "");
    }
    // fire on pointerdown for snappy keys; repeat arrows and DEL while held
    let rep: any = 0;
    const stop = () => { clearTimeout(rep); clearInterval(rep); rep = 0; };
    this.keypad.addEventListener("pointerdown", e => {
      const b = (e.target as HTMLElement).closest("[data-key]") as HTMLElement | null; if (!b) return;
      e.preventDefault();
      const id = b.dataset.key!;
      b.classList.add("pressed");
      this.press(id);
      if (["UP", "DOWN", "LEFT", "RIGHT", "DEL"].includes(id)) rep = setTimeout(() => { rep = setInterval(() => this.press(id), 70); }, 380);
      const up = () => { b.classList.remove("pressed"); stop(); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
      window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    });
    this.keypad.addEventListener("contextmenu", e => e.preventDefault());
  }

  press(id: string) {
    this.haptic();
    if (this.prgmKeys && this.prgmKeys(id)) return;
    if (["UP", "DOWN", "LEFT", "RIGHT"].includes(id)) { this.second = false; this.renderMods(); return this.dispatch({ cmd: id }, id); }
    const k = KEYS.find(x => x.id === id) as KeyDef;
    let a: Action = k.a;
    if (id === "2ND") { this.second = !this.second; this.renderMods(); return; }
    if (id === "ALPHA") {
      if (this.second) { this.second = false; this.alock = true; this.alpha = true; }
      else if (this.alock || this.alpha) { this.alpha = false; this.alock = false; }
      else this.alpha = true;
      this.renderMods(); return;
    }
    if (this.second) a = k.s || k.a;
    else if (this.alpha) a = k.al || k.a;
    const wasAlpha = this.alpha && !this.second;
    this.second = false; if (!this.alock) this.alpha = false;
    this.renderMods();
    this.dispatch(a, id, wasAlpha);
  }

  dispatch(a: Action, keyId = "", wasAlpha = false) {
    if (this.menu) return this.menuKey(a, keyId, wasAlpha);
    if ("cmd" in a) {
      if (this.cur.onKey(a)) return;
      // ALPHA ENTER is SOLVE; where a screen has no use for it (or ALPHA is locked on), it's ENTER
      if (a.cmd === "SOLVE" && this.cur.onKey({ cmd: "ENTER" })) return;
      const g = this.globalCmd.get(a.cmd); if (g) return g();
      const m = this.menuHandlers.get(a.cmd); if (m) return this.openMenu(m());
      if (a.cmd === "QUIT" || a.cmd === "ON") return this.quit();
      return;
    }
    if (this.cur.onKey(a)) return;
    if (this.cur.insert) this.cur.insert(a.ins);
  }

  /** Insert tokens where the user was typing; screens without an entry line hand off to the home screen. */
  insertTo(target: Screen, t: Tok[]) {
    if (target.insert) { if (this.cur !== target) this.open(target.id); target.insert(t); }
    else { this.open("home"); this.cur.insert!(t); }
  }

  /* ---------- menus ---------- */
  openMenu(tabs: MTab[], tab = 0) {
    this.menu = { tabs, tab, sel: 0, target: this.menu?.target ?? this.cur };
    this.menuEl.hidden = false; this.renderMenu();
  }
  closeMenu() { this.menu = null; this.menuEl.hidden = true; }
  renderMenu() {
    const m = this.menu!; const items = m.tabs[m.tab].items;
    this.menuEl.innerHTML = `<div class="mtabs">${m.tabs.map((t, i) => `<button type="button" data-tab="${i}" class="${i === m.tab ? "on" : ""}">${esc(t.title)}</button>`).join("")}<button type="button" class="mclose" aria-label="Close menu">×</button></div>
      <ol class="mitems">${items.map((it, i) => `<li data-item="${i}" class="${i === m.sel ? "sel" : ""}"><b>${MARKS[i] ?? ""}</b><span>${esc(it.label)}${it.sub ? " ▸" : ""}</span>${it.hint ? `<small>${esc(it.hint)}</small>` : ""}</li>`).join("")}</ol>`;
    const sel = this.menuEl.querySelector("li.sel") as HTMLElement | null; sel?.scrollIntoView({ block: "nearest" });
  }
  menuKey(a: Action, keyId: string, wasAlpha: boolean) {
    const m = this.menu!; const n = m.tabs[m.tab].items.length;
    if ("cmd" in a) {
      switch (a.cmd) {
        case "UP": m.sel = (m.sel - 1 + n) % n; return this.renderMenu();
        case "DOWN": m.sel = (m.sel + 1) % n; return this.renderMenu();
        case "LEFT": m.tab = (m.tab - 1 + m.tabs.length) % m.tabs.length; m.sel = 0; return this.renderMenu();
        case "RIGHT": m.tab = (m.tab + 1) % m.tabs.length; m.sel = 0; return this.renderMenu();
        case "ENTER": return this.pickMenu();
        case "CLEAR": case "QUIT": case "ON": return this.closeMenu();
      }
      // another menu key replaces this menu
      this.closeMenu(); return this.dispatch(a, keyId);
    }
    const ch = wasAlpha ? (ALPHA_OF[keyId] ?? "") : (a.ins.length === 1 && /^[0-9]$/.test(a.ins[0]) ? a.ins[0] : "");
    const i = MARKS.indexOf(ch);
    if (ch && i >= 0 && i < n) { m.sel = i; this.pickMenu(); }
  }
  pickMenu() {
    const m = this.menu!; const it = m.tabs[m.tab].items[m.sel]; if (!it) return;
    const target = m.target;
    if (it.sub) { this.menu = { tabs: it.sub(), tab: 0, sel: 0, target }; return this.renderMenu(); }
    this.closeMenu();
    if (it.run) return it.run();
    if (it.ins) this.insertTo(target, it.ins);
  }

  /* ---------- status ---------- */
  renderStatus() { (this.status.querySelector(".title") as HTMLElement).textContent = this.cur?.title ?? ""; this.renderMods(); }
  keyEls = new Map<string, HTMLButtonElement>();
  keyMode = "";
  /**
   * Draw a key's labels for the current mode. Normally: 2nd label top left, ALPHA label top right, key name below.
   * After 2nd: the 2nd function becomes the key's name and the usual name moves, small, to the top left.
   * After ALPHA: the letter becomes the name and the usual name moves, small, to the top right.
   */
  drawKey(b: HTMLElement, k: KeyDef, mode: "" | "2" | "a") {
    const long = (s: string) => (s.length > 5 ? " long" : "");
    let html: string, aria = k.label;
    if (mode === "2" && k.second) {
      html = `<span class="sl"><i class="sp">${esc(k.label)}</i></span><span class="kl k2${long(k.second)}">${esc(k.second)}</span>`; aria = k.second;
    } else if (mode === "a" && k.alpha) {
      html = `<span class="sl"><i class="sp sp-r">${esc(k.label)}</i></span><span class="kl ka${long(k.alpha)}">${esc(k.alpha)}</span>`;
      aria = k.alpha === "␣" ? "space" : k.alpha;
    } else {
      html = `<span class="sl"><i class="s2">${esc(k.second || "")}</i><i class="sa">${esc(k.alpha || "")}</i></span><span class="kl">${esc(k.label)}</span>`;
    }
    b.innerHTML = html; b.setAttribute("aria-label", aria);
  }
  renderMods() {
    const ind = [] as string[];
    if (this.second) ind.push(`<b class="i2">2nd</b>`);
    if (this.alpha) ind.push(`<b class="ia">${this.alock ? "A-LOCK" : "ALPHA"}</b>`);
    ind.push(`<span>${S.mode.angle === "Degree" ? "DEG" : "RAD"}</span>`);
    if (S.mode.graph !== "Func") ind.push(`<span>${S.mode.graph.toUpperCase()}</span>`);
    (this.status.querySelector(".ind") as HTMLElement).innerHTML = ind.join("");
    this.keypad.classList.toggle("m2", this.second);
    this.keypad.classList.toggle("ma", this.alpha && !this.second);
    const mode = this.second ? "2" : this.alpha ? "a" : "";
    if (mode !== this.keyMode) {
      this.keyMode = mode;
      for (const k of KEYS) { const b = this.keyEls.get(k.id); if (b) this.drawKey(b, k, mode); }
    }
  }
  toast(msg: string, ms = 2600) {
    this.toastEl.textContent = msg; this.toastEl.hidden = false;
    clearTimeout((this as any)._tt); (this as any)._tt = setTimeout(() => (this.toastEl.hidden = true), ms);
  }
  save() { saveState(this); }

  /* ---------- hardware keyboard ---------- */
  hardKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest?.("input,textarea,select")) return;
    const k = e.key;
    if (this.prgmKeys) {
      const P: Record<string, string> = { Enter: "ENTER", Backspace: "DEL", Escape: "CLEAR", ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT",
        "+": "+", "-": "−", "*": "×", "/": "÷", "^": "^", "(": "(", ")": ")", ",": ",", ".": "." };
      const id = P[k] ?? (/^[0-9]$/.test(k) ? k : "");
      if (id && this.prgmKeys(id)) { e.preventDefault(); return; }
    }
    const map: Record<string, string> = { Enter: "ENTER", Backspace: "DEL", Delete: "DEL", Escape: "CLEAR", ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT" };
    if (map[k]) { e.preventDefault(); this.second = false; this.alpha = false; return this.dispatch({ cmd: map[k] }, ""); }
    if (k.length !== 1) return;
    e.preventDefault();
    if (this.menu) {
      if (/[0-9]/.test(k)) return this.menuKey({ ins: [k] }, "", false);
      const i = MARKS.indexOf(k.toUpperCase()); if (i >= 10) { const mm = this.menu; if (i < mm.tabs[mm.tab].items.length) { mm.sel = i; this.pickMenu(); } }
      return;
    }
    const tokMap: Record<string, Tok> = { "*": "mul", "/": "div", "-": "sub", "~": "neg", "#": "≠" };
    const t = tokMap[k] ?? k;
    if (this.cur.onKey({ ins: [t] })) return;
    this.cur.insert?.([t], true);
  }
}
