// Manifesto screen (opened from About): Brad's manifesto in full, read from MANIFESTO.md at the top of
// the repository, so the app and the repository always say the same thing.
import { App, Screen } from "./app";
import { Action } from "./keys";
import { esc, escA } from "./editor";
import { Tok } from "../engine/tokens";
import md from "../../MANIFESTO.md?raw";

/** the inline Markdown the manifesto uses: **bold**, *italics* and [links](url) */
export function inline(s: string): string {
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)|\*(.+?)\*/g;
  let out = "", at = 0, m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    out += esc(s.slice(at, m.index));
    if (m[1]) out += `<b>${esc(m[1])}</b>`;
    else if (m[2]) out += `<a href="${escA(m[3])}" target="_blank" rel="noopener">${esc(m[2])}</a>`;
    else out += `<i>${esc(m[4])}</i>`;
    at = m.index + m[0].length;
  }
  return out + esc(s.slice(at));
}

/** the manifesto's Markdown as HTML: #, ##, paragraphs, "- " bullets and "1. " numbered items */
export function manifestoHtml(text: string = md): string {
  const out: string[] = [];
  let list: "ul" | "ol" | null = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) { close(); continue; }
    const num = /^\d+\.\s+/.exec(line);
    if (line.startsWith("## ")) { close(); out.push(`<p class="ab-h mf-h">${esc(line.slice(3))}</p>`); }
    else if (line.startsWith("# ")) { close(); out.push(`<p class="ab-title">${esc(line.slice(2))}</p>`); }
    else if (line.startsWith("- ") || num) {
      const kind = num ? "ol" : "ul";
      if (list !== kind) { close(); out.push(`<${kind} class="mf-list">`); list = kind; }
      out.push(`<li>${inline(num ? line.slice(num[0].length) : line.slice(2))}</li>`);
    } else { close(); out.push(`<p>${inline(line)}</p>`); }
  }
  close();
  return out.join("");
}

export class Manifesto implements Screen {
  id = "manifesto"; title = "prgmMANIFEST"; el = document.createElement("div");
  body: HTMLElement;
  constructor(public app: App) {
    this.el.className = "screen about";
    this.el.innerHTML = `<div class="tgrid about-text" role="document" aria-label="Brad Ploeger's manifesto">${manifestoHtml()}</div><div class="tbar"><span class="tst">MANIFESTO</span><button type="button" data-act="about">About</button><button type="button" data-act="home" class="pri">Home</button></div>`;
    this.body = this.el.querySelector(".about-text")!;
    this.el.querySelector('[data-act="about"]')!.addEventListener("click", () => app.open("about"));
    this.el.querySelector('[data-act="home"]')!.addEventListener("click", () => app.quit());
  }
  show() { this.body.scrollTop = 0; }
  hide() {}
  insert(t: Tok[]) { this.app.quit(); this.app.cur.insert?.(t); }
  onKey(a: Action): boolean {
    if ("ins" in a) return false;
    switch (a.cmd) {
      case "CLEAR": this.app.open("about"); return true;
      case "ENTER": case "ON": this.app.quit(); return true;
      case "UP": this.body.scrollBy({ top: -60 }); return true;
      case "DOWN": this.body.scrollBy({ top: 60 }); return true;
      case "LEFT": case "RIGHT": case "DEL": return true;
    }
    return false;
  }
}
