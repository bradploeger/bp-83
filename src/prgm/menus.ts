// PRGM key menus: EXEC / EDIT / NEW from anywhere, CTL / I/O / EXEC inside the program editor.
import { App, MItem, MTab } from "../ui/app";
import { Tok, tokenize } from "../engine/tokens";
import { S } from "../engine/calc";
import { RunScreen, ProgramEditor, NameScreen } from "./screens";
import { MODE_TOKENS } from "./interp";
import { parse8xp } from "./ti8xp";
import { SAMPLES } from "./samples";

const I = (label: string, tok?: Tok, hint?: string): MItem => ({ label, ins: [tok ?? label], hint });
const R = (label: string, run: () => void, hint?: string): MItem => ({ label, run, hint });

export function installPrgm(app: App, run: RunScreen, ed: ProgramEditor, names: NameScreen) {
  const H = app.menuHandlers;
  const progs = () => Object.keys(S.progs).sort();
  const lineCount = (n: string) => `${S.progs[n].length} lines`;
  const none: MItem = R("(no programs yet)", () => app.toast("Create one in PRGM ▸ NEW, or add the samples there."));
  const pasteProg = (n: string) => I(n, "prgm" + n, lineCount(n));
  const create = () => names.ask(n => { if (!S.progs[n]) S.progs[n] = [[]]; app.save(); ed.edit(n); });
  const addSamples = () => {
    const added: string[] = [];
    for (const [n, src] of Object.entries(SAMPLES)) if (!S.progs[n]) { S.progs[n] = src.split("\n").map(l => tokenize(l)); added.push(n); }
    app.save(); app.toast(added.length ? `Added ${added.join(", ")}. Run one from PRGM ▸ EXEC.` : "The samples are already here.", 4000);
  };
  const importFile = () => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".8xp,.83p,.8XP,.83P"; inp.multiple = true;
    inp.onchange = async () => {
      const got: string[] = [], bad: string[] = []; let unknown = 0;
      for (const f of Array.from(inp.files ?? [])) {
        try {
          const p = parse8xp(await f.arrayBuffer());
          let n = p.name || f.name.replace(/\..*$/, "").toUpperCase().slice(0, 8);
          if (S.progs[n]) { let k = 1; while (S.progs[(n.slice(0, 7) + k).slice(0, 8)]) k++; n = (n.slice(0, 7) + k).slice(0, 8); }
          S.progs[n] = p.lines; got.push(n); unknown += p.unknown;
        } catch (e: any) { bad.push(`${f.name}: ${e.message}`); }
      }
      app.save();
      const msg = [got.length ? `Imported ${got.join(", ")}.` : "", unknown ? `${unknown} TI-84-only commands became "?" and need editing.` : "", ...bad].filter(Boolean).join(" ");
      app.toast(msg || "Nothing imported.", 5000);
    };
    inp.click();
  };

  H.set("PRGM", (): MTab[] => {
    if (app.cur === ed) {
      return [
        { title: "CTL", items: [I("If", "If "), I("Then"), I("Else"), I("For("), I("While", "While "), I("Repeat", "Repeat "), I("End"), I("Pause", "Pause "),
          I("Lbl", "Lbl "), I("Goto", "Goto "), I("IS>("), I("DS<("), I("Menu("), { label: "prgm", sub: () => [{ title: "PROGRAMS", items: progs().length ? progs().map(pasteProg) : [none] }] },
          I("Return"), I("Stop"), I("DelVar", "DelVar ")] },
        { title: "I/O", items: [I("Input", "Input "), I("Prompt", "Prompt "), I("Disp", "Disp "), I("DispGraph"), I("DispTable"), I("Output("), I("getKey"), I("ClrHome"), I("ClrTable"),
          { label: "Mode settings…", sub: () => [{ title: "MODE", items: MODE_TOKENS.map(m => I(m)).concat([I("Fix", "Fix ")]) }] }] },
        { title: "EXEC", items: progs().filter(n => n !== ed.name).map(pasteProg).concat(progs().length > 1 ? [] : [none]) },
      ];
    }
    return [
      { title: "EXEC", items: progs().length ? progs().map(pasteProg) : [none] },
      { title: "EDIT", items: progs().length ? progs().map(n => R(n, () => ed.edit(n), lineCount(n))) : [none] },
      { title: "NEW", items: [R("Create New", create), R("Import .8xp file…", importFile, "TI-83/84 programs"), R("Add sample programs", addSamples, "UNITS, QUADFORM, GUESS, MOVEDOT, MENUDEMO")] },
    ];
  });

  // MEM gains program management; VARS gains strings
  const mem = H.get("MEM")!;
  H.set("MEM", () => {
    const tabs = mem();
    tabs[0].items.splice(2, 0, { label: "Delete program…", sub: () => [{ title: "DELETE", items: progs().length ? progs().map(n => ({ label: n, hint: lineCount(n), sub: () => [{ title: `DELETE ${n}?`, items: [R("No", () => {}), R(`Yes, delete ${n}`, () => { delete S.progs[n]; app.save(); app.toast(`Deleted ${n}.`); })] }] })) : [none] }] });
    return tabs;
  });
  const vars = H.get("VARS")!;
  H.set("VARS", () => {
    const tabs = vars();
    tabs[0].items.push({ label: "String…", sub: () => [{ title: "STRING", items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(i => I(`Str${i}`, `Str${i}`, S.strs[`Str${i}`] !== undefined ? `"${S.strs[`Str${i}`]}"` : "")) }] });
    return tabs;
  });
}
