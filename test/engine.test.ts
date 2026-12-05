import { evalToks, tokenize, fmtValue, S, compileGraph, translate } from "../src/engine/calc";
import { regress, twoVar, T } from "../src/engine/stats";
import { tvmSolve } from "../src/engine/finance";
import { solveRoot } from "../src/engine/calc";
let fails = 0;
function ev(src: string) { const r = evalToks(tokenize(src)); return fmtValue(r.value, r.display).join("\n"); }
function eq(src: string, want: string) {
  let got: string; try { got = ev(src); } catch (e: any) { got = "ERR:" + (e.kind || e.message); }
  const ok = got === want; if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${src.padEnd(34)} -> ${got}${ok ? "" : "   (want " + want + ")"}`);
}
eq("2+3*4", "14");
eq("1/3", ".3333333333");
eq("1/3►Frac", "1/3");
eq(".75+1/8►Frac", "7/8");
eq("2^10", "1024");
eq("sqrt(2)", "1.414213562");
eq("-5+2", "⁻3");
eq("5→A", "5");
eq("A^2", "25");
eq("3A", "15");
eq("A(2)", "10");
eq("2(3+1)", "8");
eq("Ans+1", "9");
eq("sin(pi/6)", ".5");
eq("e^(1)", "2.718281828");
eq("ln(e^(2))", "2");
eq("log(1000)", "3");
eq("5!", "120");
eq("5 nCr 2", "10");
eq("5 nPr 2", "20");
eq("3ˣ√8", "2");
eq("{1,2,3}→L1", "{1 2 3}");
eq("L1*2", "{2 4 6}");
eq("L1*L1", "{1 4 9}");
eq("sum(L1)", "6");
eq("L1(2)", "2");
eq("dim(L1)", "3");
eq("mean({1,2,3,4})", "2.5");
eq("[[1,2][3,4]]→[A]", "[[1 2]\n [3 4]]");
eq("det([A])", "⁻2");
eq("[A]⁻¹", "[[ ⁻2   1]\n [1.5 ⁻.5]]");
eq("[A]*[A]", "[[ 7 10]\n [15 22]]");
eq("[A]ᵀ", "[[1 3]\n [2 4]]");
eq("rref([[1,2,3][4,5,6]])", "[[1 0 ⁻1]\n [0 1  2]]");
eq("sqrt(-1)", "ERR:NONREAL ANS");
eq("1/0", "ERR:DIVIDE BY 0");
eq("normalcdf(-1,1)", ".6826894921");
eq("invNorm(.975)", "1.959963985");
eq("binompdf(10,.5,3)", ".1171875");
eq("tcdf(-2,2,10)", ".9266119653");
eq("nDeriv(X^3,X,2)", "12.000001");
eq("fnInt(X^2,X,0,3)", "9");
eq("fMax(-(X-2)^2,X,0,5)", "2");
eq("solve(X^2-2,X,1)", "1.414213562");
eq("seq(X^2,X,1,4)", "{1 4 9 16}");
eq("2ᴇ3", "2000");
eq("1ᴇ⁻4", "1ᴇ⁻4");
eq("12345678901", "1.23456789ᴇ10");
eq("3=3", "1");
eq("2>3", "0");
eq("int(-2.5)", "⁻3");
eq("iPart(-2.5)", "⁻2");
eq("round(1.23456,2)", "1.23");
eq("cumSum({1,2,3})", "{1 3 6}");
eq("1→X:X+1", "2");
eq("abs(-4)", "4");
eq("randInt(1,1)", "1");
eq("√(16", "4");
eq("sin(30", "⁻.9880316241"); // radians, closing ) optional
S.mode.angle = "Degree";
eq("sin(30)", ".5");
eq("tan⁻¹(1)", "45");
S.mode.angle = "Radian";
eq("sin(30°)", ".5");
S.mode.complex = "a+bi";
eq("sqrt(-4)", "2i");
eq("(1+2i)(3-i)", "5+5i");
S.mode.complex = "Real";
S.mode.float = 2; eq("1/3", ".33"); S.mode.float = -1;
S.mode.notation = "Sci"; eq("1234", "1.234ᴇ3"); S.mode.notation = "Normal";
// tvm: 30yr mortgage 200000 @ 6%
const t = { N: 360, I: 6, PV: 200000, PMT: 0, FV: 0, PY: 12, CY: 12, begin: false };
console.log("PMT", tvmSolve(t, "PMT", solveRoot).toFixed(2), "(want -1199.10)");
console.log("I", tvmSolve({ ...t, PMT: -1199.101050, I: 0 }, "I", solveRoot).toFixed(6), "(want 6)");
console.log("N", tvmSolve({ ...t, PMT: -1199.101050 }, "N", solveRoot).toFixed(4), "(want 360)");
S.tvm = { ...t } as any;
eq("tvm_Pmt", "⁻1199.10105");
eq("►Eff(6,12)", "6.167781186");
eq("npv(10,-100,{50,60})", "-4.958677686".replace("-", "⁻"));
eq("irr(-100,{60,60})", "13.06623863");
// regressions
const xs = [1, 2, 3, 4, 5], ys = [2.1, 3.9, 6.2, 7.8, 10.1];
const r = regress("LinReg(ax+b)", xs, ys); console.log("LinReg", r.eq, r.coef.r.toFixed(6));
console.log("QuadReg", regress("QuadReg", [0, 1, 2, 3], [1, 2, 5, 10]).eq, "(want 1X^2+0X+1)");
console.log("ExpReg", regress("ExpReg", [0, 1, 2, 3], [2, 6, 18, 54]).eq);
const sx = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(x => x * 0.5), sy = sx.map(x => 3 * Math.sin(1.3 * x + 0.4) + 2);
console.log("SinReg", regress("SinReg", sx, sy).eq);
const lx = [0, 1, 2, 3, 4, 5, 6, 7, 8], ly = lx.map(x => 10 / (1 + 4 * Math.exp(-0.9 * x)));
console.log("Logistic", regress("Logistic", lx, ly).eq);
console.log("TTest", T.TTest(5, 5.4, 1.2, 25, "≠").map(l => l.join("=")).join("  "));
console.log("1PropZInt", T["1-PropZInt"](55, 100, .95).map(l => l.join("=")).join("  "));
// graph compile
for (const s of ["a sin(bx)", "y^2 = x^3 + ax + b", "y^2 = x^3 + 2x + 3 (mod 97)", "x^2 + y^2 = 9", "y = mod(x, 3)", "3e^(-x^2/2)", "Y1+1"]) {
  const c = compileGraph(tokenize(s)); console.log("graph", s.padEnd(30), c.kind, c.err || "", c.syms.join(","), "|", translate(tokenize(s), "graph"));
}
// sequences
S.win.nMin = 1; S.seq.u = { toks: tokenize("u(n-1)*2"), init: tokenize("3"), on: true } as any;
eq("u(4)", "24");
S.seq.u = { toks: tokenize("u(n-1)+u(n-2)"), init: tokenize("{1,1}"), on: true } as any;
eq("u(10)", "55");
// strings keep their spaces and letter case
{ const t = tokenize('Text(2,3,"Hi there")'); const ok = t.join("|") === 'Text(|2|,|3|,|"|H|i| |t|h|e|r|e|"|)'; if (!ok) fails++; console.log(`${ok ? "ok  " : "FAIL"} tokenize keeps spaces inside quotes -> ${t.join("|")}`); }
console.log(fails ? `${fails} FAILED` : "all passed");
if (fails) process.exit(1);
// ---- strings
{
  const t = (src: string, want: string) => eq(src, want);
  t('"HELLO"→Str1', "HELLO");
  t('Str1+" WORLD"', "HELLO WORLD");
  t('length(Str1)', "5");
  t('sub(Str1,2,3)', "ELL");
  t('inString(Str1,"LL")', "3");
  t('expr("2+3*4")', "14");
  t('Str1="HELLO"', "1");
  t('"A"≠"B"', "1");
  t('"Hi there"', "Hi there");
  console.log(fails ? `${fails} FAILED (with strings)` : "strings passed");
  if (fails) process.exit(1);
}
