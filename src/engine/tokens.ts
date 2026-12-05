// Token model. An entry (home line, Y= row, list cell...) is an array of token ids.
// Most ids are also their on-screen label; a few TI tokens share a label with a letter
// (regression a, b, stat n, TVM N...) so they get their own id and a separate label.

export type Tok = string;

/** id -> on-screen label, for ids whose label differs from the id */
const LABEL: Record<string, string> = {
  regA: "a", regB: "b", regC: "c", regD: "d", regE: "e", regR: "r", regR2: "r²", statN: "n",
  tvmN: "N", tvmI: "I%", tvmPV: "PV", tvmPMT: "PMT", tvmFV: "FV", tvmPY: "P/Y", tvmCY: "C/Y",
  neg: "⁻", sub: "-", mul: "*", div: "/",
  " and ": " and ", " or ": " or ", " xor ": " xor ",
};

/** id -> math.js source text */
const MJS: Record<string, string> = {
  neg: "-", sub: "-", mul: "*", div: "/",
  "²": "^2", "³": "^3", "⁻¹": "^(-1)", "ᵀ": "'",
  "√(": "sqrt(", "³√(": "cbrt(", "π": "pi", "θ": "theta",
  "{": "[", "}": "]",
  "≠": "!=", "≥": ">=", "≤": "<=",
  "sin⁻¹(": "asin(", "cos⁻¹(": "acos(", "tan⁻¹(": "atan(",
  "sinh⁻¹(": "asinh(", "cosh⁻¹(": "acosh(", "tanh⁻¹(": "atanh(",
  "e^(": "e^(", "10^(": "10^(",
  "row+(": "rowPlus(", "*row(": "rowMul(", "*row+(": "rowMulPlus(",
  "χ²pdf(": "chi2pdf(", "χ²cdf(": "chi2cdf(", "ΔList(": "deltaList(",
  "ΣPrn(": "sumPrn(", "ΣInt(": "sumInt(", "►Nom(": "toNom(", "►Eff(": "toEff(",
  "List►matr(": "listToMatr(", "Matr►list(": "matrToList(",
  "R►Pr(": "RtoPr(", "R►Pθ(": "RtoPtheta(", "P►Rx(": "PtoRx(", "P►Ry(": "PtoRy(",
  "x̄": "xbar", "ȳ": "ybar", "Σx": "sumx", "Σx²": "sumx2", "Σy": "sumy", "Σy²": "sumy2", "Σxy": "sumxy",
  "σx": "sigmax", "σy": "sigmay",
  regA: "rega", regB: "regb", regC: "regc", regD: "regd", regE: "rege", regR: "regr", regR2: "regr2", statN: "statn",
  tvmN: "tvmN", tvmI: "tvmI", tvmPV: "tvmPV", tvmPMT: "tvmPMT", tvmFV: "tvmFV", tvmPY: "tvmPY", tvmCY: "tvmCY",
  "θmin": "thetamin", "θmax": "thetamax", "θstep": "thetastep", "ΔTbl": "dTbl",
  "u(nMin)": "unMin", "v(nMin)": "vnMin", "w(nMin)": "wnMin",
  "(mod ": "(mod ", "pxl-Test(": "pxlTest(", "sub(": "tsub(", "length(": "tlength(", "expr(": "texpr(", "tvm_I%": "tvm_I", "SortA(": "SortA(", "SortD(": "SortD(",
};
for (let i = 1; i <= 6; i++) { MJS[`L${sub(i)}`] = `L${i}`; MJS[`r${sub(i)}`] = `r${i}`; MJS[`X${sub(i)}ᴛ`] = `X${i}T`; MJS[`Y${sub(i)}ᴛ`] = `Y${i}T`; }
for (let i = 0; i <= 9; i++) MJS[`Y${sub(i)}`] = `Y${i}`;
for (const c of "ABCDEFGHIJ") MJS[`[${c}]`] = `mat${c}`;

export function sub(i: number) { return String(i).split("").map(d => "₀₁₂₃₄₅₆₇₈₉"[+d]).join(""); }

/** Every token that the tokenizer may produce from typed text (label -> id). */
export const WORDS: string[] = [
  "sin(", "cos(", "tan(", "sin⁻¹(", "cos⁻¹(", "tan⁻¹(", "sinh(", "cosh(", "tanh(", "sinh⁻¹(", "cosh⁻¹(", "tanh⁻¹(",
  "log(", "ln(", "e^(", "10^(", "√(", "³√(", "ˣ√", "abs(", "round(", "iPart(", "fPart(", "int(", "min(", "max(", "lcm(", "gcd(",
  "mod(", "(mod ", "rand", "randInt(", "randNorm(", "randBin(", " nPr ", " nCr ", "!", "conj(", "real(", "imag(", "angle(",
  "►Frac", "►Dec", "►DMS", "►Rect", "►Polar", "nDeriv(", "fnInt(", "fMin(", "fMax(", "solve(",
  " and ", " or ", " xor ", "not(", "=", "≠", ">", "≥", "<", "≤",
  "dim(", "Fill(", "seq(", "cumSum(", "ΔList(", "augment(", "List►matr(", "Matr►list(", "SortA(", "SortD(",
  "mean(", "median(", "sum(", "prod(", "stdDev(", "variance(",
  "det(", "ᵀ", "identity(", "randM(", "rref(", "ref(", "rowSwap(", "row+(", "*row(", "*row+(",
  "normalpdf(", "normalcdf(", "invNorm(", "tpdf(", "tcdf(", "invT(", "χ²pdf(", "χ²cdf(", "Fpdf(", "Fcdf(",
  "binompdf(", "binomcdf(", "poissonpdf(", "poissoncdf(", "geometpdf(", "geometcdf(",
  "tvm_Pmt", "tvm_I%", "tvm_PV", "tvm_N", "tvm_FV", "npv(", "irr(", "bal(", "ΣPrn(", "ΣInt(", "►Nom(", "►Eff(", "dbd(",
  "R►Pr(", "R►Pθ(", "P►Rx(", "P►Ry(", "°", "ʳ",
  "Ans", "π", "θ", "ᴇ", "→", "⁻¹", "²", "³", "{", "}", "[", "]", "(", ")", ",", "^", "+", ":", "\"", "?",
  "Xmin", "Xmax", "Xscl", "Ymin", "Ymax", "Yscl", "Xres", "Tmin", "Tmax", "Tstep", "θmin", "θmax", "θstep",
  "nMin", "nMax", "PlotStart", "PlotStep", "TblStart", "ΔTbl", "u(nMin)", "v(nMin)", "w(nMin)",
  "x̄", "ȳ", "Σx", "Σx²", "Σy", "Σy²", "Σxy", "Sx", "Sy", "σx", "σy", "minX", "maxX", "minY", "maxY", "Q1", "Med", "Q3",
  "RegEQ", "e", "i", "n", "u", "v", "w",
  "ClrDraw", "Line(", "Horizontal ", "Vertical ", "Tangent(", "DrawF ", "Shade(", "DrawInv ", "Circle(", "Text(",
  "Pt-On(", "Pt-Off(", "Pt-Change(", "Pxl-On(", "Pxl-Off(", "Pxl-Change(", "pxl-Test(", "StorePic ", "RecallPic ", "StoreGDB ", "RecallGDB ",
  "ShadeNorm(", "Shade_t(", "Shadeχ²(", "ShadeF(",
  // STAT and Y= commands
  "1-Var Stats ", "2-Var Stats ", "Med-Med ", "LinReg(ax+b) ", "QuadReg ", "CubicReg ", "QuartReg ", "LinReg(a+bx) ", "LnReg ", "ExpReg ", "PwrReg ",
  "Logistic ", "SinReg ", "ClrList ", "SetUpEditor", "ClrAllLists", "FnOn ", "FnOff ", "PlotsOn ", "PlotsOff ",
  // PRGM CTL and I/O
  "If ", "Then", "Else", "For(", "While ", "Repeat ", "End", "Pause ", "Lbl ", "Goto ", "IS>(", "DS<(", "Menu(", "Return", "Stop", "DelVar ",
  "Input ", "Prompt ", "Disp ", "DispGraph", "DispTable", "Output(", "getKey", "ClrHome", "ClrTable",
  // strings
  "Str1", "Str2", "Str3", "Str4", "Str5", "Str6", "Str7", "Str8", "Str9", "Str0", "sub(", "length(", "inString(", "expr(", "Equ►String(", "String►Equ(",
  // mode and format settings that programs can set
  "Radian", "Degree", "Normal", "Sci", "Eng", "Float", "Fix ", "Func", "Param", "Polar", "Seq", "Connected", "Dot", "Real", "a+bi", "re^θi",
  "AxesOn", "AxesOff", "GridOn", "GridOff", "CoordOn", "CoordOff", "LabelOn", "LabelOff",
];
for (let i = 1; i <= 6; i++) WORDS.push(`L${sub(i)}`, `r${sub(i)}`, `X${sub(i)}ᴛ`, `Y${sub(i)}ᴛ`);
for (let i = 0; i <= 9; i++) WORDS.push(`Y${sub(i)}`);
for (const c of "ABCDEFGHIJ") WORDS.push(`[${c}]`);

/** ASCII spellings people type, and Plotline's old syntax */
const ALIAS: Record<string, string> = {
  "sqrt(": "√(", "cbrt(": "³√(", "pi": "π", "theta": "θ", "->": "→", "=>": "→", "<=": "≤", ">=": "≥", "!=": "≠", "==": "=",
  "asin(": "sin⁻¹(", "acos(": "cos⁻¹(", "atan(": "tan⁻¹(", "exp(": "e^(", "**": "^", "×": "mul", "÷": "div", "*": "mul",
  "/": "div", "-": "sub", "−": "sub", "⁻": "neg", "ans": "Ans", "ANS": "Ans", "nCr": " nCr ", "nPr": " nPr ",
  "≡": "=", "L1": "L₁", "L2": "L₂", "L3": "L₃", "L4": "L₄", "L5": "L₅", "L6": "L₆",
  "Y1": "Y₁", "Y2": "Y₂", "Y3": "Y₃", "Y4": "Y₄", "Y5": "Y₅", "Y6": "Y₆", "Y7": "Y₇", "Y8": "Y₈", "Y9": "Y₉", "Y0": "Y₀",
  " and ": " and ", " or ": " or ", " xor ": " xor ", "and": " and ", "or": " or ", "xor": " xor ",
};

const DICT = new Map<string, string>();
for (const w of WORDS) DICT.set(w, w);
for (const [a, b] of Object.entries(ALIAS)) DICT.set(a, b);
// commands written without their trailing space ("Pause" at the end of a line) still read as the command
for (const w of WORDS) if (w.endsWith(" ") && !w.startsWith(" ") && !DICT.has(w.trimEnd())) DICT.set(w.trimEnd(), w);
const MAXLEN = Math.max(...[...DICT.keys()].map(k => k.length));
// words that need a non-letter boundary on both sides when typed in plain text
const WORDY = /^[A-Za-z]+$/;

/** text of tokens inside a string: single characters exactly as typed, other tokens by their label */
export const strText = (t: Tok[]) => t.map(x => (x.length === 1 ? x : label(x))).join("");
export function label(t: Tok): string { return LABEL[t] ?? (/^[a-z]$/.test(t) && !"einuvw".includes(t) ? t.toUpperCase() : t); }
export function show(toks: Tok[]): string { return toks.map(label).join(""); }

/** Is this single-letter token a user variable (A–Z, θ)? Returns the canonical variable name. */
export function varName(t: Tok): string | null {
  if (t === "θ") return "theta";
  if (/^[A-Z]$/.test(t)) return t;
  if (/^[a-z]$/.test(t) && !"einuvw".includes(t)) return t.toUpperCase();
  return null;
}

export function mjs(t: Tok): string {
  if (t in MJS) return MJS[t];
  const v = varName(t);
  if (v) return v;
  return t;
}

/** Turn typed or stored text into tokens: longest dictionary match, otherwise one character. */
export function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let quoted = false;
  while (i < src.length) {
    const ch = src[i];
    // inside "..." every character is kept as typed, spaces included
    if (ch === "\"") { quoted = !quoted; out.push(ch); i++; continue; }
    if (quoted) { out.push(ch); i++; continue; }
    // program calls typed as text: prgmNAME
    const pm = /^prgm([A-Zθ][A-Zθ0-9]{0,7})/.exec(src.slice(i));
    if (pm) { out.push("prgm" + pm[1]); i += pm[0].length; continue; }
    if (ch === " ") {
      // spaces only matter inside " and ", " nCr " etc.; try a spaced word first
      let hit = "";
      for (let L = Math.min(MAXLEN, src.length - i); L > 1; L--) { const s = src.slice(i, i + L); if (DICT.has(s) && s.startsWith(" ")) { hit = s; break; } }
      if (hit) { out.push(DICT.get(hit)!); i += hit.length; } else i++;
      continue;
    }
    let hit = "";
    for (let L = Math.min(MAXLEN, src.length - i); L > 0; L--) {
      const s = src.slice(i, i + L);
      if (!DICT.has(s)) continue;
      // don't read "pi" out of "pix" being a variable product... we do want "pix" -> π X, so allow;
      // but avoid matching a bare letter word in the middle of a longer word like "nCr" handled by DICT
      if (WORDY.test(s) && s.length > 1 && /[A-Za-z]/.test(src[i + L] ?? "") && !DICT.has(s + src[i + L])) {
        // "and"/"or" inside words like "random" -> skip word aliases that are joins
        if (s === "and" || s === "or" || s === "xor" || s === "ans") continue;
      }
      hit = s; break;
    }
    if (hit) { out.push(DICT.get(hit)!); i += hit.length; continue; }
    out.push(ch); i++;
  }
  return out;
}

/** After typing "(", merge a preceding run of letters into a function token if it spells one. */
export function mergeTyped(toks: Tok[], cursor: number): { toks: Tok[]; cursor: number } {
  for (let k = Math.min(10, cursor); k >= 1; k--) {
    const run = toks.slice(cursor - k, cursor);
    if (!run.every(t => t.length === 1 || t === "(")) continue;
    const s = run.join("");
    const hit = DICT.get(s) ?? DICT.get(s.toLowerCase());
    if (hit && hit !== s && (hit.length > 1)) {
      const nt = [...toks.slice(0, cursor - k), hit, ...toks.slice(cursor)];
      return { toks: nt, cursor: cursor - k + 1 };
    }
  }
  return { toks, cursor };
}

export const LISTS = [1, 2, 3, 4, 5, 6].map(i => `L${sub(i)}`);
export const YVARS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(i => `Y${sub(i)}`);
export const MATS = "ABCDEFGHIJ".split("").map(c => `[${c}]`);
