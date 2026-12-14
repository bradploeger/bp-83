import "./styles.css";
import { App } from "./ui/app";
import { Home } from "./ui/home";
import { YEq } from "./ui/yeq";
import { Table } from "./ui/table";
import { ListEditor, MatrixEditor } from "./ui/grid";
import { modeScreen, windowScreen, tblsetScreen, formatScreen, tvmScreen, solverScreen, Catalog } from "./ui/screens";
import { installMenus } from "./ui/menus";
import { RunScreen, ProgramEditor, NameScreen } from "./prgm/screens";
import { installPrgm } from "./prgm/menus";
import { About } from "./ui/about";
import { Manifesto } from "./ui/manifesto";
import { Graph } from "./graph/graph";
import { loadState } from "./ui/persist";
import { S } from "./engine/calc";
import { tokenize } from "./engine/tokens";
import { WORDS_FOR_CATALOG } from "./catalog-words";

const first = !loadState();
if (first) {
  // Plotline's starter graphs
  S.vars.A = 2; S.vars.B = 1; S.sliders.A = { min: -5, max: 5 }; S.sliders.B = { min: 0, max: 4 };
  ["a sin(bx)", "x^2/4 - 2", "3e^(-x^2/2)"].forEach((s, i) => (S.func[i].toks = tokenize(s)));
  S.fmt.grid = true; S.fmt.labels = true;
}

// built-in programs: installed once, so deleting one keeps it deleted (PRGM ▸ NEW ▸ Add sample programs restores it)
import { unitsProgram } from "./prgm/units";
if (!S.seeded.includes("UNITS")) {
  if (!S.progs.UNITS) S.progs.UNITS = unitsProgram().split("\n").map(l => tokenize(l));
  S.seeded.push("UNITS");
}
const app = new App(document.getElementById("app")!);
const home = new Home(app);
const graph = new Graph(app);
const yeq = new YEq(app);
const table = new Table(app, graph);
const lists = new ListEditor(app);
const mats = new MatrixEditor(app);
const cat = new Catalog(app, WORDS_FOR_CATALOG);
[home, graph, yeq, table, lists, mats, cat, modeScreen(app), windowScreen(app), tblsetScreen(app), formatScreen(app), tvmScreen(app), solverScreen(app)].forEach(s => app.add(s));
installMenus(app, graph, mats, cat);
const prgmEdit = new ProgramEditor(app);
const prgmRun = new RunScreen(app, (name, line) => prgmEdit.edit(name, line));
const prgmName = new NameScreen(app);
[prgmEdit, prgmRun, prgmName, new About(app), new Manifesto(app)].forEach(s => app.add(s));
installPrgm(app, prgmRun, prgmEdit, prgmName);
home.runProgram = name => prgmRun.start(name);
prgmRun.onFinish = (name, e) => home.addRun(name, e);
app.open("home");
app.save();
// on the toolbox website (not in the phone app) give a way back to the home page
if (!(window as any).Capacitor?.isNativePlatform?.() && location.pathname.includes("/tools/")) {
  document.querySelector(".status")!.insertAdjacentHTML("afterbegin", `<a class="homelink" href="/" aria-label="Back to Brad's Toolbox" title="Brad's Toolbox">←</a>`);
}
if (first) app.toast("Welcome to BP-83. Press GRAPH to see the starter graphs, or Y= to edit them.", 4500);

// native niceties when running inside the Capacitor shell
(async () => {
  const cap = (window as any).Capacitor;
  if (!cap?.isNativePlatform?.()) { app.haptic = () => {}; return; }
  try {
    const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
    app.haptic = () => { Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); };
  } catch {}
  try {
    const { App: CapApp } = await import("@capacitor/app");
    CapApp.addListener("backButton", () => {
      if (app.menu) app.closeMenu();
      else if (app.cur.id !== "home") app.quit();
      else CapApp.minimizeApp();
    });
  } catch {}
  try { const { StatusBar, Style } = await import("@capacitor/status-bar"); const dark = matchMedia("(prefers-color-scheme: dark)").matches; StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {}); } catch {}
})();
(window as any).bp83 = { app, S, tokenize };
