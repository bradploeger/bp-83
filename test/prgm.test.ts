// Headless TI-BASIC tests: programs run against a fake screen with scripted input.
import { S, TIError } from "../src/engine/calc";
import { tokenize, Tok } from "../src/engine/tokens";
import { Runner, IO, DispItem } from "../src/prgm/interp";

let fails = 0;
function fakeIO(inputs: string[] = [], menuPicks: number[] = []) {
  const out: string[] = [];
  const io: IO = {
    disp: (items: DispItem[]) => items.forEach(i => out.push(i.text)),
    output: (r, c, t) => out.push(`@${r},${c}:${t}`),
    clrHome: () => out.push("<clr>"),
    input: async p => { out.push(p); return tokenize(inputs.shift() ?? "0"); },
    pause: async () => { out.push("<pause>"); },
    menu: async (title, items) => { out.push(`<menu ${title}: ${items.join("|")}>`); return menuPicks.shift() ?? 0; },
    showHome: () => {}, showGraph: () => out.push("<graph>"), showTable: () => out.push("<table>"),
    yield: async () => {},
  };
  return { io, out };
}
const prog = (name: string, src: string) => { S.progs[name] = src.trim().split("\n").map(l => tokenize(l.trim().replace(/^:/, ""))); };

async function check(title: string, src: string, want: string, opts: { inputs?: string[]; menu?: number[]; extra?: Record<string, string> } = {}) {
  for (const [n, s] of Object.entries(opts.extra ?? {})) prog(n, s);
  prog("T", src);
  const { io, out } = fakeIO(opts.inputs, opts.menu);
  const r = new Runner(io);
  let got: string;
  try { await r.run("T"); got = out.join(" "); }
  catch (e: any) { got = out.join(" ") + ` ERR:${e instanceof TIError ? e.kind : "?"}${e.line !== undefined ? "@" + e.line : ""}`; }
  const ok = got === want; if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${title.padEnd(28)} ${got}${ok ? "" : "\n       want " + want}`);
}

(async () => {
  await check("Disp numbers and text", `Disp "HI",2+3,{1,2}`, "HI 5 {1 2}");
  await check("For( loop", `0→S\nFor(I,1,10)\nS+I→S\nEnd\nDisp S`, "55");
  await check("For( step and skip", `For(I,10,1,⁻3)\nDisp I\nEnd\nFor(J,5,1)\nDisp 99\nEnd`, "10 7 4 1");
  await check("If single line", `5→A\nIf A>3\nDisp "BIG"\nIf A>9\nDisp "HUGE"\nDisp "END"`, "BIG END");
  await check("If Then Else End", `2→A\nIf A=1\nThen\nDisp "ONE"\nElse\nDisp "NOT ONE"\nEnd\nDisp "OK"`, "NOT ONE OK");
  await check("nested If in For", `For(N,1,4)\nIf fPart(N/2)=0\nThen\nDisp N\nEnd\nEnd`, "2 4");
  await check("While", `1→X\nWhile X<100\n2X→X\nEnd\nDisp X`, "128");
  await check("Repeat runs once", `0→K\nRepeat K≥3\nK+1→K\nEnd\nDisp K`, "3");
  await check("Goto Lbl loop", `0→A\nLbl A1\nA+1→A\nIf A<5\nGoto A1\nDisp A`, "5");
  await check("Goto out of For", `For(I,1,100)\nIf I=7\nGoto X\nEnd\nLbl X\nDisp I`, "7");
  await check("IS>( and DS<(", `0→A\nIS>(A,0)\nDisp "SKIP"\nDisp A\n5→B\nDS<(B,5)\nDisp "SKIP"\nDisp B`, "1 4");
  await check("colon chains", `1→A:2→B:Disp A+B`, "3");
  await check("strings", `"ABC"→Str1\nDisp Str1+"D",length(Str1)\nDisp sub(Str1,2,1)`, "ABCD 3 B");
  await check("Input number", `Input "N?",N\nDisp N²`, "N? 49", { inputs: ["7"] });
  await check("Input string", `Input "NAME?",Str1\nDisp "HI "+Str1`, "NAME? HI BRAD", { inputs: ['BRAD'] });
  await check("Prompt", `Prompt A,B\nDisp A*B`, "A=? B=? 12", { inputs: ["3", "4"] });
  await check("Menu(", `Menu("PICK","ONE",1,"TWO",2)\nLbl 1\nDisp 1\nStop\nLbl 2\nDisp 2`, "<menu PICK: ONE|TWO> 2", { menu: [1] });
  await check("Pause", `Pause "WAIT"\nDisp "GO"`, "WAIT <pause> GO");
  await check("Output( and ClrHome", `ClrHome\nOutput(3,5,"HELLO")`, "<clr> @3,5:HELLO");
  await check("subprogram + Return", `Disp "A"\nprgmSUB\nDisp "C"`, "A B C", { extra: { SUB: `Disp "B"\nReturn\nDisp "NO"` } });
  await check("subprogram falls off end", `prgmSUB\nprgmSUB\nDisp "Z"`, "B B Z", { extra: { SUB: `Disp "B"` } });
  await check("Stop in subprogram", `prgmSUB\nDisp "NO"`, "B", { extra: { SUB: `Disp "B"\nStop` } });
  await check("FnOff from text", `FnOn\nFnOff 1\nDisp 0`, "0");
  if (S.func[0].on) { fails++; console.log("FAIL FnOff 1 left Y1 on"); }
  await check("DelVar", `5→A\nDelVar A\nDisp A`, "0");
  await check("lists in a loop", `{}→L1\nFor(I,1,5)\nI²→L1(I)\nEnd\nDisp L1`, "{1 4 9 16 25}");
  await check("mode commands", `Degree\nDisp sin(90)\nRadian`, "1");
  await check("drawing shows graph", `ClrDraw\nLine(0,0,1,1)\nDispGraph`, "<graph> <graph> <graph>");
  await check("error reports line", `1→A\n2→B\n1/0`, " ERR:DIVIDE BY 0@2");
  await check("missing End", `For(I,1,3)\nDisp I`, " ERR:SYNTAX@0");
  await check("missing label", `Goto Q`, " ERR:LABEL@0");
  // getKey: a key pressed while looping ends the loop
  {
    prog("K", `0→K\nRepeat K\ngetKey→K\nEnd\nDisp K`);
    const { io, out } = fakeIO(); const r = new Runner(io); let n = 0;
    io.yield = async () => { if (++n === 3) r.key(105); };
    await r.run("K"); const ok = out.join(" ") === "105"; if (!ok) fails++;
    console.log(`${ok ? "ok  " : "FAIL"} ${"getKey".padEnd(28)} ${out.join(" ")}`);
  }
  // break with ON
  {
    prog("L", `Lbl A\nGoto A`);
    const { io } = fakeIO(); const r = new Runner(io); let n = 0;
    io.yield = async () => { if (++n === 5) r.stop(); };
    let kind = ""; try { await r.run("L"); } catch (e: any) { kind = e.kind; }
    const ok = kind === "BREAK"; if (!ok) fails++;
    console.log(`${ok ? "ok  " : "FAIL"} ${"ON breaks an endless loop".padEnd(28)} ERR:${kind}`);
  }
  // speed: 20,000 loop iterations
  {
    prog("F", `0→S\nFor(I,1,20000)\nS+I→S\nEnd`);
    const { io } = fakeIO(); const t0 = Date.now(); await new Runner(io).run("F");
    console.log(`info ${"20,000 iterations".padEnd(28)} ${Date.now() - t0} ms, S=${S.vars.S}`);
  }
  console.log(fails ? `${fails} FAILED` : "all program tests passed");
  if (fails) process.exit(1);
})();
