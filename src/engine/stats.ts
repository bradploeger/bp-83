// Statistics: 1-Var/2-Var stats, regressions, distributions and the STAT TESTS menu.
import jStat from "jstat";
const J: any = (jStat as any).jStat ?? jStat;

export type Line = [string, string | number];
const BIG = 1e99;

/* ---------- distributions (TI argument order) ---------- */
const clampInf = (x: number) => (x <= -BIG ? -Infinity : x >= BIG ? Infinity : x);
export const D = {
  normalpdf: (x: number, m = 0, s = 1) => J.normal.pdf(x, m, s),
  normalcdf: (lo: number, hi: number, m = 0, s = 1) => J.normal.cdf(clampInf(hi), m, s) - J.normal.cdf(clampInf(lo), m, s),
  invNorm: (a: number, m = 0, s = 1) => J.normal.inv(a, m, s),
  tpdf: (x: number, df: number) => J.studentt.pdf(x, df),
  tcdf: (lo: number, hi: number, df: number) => tcdf1(clampInf(hi), df) - tcdf1(clampInf(lo), df),
  invT: (a: number, df: number) => J.studentt.inv(a, df),
  chi2pdf: (x: number, df: number) => (x < 0 ? 0 : J.chisquare.pdf(x, df)),
  chi2cdf: (lo: number, hi: number, df: number) => J.chisquare.cdf(Math.max(0, clampInf(hi)), df) - J.chisquare.cdf(Math.max(0, clampInf(lo)), df),
  Fpdf: (x: number, n: number, d: number) => (x < 0 ? 0 : J.centralF.pdf(x, n, d)),
  Fcdf: (lo: number, hi: number, n: number, d: number) => fcdf1(clampInf(hi), n, d) - fcdf1(clampInf(lo), n, d),
  binompdf: (n: number, p: number, x: number) => J.binomial.pdf(x, n, p),
  binomcdf: (n: number, p: number, x: number) => (x < 0 ? 0 : J.binomial.cdf(Math.floor(x), n, p)),
  poissonpdf: (m: number, x: number) => J.poisson.pdf(x, m),
  poissoncdf: (m: number, x: number) => (x < 0 ? 0 : J.poisson.cdf(Math.floor(x), m)),
  geometpdf: (p: number, x: number) => (x < 1 || x !== Math.floor(x) ? 0 : p * Math.pow(1 - p, x - 1)),
  geometcdf: (p: number, x: number) => (x < 1 ? 0 : 1 - Math.pow(1 - p, Math.floor(x))),
};
function tcdf1(x: number, df: number) { return x === Infinity ? 1 : x === -Infinity ? 0 : J.studentt.cdf(x, df); }
function fcdf1(x: number, n: number, d: number) { return x <= 0 ? 0 : x === Infinity ? 1 : J.centralF.cdf(x, n, d); }

/* ---------- data helpers ---------- */
function weights(xs: number[], fs?: number[] | number) {
  const f = Array.isArray(fs) ? fs : xs.map(() => (fs === undefined ? 1 : fs));
  if (f.length !== xs.length) throw new Error("Dimension mismatch: the frequency list must match the data");
  if (f.some(v => v < 0)) throw new Error("Frequencies can't be negative");
  return f;
}
function expand(xs: number[], f: number[]) {
  if (f.some(v => v !== Math.floor(v))) return null;
  const out: number[] = []; xs.forEach((x, i) => { for (let k = 0; k < f[i]; k++) out.push(x); });
  return out.sort((a, b) => a - b);
}
const medianSorted = (a: number[]) => { const n = a.length; if (!n) return NaN; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };

export function oneVar(xs: number[], fs?: number[] | number) {
  if (!xs.length) throw new Error("INVALID DIM: the list is empty");
  const f = weights(xs, fs);
  const n = f.reduce((a, b) => a + b, 0);
  const sx = xs.reduce((s, x, i) => s + x * f[i], 0), sx2 = xs.reduce((s, x, i) => s + x * x * f[i], 0);
  const mean = sx / n;
  const ss = xs.reduce((s, x, i) => s + f[i] * (x - mean) ** 2, 0);
  const r: Record<string, number> = { xbar: mean, sumx: sx, sumx2: sx2, Sx: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN, sigmax: Math.sqrt(ss / n), statn: n };
  const e = expand(xs, f);
  if (e) {
    const h = Math.floor(e.length / 2);
    r.minX = e[0]; r.maxX = e[e.length - 1]; r.Med = medianSorted(e);
    r.Q1 = e.length > 1 ? medianSorted(e.slice(0, h)) : NaN; r.Q3 = e.length > 1 ? medianSorted(e.slice(e.length - h)) : NaN;
  } else { r.minX = Math.min(...xs); r.maxX = Math.max(...xs); }
  return r;
}
export function oneVarLines(r: Record<string, number>): Line[] {
  return [["x̄", r.xbar], ["Σx", r.sumx], ["Σx²", r.sumx2], ["Sx", r.Sx], ["σx", r.sigmax], ["n", r.statn], ["minX", r.minX], ["Q1", r.Q1], ["Med", r.Med], ["Q3", r.Q3], ["maxX", r.maxX]];
}
export function twoVar(xs: number[], ys: number[], fs?: number[] | number) {
  if (xs.length !== ys.length) throw new Error("Dimension mismatch: the lists have different lengths");
  const f = weights(xs, fs);
  const a = oneVar(xs, f), b = oneVar(ys, f);
  const sxy = xs.reduce((s, x, i) => s + x * ys[i] * f[i], 0);
  return { ...a, ybar: b.xbar, sumy: b.sumx, sumy2: b.sumx2, Sy: b.Sx, sigmay: b.sigmax, sumxy: sxy, minY: b.minX, maxY: b.maxX };
}
export function twoVarLines(r: Record<string, number>): Line[] {
  return [["x̄", r.xbar], ["Σx", r.sumx], ["Σx²", r.sumx2], ["Sx", r.Sx], ["σx", r.sigmax], ["n", r.statn], ["ȳ", r.ybar], ["Σy", r.sumy], ["Σy²", r.sumy2], ["Sy", r.Sy], ["σy", r.sigmay], ["Σxy", r.sumxy], ["minX", r.minX], ["maxX", r.maxX], ["minY", r.minY], ["maxY", r.maxY]];
}

/* ---------- regressions ---------- */
export type RegKind = "Med-Med" | "LinReg(ax+b)" | "QuadReg" | "CubicReg" | "QuartReg" | "LinReg(a+bx)" | "LnReg" | "ExpReg" | "PwrReg" | "Logistic" | "SinReg";
export type Reg = { kind: RegKind; coef: Record<string, number>; eq: string; lines: Line[]; f: (x: number) => number };

function solveLinear(A: number[][], b: number[]) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) throw new Error("SINGULAR MAT: these data can't fit that model");
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function polyFit(xs: number[], ys: number[], f: number[], deg: number) {
  const m = deg + 1, A = Array.from({ length: m }, () => new Array(m).fill(0)), b = new Array(m).fill(0);
  xs.forEach((x, i) => { const p = Array.from({ length: m }, (_, k) => Math.pow(x, k)); for (let r = 0; r < m; r++) { b[r] += f[i] * p[r] * ys[i]; for (let c = 0; c < m; c++) A[r][c] += f[i] * p[r] * p[c]; } });
  return solveLinear(A, b); // ascending powers
}
function corr(xs: number[], ys: number[], f: number[]) {
  const n = f.reduce((a, b) => a + b, 0);
  const mx = xs.reduce((s, x, i) => s + f[i] * x, 0) / n, my = ys.reduce((s, y, i) => s + f[i] * y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0; xs.forEach((x, i) => { sxy += f[i] * (x - mx) * (ys[i] - my); sxx += f[i] * (x - mx) ** 2; syy += f[i] * (ys[i] - my) ** 2; });
  return { r: sxy / Math.sqrt(sxx * syy), slope: sxy / sxx, icpt: my - (sxy / sxx) * mx, mx, my, sxx, syy, sxy, n };
}
function r2Of(xs: number[], ys: number[], f: number[], g: (x: number) => number) {
  const n = f.reduce((a, b) => a + b, 0), my = ys.reduce((s, y, i) => s + f[i] * y, 0) / n;
  let sse = 0, sst = 0; xs.forEach((x, i) => { sse += f[i] * (ys[i] - g(x)) ** 2; sst += f[i] * (ys[i] - my) ** 2; });
  return 1 - sse / sst;
}
const fnum = (v: number) => { const s = String(+v.toPrecision(10)); return s.includes("e") ? `(${s.replace("e", "*10^(")}))` : s; };
const term = (v: number) => (v < 0 ? `-${fnum(-v)}` : `+${fnum(v)}`);

/** Levenberg–Marquardt for small nonlinear models */
function lm(model: (p: number[], x: number) => number, p: number[], xs: number[], ys: number[], f: number[]) {
  let lambda = 1e-3;
  const sse = (q: number[]) => xs.reduce((s, x, i) => s + f[i] * (ys[i] - model(q, x)) ** 2, 0);
  let cur = sse(p);
  for (let it = 0; it < 500; it++) {
    const m = p.length, JtJ = Array.from({ length: m }, () => new Array(m).fill(0)), Jtr = new Array(m).fill(0);
    xs.forEach((x, i) => {
      const y0 = model(p, x), g = p.map((v, k) => { const h = 1e-7 * Math.max(1, Math.abs(v)); const q = [...p]; q[k] += h; return (model(q, x) - y0) / h; });
      for (let a = 0; a < m; a++) { Jtr[a] += f[i] * g[a] * (ys[i] - y0); for (let b = 0; b < m; b++) JtJ[a][b] += f[i] * g[a] * g[b]; }
    });
    let improved = false;
    for (let tries = 0; tries < 12; tries++) {
      const A = JtJ.map((r, a) => r.map((v, b) => v + (a === b ? lambda * (v || 1e-12) : 0)));
      let d: number[]; try { d = solveLinear(A, Jtr); } catch { lambda *= 10; continue; }
      const q = p.map((v, k) => v + d[k]), s = sse(q);
      if (isFinite(s) && s < cur) { const rel = (cur - s) / Math.max(cur, 1e-300); p = q; cur = s; lambda = Math.max(1e-12, lambda / 10); improved = true; if (rel < 1e-14) return p; break; }
      lambda *= 10;
    }
    if (!improved) break;
  }
  return p;
}

export function regress(kind: RegKind, xs: number[], ys: number[], fs?: number[] | number): Reg {
  if (xs.length !== ys.length) throw new Error("Dimension mismatch: the lists have different lengths");
  const f = weights(xs, fs);
  const need: Record<string, number> = { QuadReg: 3, CubicReg: 4, QuartReg: 5, "Med-Med": 3, SinReg: 4, Logistic: 3 };
  if (xs.length < (need[kind] ?? 2)) throw new Error(`INVALID DIM: ${kind} needs at least ${need[kind] ?? 2} points`);
  let coef: Record<string, number> = {}, eq = "", g: (x: number) => number, extra: Line[] = [];
  const L = (k: RegKind, lnx = false, lny = false) => {
    const X = lnx ? xs.map(Math.log) : xs, Y = lny ? ys.map(Math.log) : ys;
    if (X.some(v => !isFinite(v)) || Y.some(v => !isFinite(v))) throw new Error("DOMAIN: this model needs positive values");
    return corr(X, Y, f);
  };
  switch (kind) {
    case "LinReg(ax+b)": case "LinReg(a+bx)": {
      const c = L(kind);
      if (kind === "LinReg(ax+b)") { coef = { a: c.slope, b: c.icpt }; eq = `${fnum(c.slope)}X${term(c.icpt)}`; }
      else { coef = { a: c.icpt, b: c.slope }; eq = `${fnum(c.icpt)}${term(c.slope)}X`; }
      g = x => c.icpt + c.slope * x; extra = [["r²", c.r * c.r], ["r", c.r]]; coef.r = c.r; coef.r2 = c.r * c.r; break;
    }
    case "QuadReg": case "CubicReg": case "QuartReg": {
      const deg = { QuadReg: 2, CubicReg: 3, QuartReg: 4 }[kind], p = polyFit(xs, ys, f, deg);
      const names = "abcde".slice(0, deg + 1).split("");
      names.forEach((nm, k) => (coef[nm] = p[deg - k]));
      eq = names.map((nm, k) => { const pw = deg - k, v = coef[nm], x = pw === 0 ? "" : pw === 1 ? "X" : `X^${pw}`; return (k === 0 ? fnum(v) : term(v)) + x; }).join("");
      g = x => p.reduce((s, c, k) => s + c * Math.pow(x, k), 0);
      const R2 = r2Of(xs, ys, f, g); extra = [["R²", R2]]; coef.R2 = R2; break;
    }
    case "LnReg": { const c = L(kind, true, false); coef = { a: c.icpt, b: c.slope, r: c.r, r2: c.r ** 2 }; eq = `${fnum(c.icpt)}${term(c.slope)}ln(X)`; g = x => c.icpt + c.slope * Math.log(x); extra = [["r²", c.r ** 2], ["r", c.r]]; break; }
    case "ExpReg": { const c = L(kind, false, true); const a = Math.exp(c.icpt), b = Math.exp(c.slope); coef = { a, b, r: c.r, r2: c.r ** 2 }; eq = `${fnum(a)}*${fnum(b)}^X`; g = x => a * Math.pow(b, x); extra = [["r²", c.r ** 2], ["r", c.r]]; break; }
    case "PwrReg": { const c = L(kind, true, true); const a = Math.exp(c.icpt), b = c.slope; coef = { a, b, r: c.r, r2: c.r ** 2 }; eq = `${fnum(a)}*X^${fnum(b)}`; g = x => a * Math.pow(x, b); extra = [["r²", c.r ** 2], ["r", c.r]]; break; }
    case "Med-Med": {
      const pts = xs.map((x, i) => [x, ys[i]]).sort((p, q) => p[0] - q[0]);
      const n = pts.length, r = n % 3, k = Math.floor(n / 3);
      const sz = r === 0 ? [k, k, k] : r === 1 ? [k, k + 1, k] : [k + 1, k, k + 1];
      const G = [pts.slice(0, sz[0]), pts.slice(sz[0], sz[0] + sz[1]), pts.slice(sz[0] + sz[1])];
      const med = (g: number[][], j: number) => medianSorted(g.map(p => p[j]).sort((a, b) => a - b));
      const [x1, x2, x3] = G.map(g => med(g, 0)), [y1, y2, y3] = G.map(g => med(g, 1));
      const a = (y3 - y1) / (x3 - x1), b = ((y1 - a * x1) + (y2 - a * x2) + (y3 - a * x3)) / 3;
      coef = { a, b }; eq = `${fnum(a)}X${term(b)}`; g = x => a * x + b; break;
    }
    case "Logistic": {
      const c0 = Math.max(...ys) * 1.05 || 1;
      const lin = corr(xs, ys.map(y => Math.log(Math.max(1e-9, c0 / Math.max(1e-9, y) - 1))), f);
      const model = (p: number[], x: number) => p[2] / (1 + p[0] * Math.exp(-p[1] * x));
      const p = lm(model, [Math.exp(lin.icpt), -lin.slope, c0], xs, ys, f);
      coef = { a: p[0], b: p[1], c: p[2] }; eq = `${fnum(p[2])}/(1+${fnum(p[0])}e^(${fnum(-p[1])}X))`; g = x => model(p, x); break;
    }
    case "SinReg": {
      const n = xs.length, d0 = ys.reduce((s, y) => s + y, 0) / n, a0 = (Math.max(...ys) - Math.min(...ys)) / 2 || 1;
      const order = xs.map((_, i) => i).sort((i, j) => xs[i] - xs[j]);
      let cross = 0; for (let i = 1; i < n; i++) if ((ys[order[i]] - d0) * (ys[order[i - 1]] - d0) < 0) cross++;
      const span = xs[order[n - 1]] - xs[order[0]] || 1;
      const model = (p: number[], x: number) => p[0] * Math.sin(p[1] * x + p[2]) + p[3];
      let best: number[] = [], bestE = Infinity;
      const bGuesses = [Math.PI * Math.max(1, cross) / span, Math.PI * Math.max(1, cross - 1) / span, Math.PI * (cross + 1) / span];
      for (const b0 of bGuesses) for (let k = 0; k < 8; k++) {
        const p = lm(model, [a0, b0, (k / 8) * 2 * Math.PI, d0], xs, ys, f);
        const e = xs.reduce((s, x, i) => s + f[i] * (ys[i] - model(p, x)) ** 2, 0);
        if (e < bestE) { bestE = e; best = p; }
      }
      let [a, b, c, d] = best; if (a < 0) { a = -a; c += Math.PI; } if (b < 0) { b = -b; c = -c + Math.PI; }
      c = ((c % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); if (c > Math.PI) c -= 2 * Math.PI;
      coef = { a, b, c, d }; eq = `${fnum(a)}sin(${fnum(b)}X${term(c)})${term(d)}`; g = x => a * Math.sin(b * x + c) + d; break;
    }
  }
  const eqForm: Record<RegKind, string> = {
    "LinReg(ax+b)": "y=ax+b", "LinReg(a+bx)": "y=a+bx", "Med-Med": "y=ax+b", QuadReg: "y=ax²+bx+c", CubicReg: "y=ax³+bx²+cx+d", QuartReg: "y=ax⁴+bx³+…+e",
    LnReg: "y=a+b ln x", ExpReg: "y=a*b^x", PwrReg: "y=a*x^b", Logistic: "y=c/(1+ae^(-bx))", SinReg: "y=a*sin(bx+c)+d",
  };
  const lines: Line[] = [[kind, ""], [eqForm[kind], ""], ...("abcde".split("").filter(k => k in coef).map(k => [k, coef[k]] as Line)), ...extra];
  return { kind, coef, eq, lines, f: g! };
}

/* ---------- inference ---------- */
export type Alt = "≠" | "<" | ">";
const pz = (z: number, alt: Alt) => (alt === "<" ? J.normal.cdf(z, 0, 1) : alt === ">" ? 1 - J.normal.cdf(z, 0, 1) : 2 * (1 - J.normal.cdf(Math.abs(z), 0, 1)));
const pt = (t: number, df: number, alt: Alt) => (alt === "<" ? tcdf1(t, df) : alt === ">" ? 1 - tcdf1(t, df) : 2 * (1 - tcdf1(Math.abs(t), df)));
const zc = (cl: number) => J.normal.inv(1 - (1 - (cl > 1 ? cl / 100 : cl)) / 2, 0, 1);
const tc = (cl: number, df: number) => J.studentt.inv(1 - (1 - (cl > 1 ? cl / 100 : cl)) / 2, df);
const altLine = (sym: string, alt: Alt, v: number | string): Line => [`${sym}${alt}${v}`, ""];

export const T = {
  ZTest(mu0: number, s: number, xbar: number, n: number, alt: Alt): Line[] {
    const z = (xbar - mu0) / (s / Math.sqrt(n)); return [altLine("μ", alt, mu0), ["z", z], ["p", pz(z, alt)], ["x̄", xbar], ["n", n]];
  },
  TTest(mu0: number, xbar: number, sx: number, n: number, alt: Alt): Line[] {
    const t = (xbar - mu0) / (sx / Math.sqrt(n)), df = n - 1; return [altLine("μ", alt, mu0), ["t", t], ["p", pt(t, df, alt)], ["x̄", xbar], ["Sx", sx], ["n", n]];
  },
  "2-SampZTest"(s1: number, s2: number, x1: number, n1: number, x2: number, n2: number, alt: Alt): Line[] {
    const z = (x1 - x2) / Math.sqrt(s1 * s1 / n1 + s2 * s2 / n2); return [altLine("μ1", alt, "μ2"), ["z", z], ["p", pz(z, alt)], ["x̄1", x1], ["x̄2", x2], ["n1", n1], ["n2", n2]];
  },
  "2-SampTTest"(x1: number, s1: number, n1: number, x2: number, s2: number, n2: number, alt: Alt, pooled: boolean): Line[] {
    let t: number, df: number, sp = NaN;
    if (pooled) { df = n1 + n2 - 2; sp = Math.sqrt(((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / df); t = (x1 - x2) / (sp * Math.sqrt(1 / n1 + 1 / n2)); }
    else { const v1 = s1 * s1 / n1, v2 = s2 * s2 / n2; t = (x1 - x2) / Math.sqrt(v1 + v2); df = (v1 + v2) ** 2 / (v1 * v1 / (n1 - 1) + v2 * v2 / (n2 - 1)); }
    const out: Line[] = [altLine("μ1", alt, "μ2"), ["t", t], ["p", pt(t, df, alt)], ["df", df], ["x̄1", x1], ["x̄2", x2], ["Sx1", s1], ["Sx2", s2]];
    if (pooled) out.push(["Sxp", sp]); return out.concat([["n1", n1], ["n2", n2]]);
  },
  "1-PropZTest"(p0: number, x: number, n: number, alt: Alt): Line[] {
    const ph = x / n, z = (ph - p0) / Math.sqrt(p0 * (1 - p0) / n); return [altLine("prop", alt, p0), ["z", z], ["p", pz(z, alt)], ["p̂", ph], ["n", n]];
  },
  "2-PropZTest"(x1: number, n1: number, x2: number, n2: number, alt: Alt): Line[] {
    const p1 = x1 / n1, p2 = x2 / n2, p = (x1 + x2) / (n1 + n2), z = (p1 - p2) / Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
    return [altLine("p1", alt, "p2"), ["z", z], ["p", pz(z, alt)], ["p̂1", p1], ["p̂2", p2], ["p̂", p], ["n1", n1], ["n2", n2]];
  },
  ZInterval(s: number, xbar: number, n: number, cl: number): Line[] { const m = zc(cl) * s / Math.sqrt(n); return [["(", `${xbar - m}`], [")", `${xbar + m}`], ["x̄", xbar], ["n", n]]; },
  TInterval(xbar: number, sx: number, n: number, cl: number): Line[] { const m = tc(cl, n - 1) * sx / Math.sqrt(n); return [["(", `${xbar - m}`], [")", `${xbar + m}`], ["x̄", xbar], ["Sx", sx], ["n", n]]; },
  "2-SampZInt"(s1: number, s2: number, x1: number, n1: number, x2: number, n2: number, cl: number): Line[] {
    const m = zc(cl) * Math.sqrt(s1 * s1 / n1 + s2 * s2 / n2), d = x1 - x2; return [["(", `${d - m}`], [")", `${d + m}`], ["x̄1", x1], ["x̄2", x2], ["n1", n1], ["n2", n2]];
  },
  "2-SampTInt"(x1: number, s1: number, n1: number, x2: number, s2: number, n2: number, cl: number, pooled: boolean): Line[] {
    let se: number, df: number;
    if (pooled) { df = n1 + n2 - 2; const sp = Math.sqrt(((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / df); se = sp * Math.sqrt(1 / n1 + 1 / n2); }
    else { const v1 = s1 * s1 / n1, v2 = s2 * s2 / n2; se = Math.sqrt(v1 + v2); df = (v1 + v2) ** 2 / (v1 * v1 / (n1 - 1) + v2 * v2 / (n2 - 1)); }
    const m = tc(cl, df) * se, d = x1 - x2; return [["(", `${d - m}`], [")", `${d + m}`], ["df", df], ["x̄1", x1], ["x̄2", x2], ["Sx1", s1], ["Sx2", s2], ["n1", n1], ["n2", n2]];
  },
  "1-PropZInt"(x: number, n: number, cl: number): Line[] { const p = x / n, m = zc(cl) * Math.sqrt(p * (1 - p) / n); return [["(", `${p - m}`], [")", `${p + m}`], ["p̂", p], ["n", n]]; },
  "2-PropZInt"(x1: number, n1: number, x2: number, n2: number, cl: number): Line[] {
    const p1 = x1 / n1, p2 = x2 / n2, m = zc(cl) * Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2), d = p1 - p2;
    return [["(", `${d - m}`], [")", `${d + m}`], ["p̂1", p1], ["p̂2", p2], ["n1", n1], ["n2", n2]];
  },
  "χ²-Test"(obs: number[][]): { lines: Line[]; expected: number[][] } {
    const R = obs.length, C = obs[0].length, tot = obs.flat().reduce((a, b) => a + b, 0);
    const rs = obs.map(r => r.reduce((a, b) => a + b, 0)), cs = obs[0].map((_, j) => obs.reduce((s, r) => s + r[j], 0));
    const E = obs.map((r, i) => r.map((_, j) => rs[i] * cs[j] / tot));
    let x2 = 0; obs.forEach((r, i) => r.forEach((o, j) => (x2 += (o - E[i][j]) ** 2 / E[i][j])));
    const df = (R - 1) * (C - 1); return { lines: [["χ²", x2], ["p", 1 - J.chisquare.cdf(x2, df)], ["df", df]], expected: E };
  },
  "2-SampFTest"(s1: number, n1: number, s2: number, n2: number, alt: Alt): Line[] {
    const F = (s1 * s1) / (s2 * s2), d1 = n1 - 1, d2 = n2 - 1, c = fcdf1(F, d1, d2);
    const p = alt === "<" ? c : alt === ">" ? 1 - c : 2 * Math.min(c, 1 - c);
    return [altLine("σ1", alt, "σ2"), ["F", F], ["p", p], ["Sx1", s1], ["Sx2", s2], ["n1", n1], ["n2", n2]];
  },
  LinRegTTest(xs: number[], ys: number[], fs: number[] | number | undefined, alt: Alt): Line[] {
    const f = weights(xs, fs), c = corr(xs, ys, f), df = c.n - 2;
    const sse = c.syy - c.slope * c.sxy, s = Math.sqrt(sse / df), t = c.slope / (s / Math.sqrt(c.sxx));
    return [["y=a+bx", ""], altLine("β & ρ ", alt, 0), ["t", t], ["p", pt(t, df, alt)], ["df", df], ["a", c.icpt], ["b", c.slope], ["s", s], ["r²", c.r * c.r], ["r", c.r]];
  },
  ANOVA(groups: number[][]): Line[] {
    const k = groups.length, N = groups.reduce((s, g) => s + g.length, 0), gm = groups.flat().reduce((a, b) => a + b, 0) / N;
    const means = groups.map(g => g.reduce((a, b) => a + b, 0) / g.length);
    const ssf = groups.reduce((s, g, i) => s + g.length * (means[i] - gm) ** 2, 0);
    const sse = groups.reduce((s, g, i) => s + g.reduce((t, x) => t + (x - means[i]) ** 2, 0), 0);
    const df1 = k - 1, df2 = N - k, msf = ssf / df1, mse = sse / df2, F = msf / mse;
    return [["One-way ANOVA", ""], ["F", F], ["p", 1 - fcdf1(F, df1, df2)], ["Factor", ""], [" df", df1], [" SS", ssf], [" MS", msf], ["Error", ""], [" df", df2], [" SS", sse], [" MS", mse], ["Sxp", Math.sqrt(mse)]];
  },
};

/* ---------- install into math.js ---------- */
export function installStatFns(math: any, h: { lift: any; num: any; list: any; err: any }) {
  const { lift, num, list } = h;
  const L = (f: any) => lift((...a: any[]) => f(...a.map((v: any) => (v === undefined ? undefined : num(v)))));
  const fr = (f: any) => (f === undefined ? undefined : Array.isArray(f) ? list(f) : num(f));
  const fns: Record<string, any> = {
    mean: (l: any, f?: any) => oneVar(list(l), fr(f)).xbar,
    median: (l: any, f?: any) => { const r = oneVar(list(l), fr(f)); if (r.Med === undefined) throw h.err("DOMAIN"); return r.Med; },
    stdDev: (l: any, f?: any) => oneVar(list(l), fr(f)).Sx,
    variance: (l: any, f?: any) => oneVar(list(l), fr(f)).Sx ** 2,
    normalpdf: L((x: number, m = 0, s = 1) => D.normalpdf(x, m, s)),
    normalcdf: L((a: number, b: number, m = 0, s = 1) => D.normalcdf(a, b, m, s)),
    invNorm: L((a: number, m = 0, s = 1) => { if (a <= 0 || a >= 1) throw h.err("DOMAIN"); return D.invNorm(a, m, s); }),
    tpdf: L(D.tpdf), tcdf: L(D.tcdf), invT: L((a: number, df: number) => { if (a <= 0 || a >= 1) throw h.err("DOMAIN"); return D.invT(a, df); }),
    chi2pdf: L(D.chi2pdf), chi2cdf: L(D.chi2cdf), Fpdf: L(D.Fpdf), Fcdf: L(D.Fcdf),
    binompdf: (n: any, p: any, x?: any) => x === undefined ? Array.from({ length: num(n) + 1 }, (_, k) => D.binompdf(num(n), num(p), k)) : L((x: number) => D.binompdf(num(n), num(p), x))(x),
    binomcdf: (n: any, p: any, x?: any) => x === undefined ? Array.from({ length: num(n) + 1 }, (_, k) => D.binomcdf(num(n), num(p), k)) : L((x: number) => D.binomcdf(num(n), num(p), x))(x),
    poissonpdf: (m: any, x: any) => L((x: number) => D.poissonpdf(num(m), x))(x),
    poissoncdf: (m: any, x: any) => L((x: number) => D.poissoncdf(num(m), x))(x),
    geometpdf: (p: any, x: any) => L((x: number) => D.geometpdf(num(p), x))(x),
    geometcdf: (p: any, x: any) => L((x: number) => D.geometcdf(num(p), x))(x),
  };
  math.import(fns, { override: true });
}
