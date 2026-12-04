// TI-83 keypad: each key has a primary action, a 2nd action and an ALPHA action.
import { Tok } from "../engine/tokens";

export type Action = { ins: Tok[] } | { cmd: string };
export type KeyDef = {
  id: string; label: string; second?: string; alpha?: string;
  a: Action; s?: Action; al?: Action;
  cls?: string; area?: string;
};
const I = (...t: Tok[]): Action => ({ ins: t });
const C = (c: string): Action => ({ cmd: c });

export const KEYS: KeyDef[] = [
  { id: "Y=", label: "Y=", second: "STAT PLOT", a: C("Y="), s: C("STATPLOT"), cls: "fn" },
  { id: "WINDOW", label: "WINDOW", second: "TBLSET", a: C("WINDOW"), s: C("TBLSET"), cls: "fn" },
  { id: "ZOOM", label: "ZOOM", second: "FORMAT", a: C("ZOOM"), s: C("FORMAT"), cls: "fn" },
  { id: "TRACE", label: "TRACE", second: "CALC", a: C("TRACE"), s: C("CALC"), cls: "fn" },
  { id: "GRAPH", label: "GRAPH", second: "TABLE", a: C("GRAPH"), s: C("TABLE"), cls: "fn" },

  { id: "2ND", label: "2nd", a: C("2ND"), cls: "second" },
  { id: "MODE", label: "MODE", second: "QUIT", a: C("MODE"), s: C("QUIT"), cls: "dark" },
  { id: "DEL", label: "DEL", second: "INS", a: C("DEL"), s: C("INS"), cls: "dark" },
  { id: "ALPHA", label: "ALPHA", second: "A-LOCK", a: C("ALPHA"), s: C("A-LOCK"), cls: "alpha" },
  { id: "XTθn", label: "X,T,θ,n", second: "LINK", a: C("XTθn"), s: C("LINK"), cls: "dark" },
  { id: "STAT", label: "STAT", second: "LIST", a: C("STAT"), s: C("LIST"), cls: "dark" },

  { id: "MATH", label: "MATH", second: "TEST", alpha: "A", a: C("MATH"), s: C("TEST"), al: I("A"), cls: "dark" },
  { id: "MATRX", label: "MATRX", second: "ANGLE", alpha: "B", a: C("MATRX"), s: C("ANGLE"), al: I("B"), cls: "dark" },
  { id: "PRGM", label: "PRGM", second: "DRAW", alpha: "C", a: C("PRGM"), s: C("DRAW"), al: I("C"), cls: "dark" },
  { id: "VARS", label: "VARS", second: "DISTR", a: C("VARS"), s: C("DISTR"), cls: "dark" },
  { id: "CLEAR", label: "CLEAR", a: C("CLEAR"), cls: "dark" },

  { id: "x⁻¹", label: "x⁻¹", second: "FINANCE", alpha: "D", a: I("⁻¹"), s: C("FINANCE"), al: I("D"), cls: "dark" },
  { id: "SIN", label: "SIN", second: "SIN⁻¹", alpha: "E", a: I("sin("), s: I("sin⁻¹("), al: I("E"), cls: "dark" },
  { id: "COS", label: "COS", second: "COS⁻¹", alpha: "F", a: I("cos("), s: I("cos⁻¹("), al: I("F"), cls: "dark" },
  { id: "TAN", label: "TAN", second: "TAN⁻¹", alpha: "G", a: I("tan("), s: I("tan⁻¹("), al: I("G"), cls: "dark" },
  { id: "^", label: "^", second: "π", alpha: "H", a: I("^"), s: I("π"), al: I("H"), cls: "op" },

  { id: "x²", label: "x²", second: "√", alpha: "I", a: I("²"), s: I("√("), al: I("I"), cls: "dark" },
  { id: ",", label: ",", second: "EE", alpha: "J", a: I(","), s: I("ᴇ"), al: I("J"), cls: "dark" },
  { id: "(", label: "(", second: "{", alpha: "K", a: I("("), s: I("{"), al: I("K"), cls: "dark" },
  { id: ")", label: ")", second: "}", alpha: "L", a: I(")"), s: I("}"), al: I("L"), cls: "dark" },
  { id: "÷", label: "÷", second: "e", alpha: "M", a: I("div"), s: I("e"), al: I("M"), cls: "op" },

  { id: "LOG", label: "LOG", second: "10ˣ", alpha: "N", a: I("log("), s: I("10^("), al: I("N"), cls: "dark" },
  { id: "7", label: "7", second: "u", alpha: "O", a: I("7"), s: I("u"), al: I("O"), cls: "num" },
  { id: "8", label: "8", second: "v", alpha: "P", a: I("8"), s: I("v"), al: I("P"), cls: "num" },
  { id: "9", label: "9", second: "w", alpha: "Q", a: I("9"), s: I("w"), al: I("Q"), cls: "num" },
  { id: "×", label: "×", second: "[", alpha: "R", a: I("mul"), s: I("["), al: I("R"), cls: "op" },

  { id: "LN", label: "LN", second: "eˣ", alpha: "S", a: I("ln("), s: I("e^("), al: I("S"), cls: "dark" },
  { id: "4", label: "4", second: "L4", alpha: "T", a: I("4"), s: I("L₄"), al: I("T"), cls: "num" },
  { id: "5", label: "5", second: "L5", alpha: "U", a: I("5"), s: I("L₅"), al: I("U"), cls: "num" },
  { id: "6", label: "6", second: "L6", alpha: "V", a: I("6"), s: I("L₆"), al: I("V"), cls: "num" },
  { id: "−", label: "−", second: "]", alpha: "W", a: I("sub"), s: I("]"), al: I("W"), cls: "op" },

  { id: "STO", label: "STO→", second: "RCL", alpha: "X", a: I("→"), s: C("RCL"), al: I("X"), cls: "dark" },
  { id: "1", label: "1", second: "L1", alpha: "Y", a: I("1"), s: I("L₁"), al: I("Y"), cls: "num" },
  { id: "2", label: "2", second: "L2", alpha: "Z", a: I("2"), s: I("L₂"), al: I("Z"), cls: "num" },
  { id: "3", label: "3", second: "L3", alpha: "θ", a: I("3"), s: I("L₃"), al: I("θ"), cls: "num" },
  { id: "+", label: "+", second: "MEM", alpha: "\"", a: I("+"), s: C("MEM"), al: I("\""), cls: "op" },

  { id: "ON", label: "ON", second: "OFF", a: C("ON"), s: C("OFF"), cls: "dark" },
  { id: "0", label: "0", second: "CATALOG", alpha: "␣", a: I("0"), s: C("CATALOG"), al: I(" "), cls: "num" },
  { id: ".", label: ".", second: "i", alpha: ":", a: I("."), s: I("i"), al: I(":"), cls: "num" },
  { id: "(−)", label: "(−)", second: "ANS", alpha: "?", a: I("neg"), s: I("Ans"), al: I("?"), cls: "num" },
  { id: "ENTER", label: "ENTER", second: "ENTRY", alpha: "SOLVE", a: C("ENTER"), s: C("ENTRY"), al: C("SOLVE"), cls: "enter" },
];

/** Letter typed with ALPHA for each key, used to pick menu items past 9 (TI uses A, B, C…). */
export const ALPHA_OF: Record<string, string> = Object.fromEntries(KEYS.filter(k => k.alpha).map(k => [k.id, k.alpha!]));
