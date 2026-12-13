import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import vm from "node:vm";
import { shouldRegisterServiceWorker } from "../src/pwa.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// Read straight from disk: Vitest hands back an empty string for some files imported with ?raw.
const indexHtml = read("index.html");
const manifest = JSON.parse(read("manifest.webmanifest"));
const serviceWorker = read("sw.js");

const iconFiles = readdirSync(new URL("../icons/", import.meta.url)).map((name) => `icons/${name}`);

/** Every file under `folder`, as paths relative to the project with forward slashes. */
function listFiles(folder) {
  return readdirSync(new URL(`../${folder}/`, import.meta.url), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`],
  );
}

/** The files that make up the game and are stored for offline use (not the worker itself, nor the license texts). */
const GAME_FILES = [
  "index.html",
  "manifest.webmanifest",
  "favicon.svg",
  "early-language.js",
  "needs-server.js",
  ...listFiles("src"),
  ...listFiles("icons"),
];

describe("web app manifest", () => {
  it("makes the game installable as a standalone app that opens from wherever it is hosted", () => {
    expect(manifest.name).toBe("RodinaRPS");
    expect(manifest.short_name).toBe("RodinaRPS");
    expect(manifest.display).toBe("standalone");
    expect(manifest.lang).toBe("ar");
    // Relative, so it works on a user site (rodinarps.github.io) and under a project path alike.
    expect(manifest.start_url).toBe("./");
    expect(manifest.scope).toBe("./");
  });

  it("has the icon sizes browsers ask for, including one that can be cropped to any shape", () => {
    const sizes = manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}`);
    expect(sizes).toContain("192x192:any");
    expect(sizes).toContain("512x512:any");
    expect(sizes).toContain("512x512:maskable");
  });

  it("only points at icon files that exist", () => {
    for (const icon of manifest.icons) expect(iconFiles, icon.src).toContain(icon.src);
    expect(iconFiles).toContain("icons/apple-touch-icon.png");
  });
});

describe("index.html", () => {
  it("links the manifest and the iPhone home screen icon", () => {
    expect(indexHtml).toContain('<link rel="manifest" href="manifest.webmanifest" />');
    expect(indexHtml).toContain('<link rel="apple-touch-icon" href="icons/apple-touch-icon.png" />');
    expect(indexHtml).toContain('name="apple-mobile-web-app-capable"');
  });

  it("has an install button that stays hidden until the browser offers installing", () => {
    expect(indexHtml).toMatch(/<button[^>]*id="install-button"[^>]*\shidden/);
  });
});

describe("when the offline worker is switched on", () => {
  it("is on for the real website, whatever the address", () => {
    expect(shouldRegisterServiceWorker({ hostname: "rodina.github.io", search: "" })).toBe(true);
    expect(shouldRegisterServiceWorker({ hostname: "example.com", search: "?x=1" })).toBe(true);
  });

  it("is off on your own computer, so edits show up straight away", () => {
    for (const hostname of ["localhost", "127.0.0.1", "[::1]"]) {
      expect(shouldRegisterServiceWorker({ hostname, search: "" }), hostname).toBe(false);
    }
  });

  it("can be tried on your own computer by adding ?sw to the address", () => {
    expect(shouldRegisterServiceWorker({ hostname: "localhost", search: "?sw" })).toBe(true);
    expect(shouldRegisterServiceWorker({ hostname: "localhost", search: "?a=1&sw" })).toBe(true);
  });
});

describe("service worker file list", () => {
  const listed = [...serviceWorker.matchAll(/^\s*"(\.\/[^"]*)",?\s*$/gm)].map((match) => match[1]);

  it("lists the page itself first, then exactly the files of the game (add new files to PRECACHE_URLS in sw.js)", () => {
    expect(listed).toEqual(["./", ...GAME_FILES.map((file) => `./${file}`).sort()]);
  });

  it("does not store the worker itself or the license texts", () => {
    expect(listed).not.toContain("./sw.js");
    expect(listed.some((url) => url.startsWith("./licenses/"))).toBe(false);
  });
});

/** Runs sw.js against a small stand-in for the browser, and returns what it registered plus the fake cache. */
function loadServiceWorker({ network }) {
  const listeners = {};
  const stored = new Map();
  const cache = {
    match: async (request) => stored.get(typeof request === "string" ? request : request.url),
    put: async (request, response) => void stored.set(typeof request === "string" ? request : request.url, response),
    addAll: async () => {},
  };
  const sandbox = {
    URL,
    Request: class {
      constructor(url) {
        this.url = url;
      }
    },
    self: {
      registration: { scope: "https://rodina.example/game/" },
      location: { origin: "https://rodina.example" },
      addEventListener: (type, listener) => (listeners[type] = listener),
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    fetch: async (url) => network(url),
  };
  vm.runInNewContext(serviceWorker, sandbox);

  /** Sends a request through the worker. Returns { response, error } once the worker has finished. */
  async function request(url, { mode = "cors" } = {}) {
    let answer;
    const waiting = [];
    listeners.fetch({
      request: { method: "GET", url, mode },
      respondWith: (promise) => (answer = promise),
      waitUntil: (promise) => waiting.push(promise),
    });
    if (!answer) return { response: undefined, passedThrough: true };
    try {
      const response = await answer;
      await Promise.all(waiting);
      return { response };
    } catch (error) {
      return { error };
    }
  }

  return { request, stored };
}

const ok = (body) => ({
  ok: true,
  type: "basic",
  body,
  clone() {
    return this;
  },
});

describe("service worker behavior", () => {
  const FILE = "https://rodina.example/game/src/main.js";

  it("is valid JavaScript and only talks to its own site", () => {
    expect(() => new vm.Script(serviceWorker)).not.toThrow();
    expect(serviceWorker).not.toMatch(/https?:\/\//);
    expect(serviceWorker).toContain("origin !== self.location.origin");
  });

  it("leaves other sites and non-GET requests alone", async () => {
    const worker = loadServiceWorker({ network: async () => ok("x") });
    expect((await worker.request("https://other.example/a.js")).passedThrough).toBe(true);
  });

  it("downloads a file it has not stored yet, and keeps a copy", async () => {
    const worker = loadServiceWorker({ network: async () => ok("fresh") });
    const { response } = await worker.request(FILE);
    expect(response.body).toBe("fresh");
    expect(worker.stored.get(FILE).body).toBe("fresh");
  });

  it("shows the stored copy at once, then refreshes it for next time", async () => {
    let served = "old";
    const worker = loadServiceWorker({ network: async () => ok(served) });
    await worker.request(FILE); // stores "old"
    served = "new";

    const second = await worker.request(FILE);
    expect(second.response.body).toBe("old"); // answered from the device, no waiting for the network
    expect(worker.stored.get(FILE).body).toBe("new"); // refreshed in the background

    const third = await worker.request(FILE);
    expect(third.response.body).toBe("new");
  });

  it("treats an address with a query as the same file, so a refreshed copy is never hidden behind an older one", async () => {
    let served = "old";
    const worker = loadServiceWorker({ network: async () => ok(served) });
    await worker.request(FILE);
    served = "new";

    expect((await worker.request(`${FILE}?utm=x`)).response.body).toBe("old");
    expect(worker.stored.get(FILE).body).toBe("new"); // the one stored copy was refreshed
    expect([...worker.stored.keys()]).toEqual([FILE]); // and no second copy was made
    expect((await worker.request(FILE)).response.body).toBe("new");
  });

  it("keeps working offline from what is stored", async () => {
    let online = true;
    const worker = loadServiceWorker({
      network: async () => {
        if (!online) throw new TypeError("offline");
        return ok("body");
      },
    });
    await worker.request(FILE);
    online = false;
    expect((await worker.request(FILE)).response.body).toBe("body");
  });

  it("does not store failed downloads, so an error page never replaces a good file", async () => {
    let status = ok("good");
    const worker = loadServiceWorker({ network: async () => status });
    await worker.request(FILE);
    status = {
      ok: false,
      type: "basic",
      body: "404 page",
      clone() {
        return this;
      },
    };
    await worker.request(FILE);
    expect(worker.stored.get(FILE).body).toBe("good");
  });

  it("opens the game when a page is requested offline and was never stored under that address", async () => {
    const worker = loadServiceWorker({
      network: async () => {
        throw new TypeError("offline");
      },
    });
    worker.stored.set("https://rodina.example/game/", ok("the game"));
    const { response } = await worker.request("https://rodina.example/game/somewhere-else", { mode: "navigate" });
    expect(response.body).toBe("the game");
  });
});
