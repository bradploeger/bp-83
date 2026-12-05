// TI-BASIC interpreter. Programs are lists of token lines; statements are split on ':' outside strings.
// It runs asynchronously so the app stays responsive, yields every few milliseconds, and can be stopped
// with ON (break). Display and input go through the IO interface, so it also runs headless in tests.
import { Tok, tokenize, strText, label, YVARS } from "../engine/tokens";
import { S, evalToks, num, fmtValue, translate, storeTo, TIError, clearCompileCache, hooks } from "../engine/calc";
import { runCommand, splitArgs, COMMANDS } from "../ui/commands";

export type DispItem = { text: string; right: boolean };
export interface IO {
  disp(items: DispItem[]): void;
  output(row: number, col: number, text: string): void;
  clrHome(): void;
  input(prompt: string): Promise<Tok[]>;
  pause(): Promise<void>;
  menu(title: string, items: string[]): Promise<number>;
  showHome(): void; showGraph(): void; showTable(): void;
  yield(): Promise<void>;
}

type Stmt = { toks: Tok[]; line: number };
type Compiled = { name: string; stmts: Stmt[]; endOf: Map<number, number>; elseOf: Map<number, number>; elseEnd: Map<number, number>; labels: Map<string, number> };
type Frame = { kind: "if" | "for" | "while" | "repeat"; start: number; v?: string; end?: number; step?: number };
type Ctx = { prog: Compiled; pc: number; frames: Frame[] };

export class ProgramError extends TIError {
  constructor(kind: string, msg: string, public prog: string, public line: number) { super(kind, msg); }
}

const OPENERS = new Set(["Then", "For(", "While ", "Repeat "]);
export const PRGM_STMTS = ["If ", "Then", "Else", "For(", "While ", "Repeat ", "End", "Pause ", "Lbl ", "Goto ", "IS>(", "DS<(", "Menu(", "Return", "Stop", "DelVar ",
  "Input ", "Prompt ", "Disp ", "DispGraph", "DispTable", "Output(", "ClrHome", "ClrTable", "Equ►String(", "String►Equ("];
const MODES: Record<string, () => void> = {
  Radian: () => (S.mode.angle = "Radian"), Degree: () => (S.mode.angle = "Degree"),
  Normal: () => (S.mode.notation = "Normal"), Sci: () => (S.mode.notation = "Sci"), Eng: () => (S.mode.notation = "Eng"), Float: () => (S.mode.float = -1),
  Func: () => (S.mode.graph = "Func"), Param: () => (S.mode.graph = "Par"), Polar: () => (S.mode.graph = "Pol"), Seq: () => (S.mode.graph = "Seq"),
  Connected: () => (S.mode.connected = true), Dot: () => (S.mode.connected = false),
  Real: () => (S.mode.complex = "Real"), "a+bi": () => (S.mode.complex = "a+bi"), "re^θi": () => (S.mode.complex = "re^θi"),
  AxesOn: () => (S.fmt.axes = true), AxesOff: () => (S.fmt.axes = false), GridOn: () => (S.fmt.grid = true), GridOff: () => (S.fmt.grid = false),
  CoordOn: () => (S.fmt.coords = true), CoordOff: () => (S.fmt.coords = false), LabelOn: () => (S.fmt.labels = true), LabelOff: () => (S.fmt.labels = false),
};
export const MODE_TOKENS = Object.keys(MODES);

/** split a program into statements on ':' outside strings, and match its blocks */
export function compile(name: string, lines: Tok[][]): Compiled {
  const stmts: Stmt[] = [];
  lines.forEach((ln, li) => {
    let cur: Tok[] = [], q = false;
    for (const t of ln) {
      if (t === "\"") q = !q;
      if (t === ":" && !q) { if (cur.length) stmts.push({ toks: cur, line: li }); cur = []; }
      else cur.push(t);
    }
    if (cur.length) stmts.push({ toks: cur, line: li });
  });
  const c: Compiled = { name, stmts, endOf: new Map(), elseOf: new Map(), elseEnd: new Map(), labels: new Map() };
  const stack: number[] = [];
  stmts.forEach((s, i) => {
    const h = s.toks[0];
    if (h === "Lbl ") { const l = strText(s.toks.slice(1)).trim(); if (!c.labels.has(l)) c.labels.set(l, i); }
    if (OPENERS.has(h)) stack.push(i);
    else if (h === "Else") { const o = stack[stack.length - 1]; if (o !== undefined && stmts[o].toks[0] === "Then") c.elseOf.set(o, i); }
    else if (h === "End") { const o = stack.pop(); if (o !== undefined) { c.endOf.set(o, i); const e = c.elseOf.get(o); if (e !== undefined) c.elseEnd.set(e, i); } }
  });
  return c;
}

const progName = (t: Tok) => (t.startsWith("prgm") ? t.slice(4) : null);
const target = (t: Tok[]) => translate(t).replace(/\s+/g, "");
const truthy = (t: Tok[]) => { const v = evalToks(t).value; return typeof v === "string" ? v.length > 0 : num(v) !== 0; };
/** what Disp, Output( and Pause show for one argument */
function shown(arg: Tok[]): DispItem[] {
  const q = arg.reduce((n, x) => n + (x === "\"" ? 1 : 0), 0);
  if (arg[0] === "\"" && (q === 1 || (q === 2 && arg[arg.length - 1] === "\""))) return [{ text: strText(arg.slice(1, arg[arg.length - 1] === "\"" ? -1 : undefined)), right: false }];
  const v = evalToks(arg).value;
  if (typeof v === "string") return [{ text: v, right: false }];
  return fmtValue(v).map(text => ({ text, right: true }));
}

export class Runner {
  stack: Ctx[] = [];
  broken = false;
  lastKey = 0;
  running = false;
  constructor(public io: IO) {}

  key(code: number) { this.lastKey = code; }
  stop() { this.broken = true; }

  async run(name: string) {
    const lines = S.progs[name];
    if (!lines) throw new TIError("UNDEFINED", `There's no program named ${name}.`);
    this.stack = [{ prog: compile(name, lines), pc: 0, frames: [] }];
    this.broken = false; this.running = true; this.lastKey = 0;
    hooks.getKey = () => { const k = this.lastKey; this.lastKey = 0; return k; };
    let budget = performance.now() + 10, count = 0;
    try {
      while (this.stack.length) {
        const ctx = this.stack[this.stack.length - 1];
        if (ctx.pc >= ctx.prog.stmts.length) { this.stack.pop(); if (this.stack.length) this.stack[this.stack.length - 1].pc++; continue; }
        if (this.broken) throw this.fail(ctx, new TIError("BREAK", "The program was stopped."));
        const st = ctx.prog.stmts[ctx.pc];
        try { await this.exec(ctx, st); }
        catch (e: any) { if (e instanceof ProgramError) throw e; throw this.fail(ctx, e); }
        if (++count % 64 === 0 || performance.now() > budget) { await this.io.yield(); budget = performance.now() + 10; }
      }
    } finally {
      this.running = false; hooks.getKey = () => 0; clearCompileCache();
    }
  }
  fail(ctx: Ctx, e: any): ProgramError {
    const st = ctx.prog.stmts[Math.min(ctx.pc, ctx.prog.stmts.length - 1)];
    const k = e instanceof TIError ? e.kind : "SYNTAX";
    return new ProgramError(k, e?.message || k, ctx.prog.name, st ? st.line : 0);
  }

  async exec(ctx: Ctx, st: Stmt) {
    const t = st.toks, h = t[0], p = ctx.prog, args = () => splitArgs(stripClose(h, t.slice(1)));
    const next = () => { ctx.pc++; };
    switch (h) {
      case "If ": {
        const ok = truthy(t.slice(1)), nx = p.stmts[ctx.pc + 1];
        if (nx && nx.toks[0] === "Then") {
          const then = ctx.pc + 1, end = p.endOf.get(then), els = p.elseOf.get(then);
          if (end === undefined) throw new TIError("SYNTAX", "This If-Then has no End.");
          if (ok) { ctx.frames.push({ kind: "if", start: then }); ctx.pc = then + 1; }
          else if (els !== undefined) { ctx.frames.push({ kind: "if", start: then }); ctx.pc = els + 1; }
          else ctx.pc = end + 1;
        } else ctx.pc += ok ? 1 : 2;
        return;
      }
      case "Then": return next(); // only reached after an If without a condition result; harmless
      case "Else": { const end = p.elseEnd.get(ctx.pc); popKind(ctx, "if"); ctx.pc = end !== undefined ? end + 1 : ctx.pc + 1; return; }
      case "For(": {
        const a = args(); if (a.length < 3) throw new TIError("SYNTAX", "Usage: For(variable,begin,end[,step])");
        const v = target(a[0]); if (!/^([A-Z]|theta)$/.test(v)) throw new TIError("SYNTAX", "The For( variable must be a letter or θ.");
        const b = num(evalToks(a[1]).value), e = num(evalToks(a[2]).value), s = a[3] ? num(evalToks(a[3]).value) : 1;
        if (s === 0) throw new TIError("DOMAIN", "The For( step can't be 0.");
        storeTo(v, b);
        const end = p.endOf.get(ctx.pc); if (end === undefined) throw new TIError("SYNTAX", "This For( has no End.");
        if (s > 0 ? b > e : b < e) { ctx.pc = end + 1; return; }
        ctx.frames.push({ kind: "for", start: ctx.pc, v, end: e, step: s }); return next();
      }
      case "While ": {
        const end = p.endOf.get(ctx.pc); if (end === undefined) throw new TIError("SYNTAX", "This While has no End.");
        if (truthy(t.slice(1))) { ctx.frames.push({ kind: "while", start: ctx.pc }); next(); } else ctx.pc = end + 1;
        return;
      }
      case "Repeat ": {
        if (p.endOf.get(ctx.pc) === undefined) throw new TIError("SYNTAX", "This Repeat has no End.");
        ctx.frames.push({ kind: "repeat", start: ctx.pc }); return next();
      }
      case "End": {
        const f = ctx.frames.pop();
        if (!f || f.kind === "if") return next();
        if (f.kind === "for") {
          const cur = num(S.vars[f.v!]) + f.step!;
          storeTo(f.v!, cur);
          if (f.step! > 0 ? cur <= f.end! : cur >= f.end!) { ctx.frames.push(f); ctx.pc = f.start + 1; } else next();
          return;
        }
        if (f.kind === "while") { ctx.pc = f.start; return; }
        // Repeat: loop until its condition is true
        if (truthy(p.stmts[f.start].toks.slice(1))) next(); else { ctx.frames.push(f); ctx.pc = f.start + 1; }
        return;
      }
      case "Lbl ": return next();
      case "Goto ": return this.goto(ctx, strText(t.slice(1)).trim());
      case "IS>(": case "DS<(": {
        const a = args(); const v = target(a[0]), lim = num(evalToks(a[1]).value);
        const cur = num(evalToks(a[0]).value) + (h === "IS>(" ? 1 : -1); storeTo(v, cur);
        ctx.pc += (h === "IS>(" ? cur > lim : cur < lim) ? 2 : 1; return;
      }
      case "Menu(": {
        const a = args(); if (a.length < 3 || a.length % 2 === 0) throw new TIError("SYNTAX", "Usage: Menu(\"title\",\"text1\",label1,…)");
        const title = shown(a[0])[0].text, items: string[] = [], labels: string[] = [];
        for (let i = 1; i < a.length; i += 2) { items.push(shown(a[i])[0].text); labels.push(strText(a[i + 1]).trim()); }
        if (items.length > 7) throw new TIError("ARGUMENT", "Menu( holds at most 7 items.");
        const k = await this.io.menu(title, items);
        return this.goto(ctx, labels[k]);
      }
      case "Return": this.stack.pop(); if (this.stack.length) this.stack[this.stack.length - 1].pc++; return;
      case "Stop": this.stack = []; return;
      case "DelVar ": {
        const n = target(t.slice(1));
        if (/^([A-Z]|theta)$/.test(n)) S.vars[n] = 0; else if (/^L[1-6]$/.test(n)) S.lists[n] = []; else if (/^mat[A-J]$/.test(n)) delete S.mats[n]; else if (/^Str[0-9]$/.test(n)) delete S.strs[n];
        else throw new TIError("SYNTAX", "DelVar needs a variable, list, matrix or string.");
        return next();
      }
      case "Disp ": {
        this.io.showHome();
        for (const a of args()) this.io.disp(shown(a));
        return next();
      }
      case "Output(": {
        const a = args(); if (a.length < 3) throw new TIError("SYNTAX", "Usage: Output(row,column,value)");
        const r = num(evalToks(a[0]).value), c = num(evalToks(a[1]).value);
        if (r < 1 || r > 8 || c < 1 || c > 16 || r !== Math.floor(r) || c !== Math.floor(c)) throw new TIError("DOMAIN", "Output( takes a row 1–8 and a column 1–16.");
        this.io.showHome();
        this.io.output(r, c, shown(a[2]).map(x => x.text).join(""));
        return next();
      }
      case "ClrHome": this.io.clrHome(); return next();
      case "ClrTable": return next();
      case "DispGraph": this.io.showGraph(); return next();
      case "DispTable": this.io.showTable(); return next();
      case "Pause ": {
        const rest = t.slice(1);
        if (rest.length) { this.io.showHome(); this.io.disp(shown(rest)); }
        await this.io.pause(); return next();
      }
      case "Input ": {
        const a = args();
        if (!a.length) { this.io.showGraph(); await this.io.pause(); return next(); }
        const prompt = a.length > 1 ? shown(a[0])[0].text : "?";
        await this.ask(prompt, a[a.length - 1]); return next();
      }
      case "Prompt ": {
        for (const v of args()) await this.ask(`${v.map(label).join("")}=?`, v);
        return next();
      }
      case "Equ►String(": {
        const a = args(); const y = a[0]?.[0], i = YVARS.indexOf(y); if (i < 0) throw new TIError("SYNTAX", "Usage: Equ►String(Y1,Str1)");
        storeTo(target(a[1]), S.func[i].toks.map(x => (x.length === 1 && /[a-z]/.test(x) && !"einuvw".includes(x) ? x.toUpperCase() : label(x))).join("")); return next();
      }
      case "String►Equ(": {
        const a = args(); const s = evalToks(a[0]).value, i = YVARS.indexOf(a[1]?.[0]);
        if (typeof s !== "string" || i < 0) throw new TIError("SYNTAX", "Usage: String►Equ(Str1,Y1)");
        S.func[i].toks = tokenize(s); clearCompileCache(); return next();
      }
      case "Fix ": { const n = num(evalToks(t.slice(1)).value); if (n < 0 || n > 9) throw new TIError("DOMAIN"); S.mode.float = Math.round(n); return next(); }
    }
    if (t.length === 1 && MODES[h]) { MODES[h](); return next(); }
    const pn = progName(h);
    if (pn !== null && t.length === 1) {
      if (!S.progs[pn]) throw new TIError("UNDEFINED", `There's no program named ${pn}.`);
      if (this.stack.length > 60) throw new TIError("MEMORY", "Too many programs calling each other.");
      this.stack.push({ prog: compile(pn, S.progs[pn]), pc: 0, frames: [] });
      return; // the caller's pc moves on when the subprogram ends
    }
    if (COMMANDS.includes(h)) {
      const out = runCommand(t, { clearHome: () => this.io.clrHome() });
      if (out && "lines" in out) { this.io.showHome(); for (const [k, v] of out.lines) this.io.disp([{ text: v === "" ? k : `${k}=${typeof v === "number" ? fmtValue(v)[0] : v}`, right: false }]); }
      else if (out && (out as any).graph) this.io.showGraph();
      return next();
    }
    evalToks(t);
    return next();
  }

  goto(ctx: Ctx, l: string) {
    const i = ctx.prog.labels.get(l);
    if (i === undefined) throw new TIError("LABEL", `There's no Lbl ${l} in this program.`);
    // leave the blocks we're jumping out of (the TI-83 keeps them and eventually runs out of memory)
    ctx.frames = ctx.frames.filter(f => { const e = ctx.prog.endOf.get(f.start); return e !== undefined && f.start < i && i <= e; });
    ctx.pc = i + 1;
  }

  async ask(prompt: string, v: Tok[]) {
    const name = target(v);
    for (;;) {
      const typed = await this.io.input(prompt);
      if (this.broken) return;
      try {
        if (/^Str[0-9]$/.test(name)) { storeTo(name, strText(typed)); return; }
        storeTo(name, evalToks(typed.length ? typed : ["0"]).value); return;
      } catch (e: any) {
        this.io.disp([{ text: `ERR:${e instanceof TIError ? e.kind : "SYNTAX"}`, right: false }]);
      }
    }
  }
}

function popKind(ctx: Ctx, kind: Frame["kind"]) { const f = ctx.frames[ctx.frames.length - 1]; if (f && f.kind === kind) ctx.frames.pop(); }
/** "Output(1,2,3)": drop the ) that closes the command */
function stripClose(h: Tok, rest: Tok[]): Tok[] {
  if (!h.endsWith("(") || !rest.length || rest[rest.length - 1] !== ")") return rest;
  let d = 0, q = false;
  for (const x of rest) { if (x === "\"") q = !q; else if (!q) { if (x.endsWith("(") || x === "{" || x === "[") d++; if (x === ")" || x === "}" || x === "]") d--; } }
  return d < 0 ? rest.slice(0, -1) : rest;
}
