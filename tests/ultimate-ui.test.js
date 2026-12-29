import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar.js";
import { en } from "../src/i18n/en.js";
import { HISTORY_ID_SUFFIXES, SCREEN_ID_SUFFIXES } from "../src/ui/notebookScreen.js";
import { UX_BOARD_MARGIN, boardLinesMarkup } from "../src/ui/ultimateScreen.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("index.html");
const css = read("src/styles/xo.css");
const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
const screen = html.slice(html.indexOf('<section id="ux-screen"'), html.indexOf('<dialog id="settings-dialog"'));
const xoScreen = html.slice(html.indexOf('<section id="xo-screen"'), html.indexOf('<section id="ux-screen"'));

describe("the Ultimate X-O page in the HTML", () => {
  it("is a dialog that is hidden until opened, and named in both languages", () => {
    const opening = /<section id="ux-screen"[^>]*>/.exec(html)[0];
    expect(opening).toContain("hidden");
    expect(opening).toContain('role="dialog"');
    expect(opening).toContain('aria-modal="true"');
    expect(opening).toContain(`aria-label="${ar["ux.screen.aria"]}"`);
    expect(opening).toContain('data-i18n-aria-label="ux.screen.aria"');
  });

  it("has every element the screen's code asks for", () => {
    const code = read("src/ui/ultimateScreen.js");
    const own = [...code.matchAll(/requireElement\("#([a-z-]+)"/g)].map((match) => match[1]);
    expect(own).toEqual(expect.arrayContaining(["ux-boards", "ux-lines"]));
    const ids = [
      ...own,
      ...SCREEN_ID_SUFFIXES.map((suffix) => `ux-${suffix}`),
      ...HISTORY_ID_SUFFIXES.map((suffix) => `uxh-${suffix}`),
      "open-ux",
    ];
    expect(ids.length).toBeGreaterThan(30);
    for (const id of ids) expect(html, id).toContain(`id="${id}"`);
  });

  it("shares no id with the X-O page, so the two can never answer for each other", () => {
    const ids = (text) => [...text.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    const mine = ids(screen);
    const theirs = new Set(ids(xoScreen));
    expect(mine.length).toBeGreaterThan(30);
    for (const id of mine) expect(theirs.has(id), id).toBe(false);
  });

  it("builds its 81 cells in code, nine small boards of nine, and has only the place for them in the page", () => {
    expect(screen).toContain('id="ux-boards"');
    expect(screen).not.toContain("ux-cell");
    const code = read("src/ui/ultimateScreen.js");
    expect(code).toMatch(/Array\.from\(\{ length: 9 \}/);
    expect(code).toMatch(/for \(let cell = 0; cell < 9; cell \+= 1\)/);
  });

  it("says the same thing in the page as in the Arabic dictionary, and has every key in both languages", () => {
    const texts = [...screen.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)];
    expect(texts.length).toBeGreaterThan(10);
    for (const [, key, text] of texts) {
      expect(en[key], key).toBeTypeOf("string");
      expect(text, key).toBe(ar[key]);
    }
    for (const key of Object.keys(ar).filter((name) => name.startsWith("ux.") || name.startsWith("uxh."))) expect(en[key], key).toBeTypeOf("string");
    expect(Object.keys(en).filter((name) => /^uxh?\./.test(name)).sort()).toEqual(Object.keys(ar).filter((name) => /^uxh?\./.test(name)).sort());
  });

  it("has the history page, hidden, with the buttons for a backup and a file input that takes JSON only", () => {
    expect(/<section id="ux-history-view"[^>]*\bhidden\b/.test(screen)).toBe(true);
    for (const id of ["uxh-export", "uxh-import", "uxh-clear"]) expect(screen, id).toMatch(new RegExp(`<button[^>]*id="${id}"[^>]*type="button"`));
    expect(screen).toMatch(/<input id="uxh-import-input" type="file" accept="application\/json,\.json" hidden \/>/);
    expect(screen).toMatch(/<p class="xo-toast" id="ux-toast" role="status" aria-live="polite">/);
  });

  it("has a sound button like the other pages, with the same fixed name and on/off state", () => {
    const button = /<button[^>]*id="ux-sound-toggle"[^>]*>/.exec(screen)[0];
    expect(button).toContain('aria-pressed="true"');
    expect(button).toContain('data-i18n-aria-label="sound.label"');
  });
});

describe("the entries on the home screen", () => {
  it("are two buttons side by side, one for each X-O, each named in both languages", () => {
    for (const [id, key] of [["open-xo", "xo.card.aria"], ["open-ux", "ux.card.aria"]]) {
      const button = new RegExp(`<button class="xo-card" id="${id}"[^>]*>`).exec(html)[0];
      expect(button).toContain(`aria-label="${ar[key]}"`);
      expect(button).toContain(`data-i18n-aria-label="${key}"`);
    }
    expect(html.indexOf('id="open-xo"')).toBeLessThan(html.indexOf('id="open-ux"'));
  });
});

describe("the board", () => {
  it("is drawn with four long lines and four short ones in each of the nine small boards", () => {
    const markup = boardLinesMarkup();
    expect(markup.match(/class="ux-line-big"/g)).toHaveLength(4);
    expect(markup.match(/class="ux-line-small"/g)).toHaveLength(36);
  });

  it("keeps every point of every line on the 300 by 300 board", () => {
    const numbers = [...boardLinesMarkup().matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
    for (const value of numbers) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(300);
    }
  });

  it("draws the short lines inside the same margin the stylesheet gives the cells", () => {
    expect(rules).toMatch(new RegExp(`\\.ux-small\\s*\\{[^}]*padding:\\s*${UX_BOARD_MARGIN}%`));
    // The first small board starts at the margin: its first short vertical line is a third of the way into the rest.
    const first = /class="ux-line-small" d="M([\d.]+) /.exec(boardLinesMarkup())[1];
    expect(Number(first)).toBeCloseTo(UX_BOARD_MARGIN + (100 - 2 * UX_BOARD_MARGIN) / 3, 0);
  });

  it("is read from left to right in both languages, like the board of ordinary X-O", () => {
    expect(/\.ux-board\s*\{[^}]*direction:\s*ltr/.test(rules)).toBe(true);
  });

  it("makes where the next move must go clear, and the last move too", () => {
    expect(rules).toMatch(/\.ux-small\[data-active="forced"\]/);
    expect(rules).toMatch(/\.ux-small\[data-active="free"\]/);
    expect(rules).toMatch(/\.ux-cell\[data-last="true"\]/);
  });

  it("measures in rem or percent: pixels only for hairlines of 3px or less", () => {
    const sizes = [...rules.replace(/@media[^{]*\{/g, "{").matchAll(/(\d+(?:\.\d+)?)px/g)].map((match) => Number(match[1]));
    for (const size of sizes) expect(size).toBeLessThanOrEqual(3);
  });
});
