// DRAW menu: drawings live as a list of steps in S.draw and are redrawn over the graph after every
// pan or zoom. Steps in graph coordinates move with the graph; pixel steps (Pxl-On, Text) use the
// TI-83's 95×63 pixel screen scaled to the canvas, so they stay put on screen like on the calculator.
import { Tok, label } from "../engine/tokens";
import { S, compileGraph, run, num, fmtReal, evalToks, fmtValue, TIError, scope } from "../engine/calc";
import { D } from "../engine/stats";

export type DrawOp =
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; erase?: boolean }
  | { k: "hline"; y: number } | { k: "vline"; x: number }
  | { k: "tangent"; x: number; y: number; m: number }
  | { k: "drawf"; toks: Tok[]; inv?: boolean }
  | { k: "shade"; lo: Tok[]; hi: Tok[]; xl?: number; xr?: number }
  | { k: "circle"; x: number; y: number; r: number }
  | { k: "text"; row: number; col: number; s: string }
  | { k: "pt"; x: number; y: number; mark: number; on: boolean }
  | { k: "pxl"; row: number; col: number; on: boolean }
  | { k: "pen"; pts: number[] }
  | { k: "dist"; d: "norm" | "t" | "chi2" | "F"; lo: number; hi: number; p: number[] };

export const PX_COLS = 95, PX_ROWS = 63;
/** text of tokens inside a string: single characters exactly as typed, other tokens by their label */
export const strText = (t: Tok[]) => t.map(x => (x.length === 1 ? x : label(x))).join("");

/** what a graph screen offers the drawing code */
export type Surface = { W: number; H: number; gs: any; toPx(x: number, y: number): [number, number]; toWorld(px: number, py: number): [number, number] };

export function pixelToCanvas(s: Surface, row: number, col: number): [number, number] {
  return [(col + 0.5) * s.W / PX_COLS, (row + 0.5) * s.H / PX_ROWS];
}
export function canvasToPixel(s: Surface, px: number, py: number): [number, number] {
  return [Math.max(0, Math.min(PX_ROWS - 1, Math.floor(py * PX_ROWS / s.H))), Math.max(0, Math.min(PX_COLS - 1, Math.floor(px * PX_COLS / s.W)))];
}

export function addOp(op: DrawOp) {
  // a pixel or point that's already in that state adds nothing (programs redraw them in loops)
  if (op.k === "pxl" && isPxlOn(op.row, op.col) === op.on) return;
  if (op.k === "pt" && isPtOn(op.x, op.y) === op.on && (op.on || !S.draw.some(o => o.k === "pt" && o.x === op.x && o.y === op.y))) return;
  S.draw.push(op);
  if (S.draw.length > 4000) S.draw.splice(0, S.draw.length - 4000);
}
export function isPtOn(x: number, y: number) {
  for (let i = S.draw.length - 1; i >= 0; i--) { const o = S.draw[i]; if (o.k === "pt" && o.x === x && o.y === y) return o.on; }
  return false;
}
export function isPxlOn(r: number, c: number) {
  for (let i = S.draw.length - 1; i >= 0; i--) { const o = S.draw[i]; if (o.k === "pxl" && o.row === r && o.col === c) return o.on; }
  return false;
}

/** compile a function-of-X argument (DrawF, Shade, DrawInv) */
function fnOf(toks: Tok[], gs: any) {
  const c = compileGraph(toks);
  if (c.err || c.kind !== "explicit") return null;
  return (x: number) => { gs.X = x; try { return num(run(c.code, gs)); } catch { return NaN; } };
}

const DIST = {
  norm: (x: number, p: number[]) => D.normalpdf(x, p[0], p[1]),
  t: (x: number, p: number[]) => D.tpdf(x, p[0]),
  chi2: (x: number, p: number[]) => D.chi2pdf(x, p[0]),
  F: (x: number, p: number[]) => D.Fpdf(x, p[0], p[1]),
};
const AREA = {
  norm: (a: number, b: number, p: number[]) => D.normalcdf(a, b, p[0], p[1]),
  t: (a: number, b: number, p: number[]) => D.tcdf(a, b, p[0]),
  chi2: (a: number, b: number, p: number[]) => D.chi2cdf(a, b, p[0]),
  F: (a: number, b: number, p: number[]) => D.Fcdf(a, b, p[0], p[1]),
};

export function renderDraw(ctx: CanvasRenderingContext2D, s: Surface, col: { ink: string; paper: string; accent: string }, font: string) {
  const W = s.W, H = s.H, w = S.win;
  const px = Math.max(1.6, W / PX_COLS);
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  let distLabel = 0;
  for (const o of S.draw) {
    ctx.strokeStyle = col.ink; ctx.fillStyle = col.ink; ctx.lineWidth = 1.75; ctx.globalAlpha = 1;
    switch (o.k) {
      case "line": {
        ctx.strokeStyle = o.erase ? col.paper : col.ink; ctx.lineWidth = o.erase ? 3.5 : 1.75;
        ctx.beginPath(); ctx.moveTo(...s.toPx(o.x1, o.y1)); ctx.lineTo(...s.toPx(o.x2, o.y2)); ctx.stroke(); break;
      }
      case "hline": { const y = s.toPx(0, o.y)[1]; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); break; }
      case "vline": { const x = s.toPx(o.x, 0)[0]; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); break; }
      case "tangent": {
        const x0 = w.Xmin - (w.Xmax - w.Xmin), x1 = w.Xmax + (w.Xmax - w.Xmin);
        ctx.beginPath(); ctx.moveTo(...s.toPx(x0, o.y + o.m * (x0 - o.x))); ctx.lineTo(...s.toPx(x1, o.y + o.m * (x1 - o.x))); ctx.stroke(); break;
      }
      case "drawf": {
        const f = fnOf(o.toks, s.gs); if (!f) break;
        ctx.beginPath(); let pen = false;
        if (!o.inv) {
          for (let p = 0; p <= W; p += 1) {
            const y = f(s.toWorld(p, 0)[0]); if (!isFinite(y)) { pen = false; continue; }
            const py = Math.max(-1e5, Math.min(1e5, s.toPx(0, y)[1])); pen ? ctx.lineTo(p, py) : ctx.moveTo(p, py); pen = true;
          }
        } else {
          for (let p = 0; p <= H; p += 1) {
            const t = s.toWorld(0, p)[1], x = f(t); if (!isFinite(x)) { pen = false; continue; }
            const qx = Math.max(-1e5, Math.min(1e5, s.toPx(x, 0)[0])); pen ? ctx.lineTo(qx, p) : ctx.moveTo(qx, p); pen = true;
          }
        }
        ctx.stroke(); break;
      }
      case "shade": {
        const lo = fnOf(o.lo, s.gs), hi = fnOf(o.hi, s.gs); if (!lo || !hi) break;
        const a = Math.max(o.xl ?? w.Xmin, w.Xmin), b = Math.min(o.xr ?? w.Xmax, w.Xmax);
        ctx.fillStyle = col.accent; ctx.globalAlpha = 0.28;
        const pa = s.toPx(a, 0)[0], pb = s.toPx(b, 0)[0];
        for (let p = Math.floor(pa); p <= pb; p += 1) {
          const x = s.toWorld(p, 0)[0], y0 = lo(x), y1 = hi(x);
          if (!isFinite(y0) || !isFinite(y1) || y1 <= y0) continue;
          const t = s.toPx(0, y1)[1], btm = s.toPx(0, y0)[1];
          ctx.fillRect(p, Math.max(-2, t), 1.05, Math.min(H + 2, btm) - Math.max(-2, t));
        }
        break;
      }
      case "circle": {
        const [cx, cy] = s.toPx(o.x, o.y), rx = Math.abs(s.toPx(o.x + o.r, 0)[0] - cx), ry = Math.abs(s.toPx(0, o.y + o.r)[1] - cy);
        ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); break;
      }
      case "text": {
        const [x, y] = pixelToCanvas(s, o.row, o.col);
        const size = Math.max(10, Math.min(15, H / PX_ROWS * 6));
        ctx.font = `${size}px ${font}`; ctx.textBaseline = "top"; ctx.textAlign = "left";
        const tw = ctx.measureText(o.s).width;
        ctx.fillStyle = col.paper; ctx.globalAlpha = 0.85; ctx.fillRect(x - W / PX_COLS / 2 - 1, y - H / PX_ROWS / 2 - 1, tw + 3, size + 3);
        ctx.globalAlpha = 1; ctx.fillStyle = col.ink; ctx.fillText(o.s, x - W / PX_COLS / 2, y - H / PX_ROWS / 2); break;
      }
      case "pt": {
        const [x, y] = s.toPx(o.x, o.y);
        if (!o.on) { ctx.fillStyle = col.paper; ctx.fillRect(x - 5, y - 5, 10, 10); break; }
        if (o.mark === 2) { ctx.lineWidth = 1.5; ctx.strokeRect(x - 3.5, y - 3.5, 7, 7); }
        else if (o.mark === 3) { ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill(); }
        break;
      }
      case "pxl": {
        const [x, y] = pixelToCanvas(s, o.row, o.col);
        ctx.fillStyle = o.on ? col.ink : col.paper;
        ctx.fillRect(x - W / PX_COLS / 2, y - H / PX_ROWS / 2, Math.max(px, W / PX_COLS), Math.max(px, H / PX_ROWS)); break;
      }
      case "pen": {
        const p = o.pts; if (p.length < 2) break;
        ctx.lineWidth = 2.25; ctx.beginPath(); ctx.moveTo(...s.toPx(p[0], p[1]));
        for (let i = 2; i < p.length; i += 2) ctx.lineTo(...s.toPx(p[i], p[i + 1]));
        if (p.length === 2) ctx.lineTo(...s.toPx(p[0], p[1]));
        ctx.stroke(); break;
      }
      case "dist": {
        const f = (x: number) => DIST[o.d](x, o.p);
        const a = Math.max(o.lo, w.Xmin), b = Math.min(o.hi, w.Xmax);
        ctx.fillStyle = col.accent; ctx.globalAlpha = 0.3;
        if (b > a) {
          ctx.beginPath(); ctx.moveTo(s.toPx(a, 0)[0], s.toPx(0, 0)[1]);
          for (let p = s.toPx(a, 0)[0]; p <= s.toPx(b, 0)[0]; p += 1) { const y = f(s.toWorld(p, 0)[0]); if (isFinite(y)) ctx.lineTo(p, s.toPx(0, y)[1]); }
          ctx.lineTo(s.toPx(b, 0)[0], s.toPx(0, 0)[1]); ctx.closePath(); ctx.fill();
        }
        ctx.globalAlpha = 1; ctx.beginPath(); let pen = false;
        for (let p = 0; p <= W; p += 1) { const y = f(s.toWorld(p, 0)[0]); if (!isFinite(y)) { pen = false; continue; } const py = s.toPx(0, y)[1]; pen ? ctx.lineTo(p, py) : ctx.moveTo(p, py); pen = true; }
        ctx.stroke();
        const area = AREA[o.d](o.lo, o.hi, o.p);
        const lines = [`Area=${fmtReal(area)}`, `low=${fmtReal(o.lo)}  up=${fmtReal(o.hi)}`];
        ctx.font = `12px ${font}`; ctx.textBaseline = "top"; ctx.textAlign = "left";
        lines.forEach((t, i) => { const y = 46 + distLabel * 36 + i * 16; ctx.fillStyle = col.paper; ctx.globalAlpha = .85; ctx.fillRect(8, y - 1, ctx.measureText(t).width + 6, 15); ctx.globalAlpha = 1; ctx.fillStyle = col.ink; ctx.fillText(t, 11, y); });
        distLabel++;
        break;
      }
    }
  }
  ctx.restore();
}

/* ---------- home-screen DRAW commands ---------- */
export const DRAW_CMDS = ["ClrDraw", "Line(", "Horizontal ", "Vertical ", "Tangent(", "DrawF ", "Shade(", "DrawInv ", "Circle(", "Text(",
  "Pt-On(", "Pt-Off(", "Pt-Change(", "Pxl-On(", "Pxl-Off(", "Pxl-Change(", "StorePic ", "RecallPic ", "StoreGDB ", "RecallGDB ",
  "ShadeNorm(", "Shade_t(", "Shadeχ²(", "ShadeF("];

const n = (t: Tok[]) => { if (!t.length) throw new TIError("SYNTAX", "A value is missing."); return num(evalToks(t).value); };
const intIn = (v: number, lo: number, hi: number, what: string) => {
  const k = Math.round(v); if (k !== v || k < lo || k > hi) throw new TIError("DOMAIN", `${what} must be a whole number from ${lo} to ${hi}.`); return k;
};
/** run one DRAW command; returns true if the graph should be shown */
export function runDraw(name: string, args: Tok[][]): boolean {
  const need = (k: number, usage: string) => { if (args.length < k) throw new TIError("ARGUMENT", `Usage: ${usage}`); };
  switch (name) {
    case "ClrDraw": S.draw = []; return true;
    case "Line(": need(4, "Line(X1,Y1,X2,Y2[,0])"); addOp({ k: "line", x1: n(args[0]), y1: n(args[1]), x2: n(args[2]), y2: n(args[3]), erase: args[4] ? n(args[4]) === 0 : false }); return true;
    case "Horizontal": need(1, "Horizontal Y"); addOp({ k: "hline", y: n(args[0]) }); return true;
    case "Vertical": need(1, "Vertical X"); addOp({ k: "vline", x: n(args[0]) }); return true;
    case "Tangent(": {
      need(2, "Tangent(expression,X)");
      const c = compileGraph(args[0]); if (c.err || c.kind !== "explicit") throw new TIError("SYNTAX", c.err || "Tangent( needs a function of X.");
      const sc = scope(), x = n(args[1]), f = (v: number) => { sc.X = v; return num(run(c.code, sc)); };
      const h = 1e-3, m = (f(x + h) - f(x - h)) / (2 * h), y = f(x);
      if (!isFinite(m) || !isFinite(y)) throw new TIError("DOMAIN", "The function has no tangent there.");
      addOp({ k: "tangent", x, y, m }); return true;
    }
    case "DrawF": case "DrawInv": {
      need(1, `${name} expression`);
      const c = compileGraph(args[0]); if (c.err || c.kind !== "explicit") throw new TIError("SYNTAX", c.err || `${name} needs a function of X.`);
      addOp({ k: "drawf", toks: args[0], inv: name === "DrawInv" }); return true;
    }
    case "Shade(": {
      need(2, "Shade(lower,upper[,Xleft,Xright])");
      for (const a of args.slice(0, 2)) { const c = compileGraph(a); if (c.err || c.kind !== "explicit") throw new TIError("SYNTAX", c.err || "Shade( needs functions of X."); }
      addOp({ k: "shade", lo: args[0], hi: args[1], xl: args[2] ? n(args[2]) : undefined, xr: args[3] ? n(args[3]) : undefined }); return true;
    }
    case "Circle(": need(3, "Circle(X,Y,radius)"); addOp({ k: "circle", x: n(args[0]), y: n(args[1]), r: Math.abs(n(args[2])) }); return true;
    case "Text(": {
      need(3, "Text(row,column,value)");
      const row = intIn(n(args[0]), 0, PX_ROWS - 1, "The row"), colm = intIn(n(args[1]), 0, PX_COLS - 1, "The column");
      const s = args.slice(2).map(a => (a[0] === "\"" ? strText(a.slice(1, a[a.length - 1] === "\"" ? -1 : undefined)) : fmtValue(evalToks(a).value).join(" "))).join("");
      addOp({ k: "text", row, col: colm, s }); return true;
    }
    case "Pt-On(": case "Pt-Off(": case "Pt-Change(": {
      need(2, `${name}X,Y${name === "Pt-Change(" ? "" : "[,mark]"})`);
      const x = n(args[0]), y = n(args[1]), mark = args[2] ? intIn(n(args[2]), 1, 3, "The mark") : 1;
      const on = name === "Pt-On(" ? true : name === "Pt-Off(" ? false : !isPtOn(x, y);
      addOp({ k: "pt", x, y, mark, on }); return true;
    }
    case "Pxl-On(": case "Pxl-Off(": case "Pxl-Change(": {
      need(2, `${name}row,column)`);
      const row = intIn(n(args[0]), 0, PX_ROWS - 1, "The row"), c = intIn(n(args[1]), 0, PX_COLS - 1, "The column");
      const on = name === "Pxl-On(" ? true : name === "Pxl-Off(" ? false : !isPxlOn(row, c);
      addOp({ k: "pxl", row, col: c, on }); return true;
    }
    case "StorePic": { need(1, "StorePic n"); const k = intIn(n(args[0]), 0, 9, "The picture number"); S.pics[k] = JSON.parse(JSON.stringify(S.draw)); return false; }
    case "RecallPic": {
      need(1, "RecallPic n"); const k = intIn(n(args[0]), 0, 9, "The picture number");
      if (!S.pics[k]) throw new TIError("UNDEFINED", `Pic${k} is empty. Save one with StorePic ${k}.`);
      S.draw.push(...JSON.parse(JSON.stringify(S.pics[k]))); return true;
    }
    case "StoreGDB": {
      need(1, "StoreGDB n"); const k = intIn(n(args[0]), 0, 9, "The GDB number");
      S.gdbs[k] = JSON.parse(JSON.stringify({ win: S.win, mode: { graph: S.mode.graph, connected: S.mode.connected }, fmt: S.fmt, func: S.func, par: S.par, pol: S.pol, seq: S.seq }));
      return false;
    }
    case "RecallGDB": {
      need(1, "RecallGDB n"); const k = intIn(n(args[0]), 0, 9, "The GDB number"); const g = S.gdbs[k];
      if (!g) throw new TIError("UNDEFINED", `GDB${k} is empty. Save one with StoreGDB ${k}.`);
      Object.assign(S.win, g.win); Object.assign(S.mode, g.mode); Object.assign(S.fmt, g.fmt);
      S.func = g.func; S.par = g.par; S.pol = g.pol; S.seq = g.seq; return true;
    }
    case "ShadeNorm(": need(2, "ShadeNorm(lower,upper[,μ,σ])"); addOp({ k: "dist", d: "norm", lo: n(args[0]), hi: n(args[1]), p: [args[2] ? n(args[2]) : 0, args[3] ? n(args[3]) : 1] }); return true;
    case "Shade_t(": need(3, "Shade_t(lower,upper,df)"); addOp({ k: "dist", d: "t", lo: n(args[0]), hi: n(args[1]), p: [n(args[2])] }); return true;
    case "Shadeχ²(": need(3, "Shadeχ²(lower,upper,df)"); addOp({ k: "dist", d: "chi2", lo: n(args[0]), hi: n(args[1]), p: [n(args[2])] }); return true;
    case "ShadeF(": need(4, "ShadeF(lower,upper,numerator df,denominator df)"); addOp({ k: "dist", d: "F", lo: n(args[0]), hi: n(args[1]), p: [n(args[2]), n(args[3])] }); return true;
  }
  return false;
}
