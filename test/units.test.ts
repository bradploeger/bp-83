// The built-in UNITS program: run real conversions through the TI-BASIC interpreter with scripted menu picks.
import { S } from "../src/engine/calc";
import { tokenize } from "../src/engine/tokens";
import { Runner, IO } from "../src/prgm/interp";
import { unitsProgram, KINDS, picksFor } from "../src/prgm/units";
const src = unitsProgram();
S.progs.UNITS = src.split("\n").map(l => tokenize(l));
console.log("lines:", src.split("\n").length, "| first lines:", src.split("\n").slice(0, 4).join(" / "));
let fails = 0;
async function conv(title: string, picks: number[], qty: string, want: string) {
  const out: string[] = []; const menus: string[] = []; let shown = "";
  const p = [...picks, 2]; // ...then QUIT on AGAIN?
  const io: IO = { disp: i => i.forEach(x => out.push(x.text)), output() {}, clrHome: () => out.length = 0, input: async () => tokenize(qty), pause: async () => { shown = out.join(" | "); },
    menu: async (t, items) => { menus.push(`${t}[${items.length}]`); const k = p.shift(); if (k === undefined || k >= items.length) throw new Error("bad pick " + k + " in " + t + " " + items.join("|")); return k; },
    showHome() {}, showGraph() {}, showTable() {}, yield: async () => {} };
  let got = "";
  try { await new Runner(io).run("UNITS"); got = shown; } catch (e: any) { got = "ERR " + (e.kind || "") + " " + e.message + " @" + e.line; }
  const ok = got.includes(want); if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${title.padEnd(30)} ${got}${ok ? "" : "   want " + want + "  menus " + menus.join(" ")}`);
}
(async () => {
  // main menu page 1: VOLUME, LENGTH, WEIGHT & MASS, TEMPERATURE, MORE, QUIT
  await conv("1 mile → km", [1, 6, 1, 3], "1", "1.609344");               // LENGTH; MORE→ page2: YARD,MILE..; MILE=1; TO: KM=3
  await conv("100 °C → °F", [3, 0, 1], "100", "212");
  await conv("98.6 °F → °C", [3, 1, 0], "98.6", "37");
  await conv("0 K → °C", [3, 2, 0], "0", "⁻273.15");
  await conv("1 lb → kg", [2, 5, 2], "1", ".45359237");
  await conv("1 gal US → L", [0, 6, 6, 1, 1], "1", "3.785411784");       // VOLUME p1 MORE→p2 MORE→p3: QUART,GAL US,GAL UK; GAL US=1? see below
  await conv("1 kWh → J", [4, 0, 5, 0], "1", "3600000");                   // MORE→ page2 ENERGY=0; KWH=5; TO: JOULE=0
  await conv("1 acre → sq ft", [4, 1, 6, 2, 6, 0], "1", "43560");           // AREA; p1 MORE; p2 ACRE?; ...
  await conv("60 mph → km/h", [4, 2, 2, 1], "60", "96.56064");
  await conv("1 day → seconds", [4, 3, 6, 0, 3], "1", "86400");
  await conv("1 hp → W", [4, 5, 0, 3, 0], "1", "745.6998716");              // page2 MORE→ page3 POWER=0
  await conv("1 GiB → MB", [4, 5, 1, 6, 2, 3], "1", "1073.741824");
  await conv("1 atm → psi", [4, 5, 2, 3, 4], "1", "14.69594878");
  await conv("π rad → degrees", [4, 5, 3, 1, 0], "π", "180");
  // every unit of every type, converted to itself, must give exactly 1 (or the same temperature)
  const before = fails; let n = 0;
  for (let ci = 0; ci < KINDS.length; ci++) for (let ui = 0; ui < KINDS[ci].units.length; ui++) {
    const path = picksFor(KINDS[ci].units.length, ui), mainPath = ci < 4 ? [ci] : ci < 8 ? [4, ci - 4] : [4, 5, ci - 8];
    const qty = KINDS[ci].name === "TEMPERATURE" ? "25" : "1";
    const out: string[] = []; let shown = ""; const p = [...mainPath, ...path, ...path, 2];
    const io: IO = { disp: i => i.forEach(x => out.push(x.text)), output() {}, clrHome: () => (out.length = 0), input: async () => tokenize(qty), pause: async () => { shown = out.join("|"); },
      menu: async () => p.shift()!, showHome() {}, showGraph() {}, showTable() {}, yield: async () => {} };
    try { await new Runner(io).run("UNITS"); } catch (e: any) { shown = "ERR " + e.kind + " " + e.message; }
    const parts = shown.split("|"), ok = parts[4] === qty && parts[2] === KINDS[ci].units[ui][1] && parts[5] === KINDS[ci].units[ui][1];
    n++; if (!ok) { fails++; console.log(`FAIL ${KINDS[ci].name} / ${KINDS[ci].units[ui][0]}: ${shown}`); }
  }
  console.log(`${fails === before ? "ok  " : "FAIL"} every unit to itself (${n} units in ${KINDS.length} types)`);
  console.log(fails ? `${fails} FAILED` : "all conversions passed");
  if (fails) process.exit(1);
})();
