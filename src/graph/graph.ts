// Graph screen: Plotline's renderer (explicit, implicit and mod-p curves, sliders, roots and intersections)
// on a TI-83 style window, plus parametric/polar/sequence modes, stat plots, TRACE, CALC and ZOOM.
import { App, Screen } from "../ui/app";
import { Action } from "../ui/keys";
import { LineEditor, esc } from "../ui/editor";
import { strText, renderDraw, addOp, isPtOn, isPxlOn, canvasToPixel, pixelToCanvas, PX_COLS, PX_ROWS } from "./draw";
import { hooks } from "../engine/calc";
import { label as tokLabel } from "../engine/tokens";
import { S, scope, run, compileGraph, num, fmtReal, integrate, minimize, solveRoot, seqValue, seqReset, evalToks, list, defaultWindow } from "../engine/calc";
import { Tok, sub } from "../engine/tokens";
import { D, oneVar } from "../engine/stats";

const COLORS = ["--c1", "--c2", "--c3", "--c4", "--c5", "--c6"];
const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

type G = { label: string; color: string; kind: "explicit" | "implicit" | "modular" | "par" | "pol" | "seq"; f?: (x: number) => number;
  F?: (x: number, y: number) => number; X?: (t: number) => number; Y?: (t: number) => number; c?: any; key: string; idx: number };

type ToolKind = "line" | "hline" | "vline" | "circle" | "text" | "pen" | "pt-on" | "pt-off" | "pt-change" | "pxl-on" | "pxl-off" | "pxl-change";
type Tool = { kind: ToolKind; p1?: [number, number]; placedNow?: boolean; preview?: [number, number]; stroke?: number[]; textAt?: [number, number]; lastPx?: [number, number] };
type Calc = { kind: "value" | "zero" | "min" | "max" | "inter" | "dydx" | "int" | "tan"; step: number; a?: number; b?: number; g1?: number; g2?: number };

export class Graph implements Screen {
  id = "graph"; title = "Graph"; el = document.createElement("div");
  canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D;
  W = 0; H = 0;
  gs: any = {};
  graphs: G[] = [];
  hover: { x: number; y: number } | null = null;
  trace: { k: number; v: number } | null = null; // v = x (func), t (par), θ (pol), n (seq)
  calc: Calc | null = null;
  tool: Tool | null = null;
  result: { label: string; x: number; y: number } | null = null;
  shade: { k: number; a: number; b: number } | null = null;
  zbox = false; box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  prevWin: any = null;
  showSliders = false;
  readout: HTMLElement; prompt: HTMLElement; slidersEl: HTMLElement; chips: HTMLElement;
  xEd: LineEditor | null = null;
  coarseUntil = 0; settleT: any = 0; pending = false;
  modCache = new Map<string, any>();
  autoFitted = new Set<string>();

  constructor(public app: App) {
    this.el.className = "screen graph";
    this.el.innerHTML = `
      <canvas aria-label="Graph"></canvas>
      <div class="chips" role="group" aria-label="Show on graph">
        <button class="chip" data-opt="roots" type="button">Roots</button>
        <button class="chip" data-opt="inter" type="button">Intersections</button>
        <button class="chip" data-opt="sliders" type="button" hidden>Sliders</button>
      </div>
      <div class="tools">
        <button data-z="in" type="button" aria-label="Zoom in">+</button>
        <button data-z="out" type="button" aria-label="Zoom out">−</button>
        <button data-z="std" type="button" aria-label="Standard window" title="ZStandard">⌂</button>
      </div>
      <div class="sliders" hidden></div>
      <div class="prompt" hidden></div>
      <div class="readout" hidden></div>`;
    this.canvas = this.el.querySelector("canvas")!;
    this.ctx = this.canvas.getContext("2d")!;
    this.readout = this.el.querySelector(".readout")!;
    this.prompt = this.el.querySelector(".prompt")!;
    this.slidersEl = this.el.querySelector(".sliders")!;
    this.chips = this.el.querySelector(".chips")!;
    this.chips.addEventListener("click", e => {
      const b = (e.target as HTMLElement).closest("[data-opt]") as HTMLElement | null; if (!b) return;
      const o = b.dataset.opt!;
      if (o === "sliders") this.showSliders = !this.showSliders;
      else (S.fmt as any)[o] = !(S.fmt as any)[o];
      this.syncChips(); this.draw(); app.save();
    });
    this.el.querySelector(".tools")!.addEventListener("click", e => {
      const z = ((e.target as HTMLElement).closest("[data-z]") as HTMLElement | null)?.dataset.z; if (!z) return;
      if (z === "std") this.zStandard(); else this.zoomAt(z === "in" ? 1.5 : 1 / 1.5);
    });
    this.prompt.addEventListener("click", e => {
      const t = e.target as HTMLElement;
      if (t.closest(".pok")) { if (this.xEd) this.xEnter(); else this.calcEnter(); }
      if (t.closest(".pcancel") || t.closest(".pdone")) { this.endTool(); this.endCalc(); }
      if (t.closest(".pundo")) { S.draw.pop(); this.app.save(); this.draw(); }
    });
    hooks.pxlTest = (r, c) => this.pxlTest(r, c);
    this.bindPointer();
    new ResizeObserver(() => this.resize()).observe(this.el);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => this.draw());
    this.syncChips();
  }

  /* ---------- screen API ---------- */
  show() { this.title = "Graph"; this.prepare(); this.resize(); this.syncChips(); }
  hide() { this.endTool(false); this.endCalc(false); this.zbox = false; this.box = null; }
  insert(t: Tok[]) {
    if (this.xEd) { this.xEd.insert(t); return; }
    if (this.tool) return;
    // typing a number while tracing asks for X= (like the TI-83)
    if ((this.trace || (this.calc && this.calc.kind !== "value")) && t.length === 1 && /^[0-9.]$|^neg$/.test(t[0])) { this.askX(t); return; }
    this.app.open("home"); (this.app.cur as any).insert(t);
  }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    if (this.xEd) {
      switch (a.cmd) {
        case "ENTER": return this.xEnter(), true;
        case "DEL": this.xEd.backspace(); return true;
        case "CLEAR": if (this.tool) { this.xEd = null; this.showToolPrompt(); } else this.closeX(); return true;
        case "LEFT": this.xEd.left(); return true;
        case "RIGHT": this.xEd.right(); return true;
        case "XTθn": return true;
      }
    }
    switch (a.cmd) {
      case "GRAPH": this.endCalc(false); this.trace = null; this.result = null; this.prepare(); this.draw(); return true;
      case "TRACE": this.startTrace(); return true;
      case "LEFT": case "RIGHT": this.step(a.cmd === "LEFT" ? -1 : 1); return true;
      case "UP": case "DOWN": this.cycle(a.cmd === "UP" ? -1 : 1); return true;
      case "ENTER": if (this.tool) return true; if (this.calc) this.calcEnter(); else if (this.trace) this.recenter(); return true;
      case "CLEAR": if (this.tool) { this.endTool(); return true; } if (this.calc) this.endCalc(); else if (this.trace || this.hover || this.result || this.shade) { this.trace = null; this.hover = null; this.result = null; this.shade = null; this.draw(); } else this.app.quit(); return true;
      case "DEL": return true;
    }
    return false;
  }

  /* ---------- building the list of graphs ---------- */
  lastMode = "";
  prepare() {
    if (this.lastMode !== S.mode.graph) { this.lastMode = S.mode.graph; this.trace = null; this.result = null; this.shade = null; this.hover = null; this.endCalc(false); }
    this.gs = scope(); seqReset();
    const gs = this.gs, out: G[] = [];
    const mk = (toks: Tok[], arg: string) => {
      const c = compileGraph(toks);
      if (c.err || !c.code) return null;
      const f = (v: number) => { gs[arg] = v; try { return num(run(c.code, gs)); } catch { return NaN; } };
      const F = (x: number, y: number) => { gs.X = x; gs.Y = y; try { return num(run(c.code, gs)); } catch { return NaN; } };
      return { c, f, F };
    };
    const m = S.mode.graph;
    if (m === "Func") S.func.forEach((r, i) => {
      if (!r.on || !r.toks.length) return;
      const e = mk(r.toks, "X"); if (!e) return;
      out.push({ label: `Y${sub((i + 1) % 10)}`, color: COLORS[i % 6], kind: e.c.kind, f: e.f, F: e.F, c: e.c, key: r.toks.join(""), idx: i });
    });
    if (m === "Par") S.par.forEach((r, i) => {
      if (!r.on || !r.x.length || !r.y.length) return;
      const ex = mk(r.x, "T"), ey = mk(r.y, "T"); if (!ex || !ey) return;
      out.push({ label: `X${sub(i + 1)}ᴛ`, color: COLORS[i % 6], kind: "par", X: ex.f, Y: ey.f, key: r.x.join("") + "|" + r.y.join(""), idx: i });
    });
    if (m === "Pol") S.pol.forEach((r, i) => {
      if (!r.on || !r.toks.length) return;
      const e = mk(r.toks, "theta"); if (!e) return;
      const rf = e.f, deg = S.mode.angle === "Degree" ? Math.PI / 180 : 1;
      out.push({ label: `r${sub(i + 1)}`, color: COLORS[i % 6], kind: "pol", f: rf, X: t => rf(t) * Math.cos(t * deg), Y: t => rf(t) * Math.sin(t * deg), key: r.toks.join(""), idx: i });
    });
    if (m === "Seq") (["u", "v", "w"] as const).forEach((nm, i) => {
      const r = S.seq[nm]; if (!r.on || !r.toks.length) return;
      const f = (n: number) => { try { return seqValue(nm, n); } catch { return NaN; } };
      out.push({ label: `${nm}(n)`, color: COLORS[i % 6], kind: "seq", f, key: nm + r.toks.join(""), idx: i });
    });
    this.graphs = out;
    for (const g of out) if (g.kind === "modular" && !this.autoFitted.has(g.key)) {
      const r = this.modSolve(g); if (r.p) { this.autoFitted.add(g.key); this.fitMod(r.p); }
    }
    this.renderSliders();
  }
  traceables() { return this.graphs.filter(g => g.kind !== "implicit" && g.kind !== "modular"); }

  /* ---------- sliders (Plotline) ---------- */
  sliderVars(): string[] {
    const s = new Set<string>();
    const add = (t: Tok[]) => { const c = compileGraph(t); if (!c.err) c.syms.forEach(v => s.add(v)); };
    const m = S.mode.graph;
    if (m === "Func") S.func.forEach(r => r.on && r.toks.length && add(r.toks));
    if (m === "Par") S.par.forEach(r => { if (r.on) { r.x.length && add(r.x); r.y.length && add(r.y); } });
    if (m === "Pol") S.pol.forEach(r => r.on && r.toks.length && add(r.toks));
    return [...s].filter(v => v !== "X" && v !== "Y").sort();
  }
  playing = new Set<string>(); dir: Record<string, number> = {};
  renderSliders() {
    const vars = this.sliderVars();
    (this.chips.querySelector('[data-opt="sliders"]') as HTMLElement).hidden = !vars.length;
    this.slidersEl.hidden = !(this.showSliders && vars.length);
    const key = vars.join(",") + this.showSliders;
    if ((this.slidersEl as any)._k === key) { this.syncSliderUI(); return; }
    (this.slidersEl as any)._k = key;
    this.slidersEl.innerHTML = vars.map(v => {
      const nm = v === "theta" ? "θ" : v;
      return `<div class="sl" data-v="${v}"><label>${nm} =</label><output></output>
        <input type="number" class="smin" step="any" aria-label="${nm} minimum"><input type="range" step="any" aria-label="${nm} slider"><input type="number" class="smax" step="any" aria-label="${nm} maximum">
        <button type="button" class="play" aria-label="Animate ${nm}">▶</button></div>`;
    }).join("");
    this.slidersEl.querySelectorAll<HTMLElement>(".sl").forEach(row => {
      const v = row.dataset.v!, rng = row.querySelector('[type="range"]') as HTMLInputElement;
      const mn = row.querySelector(".smin") as HTMLInputElement, mx = row.querySelector(".smax") as HTMLInputElement;
      rng.addEventListener("input", () => { S.vars[v] = +rng.value; this.gs[v] = +rng.value; this.interact(); this.syncSliderUI(); this.draw(); this.app.save(); });
      const setR = () => { const a = parseFloat(mn.value), b = parseFloat(mx.value); if (isFinite(a) && isFinite(b) && a < b) S.sliders[v] = { min: a, max: b }; this.syncSliderUI(); this.app.save(); };
      mn.addEventListener("change", setR); mx.addEventListener("change", setR);
      row.querySelector(".play")!.addEventListener("click", () => { if (this.playing.has(v)) this.playing.delete(v); else this.playing.add(v); this.syncSliderUI(); this.animate(); });
    });
    this.syncSliderUI();
  }
  range(v: string) {
    if (!S.sliders[v]) { const x = typeof S.vars[v] === "number" ? S.vars[v] : 0; S.sliders[v] = { min: Math.min(-5, Math.floor(x)), max: Math.max(5, Math.ceil(x)) }; }
    return S.sliders[v];
  }
  syncSliderUI() {
    this.slidersEl.querySelectorAll<HTMLElement>(".sl").forEach(row => {
      const v = row.dataset.v!, r = this.range(v), val = typeof S.vars[v] === "number" ? S.vars[v] : 0;
      const rng = row.querySelector('[type="range"]') as HTMLInputElement;
      rng.min = String(r.min); rng.max = String(r.max); rng.value = String(val);
      (row.querySelector(".smin") as HTMLInputElement).value = String(r.min);
      (row.querySelector(".smax") as HTMLInputElement).value = String(r.max);
      row.querySelector("output")!.textContent = fmtReal(val);
      const p = row.querySelector(".play")!; p.textContent = this.playing.has(v) ? "❚❚" : "▶"; p.setAttribute("aria-pressed", String(this.playing.has(v)));
    });
  }
  animating = false;
  animate() {
    if (this.animating || !this.playing.size) return;
    this.animating = true; let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      if (!this.playing.size || this.el.hidden) { this.animating = false; this.app.save(); return; }
      for (const v of this.playing) {
        const r = this.range(v); let x = typeof S.vars[v] === "number" ? S.vars[v] : 0; const d = this.dir[v] ?? 1;
        x += d * (r.max - r.min) / 4 * dt;
        if (x >= r.max) { x = r.max; this.dir[v] = -1; } if (x <= r.min) { x = r.min; this.dir[v] = 1; }
        S.vars[v] = x; this.gs[v] = x;
      }
      this.syncSliderUI(); this.interact(); this.render();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  syncChips() {
    this.chips.querySelectorAll<HTMLElement>("[data-opt]").forEach(b => {
      const o = b.dataset.opt!;
      b.setAttribute("aria-pressed", String(o === "sliders" ? this.showSliders : (S.fmt as any)[o]));
    });
    const funcOnly = S.mode.graph === "Func";
    (this.chips.querySelector('[data-opt="roots"]') as HTMLElement).hidden = !funcOnly;
    (this.chips.querySelector('[data-opt="inter"]') as HTMLElement).hidden = !funcOnly;
    this.renderSliders();
  }

  /* ---------- coordinates ---------- */
  get sx() { return this.W / (S.win.Xmax - S.win.Xmin); }
  get sy() { return this.H / (S.win.Ymax - S.win.Ymin); }
  toPx(x: number, y: number): [number, number] { return [(x - S.win.Xmin) * this.sx, (S.win.Ymax - y) * this.sy]; }
  toWorld(px: number, py: number): [number, number] { return [S.win.Xmin + px / this.sx, S.win.Ymax - py / this.sy]; }
  dX() { return (S.win.Xmax - S.win.Xmin) / 94; }
  dY() { return (S.win.Ymax - S.win.Ymin) / 62; }

  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (!r.width) return;
    this.W = r.width; this.H = r.height;
    this.canvas.width = Math.round(this.W * dpr); this.canvas.height = Math.round(this.H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }
  draw() { if (!this.pending) { this.pending = true; requestAnimationFrame(() => { this.pending = false; this.render(); }); } }
  interact() { this.coarseUntil = performance.now() + 160; clearTimeout(this.settleT); this.settleT = setTimeout(() => this.draw(), 190); }

  /* ---------- window changes ---------- */
  setWin(w: Partial<typeof S.win>, remember = true) {
    if (remember) this.prevWin = { ...S.win };
    this.result = null; this.shade = null; this.hover = null;
    Object.assign(S.win, w); this.prepare(); this.app.save(); this.draw();
  }
  zoomAt(f: number, px = this.W / 2, py = this.H / 2) {
    const [wx, wy] = this.toWorld(px, py), w = S.win;
    const nx0 = wx - (wx - w.Xmin) / f, nx1 = wx + (w.Xmax - wx) / f, ny0 = wy - (wy - w.Ymin) / f, ny1 = wy + (w.Ymax - wy) / f;
    if (nx1 - nx0 < 1e-9 || nx1 - nx0 > 1e12) return;
    Object.assign(S.win, { Xmin: nx0, Xmax: nx1, Ymin: ny0, Ymax: ny1 });
    this.interact(); this.draw(); this.app.save();
  }
  pan(dxp: number, dyp: number) {
    const dx = dxp / this.sx, dy = dyp / this.sy, w = S.win;
    w.Xmin -= dx; w.Xmax -= dx; w.Ymin += dy; w.Ymax += dy;
    this.interact(); this.draw();
  }
  zStandard() { const d = defaultWindow(); this.setWin({ Xmin: d.Xmin, Xmax: d.Xmax, Xscl: 1, Ymin: d.Ymin, Ymax: d.Ymax, Yscl: 1 }); }
  zDecimal() { const ar = this.H / this.W || 0.66; this.setWin({ Xmin: -4.7, Xmax: 4.7, Xscl: 1, Ymin: -4.7 * ar, Ymax: 4.7 * ar, Yscl: 1 }); }
  zSquare() {
    const w = S.win, cx = (w.Xmin + w.Xmax) / 2, cy = (w.Ymin + w.Ymax) / 2;
    const ux = (w.Xmax - w.Xmin) / this.W, uy = (w.Ymax - w.Ymin) / this.H, u = Math.max(ux, uy);
    this.setWin({ Xmin: cx - u * this.W / 2, Xmax: cx + u * this.W / 2, Ymin: cy - u * this.H / 2, Ymax: cy + u * this.H / 2 });
  }
  zTrig() {
    const deg = S.mode.angle === "Degree";
    this.setWin({ Xmin: deg ? -352.5 : -6.152285613, Xmax: deg ? 352.5 : 6.152285613, Xscl: deg ? 90 : Math.PI / 2, Ymin: -4, Ymax: 4, Yscl: 1 });
  }
  zInteger() {
    const w = S.win, cx = Math.round((w.Xmin + w.Xmax) / 2), cy = Math.round((w.Ymin + w.Ymax) / 2);
    this.setWin({ Xmin: cx - this.W / 2 / 6, Xmax: cx + this.W / 2 / 6, Xscl: 10, Ymin: cy - this.H / 2 / 6, Ymax: cy + this.H / 2 / 6, Yscl: 10 });
  }
  zFit() {
    const w = S.win; let lo = Infinity, hi = -Infinity;
    this.prepare();
    for (const g of this.graphs) {
      const pts = this.curvePoints(g, 200);
      for (const [x, y] of pts) if (isFinite(y) && (g.kind !== "explicit" || (x >= w.Xmin && x <= w.Xmax))) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    }
    if (!isFinite(lo)) return this.app.toast("Nothing to fit. Turn on a function in Y=.");
    if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.06; this.setWin({ Ymin: lo - pad, Ymax: hi + pad });
  }
  zStat() {
    const xs: number[] = [], ys: number[] = [];
    let hist = false;
    for (const p of S.plots) if (p.on) {
      const X = this.listOf(p.xl); xs.push(...X);
      if (p.type === "scatter" || p.type === "xyline") ys.push(...this.listOf(p.yl));
      if (p.type === "hist") hist = true;
    }
    if (!xs.length) return this.app.toast("Turn on a stat plot first (2nd Y=).");
    let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x1 === x0) { x0 -= 1; x1 += 1; }
    const px = (x1 - x0) * 0.1; let y0 = -1, y1 = 1;
    if (ys.length) { y0 = Math.min(...ys); y1 = Math.max(...ys); if (y1 === y0) { y0 -= 1; y1 += 1; } const py = (y1 - y0) * 0.1; y0 -= py; y1 += py; }
    if (hist) { const xscl = (x1 - x0) / 7 || 1; const bins = this.histBins(this.listOf(S.plots.find(p => p.on && p.type === "hist")!.xl), x0, xscl); y0 = -Math.max(...bins) * 0.25; y1 = Math.max(...bins) * 1.25; this.setWin({ Xmin: x0, Xmax: x1 + xscl, Xscl: xscl, Ymin: y0, Ymax: y1 }); return; }
    this.setWin({ Xmin: x0 - px, Xmax: x1 + px, Ymin: y0, Ymax: y1 });
  }
  zPrev() { if (this.prevWin) this.setWin(this.prevWin); }
  fitMod(p: number) {
    const s = Math.max(this.W, 1), h = Math.max(this.H, 1), span = p * 1.15 + 2, u = span / Math.min(s, h), c = (p - 1) / 2;
    Object.assign(S.win, { Xmin: c - u * s / 2, Xmax: c + u * s / 2, Ymin: c - u * h / 2, Ymax: c + u * h / 2 });
    this.draw();
  }
  showPrompt(text: string, cancel = true) {
    this.prompt.hidden = false;
    this.prompt.innerHTML = `<div class="ptxt">${esc(text)}</div>${cancel ? `<div class="pbtns"><button type="button" class="pcancel">Cancel</button></div>` : ""}`;
  }
  startZBox() { this.zbox = true; this.box = null; this.showPrompt("ZBox: drag a box on the graph to zoom into it."); }

  /* ---------- modular solving (Plotline) ---------- */
  modSolve(g: G) {
    const c = g.c, gs = this.gs;
    const key = g.key + "|" + c.syms.map((s: string) => gs[s]).join(",");
    const hit = this.modCache.get(key); if (hit) return hit;
    const res: any = { pts: [] as number[], byX: new Map<number, number[]>(), p: 0, err: "", note: "" };
    if (this.modCache.size > 30) this.modCache.clear();
    this.modCache.set(key, res);
    let p: number;
    try { p = Math.round(num(run(c.mod.pC, gs))); } catch { p = NaN; }
    if (!Number.isInteger(p) || p < 2) { res.err = "The modulus must be a whole number of at least 2."; return res; }
    res.p = p;
    let prime = true; for (let d = 2; d * d <= p; d++) if (p % d === 0) { prime = false; break; }
    if (c.mod.isEC && !prime) res.note = `${p} isn't prime, so these are solutions mod ${p} rather than a curve over a field. `;
    let big = false, frac = false;
    const ev = (cc: any, x: number, y: number) => {
      gs.X = x; gs.Y = y; let v: number; try { v = num(run(cc, gs)); } catch { return null; }
      if (!isFinite(v)) return null; if (Math.abs(v) > 9e15) { big = true; return null; } if (!Number.isInteger(v)) { frac = true; return null; }
      return ((v % p) + p) % p;
    };
    const add = (x: number, y: number) => { res.pts.push(x, y); let a = res.byX.get(x); if (!a) res.byX.set(x, a = []); a.push(y); };
    const CAP = 400000;
    if (c.mod.ySideC) {
      if (p > 20000) { res.err = "The modulus is limited to 20,000."; return res; }
      const byRes = new Map<number, number[]>();
      for (let y = 0; y < p; y++) { const r = ev(c.mod.ySideC, 0, y); if (r === null) continue; let a = byRes.get(r); if (!a) byRes.set(r, a = []); a.push(y); }
      for (let x = 0; x < p && res.pts.length < CAP; x++) { const r = ev(c.mod.xSideC, x, 0); if (r === null) continue; const ys = byRes.get(r); if (ys) for (const y of ys) add(x, y); }
    } else {
      if (p > 500) { res.err = "When X and Y share a side, the modulus is limited to 500."; return res; }
      for (let x = 0; x < p; x++) for (let y = 0; y < p && res.pts.length < CAP; y++) { const a = ev(c.mod.lhsC, x, y), b = ev(c.mod.rhsC, x, y); if (a !== null && b !== null && a === b) add(x, y); }
    }
    if (big) res.note += "Some values were too large for exact whole-number math and were skipped. ";
    if (frac) res.note += "Some values weren't whole numbers and were skipped; division isn't a modular inverse.";
    return res;
  }

  /* ---------- zero finding (Plotline) ---------- */
  zeros(g: (x: number) => number, xa: number, xb: number, n: number) {
    const out: number[] = [], dx = (xb - xa) / n;
    const push = (r: number) => { if (!out.length || Math.abs(r - out[out.length - 1]) > dx * 0.75) out.push(r); };
    let x0 = xa, y0 = g(xa), x1 = xa + dx, y1 = g(x1);
    if (y0 === 0) push(x0);
    for (let i = 2; i <= n + 1; i++) {
      const x2 = xa + i * dx, y2 = g(x2);
      if (y1 === 0) push(x1);
      else if (isFinite(y0) && isFinite(y1) && y0 !== 0 && (y0 < 0) !== (y1 < 0)) {
        let a = x0, b = x1, fa = y0;
        for (let k = 0; k < 64; k++) { const m = (a + b) / 2, fm = g(m); if (!isFinite(fm)) break; if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; }
        const r = (a + b) / 2, fr = g(r);
        if (isFinite(fr) && Math.abs(fr) < 1e-6 * (1 + Math.max(Math.abs(y0), Math.abs(y1)))) push(r);
      } else if (isFinite(y0) && isFinite(y1) && isFinite(y2) && (y0 < 0) === (y1 < 0) && (y1 < 0) === (y2 < 0) && Math.abs(y1) < Math.abs(y0) && Math.abs(y1) < Math.abs(y2)) {
        let a = x0, b = x2;
        for (let k = 0; k < 80; k++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (Math.abs(g(m1)) < Math.abs(g(m2))) b = m2; else a = m1; }
        const r = (a + b) / 2; if (Math.abs(g(r)) < 1e-9) push(r);
      }
      x0 = x1; y0 = y1; x1 = x2; y1 = y2;
      if (out.length > 300) break;
    }
    return out;
  }
  ysAt(g: G, x: number, ya: number, yb: number) { return this.zeros(y => g.F!(x, y), ya, yb, Math.max(60, Math.ceil(this.H / 3))); }

  implicitSegs(g: G, cell: number) {
    const key = [g.key, S.win.Xmin, S.win.Xmax, S.win.Ymin, S.win.Ymax, this.W, this.H, cell, g.c.syms.map((s: string) => this.gs[s]).join(",")].join("|");
    if ((g as any).segKey === key) return (g as any).segs;
    const W = this.W, H = this.H, nx = Math.ceil(W / cell) + 2, ny = Math.ceil(H / cell) + 2, v = new Float64Array(nx * ny);
    for (let j = 0; j < ny; j++) { const wy = this.toWorld(0, j * cell)[1]; for (let i = 0; i < nx; i++) v[j * nx + i] = g.F!(this.toWorld(i * cell, 0)[0], wy); }
    const segs: number[] = [];
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = v[j * nx + i], b = v[j * nx + i + 1], c = v[(j + 1) * nx + i + 1], d = v[(j + 1) * nx + i];
      if (!(isFinite(a) && isFinite(b) && isFinite(c) && isFinite(d))) continue;
      const sa = a > 0, sb = b > 0, sc = c > 0, sd = d > 0;
      if (sa === sb && sb === sc && sc === sd) continue;
      const x0 = i * cell, y0 = j * cell, pts: Record<string, number[]> = {};
      if (sa !== sb) pts.t = [x0 + cell * a / (a - b), y0];
      if (sb !== sc) pts.r = [x0 + cell, y0 + cell * b / (b - c)];
      if (sd !== sc) pts.b = [x0 + cell * d / (d - c), y0 + cell];
      if (sa !== sd) pts.l = [x0, y0 + cell * a / (a - d)];
      const k = Object.keys(pts), add = (p: number[], q: number[]) => segs.push(p[0], p[1], q[0], q[1]);
      if (k.length === 2) add(pts[k[0]], pts[k[1]]);
      else if (k.length === 4) { if (((a + b + c + d) > 0) === sa) { add(pts.t, pts.r); add(pts.b, pts.l); } else { add(pts.t, pts.l); add(pts.b, pts.r); } }
    }
    (g as any).segKey = key; (g as any).segs = segs;
    return segs;
  }

  /** sample points of a curve in world coordinates (used by ZoomFit) */
  curvePoints(g: G, n: number): [number, number][] {
    const w = S.win, out: [number, number][] = [];
    if (g.kind === "explicit") for (let i = 0; i <= n; i++) { const x = w.Xmin + (w.Xmax - w.Xmin) * i / n; out.push([x, g.f!(x)]); }
    else if (g.kind === "par" || g.kind === "pol") { const [a, b] = g.kind === "par" ? [w.Tmin, w.Tmax] : [w.thetamin, w.thetamax]; for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; out.push([g.X!(t), g.Y!(t)]); } }
    else if (g.kind === "seq") for (let k = w.PlotStart; k <= w.nMax; k += Math.max(1, w.PlotStep)) out.push([k, g.f!(k)]);
    return out;
  }
  listOf(name: string): number[] {
    try { const t = name.match(/^L[1-6]$/) ? S.lists[name] : evalToks(require_tok(name)).value; return list(t); } catch { return []; }
  }
  histBins(xs: number[], x0: number, w: number) {
    const bins: number[] = []; for (const x of xs) { const k = Math.floor((x - x0) / w + 1e-9); if (k >= 0) bins[k] = (bins[k] || 0) + 1; }
    return Array.from(bins, b => b || 0);
  }

  /* ---------- rendering ---------- */
  render() {
    const ctx = this.ctx, W = this.W, H = this.H; if (!W) return;
    const w = S.win;
    if (!(w.Xmax > w.Xmin) || !(w.Ymax > w.Ymin)) { ctx.clearRect(0, 0, W, H); this.app.toast("ERR:WINDOW RANGE — Xmax must be more than Xmin, Ymax more than Ymin."); return; }
    const col = { paper: css("--paper"), panel: css("--panel"), rule: css("--rule"), minor: css("--grid-minor"), major: css("--grid-major"), axis: css("--axis"), muted: css("--muted"), ink: css("--ink") };
    const mathFont = css("--font-math");
    ctx.fillStyle = col.paper; ctx.fillRect(0, 0, W, H);
    const [x0, y1] = this.toWorld(0, 0), [x1, y0] = this.toWorld(W, H);
    const niceStep = (t: number) => { const p = Math.pow(10, Math.floor(Math.log10(t))), n = t / p; return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p; };
    const mx = niceStep(90 / this.sx), my = niceStep(90 / this.sy);
    const lines = (stx: number, sty: number, color: string) => {
      ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = Math.ceil(x0 / stx) * stx; x <= x1; x += stx) { const px = Math.round(this.toPx(x, 0)[0]) + .5; ctx.moveTo(px, 0); ctx.lineTo(px, H); }
      for (let y = Math.ceil(y0 / sty) * sty; y <= y1; y += sty) { const py = Math.round(this.toPx(0, y)[1]) + .5; ctx.moveTo(0, py); ctx.lineTo(W, py); }
      ctx.stroke();
    };
    if (S.fmt.grid) { if ((mx / 5) * this.sx > 6 && (my / 5) * this.sy > 6) lines(mx / 5, my / 5, col.minor); lines(mx, my, col.major); }
    const [ax, ay] = this.toPx(0, 0);
    if (S.fmt.axes) {
      ctx.strokeStyle = col.axis; ctx.lineWidth = 1.5; ctx.beginPath();
      if (ax >= 0 && ax <= W) { ctx.moveTo(ax, 0); ctx.lineTo(ax, H); }
      if (ay >= 0 && ay <= H) { ctx.moveTo(0, ay); ctx.lineTo(W, ay); }
      ctx.stroke();
      // Xscl / Yscl tick marks
      ctx.lineWidth = 1; ctx.beginPath();
      if (w.Xscl > 0 && w.Xscl * this.sx > 3 && ay >= 0 && ay <= H) for (let x = Math.ceil(x0 / w.Xscl) * w.Xscl; x <= x1; x += w.Xscl) { const px = Math.round(this.toPx(x, 0)[0]) + .5; ctx.moveTo(px, ay - 3); ctx.lineTo(px, ay + 3); }
      if (w.Yscl > 0 && w.Yscl * this.sy > 3 && ax >= 0 && ax <= W) for (let y = Math.ceil(y0 / w.Yscl) * w.Yscl; y <= y1; y += w.Yscl) { const py = Math.round(this.toPx(0, y)[1]) + .5; ctx.moveTo(ax - 3, py); ctx.lineTo(ax + 3, py); }
      ctx.stroke();
      if (S.fmt.labels || S.fmt.grid) {
        const tick = (v: number, step: number) => { if (Math.abs(v) < step / 1e6) return "0"; const a = Math.abs(v); if (a >= 1e5 || a < 1e-4) return v.toExponential(1).replace("e+", "e"); return v.toFixed(Math.max(0, -Math.floor(Math.log10(step)))); };
        ctx.font = `11px ${mathFont}`; ctx.fillStyle = col.muted;
        const ly = Math.min(Math.max(ay + 4, 4), H - 16), lx = Math.min(Math.max(ax - 6, 30), W - 6);
        ctx.textBaseline = "top"; ctx.textAlign = "center";
        for (let x = Math.ceil(x0 / mx) * mx; x <= x1; x += mx) { if (Math.abs(x) < mx / 2) continue; const px = this.toPx(x, 0)[0]; if (px < 14 || px > W - 50) continue; ctx.fillText(tick(x, mx), px, ly); }
        ctx.textBaseline = "middle"; ctx.textAlign = "right";
        for (let y = Math.ceil(y0 / my) * my; y <= y1; y += my) { if (Math.abs(y) < my / 2) continue; const py = this.toPx(0, y)[1]; if (py < 50 || py > H - 10) continue; ctx.fillText(tick(y, my), lx, py); }
      }
    }

    this.drawStatPlots(col);

    // shaded integral
    if (this.shade) {
      const g = this.traceables()[this.shade.k];
      if (g && g.kind === "explicit") {
        ctx.save(); ctx.fillStyle = css(g.color); ctx.globalAlpha = 0.22; ctx.beginPath();
        const [a, b] = [this.shade.a, this.shade.b].sort((p, q) => p - q);
        ctx.moveTo(this.toPx(a, 0)[0], this.toPx(0, 0)[1]);
        for (let i = 0; i <= 200; i++) { const x = a + (b - a) * i / 200; const y = g.f!(x); if (isFinite(y)) ctx.lineTo(...this.toPx(x, y)); }
        ctx.lineTo(this.toPx(b, 0)[0], this.toPx(0, 0)[1]); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }

    const cands: any[] = [];
    // modular point sets
    for (const g of this.graphs.filter(g => g.kind === "modular")) {
      const r = this.modSolve(g); if (!r.p) continue;
      const c = css(g.color);
      const [bx0, by0] = this.toPx(-0.5, r.p - 0.5), [bx1, by1] = this.toPx(r.p - 0.5, -0.5);
      ctx.save(); ctx.strokeStyle = c; ctx.globalAlpha = .45; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
      ctx.strokeRect(Math.round(bx0) + .5, Math.round(by0) + .5, Math.round(bx1 - bx0), Math.round(by1 - by0)); ctx.restore();
      const rad = Math.max(1.4, Math.min(4.5, Math.min(this.sx, this.sy) * 0.32)), pts = r.pts, fast = pts.length > 12000;
      ctx.fillStyle = c; ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const [px, py] = this.toPx(pts[i], pts[i + 1]);
        if (px < -6 || px > W + 6 || py < -6 || py > H + 6) continue;
        if (fast) ctx.rect(px - rad, py - rad, rad * 2, rad * 2); else { ctx.moveTo(px + rad, py); ctx.arc(px, py, rad, 0, 7); }
        if (this.hover && Math.abs(px - this.hover.x) < 14 && Math.abs(py - this.hover.y) < 14) cands.push({ px, py, x: pts[i], y: pts[i + 1], label: "Point" });
      }
      ctx.fill();
    }

    ctx.lineWidth = 2.25; ctx.lineJoin = "round"; ctx.lineCap = "round";
    const cell = performance.now() < this.coarseUntil ? 9 : 4;
    for (const g of this.graphs.filter(g => g.kind === "implicit")) {
      const s = this.implicitSegs(g, cell); ctx.strokeStyle = css(g.color); ctx.beginPath();
      for (let i = 0; i < s.length; i += 4) { ctx.moveTo(s[i], s[i + 1]); ctx.lineTo(s[i + 2], s[i + 3]); }
      ctx.stroke();
    }
    const dot = !S.mode.connected;
    for (const g of this.graphs.filter(g => g.kind === "explicit")) {
      ctx.strokeStyle = css(g.color); ctx.fillStyle = css(g.color); ctx.beginPath();
      let pen = false, prev: number | null = null;
      const stepPx = dot ? Math.max(1, this.W / 94) : 0.5;
      for (let px = -1; px <= W + 1; px += stepPx) {
        const y = g.f!(this.toWorld(px, 0)[0]); const py = (w.Ymax - y) * this.sy;
        if (dot) { if (isFinite(py) && py > -3 && py < H + 3) ctx.rect(px - 1.2, py - 1.2, 2.4, 2.4); continue; }
        if (!isFinite(py)) { pen = false; prev = null; continue; }
        const cl = Math.max(-1e5, Math.min(1e5, py));
        if (pen && prev !== null && Math.abs(cl - prev) > H * 1.5 && ((cl < 0 && prev > H) || (cl > H && prev < 0))) pen = false;
        else if (pen && prev !== null && Math.abs(cl - prev) > 16) {
          const mpy = (w.Ymax - g.f!(this.toWorld(px - 0.25, 0)[0])) * this.sy;
          if (!isFinite(mpy) || Math.min(Math.abs(mpy - prev), Math.abs(mpy - cl)) < 0.15 * Math.abs(cl - prev)) pen = false;
        }
        pen ? ctx.lineTo(px, cl) : ctx.moveTo(px, cl); pen = true; prev = cl;
      }
      dot ? ctx.fill() : ctx.stroke();
    }
    for (const g of this.graphs.filter(g => g.kind === "par" || g.kind === "pol")) {
      const [a, b, st] = g.kind === "par" ? [w.Tmin, w.Tmax, w.Tstep] : [w.thetamin, w.thetamax, w.thetastep];
      if (!(st > 0) || (b - a) / st > 20000) continue;
      const sub = dot ? 1 : 4, h = st / sub;
      ctx.strokeStyle = css(g.color); ctx.fillStyle = css(g.color); ctx.beginPath(); let pen = false;
      for (let t = a; t <= b + h * 1e-6; t += h) {
        const X = g.X!(t), Y = g.Y!(t);
        if (!isFinite(X) || !isFinite(Y)) { pen = false; continue; }
        const [px, py] = this.toPx(X, Y);
        if (dot) { ctx.rect(px - 1.2, py - 1.2, 2.4, 2.4); continue; }
        const cx = Math.max(-1e5, Math.min(1e5, px)), cy = Math.max(-1e5, Math.min(1e5, py));
        pen ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); pen = true;
      }
      dot ? ctx.fill() : ctx.stroke();
    }
    for (const g of this.graphs.filter(g => g.kind === "seq")) {
      ctx.fillStyle = css(g.color); ctx.strokeStyle = css(g.color); ctx.lineWidth = 1.5;
      const st = Math.max(1, Math.round(w.PlotStep)); ctx.beginPath(); let pen = false;
      for (let n = Math.ceil(w.PlotStart); n <= w.nMax && n - w.PlotStart < 5000; n += st) {
        const y = g.f!(n); if (!isFinite(y)) { pen = false; continue; }
        const [px, py] = this.toPx(n, y);
        if (S.mode.connected) { pen ? ctx.lineTo(px, py) : ctx.moveTo(px, py); pen = true; }
        ctx.moveTo(px + 2.6, py); ctx.arc(px, py, 2.6, 0, 7);
      }
      ctx.fill(); if (S.mode.connected) ctx.stroke();
      ctx.lineWidth = 2.25;
    }

    // chips sit over the TI's top pixel rows: step aside while those rows are drawn on or a DRAW tool is in use
    this.chips.classList.toggle("off", !!this.tool || S.draw.some(o => o.k === "text" || o.k === "pxl" || o.k === "dist"));
    // DRAW layer, then the preview of the tool in use
    renderDraw(ctx, this, { ink: col.ink, paper: col.paper, accent: css("--accent") }, mathFont);
    this.renderToolPreview(ctx);

    // roots & intersections (Plotline)
    const ex = this.graphs.filter(g => g.kind === "explicit"), imp = this.graphs.filter(g => g.kind === "implicit");
    const markers: any[] = [];
    const n = Math.ceil(W / 2);
    if (S.mode.graph === "Func" && S.fmt.roots) {
      for (const g of ex) for (const r of this.zeros(g.f!, x0, x1, n)) markers.push({ x: r, y: 0, kind: "root", color: css(g.color) });
      for (const g of imp) for (const r of this.zeros(x => g.F!(x, 0), x0, x1, n)) markers.push({ x: r, y: 0, kind: "root", color: css(g.color) });
    }
    if (S.mode.graph === "Func" && S.fmt.inter) {
      for (let i = 0; i < ex.length; i++) for (let j = i + 1; j < ex.length; j++) {
        const a = ex[i], b = ex[j];
        for (const r of this.zeros(x => a.f!(x) - b.f!(x), x0, x1, n)) { const y = a.f!(r); if (isFinite(y)) markers.push({ x: r, y, kind: "int" }); }
      }
      for (const g of imp) for (const f of ex) for (const r of this.zeros(x => g.F!(x, f.f!(x)), x0, x1, n)) { const y = f.f!(r); if (isFinite(y)) markers.push({ x: r, y, kind: "int" }); }
    }
    for (const m of markers) {
      const [px, py] = this.toPx(m.x, m.y); m.px = px; m.py = py;
      if (py < -10 || py > H + 10) continue;
      ctx.beginPath(); ctx.arc(px, py, m.kind === "root" ? 4.5 : 6, 0, 7);
      if (m.kind === "root") { ctx.fillStyle = m.color; ctx.strokeStyle = col.paper; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); }
      else { ctx.fillStyle = col.paper; ctx.strokeStyle = col.ink; ctx.lineWidth = 1.75; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(px, py, 2.5, 0, 7); ctx.fillStyle = col.ink; ctx.fill(); }
    }

    // trace cursor / free hover / CALC
    let html = "", near: any = null;
    const tr = this.traceables();
    if (this.trace && tr[this.trace.k]) {
      const g = tr[this.trace.k], c = css(g.color), p = this.tracePoint(g, this.trace.v);
      html = this.traceText(g, this.trace.v, p);
      if (isFinite(p[0]) && isFinite(p[1])) {
        const [px, py] = this.toPx(p[0], p[1]);
        ctx.save(); ctx.strokeStyle = col.axis; ctx.globalAlpha = .35; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(px + .5, 0); ctx.lineTo(px + .5, H); ctx.moveTo(0, py + .5); ctx.lineTo(W, py + .5); ctx.stroke(); ctx.restore();
        ctx.fillStyle = col.paper; ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, 6, 0, 7); ctx.fill(); ctx.stroke();
      }
      for (const k of ["a", "b"] as const) {
        const v = this.calc?.[k]; if (v === undefined || !isFinite(v)) continue;
        const px = this.toPx(v, 0)[0]; ctx.save(); ctx.fillStyle = col.ink; ctx.beginPath();
        if (k === "a") { ctx.moveTo(px, 6); ctx.lineTo(px + 8, 0); ctx.lineTo(px, 0); } else { ctx.moveTo(px, 6); ctx.lineTo(px - 8, 0); ctx.lineTo(px, 0); }
        ctx.fill(); ctx.strokeStyle = col.ink; ctx.globalAlpha = .5; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(px + .5, 0); ctx.lineTo(px + .5, H); ctx.stroke(); ctx.restore();
      }
    } else if (this.hover) {
      const [hx, hy] = this.toWorld(this.hover.x, this.hover.y);
      ctx.save(); ctx.strokeStyle = col.axis; ctx.globalAlpha = .35; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(this.hover.x + .5, 0); ctx.lineTo(this.hover.x + .5, H); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.strokeStyle = col.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(this.hover.x - 6, this.hover.y); ctx.lineTo(this.hover.x + 6, this.hover.y); ctx.moveTo(this.hover.x, this.hover.y - 6); ctx.lineTo(this.hover.x, this.hover.y + 6); ctx.stroke(); ctx.restore();
      html = `<div><span class="k">X=</span>${fmtReal(hx)} <span class="k">Y=</span>${fmtReal(hy)}</div>`;
      if (S.mode.graph === "Func") {
        for (const g of ex) {
          const y = g.f!(hx), c = css(g.color);
          if (isFinite(y)) { const py = this.toPx(hx, y)[1]; if (py > -10 && py < H + 10) { ctx.fillStyle = col.paper; ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(this.hover.x, py, 5, 0, 7); ctx.fill(); ctx.stroke(); } }
          html += `<div><span class="dot" style="background:${c}"></span><span class="k">${g.label}=</span>${fmtReal(y)}</div>`;
        }
        for (const g of imp) {
          const ys = this.ysAt(g, hx, y0, y1), c = css(g.color);
          for (const y of ys) { const py = this.toPx(hx, y)[1]; ctx.fillStyle = col.paper; ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(this.hover.x, py, 5, 0, 7); ctx.fill(); ctx.stroke(); }
          html += `<div><span class="dot" style="background:${c}"></span><span class="k">Y=</span>${ys.length ? ys.slice(0, 4).sort((p, q) => q - p).map(v => fmtReal(v)).join(", ") + (ys.length > 4 ? ", …" : "") : "none in view"}</div>`;
        }
        for (const g of this.graphs.filter(g => g.kind === "modular")) {
          const r = this.modSolve(g), xi = Math.round(hx), c = css(g.color); if (!r.p) continue;
          const ys = xi >= 0 && xi < r.p ? (r.byX.get(xi) || []) : null;
          html += `<div><span class="dot" style="background:${c}"></span><span class="k">X=${xi}:</span> ${ys === null ? "outside 0…" + (r.p - 1) : ys.length ? "Y=" + ys.slice(0, 6).join(", ") + (ys.length > 6 ? ", …" : "") : "no solutions"}</div>`;
        }
      }
      let best = 14;
      for (const m of markers.concat(cands)) { const d = Math.hypot(m.px - this.hover.x, m.py - this.hover.y); if (d < best) { best = d; near = m; } }
    }
    for (const g of this.graphs.filter(g => g.kind === "modular")) {
      const r = this.modSolve(g);
      const info = r.err ? r.err : `${(r.pts.length / 2).toLocaleString()} solutions mod ${r.p.toLocaleString()}${g.c.mod.isEC ? ` · ${(r.pts.length / 2 + 1).toLocaleString()} curve points with ∞` : ""}${r.note ? " · " + r.note : ""}`;
      if (!this.hover && !this.trace) html += `<div><span class="dot" style="background:${css(g.color)}"></span>${esc(info)}</div>`;
    }
    if (this.result) {
      const [px, py] = this.toPx(this.result.x, this.result.y);
      ctx.beginPath(); ctx.arc(px, py, 6, 0, 7); ctx.fillStyle = col.paper; ctx.strokeStyle = col.ink; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();
      html = `<div><b>${this.result.label}</b></div>` + html;
    }
    if (near) {
      const label = `${near.label || (near.kind === "root" ? "Root" : "Intersection")}  (${fmtReal(near.x)}, ${fmtReal(near.y)})`;
      ctx.font = `600 12px ${mathFont}`;
      const tw = ctx.measureText(label).width, bw = tw + 16, bh = 26;
      let bx = near.px + 10, by = near.py - bh - 10;
      if (bx + bw > W - 6) bx = near.px - bw - 10; if (by < 6) by = near.py + 10;
      ctx.fillStyle = col.panel; ctx.strokeStyle = col.rule; ctx.lineWidth = 1;
      ctx.beginPath(); (ctx as any).roundRect ? (ctx as any).roundRect(bx, by, bw, bh, 6) : ctx.rect(bx, by, bw, bh); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col.ink; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(label, bx + 8, by + bh / 2 + 0.5);
    }
    if (this.box) {
      ctx.save(); ctx.strokeStyle = col.ink; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
      ctx.strokeRect(Math.min(this.box.x0, this.box.x1), Math.min(this.box.y0, this.box.y1), Math.abs(this.box.x1 - this.box.x0), Math.abs(this.box.y1 - this.box.y0)); ctx.restore();
    }
    this.readout.innerHTML = html; this.readout.hidden = !html || !S.fmt.coords && !this.trace && !this.result;
  }

  drawStatPlots(col: any) {
    const ctx = this.ctx;
    S.plots.forEach((p, i) => {
      if (!p.on) return;
      const color = css(COLORS[(i + 3) % 6]); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
      const xs = this.listOf(p.xl); if (!xs.length) return;
      let fr = xs.map(() => 1); if (p.freq && p.freq !== "1") { const f = this.listOf(p.freq); if (f.length === xs.length) fr = f; }
      const mark = (px: number, py: number) => {
        if (p.mark === "□") ctx.strokeRect(px - 3, py - 3, 6, 6);
        else if (p.mark === "+") { ctx.beginPath(); ctx.moveTo(px - 4, py); ctx.lineTo(px + 4, py); ctx.moveTo(px, py - 4); ctx.lineTo(px, py + 4); ctx.stroke(); }
        else ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
      };
      if (p.type === "scatter" || p.type === "xyline") {
        const ys = this.listOf(p.yl); const n = Math.min(xs.length, ys.length);
        if (p.type === "xyline") { ctx.beginPath(); for (let k = 0; k < n; k++) { const [px, py] = this.toPx(xs[k], ys[k]); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); }
        for (let k = 0; k < n; k++) mark(...this.toPx(xs[k], ys[k]));
      } else if (p.type === "hist") {
        const w = S.win.Xscl > 0 ? S.win.Xscl : 1, bins: number[] = [];
        xs.forEach((x, k) => { const b = Math.floor((x - S.win.Xmin) / w + 1e-9); bins[b] = (bins[b] || 0) + fr[k]; });
        ctx.save(); ctx.globalAlpha = 0.25;
        bins.forEach((c, b) => { if (!c) return; const [a0, top] = this.toPx(S.win.Xmin + b * w, c), [a1, bot] = this.toPx(S.win.Xmin + (b + 1) * w, 0); ctx.fillRect(a0, top, a1 - a0, bot - top); });
        ctx.restore();
        bins.forEach((c, b) => { if (!c) return; const [a0, top] = this.toPx(S.win.Xmin + b * w, c), [a1, bot] = this.toPx(S.win.Xmin + (b + 1) * w, 0); ctx.strokeRect(a0, top, a1 - a0, bot - top); });
      } else if (p.type === "box" || p.type === "modbox") {
        let r; try { r = oneVar(xs, fr); } catch { return; }
        const yMid = S.win.Ymin + (S.win.Ymax - S.win.Ymin) * (0.82 - i * 0.18), hh = 10;
        const [, py] = this.toPx(0, yMid); const X = (v: number) => this.toPx(v, 0)[0];
        let lo = r.minX, hi = r.maxX; const out: number[] = [];
        if (p.type === "modbox") { const iqr = r.Q3 - r.Q1, f0 = r.Q1 - 1.5 * iqr, f1 = r.Q3 + 1.5 * iqr; const inl = xs.filter(x => x >= f0 && x <= f1); lo = Math.min(...inl); hi = Math.max(...inl); xs.forEach(x => { if (x < f0 || x > f1) out.push(x); }); }
        ctx.beginPath(); ctx.moveTo(X(lo), py); ctx.lineTo(X(r.Q1), py); ctx.moveTo(X(r.Q3), py); ctx.lineTo(X(hi), py);
        ctx.moveTo(X(lo), py - hh / 2); ctx.lineTo(X(lo), py + hh / 2); ctx.moveTo(X(hi), py - hh / 2); ctx.lineTo(X(hi), py + hh / 2); ctx.stroke();
        ctx.strokeRect(X(r.Q1), py - hh, X(r.Q3) - X(r.Q1), hh * 2);
        ctx.beginPath(); ctx.moveTo(X(r.Med), py - hh); ctx.lineTo(X(r.Med), py + hh); ctx.stroke();
        for (const o of out) mark(X(o), py);
      } else if (p.type === "normprob") {
        const s = [...xs].sort((a, b) => a - b), n = s.length;
        s.forEach((x, k) => { const z = D.invNorm((k + 1 - 0.375) / (n + 0.25)); mark(...this.toPx(x, z)); });
      }
    });
  }

  /* ---------- trace ---------- */
  tracePoint(g: G, v: number): [number, number] {
    if (g.kind === "explicit") return [v, g.f!(v)];
    if (g.kind === "seq") return [v, g.f!(v)];
    return [g.X!(v), g.Y!(v)];
  }
  traceText(g: G, v: number, p: [number, number]) {
    const c = css(g.color), dot = `<span class="dot" style="background:${c}"></span>`;
    if (g.kind === "explicit") return `<div>${dot}<span class="k">${g.label}</span></div><div><span class="k">X=</span>${fmtReal(p[0])} <span class="k">Y=</span>${fmtReal(p[1])}</div>`;
    if (g.kind === "par") return `<div>${dot}<span class="k">${g.label} T=</span>${fmtReal(v)}</div><div><span class="k">X=</span>${fmtReal(p[0])} <span class="k">Y=</span>${fmtReal(p[1])}</div>`;
    if (g.kind === "pol") return `<div>${dot}<span class="k">${g.label} θ=</span>${fmtReal(v)} <span class="k">r=</span>${fmtReal(g.f!(v))}</div><div><span class="k">X=</span>${fmtReal(p[0])} <span class="k">Y=</span>${fmtReal(p[1])}</div>`;
    return `<div>${dot}<span class="k">n=</span>${fmtReal(v)}</div><div><span class="k">X=</span>${fmtReal(p[0])} <span class="k">Y=</span>${fmtReal(p[1])}</div>`;
  }
  startTrace() {
    this.prepare();
    const tr = this.traceables();
    if (!tr.length) { this.app.toast(S.mode.graph === "Func" ? "Nothing to trace. Enter a function in Y= first (equations can't be traced)." : "Nothing to trace. Enter an equation in Y= first."); this.draw(); return; }
    const w = S.win;
    const k = this.trace ? Math.min(this.trace.k, tr.length - 1) : 0;
    const g = tr[k];
    const v0 = g.kind === "explicit" ? this.snapX((w.Xmin + w.Xmax) / 2) : g.kind === "par" ? w.Tmin : g.kind === "pol" ? w.thetamin : Math.ceil(w.PlotStart);
    this.trace = { k, v: this.trace && this.trace.k === k ? this.trace.v : v0 };
    this.hover = null; this.result = null;
    this.draw();
  }
  snapX(x: number) { const d = this.dX(); return S.win.Xmin + Math.round((x - S.win.Xmin) / d) * d; }
  step(dir: number) {
    if (!this.trace) {
      // free-moving cursor
      if (!this.hover) this.hover = { x: this.W / 2, y: this.H / 2 };
      this.hover.x = Math.max(0, Math.min(this.W, this.hover.x + dir * this.W / 94));
      this.draw(); return;
    }
    const g = this.traceables()[this.trace.k]; if (!g) return;
    const w = S.win;
    const st = g.kind === "explicit" ? this.dX() : g.kind === "par" ? w.Tstep : g.kind === "pol" ? w.thetastep : Math.max(1, w.PlotStep);
    this.trace.v += dir * st;
    if (g.kind === "explicit") {
      const x = this.trace.v;
      if (x < w.Xmin || x > w.Xmax) { const sh = dir * (w.Xmax - w.Xmin) / 4; w.Xmin += sh; w.Xmax += sh; }
    }
    const p = this.tracePoint(g, this.trace.v);
    if (isFinite(p[1]) && (p[1] < w.Ymin || p[1] > w.Ymax) && g.kind === "explicit") { const h = (w.Ymax - w.Ymin) / 2; w.Ymin = p[1] - h; w.Ymax = p[1] + h; }
    this.syncXY(p); this.draw();
  }
  cycle(dir: number) {
    if (!this.trace) {
      if (!this.hover) this.hover = { x: this.W / 2, y: this.H / 2 };
      this.hover.y = Math.max(0, Math.min(this.H, this.hover.y + dir * this.H / 62)); this.draw(); return;
    }
    const tr = this.traceables(); if (!tr.length) return;
    if (this.calc?.kind === "inter" && this.calc.step === 2) { /* choosing second curve */ }
    const cur = tr[this.trace.k];
    this.trace.k = (this.trace.k + (dir < 0 ? -1 : 1) + tr.length) % tr.length;
    const nx = tr[this.trace.k];
    if (cur && cur.kind !== nx.kind) this.trace.v = nx.kind === "par" ? S.win.Tmin : nx.kind === "pol" ? S.win.thetamin : this.trace.v;
    this.syncXY(this.tracePoint(nx, this.trace.v)); this.draw();
  }
  syncXY(p: [number, number]) { if (isFinite(p[0])) S.vars.X = p[0]; if (isFinite(p[1])) S.vars.Y = p[1]; }
  recenter() {
    if (!this.trace) return;
    const g = this.traceables()[this.trace.k]; const p = this.tracePoint(g, this.trace.v); if (!isFinite(p[0]) || !isFinite(p[1])) return;
    const w = S.win, hx = (w.Xmax - w.Xmin) / 2, hy = (w.Ymax - w.Ymin) / 2;
    this.setWin({ Xmin: p[0] - hx, Xmax: p[0] + hx, Ymin: p[1] - hy, Ymax: p[1] + hy });
  }

  /* ---------- typing X= while tracing ---------- */
  askX(first: Tok[] = []) {
    const label = S.mode.graph === "Par" ? "T=" : S.mode.graph === "Pol" ? "θ=" : S.mode.graph === "Seq" ? "n=" : "X=";
    this.prompt.hidden = false;
    this.prompt.innerHTML = `<div class="ptxt">${this.calc ? this.promptText() : "Jump to"}</div><div class="pin"><span>${label}</span><div class="xed"></div><button type="button" class="pok">Enter</button></div>`;
    this.xEd = new LineEditor(this.prompt.querySelector(".xed")!);
    this.xEd.focus(); if (first.length) this.xEd.insert(first);
  }
  closeX() { this.xEd = null; if (this.calc) this.showCalcPrompt(); else this.prompt.hidden = true; }
  xEnter() {
    if (this.tool?.kind === "text" && this.textCommit) { this.textCommit(); return; }
    let v: number;
    try { v = num(evalToks(this.xEd!.toks).value); } catch { this.app.toast("ERR:SYNTAX — enter a number."); return; }
    this.xEd = null;
    if (this.calc?.kind === "value") { this.finishValue(v); return; }
    if (this.tool) return;
    if (!this.trace) this.startTrace();
    if (!this.trace) return;
    const w = S.win, g = this.traceables()[this.trace.k];
    if (g.kind === "explicit" && (v < w.Xmin || v > w.Xmax)) { this.app.toast("ERR:INVALID — that X is outside the window."); this.closeX(); return; }
    this.trace.v = v; this.syncXY(this.tracePoint(g, v));
    if (this.calc) { this.showCalcPrompt(); this.calcEnter(); } else this.prompt.hidden = true;
    this.draw();
  }

  /* ---------- CALC ---------- */
  startCalc(kind: Calc["kind"]) {
    if (S.mode.graph !== "Func" && kind !== "value") { this.app.toast("This CALC item works in Func mode."); return; }
    this.app.open("graph");
    this.startTrace();
    if (!this.trace) return;
    this.calc = { kind, step: 0 }; this.result = null; this.shade = null;
    if (kind === "value") { this.askX(); return; }
    this.showCalcPrompt(); this.draw();
  }
  promptText() {
    const c = this.calc!;
    const P: Record<string, string[]> = {
      zero: ["Left Bound?", "Right Bound?", "Guess?"], min: ["Left Bound?", "Right Bound?", "Guess?"], max: ["Left Bound?", "Right Bound?", "Guess?"],
      inter: ["First curve?", "Second curve?", "Guess?"], dydx: ["Move to a point"], tan: ["Move to a point, then Enter"], int: ["Lower Limit?", "Upper Limit?"], value: ["X="],
    };
    const names: Record<string, string> = { zero: "zero", min: "minimum", max: "maximum", inter: "intersect", dydx: "dy/dx", int: "∫f(x)dx", value: "value", tan: "Tangent" };
    return `<b>${names[c.kind]}</b> · ${P[c.kind][c.step]}`;
  }
  showCalcPrompt() {
    this.prompt.hidden = false;
    const hint = this.calc!.kind === "inter" && this.calc!.step < 2 ? "▲▼ picks the curve" : "◀▶ or tap to move";
    this.prompt.innerHTML = `<div class="ptxt">${this.promptText()}</div><div class="pbtns"><small>${hint}</small><button type="button" class="pcancel">Cancel</button><button type="button" class="pok">Enter</button></div>`;
  }
  endCalc(redraw = true) { this.zbox = false; this.box = null; this.calc = null; this.xEd = null; this.prompt.hidden = true; if (redraw) this.draw(); }
  calcEnter() {
    const c = this.calc; if (!c || !this.trace) return;
    const tr = this.traceables(), g = tr[this.trace.k], x = this.trace.v;
    const f = g.f!;
    const w = S.win;
    switch (c.kind) {
      case "zero": case "min": case "max":
        if (c.step === 0) { c.a = x; c.step = 1; break; }
        if (c.step === 1) { c.b = x; c.step = 2; if (c.b < c.a!) [c.a, c.b] = [c.b, c.a!]; break; }
        {
          const a = c.a!, b = c.b!; let r: number;
          if (c.kind === "zero") {
            // every zero in [a, b] (including the bounds themselves), then the one nearest the guess
            const span = b - a, tiny = (v: number) => isFinite(v) && Math.abs(v) < 1e-10;
            const zs = this.zeros(f, a, b, 800).filter(z => z >= a - span * 1e-9 && z <= b + span * 1e-9);
            if (tiny(f(a))) zs.push(a); if (tiny(f(b))) zs.push(b);
            if (!zs.length) { this.app.toast("ERR:NO SIGN CHNG — no zero between the bounds."); this.endCalc(); return; }
            r = zs.reduce((p, q) => (Math.abs(q - x) < Math.abs(p - x) ? q : p));
            try { const rr = solveRoot(f, r, a, b); if (Math.abs(rr - r) < span / 100) r = rr; } catch {}
          } else r = minimize(c.kind === "min" ? f : (t: number) => -f(t), a, b);
          this.finishPoint(c.kind === "zero" ? "Zero" : c.kind === "min" ? "Minimum" : "Maximum", r, f(r));
          return;
        }
      case "inter":
        if (c.step === 0) { c.g1 = this.trace.k; c.step = 1; if (tr.length > 1) this.trace.k = (this.trace.k + 1) % tr.length; break; }
        if (c.step === 1) { c.g2 = this.trace.k; c.step = 2; if (c.g1 === c.g2) { this.app.toast("Pick two different curves."); c.step = 1; } break; }
        {
          const f1 = tr[c.g1!].f!, f2 = tr[c.g2!].f!, d = (t: number) => f1(t) - f2(t);
          let r: number;
          try { r = solveRoot(d, x, w.Xmin - (w.Xmax - w.Xmin), w.Xmax + (w.Xmax - w.Xmin)); } catch { this.app.toast("ERR:NO SIGN CHNG — the curves don't cross near the guess."); this.endCalc(); return; }
          this.trace.k = c.g1!; this.finishPoint("Intersection", r, f1(r)); return;
        }
      case "tan": {
        const h = 1e-3, m = (f(x + h) - f(x - h)) / (2 * h), y = f(x);
        if (!isFinite(m) || !isFinite(y)) { this.app.toast("ERR:DOMAIN — no tangent there."); return; }
        addOp({ k: "tangent", x, y, m }); this.app.save();
        this.result = { label: `dy/dx=${fmtReal(m)}`, x, y }; this.endCalc(); return;
      }
      case "dydx": {
        const h = 1e-3, dv = (f(x + h) - f(x - h)) / (2 * h);
        S.Ans = dv; this.result = { label: `dy/dx=${fmtReal(dv)}`, x, y: f(x) }; this.endCalc(); return;
      }
      case "int":
        if (c.step === 0) { c.a = x; c.step = 1; break; }
        {
          let v: number; try { v = integrate(f, c.a!, x); } catch { this.app.toast("ERR:DIVERGENCE"); this.endCalc(); return; }
          S.Ans = v; this.shade = { k: this.trace.k, a: c.a!, b: x };
          this.result = { label: `∫f(x)dx=${fmtReal(v)}`, x, y: f(x) }; this.endCalc(); return;
        }
    }
    this.showCalcPrompt(); this.draw();
  }
  finishValue(x: number) {
    const tr = this.traceables(); if (!this.trace) return;
    const g = tr[this.trace.k];
    const w = S.win;
    if (g.kind === "explicit" && (x < w.Xmin || x > w.Xmax)) { this.app.toast("ERR:INVALID — X must be between Xmin and Xmax."); this.endCalc(); return; }
    this.trace.v = x; const p = this.tracePoint(g, x); this.syncXY(p); this.endCalc();
  }
  finishPoint(label: string, x: number, y: number) {
    this.trace!.v = x; S.vars.X = x; S.vars.Y = y;
    this.result = { label: `${label}  X=${fmtReal(x)}  Y=${fmtReal(y)}`, x, y };
    this.endCalc(); this.app.save();
  }

  /* ---------- pointer: pan / pinch, tap to read, drag the trace cursor ---------- */
  bindPointer() {
    const c = this.canvas, pts = new Map<number, { x: number; y: number; sx: number; sy: number }>();
    let pinch0: number | null = null, moved = false, pinched = false;
    c.addEventListener("pointerdown", e => {
      try { c.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY, sx: e.offsetX, sy: e.offsetY }); moved = false;
      if (this.zbox) { this.box = { x0: e.offsetX, y0: e.offsetY, x1: e.offsetX, y1: e.offsetY }; return; }
      if (pts.size === 2) { pinched = true; const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); if (this.tool) { this.tool.preview = undefined; this.tool.stroke = undefined; } }
      if (this.tool && pts.size === 1) { this.toolDown(e.offsetX, e.offsetY); return; }
      if (this.trace) this.traceTo(e.offsetX); else if (pts.size === 1 && e.pointerType === "mouse") { this.hover = { x: e.offsetX, y: e.offsetY }; this.draw(); }
    });
    c.addEventListener("pointermove", e => {
      const p = pts.get(e.pointerId);
      if (!p) { if (e.pointerType === "mouse" && !this.trace && !this.zbox) { this.hover = { x: e.offsetX, y: e.offsetY }; this.draw(); } return; }
      if (Math.hypot(e.offsetX - p.sx, e.offsetY - p.sy) > 6) moved = true;
      if (this.zbox && this.box) { this.box.x1 = e.offsetX; this.box.y1 = e.offsetY; this.draw(); return; }
      if (this.tool && pts.size === 1) { p.x = e.offsetX; p.y = e.offsetY; this.toolMove(e.offsetX, e.offsetY); return; }
      if (pts.size === 1) {
        if (this.trace) this.traceTo(e.offsetX);
        else { this.pan(e.offsetX - p.x, e.offsetY - p.y); if (e.pointerType === "mouse") this.hover = { x: e.offsetX, y: e.offsetY }; else this.hover = null; }
      }
      p.x = e.offsetX; p.y = e.offsetY;
      if (pts.size === 2 && pinch0) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        this.zoomAt(d / pinch0, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch0 = d; this.hover = null;
      }
      this.draw();
    });
    const end = (e: PointerEvent) => {
      const p = pts.get(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null;
      if (this.zbox && this.box) {
        const b = this.box; this.box = null; this.zbox = false; this.prompt.hidden = true;
        if (Math.abs(b.x1 - b.x0) > 8 && Math.abs(b.y1 - b.y0) > 8) {
          const [xa, ya] = this.toWorld(Math.min(b.x0, b.x1), Math.max(b.y0, b.y1)), [xb, yb] = this.toWorld(Math.max(b.x0, b.x1), Math.min(b.y0, b.y1));
          this.setWin({ Xmin: xa, Xmax: xb, Ymin: ya, Ymax: yb });
        } else this.draw();
        return;
      }
      if (this.tool) { if (p && !pinched && pts.size === 0) this.toolUp(e.offsetX, e.offsetY, moved); if (!pts.size) pinched = false; this.app.save(); return; }
      if (p && !moved && !this.trace && e.pointerType !== "mouse") { this.hover = { x: e.offsetX, y: e.offsetY }; this.draw(); }
      if (!pts.size) this.app.save();
    };
    c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end);
    c.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !pts.size && !this.trace) { this.hover = null; this.draw(); } });
    c.addEventListener("wheel", e => { e.preventDefault(); this.zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
  }
  /* ---------- DRAW tools (from the DRAW menu while the graph is showing) ---------- */
  startTool(kind: ToolKind) {
    this.app.open("graph"); this.endCalc(false); this.trace = null; this.hover = null; this.result = null;
    this.tool = { kind }; this.showToolPrompt(); this.draw();
  }
  endTool(redraw = true) { if (!this.tool) return; this.tool = null; this.xEd = null; this.prompt.hidden = true; this.prompt.classList.remove("pbottom"); if (redraw) this.draw(); }
  showToolPrompt() {
    const t = this.tool!; const H: Record<ToolKind, string> = {
      line: t.p1 ? "Line · tap the second point" : "Line · tap two points, or drag", circle: t.p1 ? "Circle · tap a point on the circle" : "Circle · tap the center, then the edge (or drag)",
      hline: "Horizontal · tap where the line goes", vline: "Vertical · tap where the line goes", pen: "Pen · draw with your finger",
      text: "Text · tap where the text starts", "pt-on": "Pt-On · tap to draw points", "pt-off": "Pt-Off · tap points to erase", "pt-change": "Pt-Change · tap to toggle points",
      "pxl-on": "Pxl-On · tap to turn pixels on", "pxl-off": "Pxl-Off · tap to turn pixels off", "pxl-change": "Pxl-Change · tap to toggle pixels",
    };
    this.prompt.hidden = false; this.prompt.classList.add("pbottom");
    this.prompt.innerHTML = `<div class="ptxt"><b>DRAW</b> · ${esc(H[t.kind])}</div><div class="pbtns"><small>Two fingers still zoom</small><button type="button" class="pundo">Undo</button><button type="button" class="pok pdone">Done</button></div>`;
  }
  toolDown(px: number, py: number) {
    const t = this.tool!, w = this.toWorld(px, py);
    t.lastPx = [px, py];
    if (t.kind === "line" || t.kind === "circle") { if (!t.p1) { t.p1 = w; t.placedNow = true; } t.preview = w; }
    else if (t.kind === "pen") t.stroke = [w[0], w[1]];
    else if (t.kind !== "text") t.preview = w;
    this.draw();
  }
  toolMove(px: number, py: number) {
    const t = this.tool!, w = this.toWorld(px, py);
    if (t.kind === "pen" && t.stroke) { if (!t.lastPx || Math.hypot(px - t.lastPx[0], py - t.lastPx[1]) > 2.5) { t.stroke.push(w[0], w[1]); t.lastPx = [px, py]; } }
    else if (t.kind !== "text") t.preview = w;
    this.draw();
  }
  toolUp(px: number, py: number, moved: boolean) {
    const t = this.tool!, w = this.toWorld(px, py);
    switch (t.kind) {
      case "line": case "circle":
        if (!t.p1) break;
        if (moved || !t.placedNow) {
          if (t.kind === "line") addOp({ k: "line", x1: t.p1[0], y1: t.p1[1], x2: w[0], y2: w[1] });
          else addOp({ k: "circle", x: t.p1[0], y: t.p1[1], r: Math.hypot(w[0] - t.p1[0], w[1] - t.p1[1]) });
          t.p1 = undefined;
        }
        t.placedNow = false; t.preview = undefined; break;
      case "hline": addOp({ k: "hline", y: w[1] }); t.preview = undefined; break;
      case "vline": addOp({ k: "vline", x: w[0] }); t.preview = undefined; break;
      case "pen": if (t.stroke && t.stroke.length >= 2) addOp({ k: "pen", pts: t.stroke.map(v => +v.toPrecision(7)) }); t.stroke = undefined; break;
      case "pt-on": case "pt-off": case "pt-change": {
        const on = t.kind === "pt-on" ? true : t.kind === "pt-off" ? false : !isPtOn(w[0], w[1]);
        if (t.kind === "pt-off") { // erase drawn points near the tap
          for (const o of S.draw) if (o.k === "pt" && o.on && Math.hypot(...[this.toPx(o.x, o.y)[0] - px, this.toPx(o.x, o.y)[1] - py] as [number, number]) < 10) addOp({ k: "pt", x: o.x, y: o.y, mark: o.mark, on: false });
        } else addOp({ k: "pt", x: w[0], y: w[1], mark: 1, on });
        t.preview = undefined; break;
      }
      case "pxl-on": case "pxl-off": case "pxl-change": {
        const [r, c] = canvasToPixel(this, px, py);
        addOp({ k: "pxl", row: r, col: c, on: t.kind === "pxl-on" ? true : t.kind === "pxl-off" ? false : !isPxlOn(r, c) }); t.preview = undefined; break;
      }
      case "text": {
        t.textAt = canvasToPixel(this, px, py);
        this.prompt.hidden = false;
        this.prompt.innerHTML = `<div class="ptxt"><b>Text</b> · type with the keypad (ALPHA for letters), then Enter</div><div class="pin"><div class="xed"></div><button type="button" class="pcancel">Cancel</button><button type="button" class="pok">Enter</button></div>`;
        this.xEd = new LineEditor(this.prompt.querySelector(".xed")!); this.xEd.focus();
        this.textCommit = () => {
          const s = strText(this.xEd!.toks); this.xEd = null;
          if (s && t.textAt) addOp({ k: "text", row: t.textAt[0], col: t.textAt[1], s });
          this.app.save(); this.showToolPrompt(); this.draw();
        };
        break;
      }
    }
    if (t.kind === "line" || t.kind === "circle") this.showToolPrompt();
    this.draw();
  }
  textCommit: (() => void) | null = null;
  renderToolPreview(ctx: CanvasRenderingContext2D) {
    const t = this.tool; if (!t) return;
    ctx.save(); ctx.strokeStyle = css("--accent"); ctx.fillStyle = css("--accent"); ctx.lineWidth = 1.75; ctx.setLineDash([6, 4]);
    const P = (w: [number, number]) => this.toPx(w[0], w[1]);
    if (t.p1) { const [x, y] = P(t.p1); ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
    if (t.p1 && t.preview) {
      const [a, b] = P(t.p1), [c, d] = P(t.preview);
      ctx.beginPath();
      if (t.kind === "line") { ctx.moveTo(a, b); ctx.lineTo(c, d); }
      else { const r = Math.hypot(t.preview[0] - t.p1[0], t.preview[1] - t.p1[1]); ctx.ellipse(a, b, Math.abs(P([t.p1[0] + r, 0])[0] - a), Math.abs(P([0, t.p1[1] + r])[1] - b), 0, 0, 7); }
      ctx.stroke();
    } else if (t.preview && t.kind === "hline") { const y = P(t.preview)[1]; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W, y); ctx.stroke(); }
    else if (t.preview && t.kind === "vline") { const x = P(t.preview)[0]; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.H); ctx.stroke(); }
    if (t.stroke && t.stroke.length >= 2) { ctx.setLineDash([]); ctx.lineWidth = 2.25; ctx.strokeStyle = css("--ink"); ctx.beginPath(); ctx.moveTo(...P([t.stroke[0], t.stroke[1]])); for (let i = 2; i < t.stroke.length; i += 2) ctx.lineTo(...P([t.stroke[i], t.stroke[i + 1]])); ctx.stroke(); }
    if (t.textAt) { const [x, y] = pixelToCanvas(this, t.textAt[0], t.textAt[1]); ctx.setLineDash([]); ctx.fillRect(x - 1, y - 6, 2, 14); }
    ctx.restore();
  }
  /** pxl-Test(row, col): is that TI pixel drawn on (curves, axes, drawings)? */
  pxlTest(r: number, c: number): number {
    if (!this.W) return isPxlOn(r, c) ? 1 : 0;
    this.prepare(); this.render();
    const [x, y] = pixelToCanvas(this, r, c), dpr = window.devicePixelRatio || 1;
    const d = this.ctx.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data;
    const p = css("--paper").replace("#", ""), pr = parseInt(p.slice(0, 2), 16), pg = parseInt(p.slice(2, 4), 16), pb = parseInt(p.slice(4, 6), 16);
    return Math.abs(d[0] - pr) + Math.abs(d[1] - pg) + Math.abs(d[2] - pb) > 90 ? 1 : 0;
  }
  traceTo(px: number) {
    if (!this.trace) return;
    const g = this.traceables()[this.trace.k]; if (!g) return;
    if (g.kind === "explicit") this.trace.v = this.snapX(this.toWorld(px, 0)[0]);
    else if (g.kind === "seq") this.trace.v = Math.max(S.win.nMin, Math.round(this.toWorld(px, 0)[0]));
    else {
      // nearest parameter value to the tapped x
      const [a, b, st] = g.kind === "par" ? [S.win.Tmin, S.win.Tmax, S.win.Tstep] : [S.win.thetamin, S.win.thetamax, S.win.thetastep];
      let best = this.trace.v, bd = Infinity;
      for (let t = a; t <= b + 1e-9; t += st) { const d = Math.abs(this.toPx(g.X!(t), 0)[0] - px); if (d < bd) { bd = d; best = t; } }
      this.trace.v = best;
    }
    this.syncXY(this.tracePoint(g, this.trace.v)); this.draw();
  }
}
function require_tok(name: string) { return name.split(""); }
