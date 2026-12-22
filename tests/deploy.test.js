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

  describe("can be retried without uploading twice", () => {
    // Two artifacts of the same name in one run cannot be published, and a retry of a single job that uploads
    // and deploys adds a second one. So the upload and the publication are two jobs, and only the second is retried.
    const deployStart = workflow.indexOf("\n  deploy:");
    const buildPart = workflow.slice(workflow.indexOf("\n  build:"), deployStart);
    const deployPart = workflow.slice(deployStart);

    it("has a build job and a deploy job that waits for it", () => {
      expect(workflow.indexOf("\n  build:")).toBeGreaterThan(-1);
      expect(deployStart).toBeGreaterThan(workflow.indexOf("\n  build:"));
      expect(deployPart).toMatch(/needs:\s*build/);
    });

    it("tests, collects and uploads in the build job, once", () => {
      expect(buildPart).toContain("npm test");
      expect(buildPart).toContain("cp -r");
      expect(buildPart.match(/upload-pages-artifact/g)).toHaveLength(1);
      expect(deployPart).not.toContain("upload-pages-artifact");
      expect(deployPart).not.toContain("npm test");
    });

    it("only publishes in the deploy job, once, which is the one in the github-pages environment", () => {
      expect(deployPart.match(/deploy-pages/g)).toHaveLength(1);
      expect(buildPart).not.toContain("deploy-pages");
      expect(deployPart).toMatch(/environment:\s*\n\s*name: github-pages/);
      expect(buildPart).not.toContain("environment:");
    });

    it("can be started by hand, for a run that has to be replaced and not retried", () => {
      expect(workflow).toMatch(/\n  workflow_dispatch:/);
    });
  });

  it("runs the tests before publishing", () => {
    expect(workflow.indexOf("npm test")).toBeGreaterThan(-1);
    expect(workflow.indexOf("npm test")).toBeLessThan(workflow.indexOf("upload-pages-artifact"));
  });
});
