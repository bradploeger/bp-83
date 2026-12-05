// Home-screen commands pasted from menus, e.g. "1-Var Stats L₁" or "LinReg(ax+b) L₁,L₂,Y₁".
import { Tok, tokenize, YVARS, label } from "../engine/tokens";
import { S, evalToks, list, fmtReal, TIError, clearCompileCache } from "../engine/calc";
import { DRAW_CMDS, runDraw } from "../graph/draw";
import { oneVar, twoVar, oneVarLines, twoVarLines, regress, RegKind } from "../engine/stats";

export const REGS: RegKind[] = ["Med-Med", "LinReg(ax+b)", "QuadReg", "CubicReg", "QuartReg", "LinReg(a+bx)", "LnReg", "ExpReg", "PwrReg", "Logistic", "SinReg"];
export const COMMANDS = [...DRAW_CMDS, "1-Var Stats ", "2-Var Stats ", ...REGS.map(r => r + " "), "ClrList ", "SetUpEditor", "ClrHome", "ClrAllLists", "FnOn ", "FnOff ", "PlotsOn ", "PlotsOff "];

export type CmdOut = { lines: [string, any][] } | { text: string; graph?: boolean } | null;

export function splitArgs(t: Tok[]): Tok[][] {
  const out: Tok[][] = [[]]; let d = 0, q = false;
  for (const x of t) {
    if (x === "\"") { q = !q; out[out.length - 1].push(x); continue; }
    if (q) { out[out.length - 1].push(x); continue; }
    if (x.endsWith("(") || x === "{" || x === "[") d++;
    if (x === ")" || x === "}" || x === "]") d--;
    if (x === "," && d === 0) out.push([]); else out[out.length - 1].push(x);
  }
  return out.filter(a => a.length);
}
const val = (t: Tok[]) => evalToks(t).value;

export function runCommand(toks: Tok[], ctx: { clearHome: () => void }): CmdOut {
  const c = toks[0];
  if (!COMMANDS.includes(c)) return null;
  let rest = toks.slice(1);
  // "Line(1,2,3,4)": drop the ) that closes the command itself
  if (c.endsWith("(") && rest.length && rest[rest.length - 1] === ")") {
    let d = 0, q = false; for (const x of rest) { if (x === "\"") q = !q; else if (!q) { if (x.endsWith("(") || x === "{" || x === "[") d++; if (x === ")" || x === "}" || x === "]") d--; } }
    if (d < 0) rest = rest.slice(0, -1);
  }
  const args = splitArgs(rest);
  const name = c.trim();
  if (DRAW_CMDS.includes(c)) { const show = runDraw(c.endsWith("(") ? c : name, args); return { text: "Done", graph: show }; }
  const statArgs = (need: number) => {
    let a = [...args];
    let yv: string | null = null;
    if (a.length && a[a.length - 1].length === 1 && YVARS.includes(a[a.length - 1][0])) yv = a.pop()![0];
    const lists = a.map(val);
    while (lists.length < need) lists.push(S.lists[`L${lists.length + 1}`]);
    return { lists, yv };
  };
  switch (name) {
    case "1-Var Stats": {
      const { lists } = statArgs(1);
      const r = oneVar(list(lists[0]), lists[1] === undefined ? undefined : Array.isArray(lists[1]) ? list(lists[1]) : lists[1]);
      Object.assign(S.statv, r);
      return { lines: oneVarLines(r) };
    }
    case "2-Var Stats": {
      const { lists } = statArgs(2);
      const r = twoVar(list(lists[0]), list(lists[1]), lists[2] === undefined ? undefined : Array.isArray(lists[2]) ? list(lists[2]) : lists[2]);
      Object.assign(S.statv, r);
      return { lines: twoVarLines(r) };
    }
    case "ClrList": { for (const a of args) { const n = label(a[0]).replace(/[₁-₆]/, d => String("₀₁₂₃₄₅₆".indexOf(d))); if (/^L[1-6]$/.test(n)) S.lists[n] = []; } return { text: "Done" }; }
    case "ClrAllLists": { for (const k of Object.keys(S.lists)) S.lists[k] = []; return { text: "Done" }; }
    case "SetUpEditor": return { text: "Done" };
    case "ClrHome": ctx.clearHome(); return { text: "" };
    case "FnOn": case "FnOff": {
      const on = name === "FnOn";
      const idx = args.length ? args.map(a => Number(evalToks(a).value)) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
      for (const i of idx) { const k = (i + 9) % 10; if (S.func[k]) S.func[k].on = on; }
      return { text: "Done" };
    }
    case "PlotsOn": case "PlotsOff": {
      const idx = args.length ? args.map(a => Number(evalToks(a).value)) : [1, 2, 3];
      for (const i of idx) if (S.plots[i - 1]) S.plots[i - 1].on = name === "PlotsOn";
      return { text: "Done" };
    }
  }
  if ((REGS as string[]).includes(name)) {
    const { lists, yv } = statArgs(2);
    const fr = lists[2] === undefined ? undefined : Array.isArray(lists[2]) ? list(lists[2]) : lists[2];
    let r;
    try { r = regress(name as RegKind, list(lists[0]), list(lists[1]), fr); }
    catch (e: any) { throw new TIError(String(e.message).split(":")[0].toUpperCase().includes("DIM") ? "DIM MISMATCH" : "STAT", e.message); }
    S.statv = { ...S.statv };
    for (const k of ["rega", "regb", "regc", "regd", "rege", "regr", "regr2"]) delete S.statv[k];
    for (const [k, v] of Object.entries(r.coef)) S.statv[k === "R2" ? "regr2" : k === "r2" ? "regr2" : "reg" + k] = v as number;
    S.regEq = r.eq;
    if (yv) { const i = YVARS.indexOf(yv); S.func[i] = { toks: tokenize(r.eq), on: true }; clearCompileCache(); }
    return { lines: r.lines };
  }
  return null;
}

export function fmtLine(v: any) { return typeof v === "number" ? fmtReal(v) : String(v); }
