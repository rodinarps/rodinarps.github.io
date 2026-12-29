import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// What fills the screen and keeps the game from looking squeezed was checked in real browsers at many sizes.
// These tests keep the rules behind it from being undone by accident.

const css = readFileSync(new URL("../src/styles/main.css", import.meta.url), "utf8");
const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of the first rule whose selector is exactly `selector`. */
function declarations(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = rules.match(new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`));
  expect(match, `a rule for ${selector}`).not.toBeNull();
  return match[1];
}

describe("the interface scales with the screen", () => {
  it("sets one root size: 16px (the original size) on phones and small windows, larger on big screens", () => {
    expect(declarations("html")).toMatch(/font-size:\s*clamp\(16px,[^;]*vw[^;]*vh[^;]*,\s*\d+px\)/);
  });

  it("measures sizes in rem; real pixels are only for hairlines (3px or less), the root size and the page's smallest width", () => {
    const withoutMediaConditions = rules.replace(/@media[^{]*\{/g, "{");
    const used = [...withoutMediaConditions.matchAll(/([a-z-]+)\s*:\s*([^;{}]*\d(?:\.\d+)?px[^;{}]*)/g)];
    expect(used.length).toBeGreaterThan(20);

    const tooBig = [];
    for (const [, property, value] of used) {
      for (const [, amount] of value.matchAll(/(\d+(?:\.\d+)?)px/g)) {
        const isRootSize = property === "font-size" && value.includes("clamp(16px");
        const isSmallestWidth = property === "min-width" && value.trim() === "280px";
        if (Number(amount) > 3 && !isRootSize && !isSmallestWidth) tooBig.push(`${property}: ${value.trim()}`);
      }
    }
    expect(tooBig).toEqual([]);
  });
});

describe("the page fills the screen", () => {
  it("lets the card grow to the height that is left, so there is no empty strip below it", () => {
    expect(declarations(".game-card")).toMatch(/flex:\s*1 0 auto/);
    expect(declarations(".app-shell")).toMatch(/min-height:\s*100dvh/);
  });

  it("keeps the active screen in the middle of the card (menu and game) or at the top (history)", () => {
    expect(declarations(".home-screen")).toMatch(/justify-content:\s*center/);
    expect(declarations(".game-screen")).toMatch(/justify-content:\s*space-evenly/);
    expect(declarations(".history-screen")).toMatch(/justify-content:\s*flex-start/);
  });

  it("leaves a gap between the top bar and the card, so the card never touches the logo on the game and history screens", () => {
    expect(declarations(".topbar")).toMatch(/margin-bottom:\s*clamp\(/);
  });

  it("does not reserve an empty strip for a scrollbar", () => {
    expect(rules).not.toContain("scrollbar-gutter");
  });
});

describe("short screens and landscape phones", () => {
  it("has a compact mode for short screens", () => {
    expect(rules).toMatch(/@media \(max-height: 860px\) and \(min-width: 641px\)/);
  });

  it("puts the game in two columns on landscape phones", () => {
    const start = rules.indexOf("@media (max-height: 520px) and (orientation: landscape)");
    expect(start).toBeGreaterThan(-1);
    expect(rules.slice(start, start + 3000)).toMatch(/\.game-screen\s*\{[^}]*grid-template-columns/);
  });
});

describe("the two hand boxes and the three buttons", () => {
  it("are sized from two variables, so the hand and the corners scale with the box", () => {
    expect(declarations(".game-screen")).toMatch(/--fighter:/);
    expect(declarations(".game-screen")).toMatch(/--choice-h:/);
    expect(declarations(".choice-display")).toMatch(/width:\s*var\(--fighter\)/);
    expect(declarations(".choice-button")).toMatch(/min-height:\s*var\(--choice-h\)/);
  });

  it("are big on big screens: at least a quarter of the height, with room to grow", () => {
    const start = rules.indexOf("@media (min-width: 641px) and (min-height: 521px)");
    const bigScreens = rules.slice(start, rules.indexOf("@media", start + 10)); // only this block (comments are already removed), not the ones after it
    expect(bigScreens.length).toBeGreaterThan(200);
    expect(bigScreens).toMatch(/--fighter:\s*clamp\([^;]*25vh/);
    expect(bigScreens).toMatch(/--choice-h:\s*clamp\([^;]*14vh/);
  });

  it("show a solid frame once a hand is played, tinted by the result of the round", () => {
    expect(rules).toMatch(/\.choice-display\[data-state="filled"\]\s*\{[^}]*border-style:\s*solid/);
    for (const result of ["win", "lose", "tie"])
      expect(rules, result).toContain(`.choice-display[data-result="${result}"]`);
  });

  it("have labels of the same height, so the two boxes are level in Arabic and in English", () => {
    expect(declarations(".fighter-label")).toMatch(/line-height:\s*1\.5/);
  });
});

describe("the menu fills the card", () => {
  it("lets the mode cards grow into the height that is left, so there is no empty gap above or below them", () => {
    expect(declarations(".mode-grid")).toMatch(/flex:\s*1 1 auto/);
  });

  it("keeps the title and description of the wide free-play card together when it is stretched", () => {
    const start = rules.indexOf("@media (max-width: 760px) and (min-height: 521px), (max-width: 1100px) and (orientation: portrait)");
    expect(start).toBeGreaterThan(-1);
    expect(rules.slice(start, start + 900)).toMatch(/\.mode-free\s*\{[^}]*align-content:\s*center/);
  });

  it("uses two columns on tablets held upright, and caps the card height when three sit in a row", () => {
    expect(rules).toMatch(/@media \(max-width: 760px\) and \(min-height: 521px\), \(max-width: 1100px\) and \(orientation: portrait\)/);
    expect(rules).toMatch(
      /@media \(min-width: 761px\) and \(orientation: landscape\), \(min-width: 1101px\)\s*\{\s*\.mode-grid\s*\{[^}]*max-height/,
    );
  });
});

describe("what is inside the menu cards grows with the card", () => {
  const phone = rules.slice(rules.indexOf("@media (max-width: 640px) {"), rules.indexOf("@media (max-width: 380px)"));

  it("on phones, icon, title, description and action are sized from the width of the screen", () => {
    for (const selector of [".mode-icon", ".mode-card-title", ".mode-card-description", ".mode-card-action"]) {
      const rule = phone.match(new RegExp(`${selector.replace(".", "\\.")}\\s*\\{([^}]*)\\}`));
      expect(rule, selector).not.toBeNull();
      expect(rule[1], selector).toMatch(/clamp\([^)]*vw/);
    }
  });

  it("the narrowest-phone block does not shrink the card text a second time", () => {
    const narrow = rules.slice(
      rules.indexOf("@media (max-width: 380px)"),
      rules.indexOf("@media (prefers-reduced-motion"),
    );
    expect(narrow).not.toContain(".mode-card-title");
    expect(narrow).not.toContain(".mode-card-description");
  });

  it("the Arabic phone sizes come after the general Arabic sizes, otherwise those would win", () => {
    const general = rules.indexOf('html[lang="ar"] .mode-card-description { font-size: .8125rem; }');
    const phoneArabic = rules.indexOf('html[lang="ar"] .mode-card-description { font-size: clamp(');
    expect(general).toBeGreaterThan(-1);
    expect(phoneArabic).toBeGreaterThan(general);
  });
});
