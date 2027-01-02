import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import indexHtml from "../index.html?raw";
import { ar } from "../src/i18n/ar.js";
import { en } from "../src/i18n/en.js";

// Read straight from disk: Vitest hands back an empty string for a stylesheet imported with ?raw,
// which would make every "does not contain" check below pass for the wrong reason.
const mainCss = readFileSync(new URL("../src/styles/main.css", import.meta.url), "utf8");

// The menu is kept simple on purpose. These tests keep the removed texts and boxes from coming back by accident.

const homeScreen = indexHtml.slice(indexHtml.indexOf('id="home-screen"'), indexHtml.indexOf('id="game-screen"'));

describe("home screen", () => {
  it("reads the real stylesheet", () => {
    expect(mainCss.length).toBeGreaterThan(5_000);
  });

  it("has no 'you : AI' scoreboard", () => {
    expect(homeScreen).not.toContain("scoreboard");
    expect(indexHtml).not.toContain("home-player-score");
    expect(indexHtml).not.toContain("home-ai-score");
    expect(mainCss).not.toContain("preview-scoreboard");
  });

  it("has no 'choose a game mode' heading between two lines; the banner still says it", () => {
    expect(homeScreen).not.toContain("mode-heading");
    expect(mainCss).not.toContain("mode-heading");
    expect(indexHtml).toContain('<span id="result-text">أهلًا! اختر نمط اللعب لتبدأ.</span>');
    expect(ar["msg.welcome"]).toBe("أهلًا! اختر نمط اللعب لتبدأ.");
  });

  it("has no 'read the move, choose, take the win' line", () => {
    expect(indexHtml).not.toContain("hero-subtitle");
    expect(indexHtml).not.toContain("اقرأ الحركة");
    expect(mainCss).not.toContain("hero-subtitle");
  });

  it("does not say that the AI learns from your previous moves", () => {
    expect(indexHtml).not.toContain("home-footnote");
    expect(indexHtml).not.toContain("يتعلم من حركاتك");
    expect(mainCss).not.toContain("home-footnote");
    expect(Object.values(ar).join("\n")).not.toContain("يتعلم من حركاتك");
    expect(Object.values(en).join("\n")).not.toContain("learns from your previous moves");
  });

  it("keeps the two game modes and the history button, and has no card for free play (it is in the rounds dialog)", () => {
    for (const id of ["choose-time", "choose-rounds", "open-history"]) {
      expect(homeScreen).toContain(`id="${id}"`);
    }
    expect(homeScreen).not.toContain("choose-free");
    expect(homeScreen.match(/class="mode-card /g)).toHaveLength(2);
    for (const key of ["mode.free.title", "mode.free.description", "mode.free.action", "mode.free.subtitle"]) {
      expect(Object.hasOwn(ar, key), key).toBe(false);
      expect(Object.hasOwn(en, key), key).toBe(false);
    }
  });

  it("no longer carries the texts of the removed lines in either language", () => {
    for (const key of ["hero.subtitle", "home.footnote", "home.chooseMode", "score.aria"]) {
      expect(Object.hasOwn(ar, key), key).toBe(false);
      expect(Object.hasOwn(en, key), key).toBe(false);
    }
  });
});
