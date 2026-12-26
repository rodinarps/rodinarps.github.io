import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { ar } from "../src/i18n/ar.js";
import { en } from "../src/i18n/en.js";
import { SOUND_CUE_IDS, SOUND_LEVELS, soundFileName } from "../src/core/sounds.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("index.html");

describe("the sound button", () => {
  const button = /<button[^>]*id="sound-toggle"[^>]*>/.exec(html)?.[0];

  it("is in the top bar, labelled in both languages, and starts as pressed (sound on)", () => {
    expect(button).toBeDefined();
    expect(button).toContain('type="button"');
    expect(button).toContain('aria-pressed="true"');
    expect(button).toContain('data-i18n-aria-label="sound.label"');
    expect(button).toContain(`aria-label="${ar["sound.label"]}"`);
    expect(en["sound.label"]).toBe("Sound");
    expect(html.indexOf("sound-toggle")).toBeLessThan(html.indexOf("</header>"));
  });

  it("keeps one fixed name and tells on or off with aria-pressed, as toggle buttons should", () => {
    expect(read("src/ui/soundToggle.js")).toContain("aria-pressed");
    expect(read("src/ui/soundToggle.js")).not.toContain("aria-label");
  });

  it("shows a speaker icon that the page can fill in", () => {
    expect(html).toMatch(/id="sound-toggle"[^>]*><span data-icon="volume-2" aria-hidden="true"><\/span>/);
  });
});

describe("the page lets the sound files in and nothing else", () => {
  const policy = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)[1];

  it("allows the game to read its own files with fetch, which is how sounds are loaded", () => {
    expect(policy).toContain("connect-src 'self'");
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toMatch(/unsafe|\*|https?:/);
  });
});

describe("the sounds follow the digital-sovereignty rule", () => {
  it("are all inside the project, in one folder, with nothing else in it", () => {
    const files = readdirSync(new URL("../src/assets/sounds/", import.meta.url));
    expect(files.sort()).toEqual(SOUND_CUE_IDS.map(soundFileName).sort());
  });

  it("are never loaded from anywhere but the folder next to the code", () => {
    const player = read("src/ui/sound.js");
    expect(player).toContain('new URL("../assets/sounds/", import.meta.url)');
    expect(player).not.toMatch(/https?:\/\//);
  });

  it("come with their license, listed with the others", () => {
    expect(existsSync(new URL("../Notice/Sound-effects-MIT.txt", import.meta.url))).toBe(true);
    const license = read("Notice/Sound-effects-MIT.txt");
    expect(license).toContain("Permission is hereby granted");
    expect(license).toContain("tools/generate-sounds.js");

    const notices = read("Notice/README.md");
    expect(notices).toContain("src/assets/sounds/");
    expect(notices).toContain("Sound-effects-MIT.txt");
  });

  it("can be regenerated: the generator the license points to exists", () => {
    expect(existsSync(new URL("../tools/generate-sounds.js", import.meta.url))).toBe(true);
  });

  it("are documented: ARCHITECTURE.md states the loudness levels the tests enforce", () => {
    const documentation = read("ARCHITECTURE.md");
    for (const level of ["ui", "notice", "result", "milestone"]) {
      expect(documentation, level).toContain(`\u2212${Math.abs(SOUND_LEVELS[level])}`);
    }
  });
});
