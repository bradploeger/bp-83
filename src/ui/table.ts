// TABLE: values of the Y= functions from TblStart in steps of ΔTbl (equation and mod-p rows list every y).
import { App, Screen } from "./app";
import { Action } from "./keys";
import { esc } from "./editor";
import { sub } from "../engine/tokens";
import { S, fmtReal } from "../engine/calc";
import { Graph } from "../graph/graph";

export class Table implements Screen {
  id = "table"; title = "Table"; el = document.createElement("div");
  r = 0; c = 1; start = 0; nrows = 8;
  constructor(public app: App, public graph: Graph) {
    this.el.className = "screen table";
    this.el.addEventListener("click", e => {
      const td = (e.target as HTMLElement).closest("[data-rc]") as HTMLElement | null; if (!td) return;
      const [r, c] = td.dataset.rc!.split(",").map(Number); this.r = r; this.c = c; this.render();
    });
    new ResizeObserver(() => { if (!this.el.hidden) this.render(); }).observe(this.el);
  }
  show() { this.start = S.win.TblStart; this.graph.gs = this.graph.gs; this.graph.prepare(); this.render(); }
  cols() {
    const g = this.graph, m = S.mode.graph;
    const head = m === "Par" ? "T" : m === "Pol" ? "θ" : m === "Seq" ? "n" : "X";
    const cols: { h: string; color?: string; v: (x: number) => string; full: (x: number) => string }[] = [{ h: head, v: x => fmtReal(x, S.mode, 7), full: x => fmtReal(x) }];
    const w = S.win;
    for (const gr of g.graphs) {
      const color = gr.color;
      if (gr.kind === "explicit" || gr.kind === "seq") cols.push({ h: gr.label, color, v: x => fmtReal(gr.f!(x), S.mode, 7), full: x => fmtReal(gr.f!(x)) });
      else if (gr.kind === "par") {
        cols.push({ h: gr.label, color, v: x => fmtReal(gr.X!(x), S.mode, 7), full: x => fmtReal(gr.X!(x)) });
        cols.push({ h: gr.label.replace("X", "Y"), color, v: x => fmtReal(gr.Y!(x), S.mode, 7), full: x => fmtReal(gr.Y!(x)) });
      } else if (gr.kind === "pol") cols.push({ h: gr.label, color, v: x => fmtReal(gr.f!(x), S.mode, 7), full: x => fmtReal(gr.f!(x)) });
      else if (gr.kind === "implicit") {
        const ys = (x: number) => g.ysAt(gr, x, w.Ymin, w.Ymax);
        const list = (x: number, n: number) => { const a = ys(x); return a.length ? a.slice(0, n).map(v => fmtReal(v, S.mode, 6)).join(", ") + (a.length > n ? ", …" : "") : "none"; };
        cols.push({ h: `Y${sub((gr.idx + 1) % 10)}`, color, v: x => list(x, 2), full: x => "Y = " + list(x, 8) + " (in the window)" });
      } else if (gr.kind === "modular") {
        const ys = (x: number) => { const r = g.modSolve(gr); if (!r.p || !Number.isInteger(x) || x < 0 || x >= r.p) return null; return r.byX.get(x) || []; };
        cols.push({ h: `Y${sub((gr.idx + 1) % 10)}`, color, v: x => { const a = ys(x); return a === null ? "—" : a.length ? a.slice(0, 3).join(", ") + (a.length > 3 ? ", …" : "") : "none"; }, full: x => { const a = ys(x); return a === null ? "Only whole numbers 0…p−1 have solutions" : a.length ? "Y = " + a.join(", ") : "No solutions"; } });
      }
    }
    return cols;
  }
  render() {
    const cols = this.cols();
    const h = this.el.clientHeight || 300;
    this.nrows = Math.max(4, Math.floor((h - 70) / 30));
    if (this.c >= cols.length) this.c = cols.length - 1;
    const step = S.mode.graph === "Seq" ? Math.max(1, Math.round(S.win.dTbl)) : S.win.dTbl;
    const xs = Array.from({ length: this.nrows }, (_, i) => +(this.start + i * step).toPrecision(12));
    if (cols.length === 1) {
      this.el.innerHTML = `<p class="empty">Turn on a function in Y= to see its table.</p>`; return;
    }
    const x = xs[this.r] ?? xs[0], col = cols[this.c];
    this.el.innerHTML = `<div class="twrap"><table><thead><tr>${cols.map((c, j) => `<th>${c.color ? `<span class="dot" style="background:var(${c.color})"></span>` : ""}${esc(c.h)}</th>`).join("")}</tr></thead><tbody>${xs.map((x, i) => `<tr>${cols.map((c, j) => {
      let v: string; try { v = c.v(x); } catch { v = "ERROR"; }
      return `<td data-rc="${i},${j}" class="${i === this.r && j === this.c ? "sel" : ""}">${esc(v)}</td>`;
    }).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="tfoot">${esc(col.h)}=${esc((() => { try { return col.full(x); } catch { return "ERROR"; } })())}</div>`;
  }
  onKey(a: Action): boolean {
    if ("ins" in a) return true;
    const step = S.mode.graph === "Seq" ? Math.max(1, Math.round(S.win.dTbl)) : S.win.dTbl;
    switch (a.cmd) {
      case "UP": if (this.r > 0) this.r--; else this.start -= step; this.render(); return true;
      case "DOWN": if (this.r < this.nrows - 1) this.r++; else this.start += step; this.render(); return true;
      case "LEFT": if (this.c > 0) this.c--; this.render(); return true;
      case "RIGHT": this.c++; this.render(); return true;
      case "CLEAR": case "ENTER": case "DEL": return true;
    }
    return false;
  }
}
