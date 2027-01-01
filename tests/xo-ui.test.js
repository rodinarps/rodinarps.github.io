import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar.js";
import { en } from "../src/i18n/en.js";
import { HISTORY_ID_SUFFIXES, SCREEN_ID_SUFFIXES } from "../src/ui/notebookScreen.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("index.html");
const css = read("src/styles/xo.css");
const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
const screen = html.slice(html.indexOf('<section id="xo-screen"'), html.indexOf('<dialog id="settings-dialog"'));
const card = /<button class="xo-card"[\s\S]*?<\/button>/.exec(html)[0];

describe("the X-O entry keeps the menu on one screen", () => {
  // The menu is made to fit a phone without scrolling, and Arabic (taller lines) needs more room than English.
  // It was checked in a real browser at phone sizes from 320x568 to 412x915; these keep what that check relied on.
  const main = read("src/styles/main.css");

  it("is three slim cards, each a mark and a short title, with no description that could wrap onto more lines: the two X-O games side by side and Sudoku below them", () => {
    const cards = [...html.matchAll(/<button class="xo-card"[\s\S]*?<\/button>/g)].map((match) => match[0]);
    expect(cards).toHaveLength(3);
    expect(html).toMatch(/<div class="xo-cards">\s*<button class="xo-card" id="open-xo"[\s\S]*<button class="xo-card" id="open-ux"[\s\S]*<button class="xo-card" id="open-su"[\s\S]*<\/div>/);
    for (const entry of cards) {
      expect(entry.match(/<span class="xo-card-title"/g)).toHaveLength(1);
      expect(entry).not.toContain("description");
      expect(entry).toMatch(/aria-label="[^"]+" data-i18n-aria-label="[a-z]+\.card\.aria"/);
    }
    const cardKeys = Object.keys(ar).filter((key) => /^(xo|ux|su)\.card\./.test(key));
    expect(cardKeys.sort()).toEqual(["su.card.aria", "su.card.title", "ux.card.aria", "ux.card.title", "xo.card.aria", "xo.card.title"]);
  });

  it("are made smaller, and the menu gives up some air, on phones that are not tall", () => {
    expect(main).toMatch(/@media \(max-width: 640px\) and \(max-height: 800px\) \{[^}]*\.home-screen \{ padding-top/);
    expect(main).toMatch(/@media \(max-width: 640px\) and \(max-height: 700px\) \{[^}]*\.eyebrow \{ display: none/);
    expect(rules).toMatch(/@media \(max-width: 640px\) and \(max-height: 800px\) \{\s*\.xo-cards \{ margin-top/);
    expect(rules).toMatch(/@media \(max-width: 640px\) and \(max-height: 700px\) \{\s*\.xo-card \{ padding-block/);
  });

  it("reads X O in both languages, because it is a mark and not a word", () => {
    expect(/\.xo-card-mark\s*\{[^}]*direction:\s*ltr/.test(rules)).toBe(true);
  });
});

describe("the X-O entry on the home screen", () => {
  it("is a real button inside the home screen, after the modes and before the links", () => {
    expect(card).toContain('id="open-xo"');
    expect(card).toContain('type="button"');
    const home = html.indexOf('id="home-screen"');
    expect(html.indexOf('id="open-xo"')).toBeGreaterThan(home);
    expect(html.indexOf('id="open-xo"')).toBeLessThan(html.indexOf('class="home-links"'));
  });
});

describe("the X-O page in the HTML", () => {
  it("is a dialog that is hidden until opened, and named in both languages", () => {
    const opening = /<section id="xo-screen"[^>]*>/.exec(html)[0];
    expect(opening).toContain("hidden");
    expect(opening).toContain('role="dialog"');
    expect(opening).toContain('aria-modal="true"');
    expect(opening).toContain(`aria-label="${ar["xo.screen.aria"]}"`);
    expect(opening).toContain('data-i18n-aria-label="xo.screen.aria"');
  });

  it("has nine cells, numbered 0 to 8, each a button with a label", () => {
    const cells = [...screen.matchAll(/<button class="xo-cell"[^>]*>/g)].map((match) => match[0]);
    expect(cells).toHaveLength(9);
    cells.forEach((cell, index) => {
      expect(cell).toContain(`data-cell="${index}"`);
      expect(cell).toContain('type="button"');
      expect(cell).toMatch(/aria-label="[^"]+"/);
    });
  });

  it("has every element the screen's code asks for", () => {
    const ids = [
      ...SCREEN_ID_SUFFIXES.map((suffix) => `xo-${suffix}`),
      ...HISTORY_ID_SUFFIXES.map((suffix) => `xoh-${suffix}`),
      "open-xo",
    ];
    expect(ids.length).toBeGreaterThan(30);
    for (const id of ids) expect(html, id).toContain(`id="${id}"`);
  });

  it("says the same thing in the page as in the Arabic dictionary, and has every key in both languages", () => {
    const texts = [...(card + screen).matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)];
    expect(texts.length).toBeGreaterThan(10);
    for (const [, key, text] of texts) {
      expect(en[key], key).toBeTypeOf("string");
      expect(text, key).toBe(ar[key]);
    }
    for (const key of Object.keys(ar).filter((name) => name.startsWith("xo."))) expect(en[key], key).toBeTypeOf("string");
  });

  it("keeps a sound button on the page, with the same fixed name and on/off state as the top bar's", () => {
    const button = /<button[^>]*id="xo-sound-toggle"[^>]*>/.exec(screen)[0];
    expect(button).toContain('aria-pressed="true"');
    expect(button).toContain('data-i18n-aria-label="sound.label"');
    expect(button).toContain(`aria-label="${ar["sound.label"]}"`);
  });

  it("loads its stylesheet after the main one", () => {
    expect(html.indexOf("src/styles/xo.css")).toBeGreaterThan(html.indexOf("src/styles/main.css"));
  });
});

describe("the notebook style", () => {
  it("measures in rem; pixels only for hairlines of 3px or less", () => {
    // The widths and heights in media queries are conditions on the screen, not sizes of anything drawn.
    const sizes = [...rules.replace(/@media[^{]*\{/g, "{").matchAll(/(\d+(?:\.\d+)?)px/g)].map((match) => Number(match[1]));
    expect(sizes.length).toBeGreaterThan(0);
    for (const size of sizes) expect(size).toBeLessThanOrEqual(3);
    expect(rules).toContain("rem");
  });

  it("loads its handwriting font from files that exist, with their license in the project", () => {
    const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1]);
    expect(urls).toHaveLength(2);
    for (const url of urls) expect(existsSync(new URL(`../src/styles/${url}`, import.meta.url)), url).toBe(true);

    expect(read("Notice/Lemonada-OFL.txt")).toContain("SIL OPEN FONT LICENSE");
    expect(read("Notice/README.md")).toContain("Lemonada");
  });

  it("draws the board the same way in both languages, so the line that strikes a win always meets its cells", () => {
    expect(/\.xo-board\s*\{[^}]*direction:\s*ltr/.test(rules)).toBe(true);
  });

  it("does not move for people who asked for less motion", () => {
    const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/.exec(rules)[0];
    expect(reduced).toContain("animation: none");
    expect(reduced).toContain("stroke-dashoffset: 0");
  });

  describe("has readable colours: every text colour against its background reaches the WCAG AA ratio of 4.5", () => {
    const colour = (name) => new RegExp(`--xo-${name}:\\s*#([0-9a-f]{6})`, "i").exec(rules)[1];
    const luminance = (hex) => {
      const [r, g, b] = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
      const linear = (value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    };
    const contrast = (a, b) => {
      const [light, dark] = [luminance(colour(a)), luminance(colour(b))].sort((x, y) => y - x);
      return (light + 0.05) / (dark + 0.05);
    };

    it.each([
      ["ink", "paper"], ["ink", "card"], ["muted", "paper"], ["muted", "card"],
      ["red", "paper"], ["red", "card"], ["blue", "paper"], ["blue", "card"], ["paper", "ink"], ["paper", "red"],
      ["ink", "note"], ["ink", "heat-1"], ["ink", "heat-2"], ["ink", "heat-3"],
    ])("%s on %s", (text, background) => {
      expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
    });
  });
});

describe("the marks", () => {
  const marks = read("src/ui/xoMarks.js");

  it("are strokes of length 1, so that the stylesheet can draw them with the pen", () => {
    expect(marks).toContain('<path pathLength="1"');
    expect(marks).not.toMatch(/style=/); // the page's security policy forbids inline styles
  });
});

describe("the X-O history page in the HTML", () => {
  const history = screen.slice(screen.indexOf('<section id="xo-history-view"'));

  it("is hidden until it is opened, and the game view is a separate block next to it", () => {
    expect(/<section id="xo-history-view"[^>]*\bhidden\b/.test(screen)).toBe(true);
    expect(screen).toContain('id="xo-game-view"');
    expect(screen.indexOf('id="xo-game-view"')).toBeLessThan(screen.indexOf('id="xo-history-view"'));
    expect(history).toContain('aria-labelledby="xo-history-title"');
  });

  it("has a history button between the new-round button and the end-game button", () => {
    const newRound = screen.indexOf('id="xo-new-round"');
    const open = screen.indexOf('id="xo-history-open"');
    const home = screen.indexOf('id="xo-end"');
    expect(newRound).toBeLessThan(open);
    expect(open).toBeLessThan(home);
  });

  it("has the backup buttons and a file input that takes JSON only", () => {
    for (const id of ["xoh-export", "xoh-import", "xoh-clear"]) expect(history, id).toMatch(new RegExp(`<button[^>]*id="${id}"[^>]*type="button"`));
    expect(history).toMatch(/<input id="xoh-import-input" type="file" accept="application\/json,\.json" hidden \/>/);
  });

  it("has a message note for the screen, which readers are told about politely", () => {
    expect(screen).toMatch(/<p class="xo-toast" id="xo-toast" role="status" aria-live="polite">/);
  });

  it("has every history key in both languages", () => {
    const keys = Object.keys(ar).filter((name) => name.startsWith("xoh."));
    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) expect(en[key], key).toBeTypeOf("string");
    expect(Object.keys(en).filter((name) => name.startsWith("xoh.")).sort()).toEqual([...keys].sort());
  });
});

describe("the Arabic texts that put a Latin letter and a number in a sentence", () => {
  // In a right-to-left line, a letter and a number next to each other (X 1) are read as one block, from left to
  // right, so they come out in the wrong order for an Arabic reader ("1 X"). An Arabic word between them prevents it.
  it("never have the mark next to a score", () => {
    for (const [key, text] of Object.entries(ar).filter(([name]) => name.startsWith("xo.") || name.startsWith("ux.") || name.startsWith("xoh.") || name.startsWith("uxh."))) {
      expect(text, key).not.toMatch(/\{mark\}\s*\{[a-z]+\}/);
      expect(text, key).not.toMatch(/\{[a-z]+\}\s*\{mark\}/);
    }
  });
});
