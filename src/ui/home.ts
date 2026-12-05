// Home screen: entry line, history (tap an entry or answer to reuse it), Ans, ENTRY recall.
import { App, Screen } from "./app";
import { LineEditor, esc } from "./editor";
import { Tok, tokenize, show } from "../engine/tokens";
import { S, evalToks, fmtValue, TIError, clearCompileCache } from "../engine/calc";
import { runCommand, fmtLine } from "./commands";
import { Action } from "./keys";
import { extra } from "./persist";

type Item = { in: Tok[]; out?: string[]; lines?: [string, string][]; err?: string; msg?: string };
const OPS = new Set(["+", "sub", "mul", "div", "^", "²", "⁻¹", "→", "!", "ᵀ", "³", "►Frac", "►Dec"]);

export class Home implements Screen {
  id = "home"; title = "BP-83"; el = document.createElement("div");
  ed: LineEditor; hist: Item[] = []; list: HTMLElement; recall = -1;
  constructor(public app: App) {
    this.el.className = "screen home";
    this.el.innerHTML = `<div class="hist"></div><div class="entry"></div>`;
    this.list = this.el.querySelector(".hist")!;
    this.ed = new LineEditor(this.el.querySelector(".entry")!, () => (this.recall = -1));
    this.ed.focus();
    this.hist = (extra.history as Item[]) || [];
    extra.history = this.hist;
    this.list.addEventListener("click", e => {
      const t = (e.target as HTMLElement).closest("[data-h]") as HTMLElement | null; if (!t) return;
      const it = this.hist[+t.dataset.h!]; if (!it) return;
      if (t.dataset.k === "in") this.ed.insert(it.in);
      else if (it.out) this.ed.insert(tokenize(answerText(it.out)));
    });
    this.renderHist();
  }
  show() { this.ed.focus(); this.scroll(); }
  insert(t: Tok[], typed = false) {
    if (!this.ed.toks.length && t.length && OPS.has(t[0]) && this.hist.length) t = ["Ans", ...t];
    this.ed.insert(t, typed);
  }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    const ed = this.ed;
    switch (a.cmd) {
      case "ENTER": this.enter(); return true;
      case "DEL": ed.backspace(); return true;
      case "CLEAR": if (ed.toks.length) ed.clear(); else { this.hist.length = 0; this.renderHist(); this.app.save(); } return true;
      case "LEFT": ed.left(); return true;
      case "RIGHT": ed.right(); return true;
      case "UP": ed.home(); return true;
      case "DOWN": ed.end(); return true;
      case "ENTRY": {
        const ins = this.hist.filter(h => h.in.length).map(h => h.in);
        if (!ins.length) return true;
        this.recall = this.recall < 0 ? ins.length - 1 : (this.recall - 1 + ins.length) % ins.length;
        const r = this.recall; ed.set(ins[r]); this.recall = r; return true;
      }
      case "XTθn": ed.insert([{ Func: "X", Par: "T", Pol: "θ", Seq: "n" }[S.mode.graph]]); return true;
    }
    return false;
  }
  enter() {
    let t = this.ed.toks;
    if (!t.length) { const last = [...this.hist].reverse().find(h => h.in.length); if (!last) return; t = last.in; }
    const item: Item = { in: [...t] };
    let showGraph = false;
    try {
      // statements separated by ':' run in order; the last one is shown
      const parts: Tok[][] = [[]]; let q = false;
      for (const x of t) { if (x === "\"") q = !q; if (x === ":" && !q) parts.push([]); else parts[parts.length - 1].push(x); }
      // prgmNAME runs a program on its own screen; the result comes back here when it finishes
      if (parts.length === 1 && t.length === 1 && t[0].startsWith("prgm")) { this.ed.clear(); this.runProgram?.(t[0].slice(4)); return; }
      for (const part of parts.filter(p => p.length)) {
        delete item.lines; delete item.out;
        const c = runCommand(part, { clearHome: () => { this.hist.length = 0; } });
        if (c && "lines" in c) item.lines = c.lines.map(([k, v]) => [k, v === "" ? "" : fmtLine(v)]);
        else if (c && "text" in c) { if (c.text) item.out = [c.text]; if ((c as any).graph) showGraph = true; }
        else { const r = evalToks(part); item.out = r.text ?? fmtValue(r.value, r.display); }
      }
      if (!item.out && !item.lines) { this.ed.clear(); this.renderHist(); return; }
      this.ed.clear();
      clearCompileCache();
    } catch (e: any) {
      const k = e instanceof TIError ? e.kind : "SYNTAX";
      item.err = "ERR:" + k; item.msg = friendly(k, e.message);
    }
    this.hist.push(item);
    if (this.hist.length > 120) this.hist.splice(0, this.hist.length - 120);
    this.renderHist(); this.app.save();
    if (showGraph) this.app.open("graph");
  }
  runProgram: ((name: string) => void) | null = null;
  /** add a finished program run to the history */
  addRun(name: string, err: { kind: string; message: string } | null) {
    this.hist.push(err ? { in: ["prgm" + name], err: "ERR:" + err.kind, msg: err.message } : { in: ["prgm" + name], out: ["Done"] });
    this.renderHist(); this.app.save();
  }
  renderHist() {
    this.list.innerHTML = this.hist.map((h, i) => {
      let r = `<div class="h"><div class="hin" data-h="${i}" data-k="in">${esc(show(h.in))}</div>`;
      if (h.err) r += `<div class="herr"><b>${h.err}</b>${h.msg ? `<span>${esc(h.msg)}</span>` : ""}</div>`;
      if (h.out) r += `<div class="hout" data-h="${i}" data-k="out">${h.out.map(l => `<div>${esc(l)}</div>`).join("")}</div>`;
      if (h.lines) r += `<div class="hlines">${h.lines.map(([k, v]) => v === "" ? `<div class="hl0">${esc(k)}</div>` : `<div><span>${esc(k)}</span><span>=${esc(v)}</span></div>`).join("")}</div>`;
      return r + "</div>";
    }).join("");
    this.scroll();
  }
  scroll() { requestAnimationFrame(() => { this.list.scrollTop = this.list.scrollHeight; }); }
}

/** turn a displayed answer back into typeable text */
function answerText(lines: string[]) {
  const s = lines.join("").trim();
  if (/^[[{]/.test(s)) return s.replace(/\s+/g, ",").replace(/([[{]),/g, "$1").replace(/,([\]}])/g, "$1");
  return s;
}
function friendly(kind: string, msg: string) {
  const M: Record<string, string> = {
    SYNTAX: "Check the entry for a missing value or a misplaced operator.",
    "DIVIDE BY 0": "Something was divided by zero.",
    DOMAIN: "A value is outside what this function accepts.",
    "DIM MISMATCH": "The lists or matrices don't have matching sizes.",
    "INVALID DIM": "That element or size doesn't exist.",
    "DATA TYPE": "A list, matrix or number was used where another kind is needed.",
    UNDEFINED: "A variable, list or function has no value yet.",
    "NONREAL ANS": "The answer isn't a real number. Set MODE to a+bi to see it.",
    "SINGULAR MAT": "The matrix has no inverse.",
    OVERFLOW: "The result is too large.",
    "NO SIGN CHNG": "No solution was found near the guess. Try another guess or bounds.",
  };
  if (msg && !/^[A-Z ]+$/.test(msg) && msg !== kind && !/char \d/.test(msg) && msg.length < 140) return msg;
  return M[kind] || msg;
}
