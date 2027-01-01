import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar.js";
import { en } from "../src/i18n/en.js";
import { PAPER_ID_SUFFIXES } from "../src/ui/paperScreen.js";
import { SUDOKU_KIND } from "../src/ui/sudokuScreen.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("index.html");
const code = read("src/ui/sudokuScreen.js");
const css = read("src/styles/sudoku.css").replace(/\/\*[\s\S]*?\*\//g, "");
const xoCss = read("src/styles/xo.css").replace(/\/\*[\s\S]*?\*\//g, "");
const screen = html.slice(html.indexOf('<section id="su-screen"'), html.indexOf('<dialog id="settings-dialog"'));

describe("the Sudoku entry on the home screen", () => {
  it("is a third slim card like the X-O ones: a mark and a short title, named in both languages", () => {
    const card = /<button class="xo-card" id="open-su"[\s\S]*?<\/button>/.exec(html)[0];
    expect(card).toMatch(/aria-label="[^"]+" data-i18n-aria-label="su\.card\.aria"/);
    expect(card.match(/<span class="xo-card-title"/g)).toHaveLength(1);
    expect(card).not.toContain("description");
    expect(ar["su.card.title"]).not.toBe(en["su.card.title"]);
  });
});

describe("the Sudoku page in the HTML", () => {
  it("is a dialog that is hidden until opened, and named in both languages", () => {
    const opening = /<section id="su-screen"[^>]*>/.exec(html)[0];
    expect(opening).toContain("hidden");
    expect(opening).toContain('role="dialog"');
    expect(opening).toContain('aria-modal="true"');
    expect(opening).toContain('data-view="game"');
    expect(opening).toMatch(/class="xo-screen su-screen"/); // the notebook page, with Sudoku's own additions
    expect(ar["su.screen.aria"]).toBeTruthy();
    expect(en["su.screen.aria"]).toBeTruthy();
  });

  it("has every element the screen's code asks for", () => {
    const own = [...code.matchAll(/this\.element\("([a-z-]+)"\)/g)].map((match) => `su-${match[1]}`);
    const ids = [
      ...own,
      ...PAPER_ID_SUFFIXES.map((suffix) => `su-${suffix}`),
      ...SUDOKU_KIND.views.map((view) => `su-${view}-view`),
      ...SUDOKU_KIND.historyIds.map((suffix) => `suh-${suffix}`),
      SUDOKU_KIND.openerId,
    ];
    expect(ids.length).toBeGreaterThan(40);
    for (const id of ids) expect(html, id).toContain(`id="${id}"`);
  });

  it("has three views, and shows only one of them at a time (the others are hidden)", () => {
    expect(screen).toMatch(/<div id="su-game-view" class="xo-game-view">/);
    expect(screen).toMatch(/<section id="su-new-view" class="xo-history"[^>]*hidden>/);
    expect(screen).toMatch(/<section id="su-history-view" class="xo-history"[^>]*hidden>/);
  });

  it("offers the four levels, in order, with the first chosen", () => {
    const chips = [...screen.matchAll(/<button class="xo-chip" type="button" data-level="([a-z]+)" aria-pressed="(true|false)"/g)].map((match) => [match[1], match[2]]);
    expect(chips).toEqual([["easy", "true"], ["medium", "false"], ["hard", "false"], ["expert", "false"]]);
  });

  it("builds the 81 cells and the 9 digits in code, so the page does not have to list them", () => {
    expect(code).toMatch(/Array\.from\(\{ length: SUDOKU_CELLS \}/);
    expect(code).toMatch(/Array\.from\(\{ length: SUDOKU_SIZE \}/);
    expect(screen).not.toContain('class="su-cell"');
    expect(screen).not.toContain('class="su-key"');
  });

  it("marks the tools that switch something with aria-pressed, and the digits as a group", () => {
    expect(screen).toMatch(/id="su-notes"[^>]*aria-pressed="false"/);
    expect(screen).toMatch(/id="su-fast"[^>]*aria-pressed="false"/);
    expect(screen).toMatch(/id="su-pad" role="group"/);
    expect(screen).toMatch(/id="su-overlay" role="status"/);
  });

  it("writes the same thing in the page as in the Arabic dictionary, for every text that has a key", () => {
    for (const [, key, text] of screen.matchAll(/data-i18n="([a-z.A-Z]+)">([^<]*)</g)) expect(text, key).toBe(ar[key]);
    for (const [, key, text] of screen.matchAll(/data-i18n-aria-label="([a-z.A-Z]+)"/g).map((match) => [match[0], match[1], ar[match[1]]])) expect(text, key).toBeTruthy();
  });
});

describe("the Sudoku texts", () => {
  it("come in both languages with the same placeholders", () => {
    const keys = Object.keys(ar).filter((key) => /^suh?\./.test(key));
    expect(keys.length).toBeGreaterThan(60);
    const placeholders = (text) => [...text.matchAll(/\{([a-zA-Z]+)\}/g)].map((match) => match[1]).sort();
    for (const key of keys) {
      expect(en[key], key).toBeTruthy();
      expect(placeholders(en[key]), key).toEqual(placeholders(ar[key]));
    }
    expect(Object.keys(en).filter((key) => /^suh?\./.test(key)).sort()).toEqual(keys.sort());
  });

  it("name every level of the game", () => {
    for (const level of ["easy", "medium", "hard", "expert"]) {
      expect(ar[`su.level.${level}`]).toBeTruthy();
      expect(en[`su.level.${level}`]).toBeTruthy();
    }
  });
});

describe("the Sudoku style", () => {
  it("has a rule for every class the code puts on the page", () => {
    const classes = new Set([...code.matchAll(/make\("[a-z]+", "([^"]+)"/g)].flatMap((match) => match[1].split(" ")));
    const onlyAHook = ["xo-game-info"]; // a box that is a cell of the row's grid, and needs no style of its own
    expect(classes.size).toBeGreaterThan(8);
    for (const name of classes) if (!onlyAHook.includes(name)) expect(css + xoCss, name).toContain(`.${name}`);
  });

  it("draws the thick lines between the boxes, and none against the frame", () => {
    expect(css).toMatch(/\.su-cell:nth-child\(9n \+ 3\),\s*\.su-cell:nth-child\(9n \+ 6\)\s*\{\s*border-right: 2px solid/);
    expect(css).toMatch(/\.su-cell:nth-child\(n \+ 19\):nth-child\(-n \+ 27\)/);
    expect(css).toMatch(/\.su-cell:nth-child\(n \+ 46\):nth-child\(-n \+ 54\)/);
    expect(css).toMatch(/\.su-cell:nth-child\(9n\)\s*\{\s*border-right: 0/);
    expect(css).toMatch(/\.su-cell:nth-child\(n \+ 73\)\s*\{\s*border-bottom: 0/);
  });

  it("keeps the board and the digits running left to right, in Arabic too", () => {
    expect(css).toMatch(/\.su-board\s*\{[^}]*direction: ltr/);
    expect(css).toMatch(/\.su-pad\s*\{[^}]*direction: ltr/);
  });

  it("sizes the board from the slot it sits in, like the X-O boards, and covers it with the pause and the result", () => {
    expect(css).toMatch(/@supports \(container-type: size\)[\s\S]*100cqw, 100cqh/);
    expect(css).toMatch(/\.su-overlay\s*\{[^}]*width: var\(--su-size\);[^}]*height: var\(--su-size\)/);
    expect(css).toMatch(/\.su-board\[data-paused\] \.su-cell \{ visibility: hidden/);
  });

  it("puts the controls in the narrow column next to the board on a phone held on its side", () => {
    expect(css).toMatch(/@media \(orientation: landscape\) and \(max-height: 600px\) \{\s*\.su-screen\[data-view="game"\] :is\(\.su-info, \.su-pad, \.su-tools\) \{ grid-column: 1; \}/);
  });

  it("is linked in the page", () => {
    expect(html).toContain('<link rel="stylesheet" href="src/styles/sudoku.css" />');
  });
});
