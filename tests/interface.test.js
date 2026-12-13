import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar.js";
import { en } from "../src/i18n/en.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const indexHtml = read("index.html");
const mainCss = read("src/styles/main.css");

describe("game controls", () => {
  const controlBar = indexHtml.slice(
    indexHtml.indexOf('class="control-bar"'),
    indexHtml.indexOf('id="history-screen"'),
  );

  it("has no Quit button: the Home button already takes you out of the game", () => {
    expect(indexHtml).not.toContain("quit-button");
    expect(indexHtml).not.toContain("quit-control");
    expect(mainCss).not.toContain("quit-control");
    for (const key of ["game.quit", "msg.quit"]) {
      expect(Object.hasOwn(ar, key), key).toBe(false);
      expect(Object.hasOwn(en, key), key).toBe(false);
    }
  });

  it("keeps pause, restart, finish and home", () => {
    for (const id of ["pause-button", "restart-button", "finish-button", "home-button"]) {
      expect(controlBar, id).toContain(`id="${id}"`);
    }
  });
});

describe("footer", () => {
  const footer = indexHtml.slice(indexHtml.indexOf("<footer"), indexHtml.indexOf("</footer>"));

  it("says who the game was made for, in both languages", () => {
    expect(ar["footer.text"]).toBe("صنعتها من أجل أختي Rodina");
    expect(en["footer.text"]).toBe("Made for my sister Rodina");
    expect(footer).toContain('data-i18n="footer.text">صنعتها من أجل أختي Rodina<');
  });

  it("signs with the author's name and email, which are the same in both languages", () => {
    expect(footer).toContain(">AbuKaram01<");
    expect(footer).toContain('href="mailto:abukaram01@proton.me"');
    expect(footer).toContain(">abukaram01@proton.me<");
  });

  it("no longer has the old text", () => {
    expect(Object.values(ar).join("\n")).not.toContain("صنعت لعشاق اللعبة");
    expect(Object.values(en).join("\n")).not.toContain("BUILT FOR THE LOVE OF THE GAME");
  });
});
