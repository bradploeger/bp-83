// Screens built from FormScreen: MODE, WINDOW, TBLSET, FORMAT, STAT PLOT, TVM Solver, equation Solver, STAT TESTS; plus CATALOG.
import { App, Screen } from "./app";
import { Action } from "./keys";
import { FormScreen, Field } from "./forms";
import { esc } from "./editor";
import { Tok, tokenize, show, label } from "../engine/tokens";
import { S, evalToks, list, num, fmtReal, solveRoot, translate, parseExpr, run, scope, clearCompileCache, TIError } from "../engine/calc";
import { T, oneVar, Alt } from "../engine/stats";
import { tvmSolve } from "../engine/finance";
import { COMMANDS } from "./commands";

const nf = (label: string, obj: any, key: string): Field => ({ kind: "num", label, get: () => obj[key], set: v => (obj[key] = v) });

export function modeScreen(app: App) {
  const M = S.mode;
  const ch = (label: string, options: string[], get: () => number, set: (i: number) => void): Field => ({ kind: "choice", label, options, get, set: i => { set(i); clearCompileCache(); app.renderMods(); }, wide: true });
  return new FormScreen(app, "mode", "MODE", () => [
    ch("", ["Normal", "Sci", "Eng"], () => ["Normal", "Sci", "Eng"].indexOf(M.notation), i => (M.notation = (["Normal", "Sci", "Eng"] as const)[i])),
    ch("", ["Float", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], () => M.float + 1, i => (M.float = i - 1)),
    ch("", ["Radian", "Degree"], () => (M.angle === "Radian" ? 0 : 1), i => (M.angle = i ? "Degree" : "Radian")),
    ch("", ["Func", "Par", "Pol", "Seq"], () => ["Func", "Par", "Pol", "Seq"].indexOf(M.graph), i => (M.graph = (["Func", "Par", "Pol", "Seq"] as const)[i])),
    ch("", ["Connected", "Dot"], () => (M.connected ? 0 : 1), i => (M.connected = !i)),
    ch("", ["Real", "a+bi", "re^θi"], () => ["Real", "a+bi", "re^θi"].indexOf(M.complex), i => (M.complex = (["Real", "a+bi", "re^θi"] as const)[i])),
    { kind: "note", label: "Theme follows your phone's light or dark setting." },
  ]);
}

export function windowScreen(app: App) {
  const w = S.win;
  return new FormScreen(app, "window", "WINDOW", () => {
    const m = S.mode.graph, f: Field[] = [];
    if (m === "Par") f.push(nf("Tmin=", w, "Tmin"), nf("Tmax=", w, "Tmax"), nf("Tstep=", w, "Tstep"));
    if (m === "Pol") f.push(nf("θmin=", w, "thetamin"), nf("θmax=", w, "thetamax"), nf("θstep=", w, "thetastep"));
    if (m === "Seq") f.push(nf("nMin=", w, "nMin"), nf("nMax=", w, "nMax"), nf("PlotStart=", w, "PlotStart"), nf("PlotStep=", w, "PlotStep"));
    f.push(nf("Xmin=", w, "Xmin"), nf("Xmax=", w, "Xmax"), nf("Xscl=", w, "Xscl"), nf("Ymin=", w, "Ymin"), nf("Ymax=", w, "Ymax"), nf("Yscl=", w, "Yscl"));
    return f;
  });
}
export function tblsetScreen(app: App) {
  return new FormScreen(app, "tblset", "TABLE SETUP", () => [nf("TblStart=", S.win, "TblStart"), nf("ΔTbl=", S.win, "dTbl"), { kind: "note", label: "Indpnt: Auto   Depend: Auto" }]);
}
export function formatScreen(app: App) {
  const F = S.fmt;
  const b = (on: string, off: string, k: keyof typeof F): Field => ({ kind: "choice", label: "", options: [on, off], get: () => (F[k] ? 0 : 1), set: i => (F[k] = !i), wide: true });
  return new FormScreen(app, "format", "FORMAT", () => [
    b("CoordOn", "CoordOff", "coords"), b("GridOn", "GridOff", "grid"), b("AxesOn", "AxesOff", "axes"), b("LabelOn", "LabelOff", "labels"),
    b("RootsOn", "RootsOff", "roots"), b("IntersectOn", "IntersectOff", "inter"),
    { kind: "note", label: "Roots and intersections are marked on the graph automatically in Func mode." },
  ]);
}

export function statPlotScreen(app: App, i: number) {
  const p = S.plots[i];
  const types = ["scatter", "xyline", "hist", "modbox", "box", "normprob"] as const;
  const listF = (label: string, key: "xl" | "yl" | "freq"): Field => ({ kind: "toks", label, get: () => tokenize(p[key].replace(/^L([1-6])$/, "L$1")), set: t => { p[key] = translate(t).replace(/\s+/g, "") || (key === "freq" ? "1" : "L1"); } });
  return new FormScreen(app, `plot${i}`, `Plot${i + 1}`, () => {
    const f: Field[] = [
      { kind: "choice", label: "", options: ["On", "Off"], get: () => (p.on ? 0 : 1), set: k => (p.on = !k) },
      { kind: "choice", label: "Type:", options: ["Scatter", "xyLine", "Histogram", "ModBox", "Box", "NormProb"], get: () => types.indexOf(p.type), set: k => (p.type = types[k]) },
      listF("Xlist:", "xl"),
    ];
    if (p.type === "scatter" || p.type === "xyline") f.push(listF("Ylist:", "yl"));
    if (["hist", "modbox", "box"].includes(p.type)) f.push(listF("Freq:", "freq"));
    if (["scatter", "xyline", "modbox", "normprob"].includes(p.type)) f.push({ kind: "choice", label: "Mark:", options: ["□", "+", "·"], get: () => ["□", "+", "·"].indexOf(p.mark), set: k => (p.mark = (["□", "+", "·"] as const)[k]) });
    f.push({ kind: "button", label: "Graph it", run: () => { app.save(); app.open("graph"); (app.screens.get("graph") as any).zStat(); } });
    return f;
  });
}

export function tvmScreen(app: App) {
  const t = S.tvm;
  let fs: FormScreen;
  const solve = (k: "N" | "I" | "PV" | "PMT" | "FV") => () => {
    try { const v = tvmSolve(t, k, solveRoot); if (!isFinite(v)) throw new Error(); (t as any)[k] = v; app.save(); fs.result = `<p class="fhint">Solved ${k === "I" ? "I%" : k} = ${esc(fmtReal(v))}</p>`; }
    catch { app.toast("ERR:NO SIGN CHNG — these values have no solution."); }
  };
  const f = (label: string, k: any, sv?: any): Field => ({ kind: "num", label, get: () => (t as any)[k], set: v => ((t as any)[k] = v), solve: sv });
  fs = new FormScreen(app, "tvm", "TVM Solver", () => [
    f("N=", "N", solve("N")), f("I%=", "I", solve("I")), f("PV=", "PV", solve("PV")), f("PMT=", "PMT", solve("PMT")), f("FV=", "FV", solve("FV")),
    f("P/Y=", "PY"), { ...f("C/Y=", "CY") },
    { kind: "choice", label: "PMT:", options: ["END", "BEGIN"], get: () => (t.begin ? 1 : 0), set: i => (t.begin = !!i) },
  ], "Enter the known values, then tap Solve on the one you want (or press ALPHA ENTER). Money paid out is negative.");
  // TI sets C/Y to match P/Y when P/Y changes
  const pyField = () => fs.fields[5] as any;
  const origSet = (fs as any).commit.bind(fs);
  (fs as any).commit = () => { const before = t.PY; const ok = origSet(); if (t.PY !== before) t.CY = t.PY; return ok; };
  void pyField;
  return fs;
}

export function solverScreen(app: App) {
  let target = "X", bound: [number, number] = [-1e99, 1e99], msg = "";
  let fs: FormScreen;
  const varsIn = () => {
    const vs = new Set<string>();
    try { parseExpr(translate(S.solverEqn, "home")).traverse((n: any, path: string, parent: any) => { if (n.isSymbolNode && !(parent?.isFunctionNode && path === "fn") && /^([A-Z]|theta)$/.test(n.name)) vs.add(n.name); }); } catch {}
    return [...vs].sort();
  };
  const doSolve = (v: string) => () => {
    try {
      const code = parseExpr(translate(S.solverEqn, "home")).compile();
      const sc = scope();
      const f = (x: number) => { sc[v] = x; return num(run(code, sc)); };
      const g = typeof S.vars[v] === "number" ? S.vars[v] : 0;
      const r = solveRoot(f, g, bound[0], bound[1]);
      S.vars[v] = r; target = v;
      msg = `<p class="fhint">${v === "theta" ? "θ" : v} = ${esc(fmtReal(r))} · left−rt = ${esc(fmtReal(f(r)))}</p>`;
      fs.result = msg; app.save();
    } catch (e: any) { app.toast(`ERR:${e instanceof TIError ? e.kind : "SYNTAX"} — no solution found. Change the guess or bounds.`); }
  };
  fs = new FormScreen(app, "solver", "Solver", () => {
    const f: Field[] = [{ kind: "toks", label: "0=", get: () => S.solverEqn, set: t => (S.solverEqn = t) }];
    for (const v of varsIn()) f.push({ kind: "num", label: `${v === "theta" ? "θ" : v}=`, get: () => (typeof S.vars[v] === "number" ? S.vars[v] : 0), set: x => (S.vars[v] = x), solve: doSolve(v) });
    f.push({ kind: "num", label: "bound lo=", get: () => bound[0], set: x => (bound[0] = x) }, { kind: "num", label: "bound hi=", get: () => bound[1], set: x => (bound[1] = x) });
    return f;
  }, "Type an expression equal to zero, press ENTER, then tap Solve next to the unknown. Its current value is the starting guess.");
  void target;
  return fs;
}

/* ---------- STAT TESTS ---------- */
type TestSpec = { stats: string[]; data?: string[]; more?: string[]; alt?: string; pooled?: boolean; cl?: boolean; run: (v: Record<string, any>, alt: Alt, pooled: boolean) => [string, any][] | { lines: [string, any][]; after?: () => void } };
const TESTS: Record<string, TestSpec> = {
  "Z-Test": { more: ["μ0", "σ"], data: ["List", "Freq"], stats: ["x̄", "n"], alt: "μ", run: (v, a) => T.ZTest(v["μ0"], v["σ"], v["x̄"], v.n, a) },
  "T-Test": { more: ["μ0"], data: ["List", "Freq"], stats: ["x̄", "Sx", "n"], alt: "μ", run: (v, a) => T.TTest(v["μ0"], v["x̄"], v.Sx, v.n, a) },
  "2-SampZTest": { more: ["σ1", "σ2"], data: ["List1", "List2", "Freq1", "Freq2"], stats: ["x̄1", "n1", "x̄2", "n2"], alt: "μ1", run: (v, a) => T["2-SampZTest"](v["σ1"], v["σ2"], v["x̄1"], v.n1, v["x̄2"], v.n2, a) },
  "2-SampTTest": { data: ["List1", "List2", "Freq1", "Freq2"], stats: ["x̄1", "Sx1", "n1", "x̄2", "Sx2", "n2"], alt: "μ1", pooled: true, run: (v, a, p) => T["2-SampTTest"](v["x̄1"], v.Sx1, v.n1, v["x̄2"], v.Sx2, v.n2, a, p) },
  "1-PropZTest": { stats: ["p0", "x", "n"], alt: "prop", run: (v, a) => T["1-PropZTest"](v.p0, v.x, v.n, a) },
  "2-PropZTest": { stats: ["x1", "n1", "x2", "n2"], alt: "p1", run: (v, a) => T["2-PropZTest"](v.x1, v.n1, v.x2, v.n2, a) },
  ZInterval: { more: ["σ"], data: ["List", "Freq"], stats: ["x̄", "n"], cl: true, run: v => T.ZInterval(v["σ"], v["x̄"], v.n, v["C-Level"]) },
  TInterval: { data: ["List", "Freq"], stats: ["x̄", "Sx", "n"], cl: true, run: v => T.TInterval(v["x̄"], v.Sx, v.n, v["C-Level"]) },
  "2-SampZInt": { more: ["σ1", "σ2"], data: ["List1", "List2", "Freq1", "Freq2"], stats: ["x̄1", "n1", "x̄2", "n2"], cl: true, run: v => T["2-SampZInt"](v["σ1"], v["σ2"], v["x̄1"], v.n1, v["x̄2"], v.n2, v["C-Level"]) },
  "2-SampTInt": { data: ["List1", "List2", "Freq1", "Freq2"], stats: ["x̄1", "Sx1", "n1", "x̄2", "Sx2", "n2"], cl: true, pooled: true, run: (v, a, p) => T["2-SampTInt"](v["x̄1"], v.Sx1, v.n1, v["x̄2"], v.Sx2, v.n2, v["C-Level"], p) },
  "1-PropZInt": { stats: ["x", "n"], cl: true, run: v => T["1-PropZInt"](v.x, v.n, v["C-Level"]) },
  "2-PropZInt": { stats: ["x1", "n1", "x2", "n2"], cl: true, run: v => T["2-PropZInt"](v.x1, v.n1, v.x2, v.n2, v["C-Level"]) },
  "χ²-Test": { stats: [], more: [], run: v => {
    const obs = S.mats[v.Observed]; if (!obs) throw new TIError("UNDEFINED", "Enter the observed counts in a matrix first (MATRX ▸ EDIT).");
    const r = T["χ²-Test"](obs); return { lines: r.lines, after: () => { S.mats[v.Expected] = r.expected; } };
  } },
  "2-SampFTest": { data: ["List1", "List2", "Freq1", "Freq2"], stats: ["Sx1", "n1", "Sx2", "n2"], alt: "σ1", run: (v, a) => T["2-SampFTest"](v.Sx1, v.n1, v.Sx2, v.n2, a) },
  LinRegTTest: { stats: [], run: (v, a) => T.LinRegTTest(v.Xlist, v.Ylist, v.Freq, a) },
  "ANOVA(": { stats: [], run: v => T.ANOVA(v.Lists) },
};
export const TEST_NAMES = Object.keys(TESTS);

export function testScreen(app: App, name: string) {
  const spec = TESTS[name];
  const st: any = { data: !!spec.data, alt: 0, pooled: 0, n: {} as Record<string, number>, t: {} as Record<string, Tok[]> };
  const defaults: Record<string, Tok[]> = { List: ["L₁"], List1: ["L₁"], List2: ["L₂"], Freq: ["1"], Freq1: ["1"], Freq2: ["1"], Xlist: ["L₁"], Ylist: ["L₂"], Lists: ["L₁", ",", "L₂", ",", "L₃"] };
  const numDefault: Record<string, number> = { "C-Level": 0.95, p0: 0.5 };
  let fs: FormScreen;
  const numF = (k: string): Field => ({ kind: "num", label: `${k}:`, get: () => st.n[k] ?? numDefault[k] ?? 0, set: v => (st.n[k] = v) });
  const toksF = (k: string): Field => ({ kind: "toks", label: `${k}:`, get: () => st.t[k] ?? defaults[k] ?? [], set: v => (st.t[k] = v) });
  const matF = (k: string, def: string): Field => ({ kind: "choice", label: `${k}:`, options: "ABCDEFGHIJ".split("").map(c => `[${c}]`), get: () => "ABCDEFGHIJ".indexOf((st.n[k + "m"] ?? def)), set: i => (st.n[k + "m"] = "ABCDEFGHIJ"[i]) });
  const altSym = spec.alt;
  const calc = () => {
    try {
      const v: Record<string, any> = {};
      const L = (k: string) => list(evalToks(st.t[k] ?? defaults[k]).value);
      const Fq = (k: string) => { const r = evalToks(st.t[k] ?? defaults[k]).value; return Array.isArray(r) ? list(r) : num(r); };
      for (const k of spec.more ?? []) v[k] = st.n[k] ?? numDefault[k] ?? 0;
      if (spec.data && st.data) {
        const lists = spec.data.filter(k => k.startsWith("List"));
        lists.forEach((k, i) => {
          const r = oneVar(L(k), Fq(spec.data!.filter(x => x.startsWith("Freq"))[i]));
          const sfx = lists.length > 1 ? String(i + 1) : "";
          v["x̄" + sfx] = r.xbar; v["Sx" + sfx] = r.Sx; v["n" + sfx] = r.statn;
        });
      } else for (const k of spec.stats) v[k] = st.n[k] ?? numDefault[k] ?? 0;
      if (spec.cl) v["C-Level"] = st.n["C-Level"] ?? 0.95;
      if (name === "LinRegTTest") { v.Xlist = L("Xlist"); v.Ylist = L("Ylist"); v.Freq = Fq("Freq"); }
      if (name === "ANOVA(") { const arr = evalToks(["{", ...(st.t.Lists ?? defaults.Lists).map((t: Tok) => t), "}"]).value; v.Lists = []; const parts: Tok[][] = [[]]; for (const t of st.t.Lists ?? defaults.Lists) t === "," ? parts.push([]) : parts[parts.length - 1].push(t); v.Lists = parts.map(p => list(evalToks(p).value)); void arr; }
      if (name === "χ²-Test") { v.Observed = "mat" + (st.n.Observedm ?? "A"); v.Expected = "mat" + (st.n.Expectedm ?? "B"); }
      const alts: Alt[] = ["≠", "<", ">"];
      let out = spec.run(v, alts[st.alt], !!st.pooled);
      let lines: [string, any][];
      if (!Array.isArray(out)) { out.after?.(); lines = out.lines; } else lines = out;
      for (const [k, x] of lines) if (typeof x === "number") { const key: Record<string, string> = { p: "p", z: "z", t: "t", df: "df", F: "F", "χ²": "chi2" }; if (key[k]) S.statv[key[k]] = x; }
      fs.result = `<div class="tres"><h4>${esc(name.replace("(", ""))}</h4>${lines.map(([k, x]) => `<div><span>${esc(k)}</span>${x === "" ? "" : `<b>${k === "(" ? "" : k === ")" ? "" : "="}${esc(typeof x === "number" ? fmtReal(x) : /^-?[\d.e+-]+$/.test(String(x)) ? fmtReal(+x) : String(x))}</b>`}</div>`).join("")}</div>`;
      if (lines[0]?.[0] === "(") fs.result = fs.result.replace(/<div><span>\(<\/span><b>(.*?)<\/b><\/div><div><span>\)<\/span><b>(.*?)<\/b><\/div>/, `<div class="ci">(${"$1"}, ${"$2"})</div>`);
      fs.render(); app.save();
    } catch (e: any) { app.toast(`ERR:${e instanceof TIError ? e.kind : "DOMAIN"} — ${e.message}`); }
  };
  fs = new FormScreen(app, "test", name.replace("(", ""), () => {
    const f: Field[] = [];
    if (name === "χ²-Test") { f.push(matF("Observed", "A"), matF("Expected", "B")); }
    else if (name === "LinRegTTest") { f.push(toksF("Xlist"), toksF("Ylist"), toksF("Freq")); }
    else if (name === "ANOVA(") { f.push(toksF("Lists")); }
    else {
      if (spec.data) f.push({ kind: "choice", label: "Inpt:", options: ["Data", "Stats"], get: () => (st.data ? 0 : 1), set: i => (st.data = !i) });
      for (const k of spec.more ?? []) f.push(numF(k));
      if (spec.data && st.data) spec.data.forEach(k => f.push(toksF(k)));
      else spec.stats.forEach(k => f.push(numF(k)));
    }
    if (spec.cl) f.push(numF("C-Level"));
    if (altSym || name === "LinRegTTest") f.push({ kind: "choice", label: `${altSym ?? "β&ρ"}:`, options: altSym === "μ1" ? ["≠μ2", "<μ2", ">μ2"] : altSym === "p1" ? ["≠p2", "<p2", ">p2"] : altSym === "σ1" ? ["≠σ2", "<σ2", ">σ2"] : altSym === "prop" ? ["≠p0", "<p0", ">p0"] : ["≠", "<", ">"], get: () => st.alt, set: i => (st.alt = i) });
    if (spec.pooled) f.push({ kind: "choice", label: "Pooled:", options: ["No", "Yes"], get: () => st.pooled, set: i => (st.pooled = i) });
    f.push({ kind: "button", label: "Calculate", run: calc });
    return f;
  });
  return fs;
}

/* ---------- CATALOG ---------- */
const CAT_EXTRA = ["1-Var Stats ", "2-Var Stats ", "ClrAllLists", "ClrHome", "FnOff ", "FnOn ", "PlotsOff ", "PlotsOn "];
export class Catalog implements Screen {
  id = "catalog"; title = "CATALOG"; el = document.createElement("div");
  items: string[]; sel = 0; target: Screen | null = null;
  constructor(public app: App, words: string[]) {
    this.el.className = "screen catalog";
    this.items = [...new Set([...words, ...COMMANDS, ...CAT_EXTRA])].filter(w => w.trim().length > 1 || /[a-zA-Zπθ!]/.test(w))
      .sort((a, b) => key(a).localeCompare(key(b)));
    this.el.addEventListener("click", e => { const li = (e.target as HTMLElement).closest("[data-i]") as HTMLElement | null; if (li) { this.sel = +li.dataset.i!; this.pick(); } });
  }
  open(from: Screen) { this.target = from === this ? this.target : from; this.app.open(this.id); }
  show() { this.render(); }
  render() {
    this.el.innerHTML = `<p class="chint">Press a letter key (ALPHA is already on) to jump. Tap to paste.</p><ol>${this.items.map((w, i) => `<li data-i="${i}" class="${i === this.sel ? "sel" : ""}">${esc(label(w).trim() || w)}</li>`).join("")}</ol>`;
    (this.el.querySelector(".sel") as HTMLElement | null)?.scrollIntoView({ block: "nearest" });
    this.app.alpha = true; this.app.renderMods();
  }
  hide() { this.app.alpha = false; this.app.alock = false; this.app.renderMods(); }
  pick() {
    const t = this.items[this.sel]; const tg = this.target && this.target !== this ? this.target : this.app.screens.get("home")!;
    this.hide(); this.app.insertTo(tg, [t]);
  }
  insert(t: Tok[]) {
    const ch = label(t[0] ?? "").trim().toUpperCase();
    if (!ch) return;
    const i = this.items.findIndex(w => key(w).toUpperCase().startsWith(ch));
    if (i >= 0) { this.sel = i; this.render(); }
    this.app.alpha = true; this.app.renderMods();
  }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    switch (a.cmd) {
      case "UP": this.sel = Math.max(0, this.sel - 1); this.render(); return true;
      case "DOWN": this.sel = Math.min(this.items.length - 1, this.sel + 1); this.render(); return true;
      case "ENTER": this.pick(); return true;
      case "CLEAR": this.hide(); this.app.quit(); return true;
      case "LEFT": case "RIGHT": case "DEL": return true;
    }
    return false;
  }
}
const key = (w: string) => { const s = label(w).trim().replace(/^Σ/, "S").replace(/^χ/, "C").replace(/^Δ/, "D").replace(/^[^A-Za-z0-9]+/, ""); return (s ? s : "~" + w).toLowerCase(); };
export { show };
