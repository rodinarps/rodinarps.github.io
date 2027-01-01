/*
 * RodinaRPS service worker.
 *
 * On the first visit it stores the whole game on the device. After that the game opens and plays
 * without internet, and can be installed as an app. Nothing here talks to any other site.
 *
 * How updates reach people: every time the game is opened, each file is shown from the device at once
 * and re-downloaded in the background, so a new release appears the next time the game is opened.
 *
 * When you ADD, RENAME or DELETE a file of the game, update PRECACHE_URLS below (tests/pwa.test.js
 * fails and shows the exact list). When you DELETE or RENAME a file, also change CACHE_NAME
 * (rodinarps-1 -> rodinarps-2) so the old copies are thrown away.
 */
const CACHE_PREFIX = "rodinarps-";
const CACHE_NAME = CACHE_PREFIX + "1";

/** Every file of the game, relative to this file. "./" is the page itself. */
const PRECACHE_URLS = [
  "./",
  "./early-language.js",
  "./favicon.svg",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./index.html",
  "./manifest.webmanifest",
  "./needs-server.js",
  "./src/app.js",
  "./src/assets/fonts/cairo-arabic-wght-normal.woff2",
  "./src/assets/fonts/dm-sans-latin-wght-normal.woff2",
  "./src/assets/fonts/lemonada-arabic-wght-normal.woff2",
  "./src/assets/fonts/lemonada-latin-wght-normal.woff2",
  "./src/assets/fonts/space-grotesk-latin-wght-normal.woff2",
  "./src/assets/sounds/close.wav",
  "./src/assets/sounds/error.wav",
  "./src/assets/sounds/match-lose.wav",
  "./src/assets/sounds/match-start.wav",
  "./src/assets/sounds/match-tie.wav",
  "./src/assets/sounds/match-win.wav",
  "./src/assets/sounds/open.wav",
  "./src/assets/sounds/pause.wav",
  "./src/assets/sounds/resume.wav",
  "./src/assets/sounds/round-lose.wav",
  "./src/assets/sounds/round-tie.wav",
  "./src/assets/sounds/round-win.wav",
  "./src/assets/sounds/su-done.wav",
  "./src/assets/sounds/su-erase.wav",
  "./src/assets/sounds/su-hint.wav",
  "./src/assets/sounds/su-note.wav",
  "./src/assets/sounds/su-pause.wav",
  "./src/assets/sounds/su-resume.wav",
  "./src/assets/sounds/su-undo.wav",
  "./src/assets/sounds/su-win.wav",
  "./src/assets/sounds/su-write.wav",
  "./src/assets/sounds/su-wrong.wav",
  "./src/assets/sounds/success.wav",
  "./src/assets/sounds/tap.wav",
  "./src/assets/sounds/tick.wav",
  "./src/assets/sounds/time-low.wav",
  "./src/assets/sounds/time-up.wav",
  "./src/assets/sounds/xo-blocked.wav",
  "./src/assets/sounds/xo-draw.wav",
  "./src/assets/sounds/xo-lose.wav",
  "./src/assets/sounds/xo-new.wav",
  "./src/assets/sounds/xo-o.wav",
  "./src/assets/sounds/xo-saved.wav",
  "./src/assets/sounds/xo-strike.wav",
  "./src/assets/sounds/xo-tap.wav",
  "./src/assets/sounds/xo-win.wav",
  "./src/assets/sounds/xo-x.wav",
  "./src/core/constants.js",
  "./src/core/difficulty.js",
  "./src/core/match.js",
  "./src/core/opponent.js",
  "./src/core/predictors.js",
  "./src/core/record.js",
  "./src/core/roundRecord.js",
  "./src/core/rules.js",
  "./src/core/settings.js",
  "./src/core/sounds.js",
  "./src/core/stats.js",
  "./src/core/sudoku.js",
  "./src/core/sudokuGame.js",
  "./src/core/sudokuRecord.js",
  "./src/core/types.js",
  "./src/core/ultimate.js",
  "./src/core/ultimateAi.js",
  "./src/core/ultimatePosition.js",
  "./src/core/ultimateRecord.js",
  "./src/core/xo.js",
  "./src/core/xoRecord.js",
  "./src/core/xoSession.js",
  "./src/i18n/ar.js",
  "./src/i18n/en.js",
  "./src/i18n/index.js",
  "./src/main.js",
  "./src/pwa.js",
  "./src/storage/browserStorage.js",
  "./src/storage/historyStore.js",
  "./src/storage/preferences.js",
  "./src/storage/recordStore.js",
  "./src/storage/sudokuHistoryStore.js",
  "./src/storage/ultimateHistoryStore.js",
  "./src/storage/xoHistoryStore.js",
  "./src/styles/main.css",
  "./src/styles/sudoku.css",
  "./src/styles/xo.css",
  "./src/ui/dom.js",
  "./src/ui/download.js",
  "./src/ui/format.js",
  "./src/ui/historyView.js",
  "./src/ui/iconSvg.js",
  "./src/ui/icons.js",
  "./src/ui/language.js",
  "./src/ui/messages.js",
  "./src/ui/noSelection.js",
  "./src/ui/notebookHistory.js",
  "./src/ui/notebookScreen.js",
  "./src/ui/paperScreen.js",
  "./src/ui/settingsDialog.js",
  "./src/ui/sound.js",
  "./src/ui/soundToggle.js",
  "./src/ui/strike.js",
  "./src/ui/sudokuScreen.js",
  "./src/ui/ultimateScreen.js",
  "./src/ui/view.js",
  "./src/ui/xoMarks.js",
  "./src/ui/xoScreen.js",
  "./src/utils/timers.js",
];

/** Turns "./src/main.js" into a full address under this worker's own scope. */
const inScope = (path) => new URL(path, self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // "reload" skips the browser's HTTP cache, so a new release is never stored from stale files.
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(inScope(url), { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(answer(event));
});

/**
 * Files of the game come from the device at once, and are refreshed from the network for next time.
 * Anything not stored yet goes to the network, and offline pages fall back to the game.
 */
async function answer(event) {
  const { request } = event;
  const cache = await caches.open(CACHE_NAME);

  // One stored copy per file, whatever comes after "?" in the address ("/?utm=x" is the same page as "/").
  const key = new URL(request.url);
  key.search = "";
  key.hash = "";
  const stored = await cache.match(key.href);

  // "no-cache" asks the server whether the file changed, instead of trusting the browser's own copy.
  const refresh = fetch(request.url, { cache: "no-cache" }).then(async (response) => {
    if (response.ok && response.type === "basic") await cache.put(key.href, response.clone());
    return response;
  });

  if (stored) {
    event.waitUntil(refresh.catch(() => {})); // offline: keep what is stored
    return stored;
  }

  try {
    return await refresh;
  } catch (error) {
    if (request.mode === "navigate") {
      const game = await cache.match(inScope("./"));
      if (game) return game;
    }
    throw error;
  }
}
