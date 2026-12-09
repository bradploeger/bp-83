// BP-83 desktop app (Windows Store build). It shows the same web build as the phone apps, served from
// inside the package on a private app:// address. It never touches the network: every http(s)/ws
// request is blocked, links don't navigate, and nothing is collected.
const { app, BrowserWindow, Menu, net, protocol, session, nativeTheme, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const DIST = path.join(__dirname, "..", "dist");
const ORIGIN = "app://bp83";
const SELFTEST = process.env.BP83_SELFTEST; // path for a screenshot; used by the build check

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

if (!SELFTEST && !app.requestSingleInstanceLock()) app.quit();

/* ---- remember the window's size and place ---- */
const boundsFile = () => path.join(app.getPath("userData"), "window.json");
function loadBounds() {
  try { return JSON.parse(fs.readFileSync(boundsFile(), "utf8")); } catch { return { width: 1180, height: 780 }; }
}
function saveBounds(win) {
  try { if (!win.isMaximized() && !win.isMinimized()) fs.writeFileSync(boundsFile(), JSON.stringify(win.getBounds())); } catch { /* not important */ }
}

function createWindow() {
  const b = loadBounds();
  const win = new BrowserWindow({
    ...b, minWidth: 360, minHeight: 560, title: "BP-83", show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0f1719" : "#f3f6f4",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged },
  });
  win.once("ready-to-show", () => win.show());
  for (const ev of ["resize", "move", "close"]) win.on(ev, () => saveBounds(win));
  // stay inside the app: no new windows, no navigating away
  // links on the About screen open in the person's browser; nothing opens inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/(bradploeger\.com|arkturis\.com)(\/|$)/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGIN)) e.preventDefault(); });
  win.loadURL(`${ORIGIN}/index.html`);
  return win;
}

function buildMenu() {
  // hidden until Alt is pressed; mostly for zoom and full screen
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "&View", submenu: [{ role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }] },
    { label: "&Help", submenu: [{ label: "About BP-83", click: () => { const w = BrowserWindow.getAllWindows()[0]; w?.webContents.executeJavaScript("window.bp83 && window.bp83.app.open('about')"); } }] },
  ]));
}

app.whenReady().then(async () => {
  // serve the built app from the package
  protocol.handle("app", req => {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname);
    if (!p || p === "/") p = "/index.html";
    const file = path.normalize(path.join(DIST, p));
    if (!file.startsWith(DIST + path.sep)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // no network, ever
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (_d, cb) => cb({ cancel: true }));
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  buildMenu();
  const win = createWindow();

  if (SELFTEST) {
    // build check: load, do a calculation with the keypad, save a screenshot, report, quit
    win.webContents.on("console-message", e => { if (e.level === "error") console.log("page error:", e.message); });
    win.webContents.once("did-finish-load", async () => {
      await new Promise(r => setTimeout(r, 900));
      const js = `(() => {
        const press = id => { const b = document.querySelector('[data-key="' + id + '"]'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })); window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 })); };
        ['2','+','3','×','4','ENTER'].forEach(press);
        const h = window.bp83.app.screens.get('home').hist.at(-1);
        return JSON.stringify({ result: h && h.out, keys: document.querySelectorAll('.key').length, storage: (() => { try { localStorage.setItem('t','1'); return localStorage.getItem('t'); } catch (e) { return 'blocked'; } })() });
      })()`;
      console.log("selftest:", await win.webContents.executeJavaScript(js));
      const img = await win.webContents.capturePage();
      fs.writeFileSync(SELFTEST, img.toPNG());
      app.exit(0);
    });
  }
});
app.on("second-instance", () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.on("window-all-closed", () => app.quit());
