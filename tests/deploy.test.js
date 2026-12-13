import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const workflow = read(".github/workflows/deploy.yml");
const serviceWorker = read("sw.js");

/** What the workflow copies into the folder that gets published. */
const copied = (workflow.match(/cp -r ([^\n]+?) _site\//)?.[1] ?? "").split(/\s+/).filter(Boolean);

/** The first part of every address in the service worker's list: "./src/main.js" -> "src". */
const storedTopLevel = [...serviceWorker.matchAll(/^\s*"\.\/([^"]+)",?\s*$/gm)].map((match) => match[1].split("/")[0]);

describe("publishing to GitHub Pages", () => {
  it("copies the game's files as they are: there is no build step", () => {
    expect(workflow).not.toMatch(/npm run build|vite build/);
    expect(copied.length).toBeGreaterThan(5);
    expect(workflow).toContain("path: ./_site");
  });

  it("copies everything the game stores for offline use, the worker itself and the license texts", () => {
    for (const name of new Set([...storedTopLevel, "sw.js", "licenses"])) expect(copied, name).toContain(name);
  });

  it("only copies things that exist, and keeps the tests and tooling out of the website", () => {
    for (const name of copied) expect(existsSync(new URL(`../${name}`, import.meta.url)), name).toBe(true);
    for (const name of ["tests", "node_modules", "package.json", "README.md", ".git"])
      expect(copied).not.toContain(name);
  });

  it("runs the tests before publishing", () => {
    expect(workflow.indexOf("npm test")).toBeGreaterThan(-1);
    expect(workflow.indexOf("npm test")).toBeLessThan(workflow.indexOf("upload-pages-artifact"));
  });
});
