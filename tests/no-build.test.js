import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The game has no build step: the browser loads the files exactly as they are in the repository.
// That only works if every path is spelled exactly right, which a build tool would otherwise paper over.
// These tests catch the mistakes that would show up only after publishing.

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(projectRoot, path), "utf8");

/** Every file under `folder` (project-relative, forward slashes). */
function listFiles(folder) {
  return readdirSync(join(projectRoot, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

/**
 * True when the file exists with exactly this spelling. Windows and macOS ignore capital letters in file names;
 * the web servers that host the game do not, so "Icons.js" and "icons.js" must never be mixed up.
 */
function existsExactly(path) {
  const parts = normalize(path).split(sep).filter(Boolean);
  let folder = projectRoot;
  for (const part of parts) {
    if (!existsSync(folder) || !readdirSync(folder).includes(part)) return false;
    folder = join(folder, part);
  }
  return true;
}

const sourceFiles = listFiles("src").filter((file) => file.endsWith(".js"));
const indexHtml = read("index.html");

describe("index.html", () => {
  const references = [...indexHtml.matchAll(/<(?:link|script)\b[^>]*?\b(?:href|src)="([^"]+)"/g)].map(
    (match) => match[1],
  );

  it("loads its scripts, styles, fonts and icons from files that exist", () => {
    expect(references.length).toBeGreaterThan(8);
    for (const reference of references) expect(existsExactly(reference), reference).toBe(true);
  });

  it("uses addresses relative to the page, so it works at https://<user>.github.io/<repo>/ and on a custom domain", () => {
    for (const reference of references) expect(reference.startsWith("/"), reference).toBe(false);
  });

  it("starts the game as a module", () => {
    expect(indexHtml).toContain('<script type="module" src="src/main.js"></script>');
  });

  it("carries the policy that keeps the game from loading anything from another site", () => {
    const policy = indexHtml.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? "";
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'self'");
    expect(policy).not.toMatch(/unsafe|\*|https?:/);
  });
});

describe("source files", () => {
  it("scans the expected files", () => {
    expect(sourceFiles.length).toBeGreaterThan(20);
  });

  it.each(sourceFiles)("%s imports only files that exist, spelled with their .js ending", (file) => {
    const imports = [...read(file).matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)].map(
      (match) => match[1],
    );
    for (const specifier of imports) {
      expect(specifier.endsWith(".js"), `${specifier} needs the .js ending`).toBe(true);
      const target = relative(projectRoot, join(projectRoot, dirname(file), specifier));
      expect(existsExactly(target), `${file} imports ${specifier}`).toBe(true);
    }
  });

  it.each(sourceFiles)("%s uses no feature that only works inside a build tool", (file) => {
    const code = read(file);
    expect(code).not.toMatch(/import\.meta\.(env|glob)/);
    expect(code).not.toMatch(/["']\S*\?(raw|url|inline|worker)["']/);
  });

  it("the stylesheet loads its fonts from files that exist", () => {
    const css = read("src/styles/main.css");
    const urls = [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)]
      .map((match) => match[1])
      .filter((url) => !url.startsWith("data:"));
    expect(urls.length).toBeGreaterThan(2);
    for (const url of urls) {
      const target = relative(projectRoot, join(projectRoot, "src/styles", url));
      expect(existsExactly(target), url).toBe(true);
    }
  });
});
