// About screen (2nd ON): types itself out line by line on a program-style screen.
import { App, Screen } from "./app";
import { Action } from "./keys";
import { esc, escA } from "./editor";
import { Tok } from "../engine/tokens";

declare const __APP_VERSION__: string, __BUILD_ID__: string, __BUILD_DATE__: string;

export const VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";
const BUILD = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev";
const BUILT = typeof __BUILD_DATE__ === "string" ? __BUILD_DATE__ : "";

function platform(): string {
  const cap = (window as any).Capacitor;
  if (cap?.isNativePlatform?.()) { const p = cap.getPlatform?.(); return p === "ios" ? "iOS" : p === "android" ? "Android" : String(p); }
  if (/Electron\//.test(navigator.userAgent)) return /Windows/.test(navigator.userAgent) ? "Windows" : "Desktop";
  return "Web";
}

/** one line of the About screen: plain text, a heading, a link, or a blank line */
type L = { t: string; k?: "h" | "dim" | "title"; href?: string; open?: string };
const LINES = (): L[] => [
  { t: "BP-83", k: "title" },
  { t: "GRAPHING CALCULATOR", k: "dim" },
  { t: "" },
  { t: `Version  ${VERSION}` },
  { t: `Build    ${BUILD}${BUILT ? "  ·  " + BUILT : ""}` },
  { t: `Platform ${platform()}` },
  { t: "" },
  { t: "DEVELOPED BY", k: "h" },
  { t: "Brad Ploeger and Arkturis" },
  { t: "Brad's Projects  ›  bradploeger.com", href: "https://bradploeger.com" },
  { t: "Arkturis  ›  arkturis.com", href: "https://arkturis.com" },
  { t: "" },
  { t: "DISCLAIMERS", k: "h" },
  { t: "Not affiliated with, endorsed by or sponsored by Texas Instruments. TI-83 and TI-84 are trademarks of Texas Instruments Incorporated, used here only to describe compatibility." },
  { t: "BP-83 is not an approved calculator for the SAT, ACT, AP, IB or other exams. Check your test's calculator rules." },
  { t: "Provided “as is”, without warranty of any kind. Check results that matter; the developers aren't liable for errors or for decisions made from them." },
  { t: "Statistics and finance results are for learning and reference, not financial, legal or professional advice." },
  { t: "Run only programs you trust. Imported programs may behave differently than on a TI calculator." },
  { t: "" },
  { t: "PRIVACY", k: "h" },
  { t: "Everything you enter stays on this device. No accounts, ads, analytics or tracking, and the calculator never sends data anywhere." },
  { t: "" },
  { t: "WHY I BUILD THIS WAY", k: "h" },
  { t: "I built BP-83 on one belief: your personal data is not a product. My manifesto explains why, in full. —Brad Ploeger" },
  { t: "My manifesto  ›  bradploeger.com/manifesto", href: "https://bradploeger.com/manifesto/" },
  { t: "" },
  { t: "OPEN SOURCE", k: "h" },
  { t: "math.js (Apache-2.0) · jStat (MIT)", k: "dim" },
  { t: "Capacitor (MIT) · Electron (MIT)", k: "dim" },
  { t: "JetBrains Mono, Instrument Sans (SIL OFL 1.1)", k: "dim" },
  { t: "" },
  { t: `© ${new Date().getFullYear() < 2026 ? 2026 : new Date().getFullYear()} Brad Ploeger and Arkturis. All rights reserved.`, k: "dim" },
  { t: "" },
  { t: "Done", k: "dim" },
];

export class About implements Screen {
  id = "about"; title = "prgmABOUT"; el = document.createElement("div");
  body: HTMLElement; timer: any = 0;
  constructor(public app: App) {
    this.el.className = "screen about";
    this.el.innerHTML = `<div class="tgrid about-text" role="document" aria-label="About BP-83"></div><div class="tbar"><span class="tst">BP-83 ${esc(VERSION)}</span><button type="button" data-act="home" class="pri">Home</button></div>`;
    this.body = this.el.querySelector(".about-text")!;
    this.el.querySelector('[data-act="home"]')!.addEventListener("click", () => app.quit());
    this.body.addEventListener("click", e => {
      const link = (e.target as HTMLElement).closest<HTMLElement>("[data-open]");
      if (link) { e.preventDefault(); app.open(link.dataset.open!); }
    });
  }
  show() {
    // draw it like a program writing to the screen, one line at a time
    clearTimeout(this.timer);
    const lines = LINES(), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.body.innerHTML = "";
    let i = 0;
    const step = () => {
      if (i >= lines.length || this.el.hidden) return;
      this.body.insertAdjacentHTML("beforeend", render(lines[i++]));
      this.body.scrollTop = this.body.scrollHeight;
      if (reduce) step(); else this.timer = setTimeout(step, 45);
    };
    step();
    setTimeout(() => (this.body.scrollTop = 0), reduce ? 0 : lines.length * 45 + 60);
  }
  hide() { clearTimeout(this.timer); }
  insert(t: Tok[]) { this.app.quit(); this.app.cur.insert?.(t); }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    switch (a.cmd) {
      case "CLEAR": case "ENTER": case "ON": this.app.quit(); return true;
      case "UP": this.body.scrollBy({ top: -60 }); return true;
      case "DOWN": this.body.scrollBy({ top: 60 }); return true;
      case "LEFT": case "RIGHT": case "DEL": return true;
    }
    return false;
  }
}
function render(l: L): string {
  if (!l.t) return `<p class="ab-gap"></p>`;
  if (l.open) return `<p><a href="#" data-open="${escA(l.open)}">${esc(l.t)}</a></p>`;
  if (l.href) return `<p><a href="${escA(l.href)}" target="_blank" rel="noopener">${esc(l.t)}</a></p>`;
  return `<p class="${l.k ? "ab-" + l.k : ""}">${esc(l.t)}</p>`;
}
