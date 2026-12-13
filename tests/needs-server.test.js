import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const script = readFileSync(new URL("../needs-server.js", import.meta.url), "utf8");
const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");

/** Runs needs-server.js on a page stand-in at the given address, and returns what it did to the page. */
function openPage(protocol) {
  const added = [];
  let onReady = null;
  const created = (tag) => ({
    tag,
    children: [],
    setAttribute(name, value) {
      this[name] = value;
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
  });
  const document = {
    documentElement: {
      removed: [],
      removeAttribute(name) {
        this.removed.push(name);
      },
    },
    createElement: created,
    addEventListener: (type, listener) => type === "DOMContentLoaded" && (onReady = listener),
    body: { append: (node) => added.push(node) },
  };
  vm.runInNewContext(script, { location: { protocol }, document });
  return { added, document, ready: () => onReady && onReady() };
}

describe("note shown when index.html is double-clicked", () => {
  it("is loaded by the page as a plain script", () => {
    expect(indexHtml).toContain('<script src="needs-server.js"></script>');
  });

  it("does nothing at all on a web address", () => {
    for (const protocol of ["http:", "https:"]) {
      const page = openPage(protocol);
      expect(page.ready(), protocol).toBeNull();
      expect(page.added).toEqual([]);
    }
  });

  it("shows an alert with the command to run when opened as a file", () => {
    const page = openPage("file:");
    page.ready();

    expect(page.added).toHaveLength(1);
    const note = page.added[0];
    expect(note.className).toBe("needs-server");
    expect(note.role).toBe("alert");

    const [arabic, command, english] = note.children;
    expect(arabic.lang).toBe("ar");
    expect(arabic.dir).toBe("rtl");
    expect(command.textContent).toBe("python -m http.server 8000");
    expect(english.lang).toBe("en");
  });

  it("makes sure the page is not left hidden while it waits for a script that cannot run", () => {
    const page = openPage("file:");
    page.ready();
    expect(page.document.documentElement.removed).toContain("data-language-pending");
  });
});
