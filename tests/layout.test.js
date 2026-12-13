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
        const isSmallestWidth = property === "min-width" && value.trim() === "320px";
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
    expect(rules).toMatch(/@media \(max-height: 800px\) and \(min-width: 641px\)/);
  });

  it("puts the game in two columns on landscape phones", () => {
    const start = rules.indexOf("@media (max-height: 520px) and (min-width: 641px)");
    expect(start).toBeGreaterThan(-1);
    expect(rules.slice(start, start + 1500)).toMatch(/\.game-screen\s*\{[^}]*grid-template-columns/);
  });
});
