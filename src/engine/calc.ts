// BP-83 calculator core: state, TI-token → math.js translation, evaluation and number formatting.
import { create, all } from "mathjs";
import { Tok, mjs, varName, tokenize, sub, strText } from "./tokens";
import { installStatFns } from "./stats";
import { installFinanceFns } from "./finance";
import { installMatrixFns } from "./matrix";

export const math: any = create(all, { matrix: "Array", number: "number" });
const M0: any = create(all); // untouched copies of functions we override

/* ===================== state ===================== */
export type Mode = {
  notation: "Normal" | "Sci" | "Eng"; float: number; angle: "Radian" | "Degree";
  graph: "Func" | "Par" | "Pol" | "Seq"; connected: boolean; complex: "Real" | "a+bi" | "re^θi";
};
export type FuncRow = { toks: Tok[]; on: boolean };
export type ParRow = { x: Tok[]; y: Tok[]; on: boolean };
export type SeqRow = { toks: Tok[]; init: Tok[]; on: boolean };
export type Plot = { on: boolean; type: "scatter" | "xyline" | "hist" | "modbox" | "box" | "normprob"; xl: string; yl: string; freq: string; mark: "□" | "+" | "·" };

const TAU = 2 * Math.PI;
export function defaultWindow() {
  return { Xmin: -10, Xmax: 10, Xscl: 1, Ymin: -10, Ymax: 10, Yscl: 1, Xres: 1, Tmin: 0, Tmax: TAU, Tstep: Math.PI / 24,
    thetamin: 0, thetamax: TAU, thetastep: Math.PI / 24, nMin: 1, nMax: 10, PlotStart: 1, PlotStep: 1, TblStart: 0, dTbl: 1 };
}
const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").concat("theta");

export const S = {
  vars: Object.fromEntries(letters.map(l => [l, 0])) as Record<string, any>,
  lists: { L1: [], L2: [], L3: [], L4: [], L5: [], L6: [] } as Record<string, number[]>,
  mats: {} as Record<string, number[][]>,
  win: defaultWindow(),
  mode: { notation: "Normal", float: -1, angle: "Radian", graph: "Func", connected: true, complex: "Real" } as Mode,
  fmt: { grid: false, axes: true, labels: false, coords: true, roots: false, inter: true },
  func: Array.from({ length: 10 }, () => ({ toks: [], on: true })) as FuncRow[],
  par: Array.from({ length: 6 }, () => ({ x: [], y: [], on: true })) as ParRow[],
  pol: Array.from({ length: 6 }, () => ({ toks: [], on: true })) as FuncRow[],
  seq: { u: { toks: [], init: [], on: true }, v: { toks: [], init: [], on: true }, w: { toks: [], init: [], on: true } } as Record<string, SeqRow>,
  plots: [1, 2, 3].map(() => ({ on: false, type: "scatter", xl: "L1", yl: "L2", freq: "1", mark: "□" })) as Plot[],
  statv: {} as Record<string, number>,
  regEq: "" as string,
  tvm: { N: 0, I: 0, PV: 0, PMT: 0, FV: 0, PY: 1, CY: 1, begin: false },
  Ans: 0 as any,
  sliders: {} as Record<string, { min: number; max: number }>,
  solverEqn: [] as Tok[],
  draw: [] as any[],
  strs: {} as Record<string, string>,
  progs: {} as Record<string, Tok[][]>,
  /** built-in programs already installed once (so a deleted one stays deleted) */
  seeded: [] as string[],
  pics: {} as Record<number, any[]>,
  gdbs: {} as Record<number, any>,
};
/** pxl-Test( asks the graph screen; it installs the real test when it starts */
export const hooks = { pxlTest: (_r: number, _c: number) => 0, getKey: () => 0 };

/* ===================== errors ===================== */
export class TIError extends Error { constructor(public kind: string, msg?: string) { super(msg || kind); } }
const err = (k: string, m?: string) => new TIError(k, m);

function classify(e: any): TIError {
  if (e instanceof TIError) return e;
  const m = String(e?.message || e);
  if (/Dimension mismatch|Matrix must be square|size/i.test(m)) return err("DIM MISMATCH", m);
  if (/Index out of range/i.test(m)) return err("INVALID DIM", m);
  if (/Undefined (symbol|function)/i.test(m)) return err("UNDEFINED", m);
  if (/Unexpected|Parenthesis|Value expected|Unexpected end|Syntax/i.test(m)) return err("SYNTAX", m);
  if (/Cannot convert|Unexpected type|TypeError/i.test(m)) return err("DATA TYPE", m);
  if (/singular|Cannot calculate inverse/i.test(m)) return err("SINGULAR MAT", m);
  return err("DOMAIN", m);
}

/* ===================== list broadcasting & helpers ===================== */
export const isArr = Array.isArray;
export const is2D = (v: any) => isArr(v) && v.length > 0 && isArr(v[0]);
export function num(v: any): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v && typeof v.re === "number") { if (Math.abs(v.im) > 1e-12 * Math.max(1, Math.abs(v.re))) throw err("DATA TYPE", "Complex value"); return v.re; }
  if (isArr(v)) throw err("DATA TYPE", "Expected a number, got a list");
  throw err("DATA TYPE", "Expected a number");
}
export function list(v: any): number[] {
  if (isArr(v) && !is2D(v)) return v.map(num);
  if (typeof v === "number") return [v];
  throw err("DATA TYPE", "Expected a list");
}
/** map a scalar function over list arguments (any argument may be a list; lists must match) */
export function lift(f: (...a: any[]) => any, nArr = 99) {
  const g = (...a: any[]) => {
    const li = a.findIndex((x, k) => k < nArr && isArr(x));
    if (li < 0) return f(...a);
    const n = a[li].length;
    for (let k = 0; k < Math.min(a.length, nArr); k++) if (isArr(a[k]) && a[k].length !== n) throw err("DIM MISMATCH");
    return a[li].map((_: any, i: number) => g(...a.map((x, k) => (k < nArr && isArr(x) ? x[i] : x))));
  };
  return g;
}

/* ===================== angle-aware functions ===================== */
const isDeg = () => S.mode.angle === "Degree";
const toRad = (x: any) => (isDeg() && typeof x === "number" ? x * Math.PI / 180 : x);
const fromRad = (x: any) => (isDeg() && typeof x === "number" ? x * 180 / Math.PI : x);
function realOrCx(f: string, x: any) { const r = M0[f](x); return r; }
const trig = (f: string) => lift((x: any) => realOrCx(f, toRad(x)));
const itrig = (f: string) => lift((x: any) => {
  const r = M0[f](x);
  return typeof r === "number" ? fromRad(r) : r;
});

let CUR: any = {}; // scope object of the evaluation in progress (for raw-argument functions)
export function run(code: any, sc: any) { const prev = CUR; CUR = sc; try { return code.evaluate(sc); } finally { CUR = prev; } }

/** raw-argument helper: evaluate `node` as a function of `name` */
function rawFn(node: any, nameNode: any) {
  const name = nameNode.name;
  if (!nameNode.isSymbolNode) throw err("SYNTAX", "Expected a variable");
  const code = node.compile();
  const sc = { ...CUR };
  return (v: number) => { sc[name] = v; return num(run(code, sc)); };
}
function rawVal(node: any) { return run(node.compile(), CUR); }

/* numeric routines */
export function integrate(f: (x: number) => number, a: number, b: number, tol = 1e-10): number {
  if (a === b) return 0;
  if (a > b) return -integrate(f, b, a, tol);
  const xk = [0.991455371120813, 0.949107912342759, 0.864864423359769, 0.741531185599394, 0.586087235467691, 0.405845151377397, 0.207784955007898, 0];
  const wk = [0.022935322010529, 0.063092092629979, 0.104790010322250, 0.140653259715525, 0.169004726639267, 0.190350578064785, 0.204432940075298, 0.209482141084728];
  const wg = [0.129484966168870, 0.279705391489277, 0.381830050505119, 0.417959183673469];
  let evals = 0;
  const gk = (a: number, b: number) => {
    const c = (a + b) / 2, h = (b - a) / 2;
    let K = wk[7] * f(c), G = wg[3] * f(c);
    for (let i = 0; i < 7; i++) {
      const d = h * xk[i], s = f(c - d) + f(c + d);
      K += wk[i] * s; if (i % 2 === 1) G += wg[(i - 1) / 2] * s;
    }
    evals += 15;
    return [K * h, Math.abs((K - G) * h)];
  };
  const rec = (a: number, b: number, tol: number, depth: number): number => {
    const [K, E] = gk(a, b);
    if (!isFinite(K)) throw err("DOMAIN", "The integral doesn't converge here");
    if (E <= tol || depth > 40 || evals > 60000) return K;
    const m = (a + b) / 2;
    return rec(a, m, tol / 2, depth + 1) + rec(m, b, tol / 2, depth + 1);
  };
  return rec(a, b, Math.max(tol, 1e-12), 0);
}
export function minimize(f: (x: number) => number, a: number, b: number): number {
  if (a > b) [a, b] = [b, a];
  // coarse scan then golden section
  const N = 200; let bx = a, by = Infinity;
  for (let i = 0; i <= N; i++) { const x = a + (b - a) * i / N, y = f(x); if (y < by) { by = y; bx = x; } }
  let lo = Math.max(a, bx - (b - a) / N), hi = Math.min(b, bx + (b - a) / N);
  const g = (Math.sqrt(5) - 1) / 2;
  let c = hi - g * (hi - lo), d = lo + g * (hi - lo), fc = f(c), fd = f(d);
  for (let k = 0; k < 120; k++) {
    if (fc < fd) { hi = d; d = c; fd = fc; c = hi - g * (hi - lo); fc = f(c); }
    else { lo = c; c = d; fc = fd; d = lo + g * (hi - lo); fd = f(d); }
  }
  return (lo + hi) / 2;
}
/** root of f near guess within [lo, hi] (secant, then bracketing bisection) */
export function solveRoot(f: (x: number) => number, guess: number, lo = -1e99, hi = 1e99): number {
  const ok = (x: number) => x >= lo && x <= hi;
  let x0 = guess, x1 = guess === 0 ? 1e-4 : guess * (1 + 1e-4);
  let f0 = f(x0), f1 = f(x1);
  for (let k = 0; k < 100; k++) {
    if (f1 === 0) return x1;
    if (!isFinite(f1) || !isFinite(f0)) break;
    // bracket? bisect
    if ((f0 < 0) !== (f1 < 0)) {
      let a = x0, b = x1, fa = f0;
      for (let j = 0; j < 200; j++) { const m = (a + b) / 2, fm = f(m); if (fm === 0 || Math.abs(b - a) < 1e-15 * Math.max(1, Math.abs(m))) return m; if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; }
      return (a + b) / 2;
    }
    const d = f1 - f0; if (d === 0) break;
    let x2 = x1 - f1 * (x1 - x0) / d;
    if (!ok(x2)) x2 = Math.min(hi, Math.max(lo, x2));
    x0 = x1; f0 = f1; x1 = x2; f1 = f(x1);
    if (Math.abs(x1 - x0) < 1e-14 * Math.max(1, Math.abs(x1)) && Math.abs(f1) < 1e-9) return x1;
  }
  // last resort: scan outward from the guess for a sign change
  const span = Math.max(1, Math.abs(guess));
  for (let r = 0.1 * span; r < 1e7 * span; r *= 1.6) {
    const a = Math.max(lo, guess - r), b = Math.min(hi, guess + r);
    const N = 40;
    let px = a, py = f(a);
    for (let i = 1; i <= N; i++) {
      const x = a + (b - a) * i / N, y = f(x);
      if (isFinite(py) && isFinite(y) && (py < 0) !== (y < 0)) return solveRoot(f, (px + x) / 2, px, x) ;
      px = x; py = y;
    }
  }
  throw err("NO SIGN CHNG", "No solution found near the guess");
}

/* ===================== install functions ===================== */
let rng = Math.random;
const randNorm1 = () => { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
const times = (n: any, f: () => number) => (n === undefined ? f() : Array.from({ length: num(n) }, f));

const fns: Record<string, any> = {
  sin: trig("sin"), cos: trig("cos"), tan: trig("tan"),
  sec: trig("sec"), csc: trig("csc"), cot: trig("cot"),
  asin: itrig("asin"), acos: itrig("acos"), atan: itrig("atan"),
  sinh: lift((x: any) => M0.sinh(x)), cosh: lift((x: any) => M0.cosh(x)), tanh: lift((x: any) => M0.tanh(x)),
  asinh: lift((x: any) => M0.asinh(x)), acosh: lift((x: any) => M0.acosh(x)), atanh: lift((x: any) => M0.atanh(x)),
  ln: lift((x: any) => M0.log(x)),
  log: lift((x: any, b?: any) => (b === undefined ? M0.log10(x) : M0.log(x, b))),
  sqrt: lift((x: any) => M0.sqrt(x)), cbrt: lift((x: any) => (typeof x === "number" ? Math.cbrt(x) : M0.cbrt(x))),
  nthRoot: lift((x: any, n: any) => { x = num(x); n = num(n); if (x < 0 && Math.abs(n % 2) === 1) return -Math.pow(-x, 1 / n); return M0.pow(x, 1 / n); }),
  abs: lift((x: any) => M0.abs(x)),
  round: lift((x: any, d: any = 9) => { const k = Math.pow(10, num(d)); return Math.round(num(x) * k) / k; }),
  iPart: lift((x: any) => Math.trunc(num(x))), fPart: lift((x: any) => { x = num(x); return x - Math.trunc(x); }),
  int: lift((x: any) => Math.floor(num(x))),
  mod: lift((a: any, b: any) => { a = num(a); b = num(b); if (b === 0) return a; return a - b * Math.floor(a / b); }),
  min: (a: any, b?: any) => (b === undefined ? Math.min(...list(a)) : lift((x: any, y: any) => Math.min(num(x), num(y)))(a, b)),
  max: (a: any, b?: any) => (b === undefined ? Math.max(...list(a)) : lift((x: any, y: any) => Math.max(num(x), num(y)))(a, b)),
  lcm: lift((a: any, b: any) => M0.lcm(num(a), num(b))), gcd: lift((a: any, b: any) => M0.gcd(num(a), num(b))),
  nCr: lift((n: any, r: any) => { n = num(n); r = num(r); if (r < 0 || r > n) return 0; return Math.round(M0.combinations(n, r)); }),
  nPr: lift((n: any, r: any) => { n = num(n); r = num(r); if (r < 0 || r > n) return 0; return Math.round(M0.permutations(n, r)); }),
  conj: lift((x: any) => M0.conj(x)), real: lift((x: any) => M0.re(x)), imag: lift((x: any) => M0.im(x)),
  angle: lift((x: any) => fromRad(M0.arg(x))),
  rand: (n?: any) => times(n, rng),
  randInt: (lo: any, hi: any, n?: any) => times(n, () => { const a = Math.ceil(Math.min(num(lo), num(hi))), b = Math.floor(Math.max(num(lo), num(hi))); return a + Math.floor(rng() * (b - a + 1)); }),
  randNorm: (mu: any, s: any, n?: any) => times(n, () => num(mu) + num(s) * randNorm1()),
  randBin: (n: any, p: any, k?: any) => times(k, () => { let c = 0; for (let i = 0; i < num(n); i++) if (rng() < num(p)) c++; return c; }),
  RtoPr: lift((x: any, y: any) => Math.hypot(num(x), num(y))),
  RtoPtheta: lift((x: any, y: any) => fromRad(Math.atan2(num(y), num(x)))),
  PtoRx: lift((r: any, t: any) => num(r) * Math.cos(num(toRad(t)))),
  PtoRy: lift((r: any, t: any) => num(r) * Math.sin(num(toRad(t)))),
  not: lift((x: any) => (num(x) === 0 ? 1 : 0)),
  // strings
  tadd: (a: any, b: any) => { if (typeof a === "string" || typeof b === "string") { if (typeof a !== "string" || typeof b !== "string") throw err("DATA TYPE", "Only a string can be added to a string."); return a + b; } return M0.add(a, b); },
  teq: (a: any, b: any) => (typeof a === "string" || typeof b === "string" ? (a === b ? 1 : 0) : M0.equal(a, b)),
  tneq: (a: any, b: any) => (typeof a === "string" || typeof b === "string" ? (a !== b ? 1 : 0) : M0.unequal(a, b)),
  tsub: (s: any, b: any, n: any) => {
    if (typeof s !== "string") throw err("DATA TYPE", "sub( needs a string: sub(string,begin,length).");
    const i = num(b), k = num(n);
    if (i < 1 || k < 0 || i + k - 1 > s.length || i !== Math.floor(i) || k !== Math.floor(k)) throw err("DOMAIN", "sub( asks for characters outside the string.");
    return s.substr(i - 1, k);
  },
  tlength: (s: any) => { if (typeof s !== "string") throw err("DATA TYPE", "length( needs a string."); return s.length; },
  inString: (s: any, t: any, st: any = 1) => { if (typeof s !== "string" || typeof t !== "string") throw err("DATA TYPE", "inString( needs two strings."); return s.indexOf(t, num(st) - 1) + 1; },
  texpr: (s: any) => { if (typeof s !== "string") throw err("DATA TYPE", "expr( needs a string."); const r = evalToks(tokenize(s)); return r.value; },
  getKey: () => hooks.getKey(),
  pxlTest: (r: any, c: any) => {
    const R = num(r), Cc = num(c);
    if (R !== Math.floor(R) || Cc !== Math.floor(Cc) || R < 0 || R > 62 || Cc < 0 || Cc > 94) throw err("DOMAIN", "pxl-Test( takes a row 0–62 and a column 0–94.");
    return hooks.pxlTest(R, Cc);
  },
  // list functions
  dim: (v: any) => (is2D(v) ? [v.length, v[0].length] : list(v).length),
  cumSum: (v: any) => { if (is2D(v)) return v.map((r: any[], i: number) => r.map((_, j) => v.slice(0, i + 1).reduce((s: number, rr: any[]) => s + rr[j], 0))); let s = 0; return list(v).map(x => (s += x)); },
  deltaList: (v: any) => { const l = list(v); return l.slice(1).map((x, i) => x - l[i]); },
  augment: (a: any, b: any) => (is2D(a) ? a.map((r: any[], i: number) => r.concat(b[i])) : list(a).concat(list(b))),
  listToMatr: (...ls: any[]) => { const L = ls.map(list), n = Math.max(...L.map(l => l.length)); return Array.from({ length: n }, (_, i) => L.map(l => l[i] ?? 0)); },
  matrToList: (m: any, c?: any) => (c === undefined ? m[0].map((_: any, j: number) => m.map((r: any[]) => r[j])) : m.map((r: any[]) => r[num(c) - 1])),
  sum: (v: any, a?: any, b?: any) => { const l = list(v).slice(a ? num(a) - 1 : 0, b ? num(b) : undefined); return l.reduce((s, x) => s + x, 0); },
  prod: (v: any, a?: any, b?: any) => { const l = list(v).slice(a ? num(a) - 1 : 0, b ? num(b) : undefined); return l.reduce((s, x) => s * x, 1); },
  listGet: (l: any, i: any) => { const k = num(i); if (!isArr(l) || k < 1 || k > l.length || k !== Math.floor(k)) throw err("INVALID DIM"); return l[k - 1]; },
  matGet: (m: any, i: any, j: any) => { const a = num(i), b = num(j); if (!is2D(m) || a < 1 || b < 1 || a > m.length || b > m[0].length) throw err("INVALID DIM"); return m[a - 1][b - 1]; },
  // operators that understand lists vs. matrices like the TI-83
  tmul: (a: any, b: any) => { if (is2D(a) && is2D(b)) return M0.multiply(a, b); if (isArr(a) || isArr(b)) { if (is2D(a) || is2D(b)) return M0.multiply(a, b); return lift((x: any, y: any) => M0.multiply(x, y))(a, b); } return M0.multiply(a, b); },
  tdiv: (a: any, b: any) => { if (isArr(a) || isArr(b)) { if (is2D(b)) throw err("DATA TYPE"); if (is2D(a)) return M0.divide(a, b); return lift((x: any, y: any) => tdivS(x, y))(a, b); } return tdivS(a, b); },
  tpow: (a: any, b: any) => { if (is2D(a)) { const n = num(b); if (n === -1) return M0.inv(a); if (n === 0) return M0.identity(a.length).toArray ? M0.identity(a.length).toArray() : M0.identity(a.length); if (n < 0 || n !== Math.floor(n)) throw err("DOMAIN"); return M0.pow(a, n); } if (isArr(a) || isArr(b)) return lift((x: any, y: any) => powS(x, y))(a, b); return powS(a, b); },
  tfact: lift((x: any) => { x = num(x); if (x < 0 || (x !== Math.floor(x) && 2 * x !== Math.floor(2 * x))) throw err("DOMAIN"); return M0.gamma(x + 1); }),
};
function tdivS(a: any, b: any) { if (typeof b === "number" && b === 0 && typeof a === "number") throw err("DIVIDE BY 0"); return M0.divide(a, b); }
function powS(a: any, b: any) {
  if (typeof a === "number" && typeof b === "number") {
    if (a === 0 && b < 0) throw err("DIVIDE BY 0");
    if (a < 0 && b !== Math.floor(b)) {
      // real odd roots like (-8)^(1/3)
      const inv = 1 / b, r = Math.round(inv);
      if (Math.abs(inv - r) < 1e-12 && Math.abs(r % 2) === 1) return -Math.pow(-a, b);
      return M0.pow(M0.complex(a, 0), b);
    }
    return Math.pow(a, b);
  }
  return M0.pow(a, b);
}

// raw-argument functions: their first argument is an expression in a named variable
const raw: Record<string, any> = {
  nDeriv(args: any[]) { const f = rawFn(args[0], args[1]); const x = num(rawVal(args[2])), h = args[3] ? num(rawVal(args[3])) : 1e-3; return (f(x + h) - f(x - h)) / (2 * h); },
  fnInt(args: any[]) { const f = rawFn(args[0], args[1]); return integrate(f, num(rawVal(args[2])), num(rawVal(args[3])), args[4] ? num(rawVal(args[4])) : 1e-10); },
  fMin(args: any[]) { const f = rawFn(args[0], args[1]); return minimize(f, num(rawVal(args[2])), num(rawVal(args[3]))); },
  fMax(args: any[]) { const f = rawFn(args[0], args[1]); return minimize(x => -f(x), num(rawVal(args[2])), num(rawVal(args[3]))); },
  seq(args: any[]) {
    const name = args[1].name, code = args[0].compile(), sc = { ...CUR };
    const a = num(rawVal(args[2])), b = num(rawVal(args[3])), st = args[4] ? num(rawVal(args[4])) : 1;
    if (st === 0 || (b - a) / st > 999) throw err("INVALID DIM");
    const out = []; for (let v = a; st > 0 ? v <= b + 1e-12 : v >= b - 1e-12; v += st) { sc[name] = v; out.push(num(run(code, sc))); }
    return out;
  },
  solve(args: any[]) {
    const f = rawFn(args[0], args[1]); const g = num(rawVal(args[2]));
    let lo = -1e99, hi = 1e99; if (args[3]) { const b = list(rawVal(args[3])); lo = b[0]; hi = b[1]; }
    return solveRoot(f, g, lo, hi);
  },
  SortA(args: any[]) { return sortNamed(args, 1); },
  SortD(args: any[]) { return sortNamed(args, -1); },
  Fill(args: any[]) { const v = num(rawVal(args[0])); const n = args[1].name; const l = S.lists[n] ?? CUR[n]; if (!isArr(l)) throw err("DATA TYPE"); storeTo(n, l.map(() => v)); return undefinedResult; },
};
const undefinedResult = { done: true };
function sortNamed(args: any[], dir: number) {
  const names = args.map(a => a.name);
  const ls = names.map(n => list(S.lists[n] ?? CUR[n]));
  const idx = ls[0].map((_, i) => i).sort((a, b) => dir * (ls[0][a] - ls[0][b]));
  names.forEach((n, k) => storeTo(n, idx.map(i => ls[k][i])));
  return undefinedResult;
}
for (const [k, f] of Object.entries(raw)) (f as any).rawArgs = true;

math.import({ ...fns, ...raw }, { override: true });
installStatFns(math, { lift, num, list, err });
installFinanceFns(math, { num, list, err, S, solveRoot });
installMatrixFns(math, { num, err, rng: () => rng() });

/* ===================== Y= functions in scope ===================== */
type Compiled = { code: any; src: string; kind: "explicit" | "implicit" | "modular"; usesY: boolean; syms: string[]; err?: string; mod?: any };
const compileCache = new Map<string, Compiled>();
let yDepth = 0;
function yFunc(toks: () => Tok[], argName: string) {
  return (x?: any) => {
    const t = toks(); if (!t.length) throw err("UNDEFINED", "That Y= function is empty");
    if (++yDepth > 12) { yDepth = 0; throw err("RECURSION", "A function refers to itself"); }
    try {
      const c = compileGraph(t);
      if (c.err || c.kind !== "explicit") throw err("INVALID", c.err || "Not a function");
      const sc = { ...CUR, [argName]: x === undefined ? CUR[argName] : x };
      return isArr(x) ? x.map((xi: any) => run(c.code, { ...sc, [argName]: xi })) : run(c.code, sc);
    } finally { yDepth--; }
  };
}
function seqFunc(name: "u" | "v" | "w") {
  return (n?: any) => {
    const nn = num(n === undefined ? CUR.n : n);
    return seqValue(name, nn);
  };
}
const seqMemo = new Map<string, Map<number, number>>();
export function seqReset() { seqMemo.clear(); }
export function seqValue(name: string, n: number): number {
  const row = S.seq[name], nMin = S.win.nMin;
  if (!row.toks.length) throw err("UNDEFINED");
  if (n !== Math.floor(n) || n < nMin) return NaN;
  const key = name + "|" + row.toks.join("") + "|" + row.init.join("") + "|" + nMin;
  let memo = seqMemo.get(key); if (!memo) seqMemo.set(key, memo = new Map());
  if (memo.has(n)) return memo.get(n)!;
  const c = compileGraph(row.toks);
  if (c.err) throw err("SYNTAX", c.err);
  const initv = row.init.length ? evalToks(row.init).value : null;
  const initL = initv === null ? [] : isArr(initv) ? initv : [initv];
  // the sequence refers to u, v, w and other variables: make sure we evaluate in a full scope
  const base = CUR && typeof CUR.u === "function" ? CUR : scope();
  // iterate from nMin to avoid deep recursion
  let start = nMin; while (memo.has(start) && start < n) start++;
  for (let k = start; k <= n; k++) {
    if (memo.has(k)) continue;
    const back = k - nMin;
    let val: number;
    if (back < initL.length && usesRecursion(row.toks)) val = num(initL[initL.length - 1 - back]);
    else { try { val = num(run(c.code, { ...base, n: k })); } catch { val = NaN; } }
    memo.set(k, val);
  }
  return memo.get(n)!;
}
function usesRecursion(t: Tok[]) { return t.some(x => x === "u" || x === "v" || x === "w"); }

/* ===================== scope ===================== */
export function scope(): any {
  const sc: any = { ...S.vars, ...S.lists, Ans: S.Ans, ...S.win };
  for (const [k, v] of Object.entries(S.mats)) sc[k] = v;
  for (const [k, v] of Object.entries(S.statv)) sc[k] = v;
  for (const [k, v] of Object.entries(S.strs)) sc[k] = v;
  sc.tvmN = S.tvm.N; sc.tvmI = S.tvm.I; sc.tvmPV = S.tvm.PV; sc.tvmPMT = S.tvm.PMT; sc.tvmFV = S.tvm.FV; sc.tvmPY = S.tvm.PY; sc.tvmCY = S.tvm.CY;
  S.func.forEach((r, i) => { sc[`Y${(i + 1) % 10}`] = yFunc(() => S.func[i].toks, "X"); });
  S.par.forEach((r, i) => { sc[`X${i + 1}T`] = yFunc(() => S.par[i].x, "T"); sc[`Y${i + 1}T`] = yFunc(() => S.par[i].y, "T"); });
  S.pol.forEach((r, i) => { sc[`r${i + 1}`] = yFunc(() => S.pol[i].toks, "theta"); });
  sc.u = seqFunc("u"); sc.v = seqFunc("v"); sc.w = seqFunc("w");
  sc.n = S.statv.statn ?? 0;
  sc.unMin = 0; sc.vnMin = 0; sc.wnMin = 0;
  return sc;
}

/* ===================== translation ===================== */
const NUMTOK = /^[0-9.]$/;
const PREFIX_FN = (t: Tok) => t.endsWith("(") ;
const POSTFIX = new Set(["²", "³", "⁻¹", "ᵀ", "!", "°", "ʳ"]);
const INFIX: Record<string, string> = { " nCr ": "nCr", " nPr ": "nPr", "ˣ√": "xroot" };

function operandLeft(t: Tok[], i: number): number {
  let k = i - 1;
  while (k >= 0 && POSTFIX.has(t[k])) k--;
  if (k < 0) throw err("SYNTAX");
  if (t[k] === ")" || t[k] === "}" || t[k] === "]") {
    let d = 0;
    for (; k >= 0; k--) {
      if (t[k] === ")" || t[k] === "}" || t[k] === "]") d++;
      else if (t[k] === "(" || t[k] === "{" || t[k] === "[" || PREFIX_FN(t[k])) { d--; if (d === 0) break; }
    }
    return Math.max(0, k);
  }
  if (NUMTOK.test(t[k]) || t[k] === "ᴇ") { while (k > 0 && (NUMTOK.test(t[k - 1]) || t[k - 1] === "ᴇ")) k--; return k; }
  return k;
}
function operandRight(t: Tok[], i: number): number {
  let k = i + 1;
  while (k < t.length && (t[k] === "neg")) k++;
  if (k >= t.length) throw err("SYNTAX");
  if (t[k] === "(" || t[k] === "{" || t[k] === "[" || PREFIX_FN(t[k])) {
    let d = 0;
    for (; k < t.length; k++) {
      if (t[k] === "(" || t[k] === "{" || t[k] === "[" || PREFIX_FN(t[k])) d++;
      else if (t[k] === ")" || t[k] === "}" || t[k] === "]") { d--; if (d === 0) break; }
    }
    k++;
  } else if (NUMTOK.test(t[k]) || t[k] === "ᴇ") { while (k < t.length && (NUMTOK.test(t[k]) || t[k] === "ᴇ" || (t[k] === "neg" && t[k - 1] === "ᴇ"))) k++; }
  else k++;
  while (k < t.length && POSTFIX.has(t[k])) k++;
  return k;
}
function rewriteInfix(t: Tok[]): Tok[] {
  for (;;) {
    const i = t.findIndex(x => x in INFIX);
    if (i < 0) return t;
    const fn = INFIX[t[i]], a = operandLeft(t, i), b = operandRight(t, i);
    const L = t.slice(a, i), R = t.slice(i + 1, b);
    const call = fn === "xroot" ? ["nthRoot(", ...R, ",", ...L, ")"] : [`${fn}(`, ...L, ",", ...R, ")"];
    t = [...t.slice(0, a), ...call, ...t.slice(b)];
  }
}

/** tokens -> math.js source. ctx "home" turns = into ==; ctx "graph" keeps = for equations. */
export function translate(toks: Tok[], ctx: "home" | "graph" = "home"): string {
  let t = rewriteInfix([...toks]);
  // auto-close: TI lets you omit closing parentheses
  let s = "", prevNum = false;
  for (let i = 0; i < t.length; i++) {
    const k = t[i];
    if (k === "\"") {
      let j = i + 1; while (j < t.length && t[j] !== "\"") j++;
      s += " " + JSON.stringify(strText(t.slice(i + 1, j))); i = j; prevNum = false; continue;
    }
    if (NUMTOK.test(k)) { s += (prevNum ? "" : " ") + k; prevNum = true; continue; }
    if (k === "ᴇ") { s += prevNum ? "e" : " 1e"; prevNum = true; if (t[i + 1] === "neg") { s += "-"; i++; } continue; }
    prevNum = false;
    let m: string;
    if (k === "=") m = ctx === "home" ? "==" : "=";
    else if (k === "°") m = isDeg() ? "" : "*(pi/180)";
    else if (k === "ʳ") m = isDeg() ? "*(180/pi)" : "";
    else if (k === "!") m = "!";
    else m = mjs(k);
    s += " " + m;
  }
  // TI lets you leave parentheses open: close whatever is still open
  const stack: string[] = [];
  for (const ch of s) { if (ch === "(" || ch === "[") stack.push(ch); else if (ch === ")" || ch === "]") stack.pop(); }
  while (stack.length) s += stack.pop() === "(" ? ")" : "]";
  // TI matrix literal [[1,2][3,4]] -> [[1,2],[3,4]]
  s = s.replace(/\]\s*\[/g, "],[");
  return s.trim();
}

/* ===================== parse + transform ===================== */
const VARSET = new Set(letters);
const CONST1 = new Set(["pi", "e", "i"]);
const NOARG = new Set(["getKey", "rand", "tvm_Pmt", "tvm_I", "tvm_PV", "tvm_N", "tvm_FV"]);
const YFN = /^(Y[0-9]|r[1-6]|X[1-6]T|Y[1-6]T|u|v|w)$/;
const YARG: Record<string, string> = { Y: "X", r: "theta", X: "T", u: "n", v: "n", w: "n" };
const LIST = /^L[1-6]$/, MAT = /^mat[A-J]$/;
const OPMAP: Record<string, string> = { multiply: "tmul", divide: "tdiv", pow: "tpow", factorial: "tfact", add: "tadd", equal: "teq", unequal: "tneq" };

export function parseExpr(src: string): any {
  const { SymbolNode, OperatorNode, FunctionNode, ConstantNode } = math;
  const node = math.parse(src);
  return node.transform(function tf(n: any, path: string, parent: any): any {
    if (n.isAssignmentNode || n.isFunctionAssignmentNode) throw err("SYNTAX", "Use → to store a value");
    if (n.isOperatorNode && OPMAP[n.fn]) {
      return new FunctionNode(new SymbolNode(OPMAP[n.fn]), n.args.map((a: any) => a.transform(tf)));
    }
    if (n.isFunctionNode) {
      const name = n.fn && n.fn.name;
      const args = n.args.map((a: any) => a.transform(tf));
      if (VARSET.has(name) || CONST1.has(name) || /^reg|^stat|^tvm[A-Z]/.test(name) || (name in S.win)) {
        // A(2) on a TI means A*2
        if (args.length !== 1) throw err("SYNTAX", `${name} isn't a function`);
        const prod = args[0];
        return new FunctionNode(new SymbolNode("tmul"), [new SymbolNode(name), prod]);
      }
      if (LIST.test(name) && args.length === 1) return new FunctionNode(new SymbolNode("listGet"), [new SymbolNode(name), args[0]]);
      if (MAT.test(name) && args.length === 2) return new FunctionNode(new SymbolNode("matGet"), [new SymbolNode(name), ...args]);
      if (n.fn.rawArgs || (math[name] && math[name].rawArgs)) return new FunctionNode(new SymbolNode(name), n.args.map((a: any) => a.transform(tf)));
      return new FunctionNode(new SymbolNode(name), args);
    }
    if (n.isSymbolNode && !(parent && parent.isFunctionNode && path === "fn")) {
      if (YFN.test(n.name)) return new FunctionNode(new SymbolNode(n.name), [new SymbolNode(YARG[n.name[0]])]);
      if (NOARG.has(n.name)) return new FunctionNode(new SymbolNode(n.name), []);
      // multi-letter run like "AB" that slipped through as one symbol -> A*B
      if (/^[A-Z]{2,}$/.test(n.name) && !(n.name in S.win) && !(n.name in math)) return n.name.split("").map((c: string) => new SymbolNode(c)).reduce((a: any, b: any) => new FunctionNode(new SymbolNode("tmul"), [a, b]));
    }
    return n;
  });
}

/* ===================== evaluate an entry ===================== */
export type Result = { value: any; display?: "frac" | "dec" | "dms" | "rect" | "polar"; stored?: string; text?: string[] };

const STORE_WIN = new Set(Object.keys(defaultWindow()));
export function storeTo(name: string, v: any) {
  if (VARSET.has(name)) { if (isArr(v)) throw err("DATA TYPE"); S.vars[name] = v; return; }
  if (LIST.test(name)) { S.lists[name] = list(v); return; }
  if (MAT.test(name)) { if (!is2D(v)) throw err("DATA TYPE"); S.mats[name] = v; return; }
  if (/^Str[0-9]$/.test(name)) { if (typeof v !== "string") throw err("DATA TYPE", "Only text can be stored in a string variable."); S.strs[name] = v; return; }
  if (STORE_WIN.has(name)) { (S.win as any)[name] = num(v); return; }
  const tv: Record<string, string> = { tvmN: "N", tvmI: "I", tvmPV: "PV", tvmPMT: "PMT", tvmFV: "FV", tvmPY: "PY", tvmCY: "CY" };
  if (tv[name]) { (S.tvm as any)[tv[name]] = num(v); return; }
  throw err("SYNTAX", "Can't store to that");
}

/** 5→L1(3) and 5→[A](2,1); a list may grow by one element, like on the TI-83 */
function storeElement(name: string, idx: number[], v: any) {
  const x = num(v);
  if (/^L[1-6]$/.test(name)) {
    const L = [...S.lists[name]], i = idx[0];
    if (idx.length !== 1 || i > L.length + 1) throw err("INVALID DIM", `${name} has ${L.length} elements.`);
    L[i - 1] = x; S.lists[name] = L; return;
  }
  const m = S.mats[name]; if (!m) throw err("UNDEFINED", "That matrix doesn't exist yet. Set its size in MATRX ▸ EDIT.");
  const [r, c] = idx; if (idx.length !== 2 || r > m.length || c > m[0].length) throw err("INVALID DIM", `[${name.slice(3)}] is ${m.length}×${m[0].length}.`);
  const nm = m.map(row => [...row]); nm[r - 1][c - 1] = x; S.mats[name] = nm;
}
export function evalToks(toks: Tok[]): Result {
  // split on ':' (several statements on one line); the last one is the answer
  const parts: Tok[][] = [[]];
  for (const t of toks) if (t === ":") parts.push([]); else parts[parts.length - 1].push(t);
  let res: Result = { value: undefined };
  for (const p of parts) if (p.length) res = evalOne(p);
  return res;
}

// programs evaluate the same statements over and over: keep their compiled form
const codeCache = new Map<string, any>();
function evalOne(toks: Tok[]): Result {
  let t = [...toks], display: Result["display"];
  const POST: Record<string, Result["display"]> = { "►Frac": "frac", "►Dec": "dec", "►DMS": "dms", "►Rect": "rect", "►Polar": "polar" };
  let target: string | null = null, elemTarget: { name: string; idx: number[] } | null = null;
  const ai = t.lastIndexOf("→");
  if (ai >= 0) {
    const tt = t.slice(ai + 1); t = t.slice(0, ai);
    // an element: L1(3) or [A](2,1)
    const open = tt.indexOf("(");
    if (open > 0 && /^(L[1-6]|mat[A-J])$/.test(translate(tt.slice(0, open)).replace(/\s+/g, ""))) {
      const name = translate(tt.slice(0, open)).replace(/\s+/g, "");
      const inner = tt.slice(open + 1, tt[tt.length - 1] === ")" ? -1 : undefined);
      const parts: Tok[][] = [[]]; let d = 0;
      for (const x of inner) { if (x.endsWith("(") || x === "{" || x === "[") d++; if (x === ")" || x === "}" || x === "]") d--; if (x === "," && d === 0) parts.push([]); else parts[parts.length - 1].push(x); }
      elemTarget = { name, idx: parts.map(p => { const v = num(evalOne(p).value); if (v !== Math.floor(v) || v < 1) throw err("INVALID DIM", "An index must be a whole number from 1 up."); return v; }) };
    } else {
      const tn = translate(tt).replace(/\s+/g, "");
      if (!/^([A-Z]|theta|L[1-6]|mat[A-J]|Str[0-9]|tvm[A-Z]+|[A-Za-z]+)$/.test(tn)) throw err("SYNTAX", "Store to a letter, list or matrix");
      target = tn;
    }
  }
  if (t.length && POST[t[t.length - 1]]) { display = POST[t[t.length - 1]]; t = t.slice(0, -1); }
  if (!t.length) { if (target) throw err("SYNTAX"); t = ["Ans"]; }
  let v: any;
  try {
    const src = translate(t, "home");
    let code = codeCache.get(src);
    if (!code) { code = parseExpr(src).compile(); if (codeCache.size > 3000) codeCache.clear(); codeCache.set(src, code); }
    v = run(code, scope());
  } catch (e) { throw classify(e); }
  if (v && v.done) return { value: undefined, text: ["Done"] };
  if (typeof v === "function") throw err("SYNTAX", "That function needs arguments");
  if (typeof v === "boolean") v = v ? 1 : 0;
  if (isArr(v)) v = deepNum(v);
  checkReal(v);
  if (typeof v === "number" && !isFinite(v)) throw err(isNaN(v) ? "DOMAIN" : "OVERFLOW");
  if (target) storeTo(target, v);
  if (elemTarget) storeElement(elemTarget.name, elemTarget.idx, v);
  S.Ans = v;
  return { value: v, display, stored: target ?? undefined };
}
function deepNum(v: any): any { return isArr(v) ? v.map(deepNum) : typeof v === "boolean" ? (v ? 1 : 0) : v; }
function checkReal(v: any) {
  if (isArr(v)) return v.forEach(checkReal);
  if (v && typeof v.re === "number") {
    if (Math.abs(v.im) < 1e-13 * Math.max(1, Math.abs(v.re))) return;
    if (S.mode.complex === "Real") throw err("NONREAL ANS", "The answer isn't a real number. Switch MODE to a+bi to see it.");
  }
}

/* ===================== graph compile (Plotline semantics) ===================== */
function symsOf(node: any) {
  const syms = new Set<string>(); let usesX = false, usesY = false;
  node.traverse((n: any, path: string, parent: any) => {
    if (!n.isSymbolNode || (parent && parent.isFunctionNode && path === "fn")) return;
    if (n.name === "Y") usesY = true; else if (n.name === "X") usesX = true;
    else if (VARSET.has(n.name) && !["T", "theta"].includes(n.name)) syms.add(n.name);
  });
  return { syms, usesX, usesY };
}

/** Compile a Y= row: "expr" (y = f(X)), an equation in X and Y, or a congruence "... (mod p)". */
export function compileGraph(toks: Tok[]): Compiled {
  const key = toks.join("\u0001") + "|" + S.mode.angle;
  const hit = compileCache.get(key); if (hit) return hit;
  const out: Compiled = { code: null, src: "", kind: "explicit", usesY: false, syms: [] };
  try {
    let s = translate(toks, "graph");
    out.src = s;
    let modExpr: string | null = null;
    const m = s.match(/^(.*)\(mod\s+(.+?)\s*\)\s*$/);
    if (m && m[1].includes("=")) { s = m[1].trim(); modExpr = m[2]; }
    const parts = s.split(/(?<![<>=!])=(?!=)/);
    if (parts.length > 2) throw err("SYNTAX", "Use a single = sign.");
    if (modExpr !== null) {
      if (parts.length !== 2) throw err("SYNTAX", "Write the congruence with =, for example Y^2 = X^3 + 7 (mod 17).");
      const [l, r] = parts.map(x => x.trim());
      const L = parseExpr(l), R = parseExpr(r), P = parseExpr(modExpr), D = parseExpr(`(${l}) - (${r})`);
      const sl = symsOf(L), sr = symsOf(R), sp = symsOf(P);
      if (sp.usesX || sp.usesY) throw err("SYNTAX", "The modulus can't depend on X or Y.");
      let ySide = null, xSide = null;
      if (!sl.usesX && !sr.usesY) { ySide = L; xSide = R; } else if (!sl.usesY && !sr.usesX) { ySide = R; xSide = L; }
      Object.assign(out, { kind: "modular", code: D.compile(), syms: [...new Set([...sl.syms, ...sr.syms, ...sp.syms])].sort(),
        mod: { pC: P.compile(), lhsC: L.compile(), rhsC: R.compile(), ySideC: ySide && ySide.compile(), xSideC: xSide && xSide.compile(), isEC: l.replace(/\s/g, "") === "Y^2" } });
    } else {
      let expr = s, kind: Compiled["kind"] = "explicit";
      if (parts.length === 2) {
        const [l, r] = parts.map(x => x.trim());
        if (!l || !r) throw err("SYNTAX", "");
        if (/^Y$/.test(l.replace(/\s/g, ""))) expr = r; else { kind = "implicit"; expr = `(${l}) - (${r})`; }
      }
      const node = parseExpr(expr), sy = symsOf(node);
      if (kind === "explicit" && sy.usesY) throw err("SYNTAX", "To use Y, write an equation such as Y^2 = X^3 + AX + B.");
      Object.assign(out, { kind, code: node.compile(), usesY: sy.usesY, syms: [...sy.syms].sort() });
    }
  } catch (e: any) { out.err = e instanceof TIError ? e.message : "Check the syntax: " + String(e.message || e).replace(/\(char \d+\)/, "").trim(); }
  if (compileCache.size > 400) compileCache.clear();
  compileCache.set(key, out);
  return out;
}
export function clearCompileCache() { compileCache.clear(); seqReset(); }

/* ===================== formatting ===================== */
const SUP = (s: string) => s.replace(/-/g, "⁻");
export function fmtReal(x: number, mode: Mode = S.mode, maxDigits = 10): string {
  if (!isFinite(x)) return isNaN(x) ? "undef" : (x > 0 ? "∞" : "⁻∞");
  if (x === 0 || Math.abs(x) < 1e-99) return "0";
  const neg = x < 0, a = Math.abs(x);
  let e = Math.floor(Math.log10(a));
  let out: string;
  const fix = mode.float;
  const useSci = mode.notation !== "Normal" || a >= Math.pow(10, maxDigits) || (fix < 0 ? a < 1e-3 : a < Math.pow(10, -fix) / 2 && a < 1e-3);
  if (!useSci) {
    out = fix >= 0 ? a.toFixed(fix) : trimZeros(a.toPrecision(maxDigits));
    if (fix < 0 && out.length > maxDigits + 1 && out.includes(".")) out = trimZeros(a.toPrecision(maxDigits));
  } else {
    let m = a / Math.pow(10, e);
    if (mode.notation === "Eng") { const s = ((e % 3) + 3) % 3; e -= s; m = a / Math.pow(10, e); }
    let ms = fix >= 0 ? m.toFixed(fix) : trimZeros(m.toPrecision(maxDigits));
    if (parseFloat(ms) >= (mode.notation === "Eng" ? 1000 : 10)) { e += mode.notation === "Eng" ? 3 : 1; m = a / Math.pow(10, e); ms = fix >= 0 ? m.toFixed(fix) : trimZeros(m.toPrecision(maxDigits)); }
    out = ms + "ᴇ" + SUP(String(e));
  }
  out = out.replace(/^0\./, ".");
  return (neg ? "⁻" : "") + out;
}
function trimZeros(s: string) {
  if (s.includes("e")) { const [m, e] = s.split("e"); return trimZeros(m) + "e" + e; }
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}
export function fracOf(x: number): string | null {
  if (x === Math.floor(x)) return null;
  // continued fraction
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = x;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(b);
    [h1, h0] = [a * h1 + h0, h1]; [k1, k0] = [a * k1 + k0, k1];
    if (Math.abs(x - h1 / k1) < 1e-12 * Math.max(1, Math.abs(x))) break;
    b = 1 / (b - a); if (!isFinite(b)) break;
  }
  if (k1 > 9999 || Math.abs(x - h1 / k1) > 1e-10 * Math.max(1, Math.abs(x))) return null;
  return `${h1 < 0 ? "⁻" + -h1 : h1}/${k1}`;
}
function fmtDMS(x: number) {
  const neg = x < 0; x = Math.abs(x);
  const d = Math.floor(x), mf = (x - d) * 60, m = Math.floor(mf + 1e-9), s = (mf - m) * 60;
  return `${neg ? "⁻" : ""}${d}°${m}'${fmtReal(Math.round(s * 1e6) / 1e6)}"`;
}
export function fmtScalar(v: any, display?: Result["display"]): string {
  if (typeof v === "boolean") v = v ? 1 : 0;
  if (v && typeof v.re === "number") {
    const re = v.re, im = v.im;
    if (Math.abs(im) < 1e-13 * Math.max(1, Math.abs(re))) return fmtScalar(re, display);
    if (S.mode.complex === "re^θi" || display === "polar") {
      const r = Math.hypot(re, im), th = Math.atan2(im, re);
      return `${fmtReal(r)}e^(${fmtReal(isDeg() ? th * 180 / Math.PI : th)}i)`;
    }
    const f = (x: number) => (display === "frac" ? fracOf(x) ?? fmtReal(x) : fmtReal(x));
    const reS = Math.abs(re) < 1e-13 ? "" : f(re);
    let imS = f(Math.abs(im)); if (imS === "1") imS = "";
    return `${reS}${im < 0 ? "-" : reS ? "+" : ""}${imS}i`;
  }
  if (typeof v !== "number") return String(v);
  if (display === "frac") return fracOf(v) ?? fmtReal(v);
  if (display === "dms") return fmtDMS(v);
  return fmtReal(v);
}
/** format any result as display lines */
export function fmtValue(v: any, display?: Result["display"]): string[] {
  if (isArr(v)) {
    if (is2D(v)) {
      const cells = v.map((r: any[]) => r.map(x => fmtScalar(x, display)));
      const w = cells[0].map((_: any, j: number) => Math.max(...cells.map((r: string[]) => r[j].length)));
      return cells.map((r: string[], i: number) => (i === 0 ? "[[" : " [") + r.map((c, j) => c.padStart(w[j])).join(" ") + (i === cells.length - 1 ? "]]" : "]"));
    }
    return ["{" + v.map((x: any) => fmtScalar(x, display)).join(" ") + "}"];
  }
  if (v === undefined) return ["Done"];
  return [fmtScalar(v, display)];
}

export function setRng(f: () => number) { rng = f; }
export { tokenize, sub };
