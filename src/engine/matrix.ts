// MATRX MATH functions that math.js lacks or names differently.
export function rref(m: number[][], reduced = true): number[][] {
  const A = m.map(r => [...r]), R = A.length, C = A[0].length;
  let lead = 0;
  for (let r = 0; r < R && lead < C; r++) {
    let i = r;
    while (Math.abs(A[i][lead]) < 1e-12) { i++; if (i === R) { i = r; lead++; if (lead === C) return clean(A); } }
    // partial pivoting for stability
    let p = i; for (let k = i + 1; k < R; k++) if (Math.abs(A[k][lead]) > Math.abs(A[p][lead])) p = k;
    [A[p], A[r]] = [A[r], A[p]];
    const lv = A[r][lead]; A[r] = A[r].map(v => v / lv);
    for (let k = reduced ? 0 : r + 1; k < R; k++) if (k !== r) { const f = A[k][lead]; A[k] = A[k].map((v, j) => v - f * A[r][j]); }
    lead++;
  }
  return clean(A);
}
const clean = (A: number[][]) => A.map(r => r.map(v => (Math.abs(v) < 1e-12 ? 0 : v)));

export function installMatrixFns(math: any, h: { num: any; err: any; rng: () => number }) {
  const { num, err } = h;
  const M = (m: any) => { if (!Array.isArray(m) || !Array.isArray(m[0])) throw err("DATA TYPE", "Expected a matrix"); return m as number[][]; };
  const det0 = math.det;
  const row = (m: number[][], r: any) => { const k = num(r); if (k < 1 || k > m.length || k !== Math.floor(k)) throw err("INVALID DIM"); return k - 1; };
  math.import({
    identity: (n: any) => Array.from({ length: num(n) }, (_, i) => Array.from({ length: num(n) }, (_, j) => (i === j ? 1 : 0))),
    randM: (r: any, c: any) => Array.from({ length: num(r) }, () => Array.from({ length: num(c) }, () => Math.floor(h.rng() * 19) - 9)),
    rref: (m: any) => rref(M(m), true),
    ref: (m: any) => rref(M(m), false),
    det: (m: any) => { m = M(m); if (m.length !== m[0].length) throw err("INVALID DIM", "det needs a square matrix"); const d = det0(m); return Math.abs(d) < 1e-12 ? 0 : d; },
    rowSwap: (m: any, a: any, b: any) => { m = M(m).map((r: number[]) => [...r]); const i = row(m, a), j = row(m, b); [m[i], m[j]] = [m[j], m[i]]; return m; },
    rowPlus: (m: any, a: any, b: any) => { m = M(m).map((r: number[]) => [...r]); const i = row(m, a), j = row(m, b); m[j] = m[j].map((v: number, k: number) => v + m[i][k]); return m; },
    rowMul: (k: any, m: any, a: any) => { m = M(m).map((r: number[]) => [...r]); const i = row(m, a); m[i] = m[i].map((v: number) => v * num(k)); return m; },
    rowMulPlus: (k: any, m: any, a: any, b: any) => { m = M(m).map((r: number[]) => [...r]); const i = row(m, a), j = row(m, b); m[j] = m[j].map((v: number, c: number) => v + num(k) * m[i][c]); return m; },
  }, { override: true });
}
