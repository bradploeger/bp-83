// Read TI-83/83+/84+ program files (.8xp / .83p) into BP-83 token lines.
import { Tok, sub } from "../engine/tokens";

const S1: Record<number, Tok> = {
  0x01: "►DMS", 0x02: "►Dec", 0x03: "►Frac", 0x04: "→", 0x06: "[", 0x07: "]", 0x08: "{", 0x09: "}", 0x0A: "ʳ", 0x0B: "°",
  0x0C: "⁻¹", 0x0D: "²", 0x0E: "ᵀ", 0x0F: "³", 0x10: "(", 0x11: ")", 0x12: "round(", 0x13: "pxl-Test(", 0x14: "augment(",
  0x15: "rowSwap(", 0x16: "row+(", 0x17: "*row(", 0x18: "*row+(", 0x19: "max(", 0x1A: "min(", 0x1B: "R►Pr(", 0x1C: "R►Pθ(",
  0x1D: "P►Rx(", 0x1E: "P►Ry(", 0x1F: "median(", 0x20: "randM(", 0x21: "mean(", 0x22: "solve(", 0x23: "seq(", 0x24: "fnInt(",
  0x25: "nDeriv(", 0x27: "fMin(", 0x28: "fMax(", 0x29: " ", 0x2A: "\"", 0x2B: ",", 0x2C: "i", 0x2D: "!", 0x2E: "CubicReg ",
  0x2F: "QuartReg ", 0x3A: ".", 0x3B: "ᴇ", 0x3C: " or ", 0x3D: " xor ", 0x3E: ":", 0x40: " and ", 0x5B: "θ",
  0x64: "Radian", 0x65: "Degree", 0x66: "Normal", 0x67: "Sci", 0x68: "Eng", 0x69: "Float", 0x6A: "=", 0x6B: "<", 0x6C: ">",
  0x6D: "≤", 0x6E: "≥", 0x6F: "≠", 0x70: "+", 0x71: "sub", 0x72: "Ans", 0x73: "Fix ", 0x76: "Func", 0x77: "Param", 0x78: "Polar",
  0x79: "Seq", 0x82: "mul", 0x83: "div", 0x85: "ClrDraw", 0x93: "Text(", 0x94: " nPr ", 0x95: " nCr ", 0x96: "FnOn ", 0x97: "FnOff ",
  0x98: "StorePic ", 0x99: "RecallPic ", 0x9A: "StoreGDB ", 0x9B: "RecallGDB ", 0x9C: "Line(", 0x9D: "Vertical ", 0x9E: "Pt-On(",
  0x9F: "Pt-Off(", 0xA0: "Pt-Change(", 0xA1: "Pxl-On(", 0xA2: "Pxl-Off(", 0xA3: "Pxl-Change(", 0xA4: "Shade(", 0xA5: "Circle(",
  0xA6: "Horizontal ", 0xA7: "Tangent(", 0xA8: "DrawInv ", 0xA9: "DrawF ", 0xAB: "rand", 0xAC: "π", 0xAD: "getKey", 0xAF: "?",
  0xB0: "neg", 0xB1: "int(", 0xB2: "abs(", 0xB3: "det(", 0xB4: "identity(", 0xB5: "dim(", 0xB6: "sum(", 0xB7: "prod(", 0xB8: "not(",
  0xB9: "iPart(", 0xBA: "fPart(", 0xBC: "√(", 0xBD: "³√(", 0xBE: "ln(", 0xBF: "e^(", 0xC0: "log(", 0xC1: "10^(", 0xC2: "sin(",
  0xC3: "sin⁻¹(", 0xC4: "cos(", 0xC5: "cos⁻¹(", 0xC6: "tan(", 0xC7: "tan⁻¹(", 0xC8: "sinh(", 0xC9: "sinh⁻¹(", 0xCA: "cosh(",
  0xCB: "cosh⁻¹(", 0xCC: "tanh(", 0xCD: "tanh⁻¹(", 0xCE: "If ", 0xCF: "Then", 0xD0: "Else", 0xD1: "While ", 0xD2: "Repeat ",
  0xD3: "For(", 0xD4: "End", 0xD5: "Return", 0xD6: "Lbl ", 0xD7: "Goto ", 0xD8: "Pause ", 0xD9: "Stop", 0xDA: "IS>(", 0xDB: "DS<(",
  0xDC: "Input ", 0xDD: "Prompt ", 0xDE: "Disp ", 0xDF: "DispGraph", 0xE0: "Output(", 0xE1: "ClrHome", 0xE2: "Fill(", 0xE3: "SortA(",
  0xE4: "SortD(", 0xE5: "DispTable", 0xE6: "Menu(", 0xE9: "PlotsOn ", 0xEA: "PlotsOff ", 0xF0: "^", 0xF1: "ˣ√", 0xF2: "1-Var Stats ",
  0xF3: "2-Var Stats ", 0xF4: "LinReg(a+bx) ", 0xF5: "ExpReg ", 0xF6: "LnReg ", 0xF7: "PwrReg ", 0xF8: "Med-Med ", 0xF9: "QuadReg ",
  0xFA: "ClrList ", 0xFB: "ClrTable", 0xFF: "LinReg(ax+b) ",
};
for (let d = 0; d <= 9; d++) S1[0x30 + d] = String(d);
for (let c = 0; c < 26; c++) S1[0x41 + c] = String.fromCharCode(65 + c);

const FMT: Tok[] = ["", "", "", "", "CoordOn", "CoordOff", "Connected", "Dot", "AxesOn", "AxesOff", "GridOn", "GridOff", "LabelOn", "LabelOff"];
const BB: Record<number, Tok> = {
  0x00: "npv(", 0x01: "irr(", 0x02: "bal(", 0x03: "ΣPrn(", 0x04: "ΣInt(", 0x05: "►Nom(", 0x06: "►Eff(", 0x07: "dbd(", 0x08: "lcm(",
  0x09: "gcd(", 0x0A: "randInt(", 0x0B: "randBin(", 0x0C: "sub(", 0x0D: "stdDev(", 0x0E: "variance(", 0x0F: "inString(",
  0x10: "normalcdf(", 0x11: "invNorm(", 0x12: "tcdf(", 0x13: "χ²cdf(", 0x14: "Fcdf(", 0x15: "binompdf(", 0x16: "binomcdf(",
  0x17: "poissonpdf(", 0x18: "poissoncdf(", 0x19: "geometpdf(", 0x1A: "geometcdf(", 0x1B: "normalpdf(", 0x1C: "tpdf(", 0x1D: "χ²pdf(",
  0x1E: "Fpdf(", 0x1F: "randNorm(", 0x20: "tvm_Pmt", 0x21: "tvm_I%", 0x22: "tvm_PV", 0x23: "tvm_N", 0x24: "tvm_FV", 0x25: "conj(",
  0x26: "real(", 0x27: "imag(", 0x28: "angle(", 0x29: "cumSum(", 0x2A: "expr(", 0x2B: "length(", 0x2C: "ΔList(", 0x2D: "ref(",
  0x2E: "rref(", 0x2F: "►Rect", 0x30: "►Polar", 0x31: "e", 0x32: "SinReg ", 0x33: "Logistic ", 0x35: "ShadeNorm(", 0x36: "Shade_t(",
  0x37: "Shadeχ²(", 0x38: "ShadeF(", 0x39: "Matr►list(", 0x3A: "List►matr(", 0x54: "DelVar ",
};
// lowercase letters (0xBBB0 …): the TI skips 0xBBBB
"abcdefghijk".split("").forEach((ch, i) => (BB[0xB0 + i] = ch));
"lmnopqrstuvwxyz".split("").forEach((ch, i) => (BB[0xBC + i] = ch));
const STAT: Record<number, Tok> = { 0x01: "RegEQ", 0x02: "statN", 0x03: "x̄", 0x04: "Σx", 0x05: "Σx²", 0x06: "Sx", 0x07: "σx", 0x08: "minX", 0x09: "maxX",
  0x0A: "minY", 0x0B: "maxY", 0x0C: "ȳ", 0x0D: "Σy", 0x0E: "Σy²", 0x0F: "Sy", 0x10: "σy", 0x11: "Σxy", 0x12: "regR", 0x13: "Med", 0x14: "Q1", 0x15: "Q3",
  0x16: "regA", 0x17: "regB", 0x18: "regC", 0x19: "regD", 0x1A: "regE" };
const WIN: Record<number, Tok> = { 0x02: "Xscl", 0x03: "Yscl", 0x0A: "Xmin", 0x0B: "Xmax", 0x0C: "Ymin", 0x0D: "Ymax", 0x0E: "Tmin", 0x0F: "Tmax", 0x10: "θmin", 0x11: "θmax" };

export type Imported = { name: string; lines: Tok[][]; unknown: number; locked: boolean };

/** parse a .8xp file; throws with a readable message if it isn't one */
export function parse8xp(buf: ArrayBuffer): Imported {
  const b = new Uint8Array(buf);
  const sig = String.fromCharCode(...b.slice(0, 8));
  if (sig !== "**TI83F*" && sig !== "**TI83**") throw new Error("This isn't a TI-83/84 program file (.8xp).");
  const E = 55;
  const hdrLen = b[E] | (b[E + 1] << 8);
  const type = b[E + 4];
  if (type !== 0x05 && type !== 0x06) throw new Error("This file holds a TI variable that isn't a program.");
  let name = "";
  for (let i = 0; i < 8; i++) { const c = b[E + 5 + i]; if (!c) break; name += c === 0x5B ? "θ" : String.fromCharCode(c); }
  const data = E + 4 + hdrLen;
  const n = b[data] | (b[data + 1] << 8);
  const t = b.slice(data + 2, data + 2 + n);
  const lines: Tok[][] = [[]]; let unknown = 0;
  const push = (x: Tok) => lines[lines.length - 1].push(x);
  for (let i = 0; i < t.length; i++) {
    const c = t[i], d = t[i + 1];
    if (c === 0x3F) { lines.push([]); continue; }
    if (c === 0x5C) { i++; if (d <= 9) push(`[${"ABCDEFGHIJ"[d]}]`); else unknown++; continue; }
    if (c === 0x5D) { i++; if (d <= 5) push(`L${sub(d + 1)}`); else unknown++; continue; }
    if (c === 0x5E) {
      i++;
      if (d >= 0x10 && d <= 0x19) push(`Y${sub((d - 0x10 + 1) % 10)}`);
      else if (d >= 0x20 && d <= 0x2B) push(`${d % 2 === 0 ? "X" : "Y"}${sub(Math.floor((d - 0x20) / 2) + 1)}ᴛ`);
      else if (d >= 0x40 && d <= 0x45) push(`r${sub(d - 0x40 + 1)}`);
      else if (d >= 0x80 && d <= 0x82) push("uvw"[d - 0x80]);
      else unknown++;
      continue;
    }
    if (c === 0x5F) { // prgm followed by the name's letters
      let nm = ""; let j = i + 1;
      while (j < t.length && ((t[j] >= 0x41 && t[j] <= 0x5B) || (t[j] >= 0x30 && t[j] <= 0x39)) && nm.length < 8) { nm += t[j] === 0x5B ? "θ" : String.fromCharCode(t[j]); j++; }
      push("prgm" + nm); i = j - 1; continue;
    }
    if (c === 0x60 || c === 0x61) { i++; push(String((d + 1) % 10)); continue; } // Pic/GDB number after StorePic etc.
    if (c === 0x62) { i++; const s = STAT[d]; s ? push(s) : unknown++; continue; }
    if (c === 0x63) { i++; const s = WIN[d]; s ? push(s) : unknown++; continue; }
    if (c === 0x7E) { i++; const s = FMT[d]; s ? push(s) : unknown++; continue; }
    if (c === 0xAA) { i++; if (d <= 9) push(`Str${(d + 1) % 10}`); else unknown++; continue; }
    if (c === 0xBB) { i++; const s = BB[d]; s ? push(s) : (unknown++, push("?")); continue; }
    if (c === 0xEF) { i++; unknown++; push("?"); continue; } // TI-84 Plus only tokens
    const s = S1[c];
    if (s !== undefined) push(s); else { unknown++; push("?"); }
  }
  return { name, lines, unknown, locked: type === 0x06 };
}
