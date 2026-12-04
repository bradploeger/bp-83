// TVM solver and the FINANCE menu functions, following the TI-83 equations.
type H = { num: any; list: any; err: any; S: any; solveRoot: any };
export type TVM = { N: number; I: number; PV: number; PMT: number; FV: number; PY: number; CY: number; begin: boolean };

const rate = (t: TVM) => Math.pow(1 + t.I / (100 * t.CY), t.CY / t.PY) - 1;
/** residual of the TVM equation; zero when the values are consistent */
export function tvmResidual(t: TVM): number {
  const i = rate(t), G = t.begin ? 1 : 0;
  if (Math.abs(i) < 1e-14) return t.PV + t.PMT * t.N + t.FV;
  const v = Math.pow(1 + i, -t.N);
  return t.PV + t.PMT * (1 + i * G) * (1 - v) / i + t.FV * v;
}
export function tvmSolve(t: TVM, which: "N" | "I" | "PV" | "PMT" | "FV", solveRoot: any): number {
  const i = rate(t), G = t.begin ? 1 : 0;
  if (which === "I") {
    const f = (I: number) => tvmResidual({ ...t, I });
    return solveRoot(f, t.I || 5, -99.99999, 1e6);
  }
  if (Math.abs(i) < 1e-14) {
    if (which === "PV") return -(t.PMT * t.N + t.FV);
    if (which === "FV") return -(t.PV + t.PMT * t.N);
    if (which === "PMT") return -(t.PV + t.FV) / t.N;
    return -(t.PV + t.FV) / t.PMT;
  }
  const k = 1 + i * G;
  if (which === "PV") { const v = Math.pow(1 + i, -t.N); return -(t.PMT * k * (1 - v) / i + t.FV * v); }
  if (which === "FV") { const v = Math.pow(1 + i, t.N); return -(t.PV * v + t.PMT * k * (v - 1) / i); }
  if (which === "PMT") { const v = Math.pow(1 + i, -t.N); return -(t.PV + t.FV * v) * i / (k * (1 - v)); }
  // N
  const a = t.PMT * k / i, num = a - t.FV, den = t.PV + a;
  const n = Math.log(num / den) / Math.log(1 + i);
  if (!isFinite(n)) throw new Error("DOMAIN: no number of periods works with these values");
  return n;
}
function balance(t: TVM, n: number) {
  const i = rate(t), G = t.begin ? 1 : 0;
  if (Math.abs(i) < 1e-14) return -(t.PV + t.PMT * n);
  const v = Math.pow(1 + i, n);
  return -(t.PV * v + t.PMT * (1 + i * G) * (v - 1) / i);
}
function npv(r: number, cf0: number, cfs: number[], freq?: number[]) {
  const i = r / 100; let t = 0, s = cf0;
  cfs.forEach((c, k) => { const f = freq ? freq[k] : 1; for (let j = 0; j < f; j++) { t++; s += c / Math.pow(1 + i, t); } });
  return s;
}
function dbdParse(d: number) {
  const s = d.toFixed(4), [ip] = s.split(".");
  let mm: number, dd: number, yy: number;
  if (ip.length <= 2) { mm = Math.floor(d); const f = Math.round((d - mm) * 10000); dd = Math.floor(f / 100); yy = f % 100; }
  else { const n = Math.floor(d); dd = Math.floor(n / 100); mm = n % 100; yy = Math.round((d - n) * 100); }
  const year = yy < 50 ? 2000 + yy : 1900 + yy;
  return Date.UTC(year, mm - 1, dd);
}

export function installFinanceFns(math: any, h: H) {
  const { num, list, S, solveRoot } = h;
  const withArgs = (args: any[]): TVM => {
    const t = { ...S.tvm }; const keys = ["N", "I", "PV", "PMT", "FV", "PY", "CY"];
    args.forEach((a, k) => { if (a !== undefined) (t as any)[keys[k]] = num(a); });
    return t;
  };
  const tvmFn = (which: any, order: string[]) => (...a: any[]) => {
    const t = { ...S.tvm }; order.forEach((k, j) => { if (a[j] !== undefined) (t as any)[k] = num(a[j]); });
    return tvmSolve(t, which, solveRoot);
  };
  math.import({
    tvm_Pmt: tvmFn("PMT", ["N", "I", "PV", "FV", "PY", "CY"]),
    tvm_I: tvmFn("I", ["N", "PV", "PMT", "FV", "PY", "CY"]),
    tvm_PV: tvmFn("PV", ["N", "I", "PMT", "FV", "PY", "CY"]),
    tvm_N: tvmFn("N", ["I", "PV", "PMT", "FV", "PY", "CY"]),
    tvm_FV: tvmFn("FV", ["N", "I", "PV", "PMT", "PY", "CY"]),
    npv: (r: any, cf0: any, cfs: any, f?: any) => npv(num(r), num(cf0), list(cfs), f && list(f)),
    irr: (cf0: any, cfs: any, f?: any) => solveRoot((r: number) => npv(r, num(cf0), list(cfs), f && list(f)), 10, -99.9999, 1e6),
    bal: (n: any) => balance(withArgs([]), num(n)),
    sumPrn: (a: any, b: any) => { const t = withArgs([]); return balance(t, num(b)) - balance(t, num(a) - 1); },
    sumInt: (a: any, b: any) => { const t = withArgs([]); const prn = balance(t, num(b)) - balance(t, num(a) - 1); return (num(b) - num(a) + 1) * t.PMT - prn; },
    toNom: (eff: any, cp: any) => num(cp) * (Math.pow(1 + num(eff) / 100, 1 / num(cp)) - 1) * 100,
    toEff: (nom: any, cp: any) => (Math.pow(1 + num(nom) / (100 * num(cp)), num(cp)) - 1) * 100,
    dbd: (a: any, b: any) => Math.round((dbdParse(num(b)) - dbdParse(num(a))) / 86400000),
  }, { override: true });
}
