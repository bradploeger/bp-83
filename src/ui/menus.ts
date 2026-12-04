// Menu contents, arranged like the TI-83's.
import { App, MTab, MItem, Screen } from "./app";
import { Tok, tokenize, sub, LISTS, MATS } from "../engine/tokens";
import { S, fmtReal } from "../engine/calc";
import { REGS } from "./commands";
import { TEST_NAMES, testScreen, statPlotScreen, Catalog } from "./screens";
import { MatrixEditor } from "./grid";
import { Graph } from "../graph/graph";
import { resetState } from "./persist";

const I = (label: string, tok?: Tok | Tok[], hint?: string): MItem => ({ label, ins: Array.isArray(tok) ? tok : [tok ?? label], hint });
const R = (label: string, run: () => void, hint?: string): MItem => ({ label, run, hint });

export function installMenus(app: App, g: Graph, me: MatrixEditor, cat: Catalog) {
  const H = app.menuHandlers, C = app.globalCmd;
  const openGraph = () => { if (app.cur !== g) app.open("graph"); };
  let testEl: Screen | null = null;
  const openTest = (n: string) => {
    if (testEl) { testEl.el.remove(); app.screens.delete(testEl.id); }
    testEl = testScreen(app, n); app.add(testEl); app.open(testEl.id);
  };
  const plotScreens = [0, 1, 2].map(i => { const s = statPlotScreen(app, i); app.add(s); return s; });

  H.set("MATH", () => [
    { title: "MATH", items: [I("►Frac"), I("►Dec"), I("³"), I("³√("), I("ˣ√"), I("fMin("), I("fMax("), I("nDeriv("), I("fnInt("), R("Solver…", () => app.open("solver")), I("solve(")] },
    { title: "NUM", items: [I("abs("), I("round("), I("iPart("), I("fPart("), I("int("), I("min("), I("max("), I("lcm("), I("gcd("), I("mod(", "mod(", "remainder"), I("(mod p)", "(mod ", "Y= congruence")] },
    { title: "CPX", items: [I("conj("), I("real("), I("imag("), I("angle("), I("abs("), I("►Rect"), I("►Polar")] },
    { title: "PRB", items: [I("rand"), I("nPr", " nPr "), I("nCr", " nCr "), I("!"), I("randInt("), I("randNorm("), I("randBin(")] },
  ]);
  H.set("TEST", () => [
    { title: "TEST", items: [I("="), I("≠"), I(">"), I("≥"), I("<"), I("≤")] },
    { title: "LOGIC", items: [I("and", " and "), I("or", " or "), I("xor", " xor "), I("not(")] },
  ]);
  H.set("ANGLE", () => [{ title: "ANGLE", items: [I("°"), I("ʳ"), I("►DMS"), I("R►Pr("), I("R►Pθ("), I("P►Rx("), I("P►Ry(")] }]);
  const dims = (m: string) => { const v = S.mats["mat" + m[1]]; return v ? `${v.length}×${v[0].length}` : ""; };
  H.set("MATRX", () => [
    { title: "NAMES", items: MATS.map(m => I(m, m, dims(m))) },
    { title: "MATH", items: [I("det("), I("ᵀ"), I("dim("), I("Fill("), I("identity("), I("randM("), I("augment("), I("Matr►list("), I("List►matr("), I("cumSum("), I("ref("), I("rref("), I("rowSwap("), I("row+("), I("*row("), I("*row+(")] },
    { title: "EDIT", items: MATS.map(m => R(m, () => me.edit("mat" + m[1]), dims(m))) },
  ]);
  H.set("LIST", () => [
    { title: "NAMES", items: LISTS.map(l => I(l, l, `${S.lists["L" + "₀₁₂₃₄₅₆".indexOf(l[1])].length} items`)) },
    { title: "OPS", items: [I("SortA("), I("SortD("), I("dim("), I("Fill("), I("seq("), I("cumSum("), I("ΔList("), I("augment("), I("List►matr("), I("Matr►list(")] },
    { title: "MATH", items: [I("min("), I("max("), I("mean("), I("median("), I("sum("), I("prod("), I("stdDev("), I("variance(")] },
  ]);
  H.set("STAT", () => [
    { title: "EDIT", items: [R("Edit…", () => app.open("listedit")), I("SortA("), I("SortD("), I("ClrList", "ClrList "), I("SetUpEditor")] },
    { title: "CALC", items: [I("1-Var Stats", "1-Var Stats "), I("2-Var Stats", "2-Var Stats "), ...REGS.map(r => I(r, r + " "))] },
    { title: "TESTS", items: TEST_NAMES.map(n => R(n === "ANOVA(" ? "ANOVA(" : n, () => openTest(n))) },
  ]);
  H.set("DISTR", () => [
    { title: "DISTR", items: ["normalpdf(", "normalcdf(", "invNorm(", "invT(", "tpdf(", "tcdf(", "χ²pdf(", "χ²cdf(", "Fpdf(", "Fcdf(", "binompdf(", "binomcdf(", "poissonpdf(", "poissoncdf(", "geometpdf(", "geometcdf("].map(x => I(x)) },
    { title: "DRAW", items: [I("ShadeNorm(", "ShadeNorm(", "lower,upper[,μ,σ]"), I("Shade_t(", "Shade_t(", "lower,upper,df"), I("Shadeχ²(", "Shadeχ²(", "lower,upper,df"), I("ShadeF(", "ShadeF(", "lower,upper,n,d")] },
  ]);
  const v = (label: string, tok: Tok) => { const sc: any = { ...S.statv }; const val = { "x̄": sc.xbar, "Sx": sc.Sx, "σx": sc.sigmax, "ȳ": sc.ybar, "Sy": sc.Sy, "σy": sc.sigmay, "n": sc.statn, "Σx": sc.sumx, "Σx²": sc.sumx2, "Σy": sc.sumy, "Σy²": sc.sumy2, "Σxy": sc.sumxy } as any; const x = val[label] ?? sc[{ regA: "rega", regB: "regb", regC: "regc", regD: "regd", regE: "rege", regR: "regr", regR2: "regr2" }[tok as string] ?? tok]; return I(label, tok, typeof x === "number" ? fmtReal(x) : ""); };
  H.set("VARS", () => [
    { title: "VARS", items: [
      { label: "Window…", sub: () => [
        { title: "X/Y", items: ["Xmin", "Xmax", "Xscl", "Ymin", "Ymax", "Yscl", "Xres"].map(x => I(x)) },
        { title: "T/θ", items: ["Tmin", "Tmax", "Tstep", "θmin", "θmax", "θstep"].map(x => I(x)) },
        { title: "U/V/W", items: ["u(nMin)", "v(nMin)", "w(nMin)", "nMin", "nMax", "PlotStart", "PlotStep"].map(x => I(x)) },
      ] },
      { label: "Statistics…", sub: () => [
        { title: "XY", items: [v("n", "statN"), v("x̄", "x̄"), v("Sx", "Sx"), v("σx", "σx"), v("ȳ", "ȳ"), v("Sy", "Sy"), v("σy", "σy"), v("minX", "minX"), v("maxX", "maxX"), v("minY", "minY"), v("maxY", "maxY")] },
        { title: "Σ", items: [v("Σx", "Σx"), v("Σx²", "Σx²"), v("Σy", "Σy"), v("Σy²", "Σy²"), v("Σxy", "Σxy")] },
        { title: "EQ", items: [R("RegEQ", () => { if (!S.regEq) return app.toast("Run a regression first (STAT ▸ CALC)."); app.insertTo(app.menu?.target ?? app.cur, tokenize(S.regEq)); }, S.regEq), v("a", "regA"), v("b", "regB"), v("c", "regC"), v("d", "regD"), v("e", "regE"), v("r", "regR"), v("r²", "regR2")] },
        { title: "PTS", items: [v("Q1", "Q1"), v("Med", "Med"), v("Q3", "Q3")] },
      ] },
      { label: "Table…", sub: () => [{ title: "TABLE", items: [I("TblStart"), I("ΔTbl")] }] },
    ] },
    { title: "Y-VARS", items: [
      { label: "Function…", sub: () => [{ title: "FUNCTION", items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(i => I(`Y${sub(i)}`)) }] },
      { label: "Parametric…", sub: () => [{ title: "PARAMETRIC", items: [1, 2, 3, 4, 5, 6].flatMap(i => [I(`X${sub(i)}ᴛ`), I(`Y${sub(i)}ᴛ`)]) }] },
      { label: "Polar…", sub: () => [{ title: "POLAR", items: [1, 2, 3, 4, 5, 6].map(i => I(`r${sub(i)}`)) }] },
      { label: "On/Off…", sub: () => [{ title: "ON/OFF", items: [I("FnOn", "FnOn "), I("FnOff", "FnOff ")] }] },
    ] },
  ]);
  H.set("FINANCE", () => [
    { title: "CALC", items: [R("TVM Solver…", () => app.open("tvm")), I("tvm_Pmt"), I("tvm_I%"), I("tvm_PV"), I("tvm_N"), I("tvm_FV"), I("npv("), I("irr("), I("bal("), I("ΣPrn("), I("ΣInt("), I("►Nom("), I("►Eff("), I("dbd(")] },
    { title: "VARS", items: [I("N", "tvmN"), I("I%", "tvmI"), I("PV", "tvmPV"), I("PMT", "tvmPMT"), I("FV", "tvmFV"), I("P/Y", "tvmPY"), I("C/Y", "tvmCY")] },
  ]);
  H.set("ZOOM", () => [
    { title: "ZOOM", items: [
      R("ZBox", () => { openGraph(); g.startZBox(); }), R("Zoom In", () => { openGraph(); g.zoomAt(4); }), R("Zoom Out", () => { openGraph(); g.zoomAt(1 / 4); }),
      R("ZDecimal", () => { openGraph(); g.zDecimal(); }), R("ZSquare", () => { openGraph(); g.zSquare(); }), R("ZStandard", () => { openGraph(); g.zStandard(); }),
      R("ZTrig", () => { openGraph(); g.zTrig(); }), R("ZInteger", () => { openGraph(); g.zInteger(); }), R("ZoomStat", () => { openGraph(); g.zStat(); }), R("ZoomFit", () => { openGraph(); g.zFit(); }),
    ] },
    { title: "MEMORY", items: [R("ZPrevious", () => { openGraph(); g.zPrev(); })] },
  ]);
  H.set("CALC", () => [{ title: "CALCULATE", items: [
    R("value", () => g.startCalc("value")), R("zero", () => g.startCalc("zero")), R("minimum", () => g.startCalc("min")), R("maximum", () => g.startCalc("max")),
    R("intersect", () => g.startCalc("inter")), R("dy/dx", () => g.startCalc("dydx")), R("∫f(x)dx", () => g.startCalc("int")),
  ] }]);
  const plotDesc = (i: number) => { const p = S.plots[i]; return `${p.on ? "On" : "Off"} · ${p.type} · ${p.xl}${p.type === "scatter" || p.type === "xyline" ? "," + p.yl : ""}`; };
  H.set("STATPLOT", () => [{ title: "STAT PLOTS", items: [
    ...[0, 1, 2].map(i => R(`Plot${i + 1}…`, () => app.open(plotScreens[i].id), plotDesc(i))),
    I("PlotsOff", "PlotsOff "), I("PlotsOn", "PlotsOn "),
  ] }]);
  H.set("MEM", () => [{ title: "MEMORY", items: [
    R("About…", () => app.toast("BP-83 · everything is stored only on this device. No accounts, no tracking.", 4200)),
    I("ClrAllLists"),
    { label: "Reset…", sub: () => [{ title: "RESET", items: [R("No", () => {}), R("Reset all memory", () => resetState(), "clears variables, lists, Y= and settings")] }] },
  ] }]);
  // DRAW: on the graph screen the drawing items become touch tools; anywhere else they paste the command
  const onGraph = () => app.cur === g;
  const paste = (t: Tok) => app.insertTo(onGraph() ? app.screens.get("home")! : app.cur, [t]);
  const D = (label: string, tok: Tok, tool: any, hint: string) => R(label, () => (onGraph() && tool ? g.startTool(tool) : paste(tok)), hint);
  H.set("DRAW", () => [
    { title: "DRAW", items: [
      R("ClrDraw", () => { if (onGraph()) { S.draw = []; app.save(); g.draw(); app.toast("Drawings cleared."); } else paste("ClrDraw"); }, "erase all drawings"),
      D("Line(", "Line(", "line", "X1,Y1,X2,Y2"), D("Horizontal", "Horizontal ", "hline", "Y"), D("Vertical", "Vertical ", "vline", "X"),
      R("Tangent(", () => (onGraph() ? g.startCalc("tan") : paste("Tangent(")), "expression,X"),
      D("DrawF", "DrawF ", null, "expression"), D("Shade(", "Shade(", null, "lower,upper[,Xl,Xr]"), D("DrawInv", "DrawInv ", null, "expression"),
      D("Circle(", "Circle(", "circle", "X,Y,r"), D("Text(", "Text(", "text", "row,col,value"), R("Pen", () => g.startTool("pen"), "draw by hand"),
    ] },
    { title: "POINTS", items: [
      D("Pt-On(", "Pt-On(", "pt-on", "X,Y[,mark]"), D("Pt-Off(", "Pt-Off(", "pt-off", "X,Y[,mark]"), D("Pt-Change(", "Pt-Change(", "pt-change", "X,Y"),
      D("Pxl-On(", "Pxl-On(", "pxl-on", "row,col"), D("Pxl-Off(", "Pxl-Off(", "pxl-off", "row,col"), D("Pxl-Change(", "Pxl-Change(", "pxl-change", "row,col"),
      D("pxl-Test(", "pxl-Test(", null, "row 0–62, col 0–94"),
    ] },
    { title: "STO", items: [D("StorePic", "StorePic ", null, "0–9"), D("RecallPic", "RecallPic ", null, "0–9"), D("StoreGDB", "StoreGDB ", null, "0–9"), D("RecallGDB", "RecallGDB ", null, "0–9")] },
  ]);
  H.set("PRGM", () => [{ title: "PRGM", items: [R("Programs are coming", () => app.toast("TI-BASIC programs are planned for a later version."))] }]);

  // screen shortcuts
  C.set("Y=", () => app.open("yeq"));
  C.set("WINDOW", () => app.open("window"));
  C.set("TBLSET", () => app.open("tblset"));
  C.set("FORMAT", () => app.open("format"));
  C.set("TABLE", () => app.open("table"));
  C.set("MODE", () => app.open("mode"));
  C.set("GRAPH", () => app.open("graph"));
  C.set("TRACE", () => { app.open("graph"); g.startTrace(); });
  C.set("CATALOG", () => cat.open(app.cur));
  C.set("XTθn", () => app.cur.insert?.([{ Func: "X", Par: "T", Pol: "θ", Seq: "n" }[S.mode.graph]]));
  C.set("OFF", () => app.toast("Close the app to turn it off. Everything is saved."));
  C.set("LINK", () => app.toast("LINK isn't available on a phone."));
  C.set("RCL", () => app.toast("RCL isn't in this version yet. Tap an earlier answer on the home screen to reuse it."));
  C.set("INS", () => app.toast("Typing always inserts at the cursor."));
}
