import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { blockSelection } from "../src/ui/noSelection.js";

// Read straight from disk: Vitest hands back an empty string for a stylesheet imported with ?raw.
const mainCss = readFileSync(new URL("../src/styles/main.css", import.meta.url), "utf8");
// Comments removed, so that a selector is never read together with the comment written above it.
const rules = mainCss.replace(/\/\*[\s\S]*?\*\//g, "");

/** A page stand-in that remembers which listeners were added, so they can be fired by hand. */
function fakePage() {
  const listeners = new Map();
  return {
    addEventListener: (type, listener) => listeners.set(type, listener),
    fire(type, target) {
      let prevented = false;
      listeners.get(type)({ target, preventDefault: () => (prevented = true) });
      return prevented;
    },
  };
}

/** An element that is, or sits inside, a typing field (when `inField` is true). */
const element = (inField) => ({ nodeType: 1, closest: () => (inField ? {} : null) });
/** A text node, whose parent element is given. */
const textIn = (parent) => ({ nodeType: 3, parentElement: parent });

describe("nothing can be selected", () => {
  it("reads the real stylesheet", () => {
    expect(mainCss.length).toBeGreaterThan(5_000);
  });

  it("the stylesheet switches selection off for every element, in the standard and the WebKit way", () => {
    const rule = rules.match(/\*,\s*\*::before,\s*\*::after\s*\{([^}]*)\}/);
    expect(rule, "a rule for *, *::before and *::after").not.toBeNull();
    expect(rule[1]).toMatch(/-webkit-user-select:\s*none/);
    expect(rule[1]).toMatch(/(^|[\s;])user-select:\s*none/);
    expect(rule[1]).toMatch(/-webkit-touch-callout:\s*none/);
  });

  it("only the number field in the settings dialog can still be selected, so it stays editable", () => {
    expect(rules).toMatch(/\binput\s*\{[^}]*user-select:\s*text/);
    const allowed = [...rules.matchAll(/([^{}]+)\{[^}]*user-select:\s*text/g)].map((match) => match[1].trim());
    expect(allowed).toEqual(["input"]);
  });

  it("starting a selection is cancelled on buttons, text and the page itself", () => {
    const page = fakePage();
    blockSelection(page);

    expect(page.fire("selectstart", element(false))).toBe(true);
    expect(page.fire("selectstart", textIn(element(false)))).toBe(true);
  });

  it("starting a selection inside a typing field is allowed", () => {
    const page = fakePage();
    blockSelection(page);

    expect(page.fire("selectstart", element(true))).toBe(false);
    expect(page.fire("selectstart", textIn(element(true)))).toBe(false);
  });

  it("dragging anything is cancelled", () => {
    const page = fakePage();
    blockSelection(page);

    expect(page.fire("dragstart", element(false))).toBe(true);
  });
});
