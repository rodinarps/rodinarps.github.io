# RodinaRPS

A browser game: play Rock Paper Scissors against an AI that learns your habits, in Arabic or English.
Built with plain JavaScript (ES modules) and plain CSS: no framework, no compiler and **no build step**.
The files in this repository are the game; a web server serves them exactly as they are.

## Features

- **Time Mode** – 1–60 minutes (presets 5, 10, 15, 30, 60) with pause/resume.
- **Rounds Mode** – 1–100 rounds (presets 10, 30, 60, 90).
- **Works offline and installs like an app** (see [Offline and installable](#offline-and-installable)).
- **Free Play** – no clock and no round limit: play as long as you like, then press Finish to end the session and save it.
- **Four difficulty levels** – Easy, Medium, Hard and Extreme (see [Difficulty levels](#difficulty-levels)).
- **Arabic and English** – Arabic by default with a right-to-left layout, English one click away (see [Languages](#languages)).
- **Match history** – every finished match is saved in your browser (see [Saved history](#saved-history)): totals, win rate, your most played moves, and a list of recent matches.
- Live score, result banner, progress bar, pause / restart / home controls.
- **Fills any screen** – the game grows to the size of the window on desktops, laptops, tablets and phones, in both
  directions (see [Fits any screen](#fits-any-screen)).
- **Nothing can be selected by accident** – text, buttons, icons and images cannot be highlighted or dragged
  (see [No accidental selection](#no-accidental-selection)).

## Difficulty levels

The AI picks its move *before* it sees yours. It only learns from rounds that are already over, so it never cheats.
It guesses what you will play next and plays the move that beats that guess; a level is simply how good the guess is.

| Level | Random rounds | How it guesses |
|---|---|---|
| **Easy** | 70% | Your most played move, and half the time it deliberately lets you win. |
| **Medium** | 30% | Your most played move. This is the original algorithm. |
| **Hard** | 15% | Your recent moves, and what you usually play after your last move: it spots sequences and cycles. |
| **Extreme** | 5% | Five methods at once (overall habits, recent habits, what follows your last one or two moves, and how you react to winning or losing). It follows whichever has been right most often lately. |

Nobody can beat a truly random player, so every level wins about a third of the rounds against one.
The levels differ in how well they exploit patterns. The AI's share of rounds against simulated players (400 rounds, 60 games each):

| Simulated player | Easy | Medium | Hard | Extreme |
|---|---|---|---|---|
| Random | 33% | 33% | 33% | 34% |
| Always rock | 38% | 80% | 90% | 96% |
| Rock, paper, scissors on repeat | 34% | 34% | 89% | 96% |
| Win-stay, lose-shift | 33% | 27% | 36% | 47% |
| Tries to outsmart the AI | 33% | 27% | 32% | 70% |

Medium is the original algorithm, so a player who works out how it behaves can out-think it.
The levels are plain data in `src/core/difficulty.js` and the guessing methods are in `src/core/predictors.js`;
`tests/difficulty-simulation.test.js` checks their behaviour.

## Settings are checked, never changed

The number typed for minutes or rounds is checked as you type (`validateSetting` in `src/core/settings.js`): only a whole number
inside the mode's limits is accepted (`MODE_CONFIG` in `src/core/constants.js`: 1–60 minutes, 1–100 rounds).
Anything else shows an error and keeps **Start** disabled; the value is never silently lowered to the limit.
Arabic-Indic digits (٣٠) and Persian digits (۳۰) are understood.

## No accidental selection

Double taps, long presses, dragging and Ctrl+A never highlight anything on the page.

- **CSS:** `*, *::before, *::after` in `src/styles/main.css` set `user-select: none` (and the `-webkit-` versions, the iPhone
  press-and-hold menu and the tap flash are switched off too).
- **Code:** `src/ui/noSelection.js` also cancels the `selectstart` and `dragstart` events, for browsers that only half follow the CSS.
- **The one exception** is the number field of the settings dialog (`input { user-select: text }`): Safari refuses to let
  people type in a field that blocks selection. `tests/noSelection.test.js` checks that it is the only exception.

## Fits any screen

The card fills the window, and the whole interface scales with it. It is checked with real browsers at 1920×1080, 1440p,
laptop, tablet and phone sizes, portrait and landscape.

- **One size for everything:** all sizes in `src/styles/main.css` are in `rem`, and `html { font-size: clamp(16px, ...) }`
  sets the root size from the window. Phones and small windows keep 16px (the original size); on bigger screens the game
  grows until the width or the height of the screen runs out, so it fits without scrolling.
- **The card takes the height that is left** (`.game-card { flex: 1 0 auto }`), and the menu and the game keep their content
  in the middle of it. On big screens the menu cards, icons and text also grow with the height.
- **Short screens** (`max-height: 800px`) get tighter spacing so the game still fits. **Landscape phones**
  (`max-height: 520px`) show the game in two columns.
- **Space under the top bar:** the card never touches the logo. The big title is only shown on the menu, so the game and
  history screens rely on this gap (`.topbar { margin-bottom }`).
- The history list is the one screen that can be longer than the window; it scrolls like any page.

When you change the style, **write sizes in `rem`** (`1.25rem`, not `20px`) or the part you touch will stop growing with the
screen. Real pixels are only for hairlines (1–3px). `tests/layout.test.js` checks this.

## Languages

Arabic is the default and English is one click away. Your choice (and your last difficulty) is remembered in this
browser under `rodinarps:preferences`.

- **All text** lives in `src/i18n/ar.js` and `src/i18n/en.js`. There is no compiler to notice a missing translation,
  so the tests check that both languages have the same keys and the same `{placeholders}`.
- **Text in `index.html`** is marked `data-i18n="key"` and filled in for the chosen language. The HTML itself holds the Arabic text,
  so the page is right before any script runs; a test checks it matches `ar.js`.
- **Right to left:** `<html dir>` follows the language and the CSS uses logical properties (`margin-inline-start`, ...),
  with arrows mirrored.
- **Numbers** use Western digits in both languages, so they match the score and timer font.
- **No flash on load:** `early-language.js` runs before the first paint; if English was saved it switches the page
  direction at once and keeps the page hidden until `main.js` has translated it. Arabic visitors are never hidden.
- **To add a language:** copy `en.js`, add it to `LANGUAGES` and `DIRECTION` in `src/i18n/index.js`, and bundle a font that covers its letters.

## Running the game

There is no build step and nothing to install to play or edit the game: the browser loads the files as they are.
It only needs a web server, because browsers refuse to run a page's scripts when `index.html` is double-clicked
(an address starting with `file://`). From the project folder run any static server, for example:

```bash
python -m http.server 8000   # then open localhost:8000
npx serve                    # or the "Live Server" extension of VS Code
```

Edit a file, reload the page, and the change is there. If you do double-click `index.html`, a note appears that tells you this
(`needs-server.js`).

## Tests

Only the tests use a tool (Vitest, from npm). The game itself does not depend on it.

```bash
npm install
npm test           # requires Node.js 20.19+ (or 22.12+)
```

Without a build tool a few things are done by hand, and the tests (`tests/no-build.test.js`, `tests/pwa.test.js`,
`tests/deploy.test.js`) fail with a clear message if one is forgotten:

- **Write the `.js` ending in every `import`** (`from "./app.js"`), and spell file names exactly: capital letters matter on
  the real website even if your computer ignores them.
- **Use addresses relative to the page** in `index.html` (`src/main.js`, not `/src/main.js`), so the game works at
  `https://<user>.github.io/<repo>/` as well as on its own domain.
- **Added a file to the game?** Add it to `PRECACHE_URLS` in `sw.js`, so it also works offline. A new file or folder at the
  top level of the project must also be added to the `cp -r` line of `.github/workflows/deploy.yml`.
- **Size things in `rem`, not `px`,** so they grow with the screen (see [Fits any screen](#fits-any-screen)).
- **Do not use features that only exist inside a build tool:** `import.meta.env`, `import.meta.glob`, `import x from "y?raw"`.

## Project structure

```
index.html                # the page: all the text is here in Arabic, filled in for the chosen language by main.js
sw.js                     # the offline worker (it lists every file of the game by hand)
manifest.webmanifest      # makes the game installable
early-language.js         # runs before the first paint, so English never flashes Arabic
needs-server.js           # the note shown when index.html is double-clicked
favicon.svg, icons/       # the site icon and the app icons
licenses/                 # full license texts of the fonts and icons
src/
├── main.js               # entry point: loads preferences, picks the language, starts the app
├── app.js                # controller: connects the game rules to the page
├── core/                 # game rules, no DOM, fully unit-tested
│   ├── types.js          # JSDoc descriptions of Choice, Mode, Difficulty, MatchRecord, ...
│   ├── constants.js      # mode settings (presets, min/max), UI timing, limits
│   ├── rules.js          # who beats whom
│   ├── settings.js       # checks the minutes / rounds typed in the settings dialog
│   ├── difficulty.js     # the four levels and what each one does
│   ├── predictors.js     # ways of guessing your next move
│   ├── opponent.js       # the AI's move selection
│   ├── match.js          # one game session: scores, rounds, time/rounds left
│   ├── record.js         # a finished match as saved data, plus validation and upgrade of saved data
│   └── stats.js          # totals and per-move statistics from saved matches
├── i18n/                 # en.js, ar.js and the t() helper
├── storage/
│   ├── browserStorage.js # localStorage access that never throws
│   ├── historyStore.js   # saves matches; backup export / import
│   └── preferences.js    # remembers language and difficulty
├── ui/                   # everything that touches the page
│   ├── view.js           # screens, scores, progress bar, banner, toast
│   ├── historyView.js    # the match history screen
│   ├── settingsDialog.js # "how long / how many rounds, and how hard?" dialog
│   ├── language.js       # switches language, direction and page texts
│   ├── noSelection.js    # stops text and buttons from being selected or dragged
│   ├── messages.js       # banners and toasts, built from the current language
│   ├── icons.js          # inline SVG icons (createIcon, hydrateIcons)
│   ├── iconSvg.js        # the art of every icon, as SVG text (Twemoji + Lucide)
│   ├── format.js         # small formatting helpers
│   ├── download.js       # saves a text file through the browser's download
│   └── dom.js            # querySelector that fails loudly, element builder
├── pwa.js                # registers the service worker, shows the "Install app" button
├── utils/timers.js       # tiny wrappers around setInterval / setTimeout
├── assets/fonts/         # DM Sans + Space Grotesk (latin) and Cairo (Arabic), woff2
└── styles/main.css
tests/                    # Vitest tests + guards: no external requests, no system glyphs, paths and file lists that a build would have checked
THIRD_PARTY_NOTICES.md    # fonts and icons: authors and licenses
.github/workflows/        # runs the tests, then publishes the files to GitHub Pages
```

The rules in `core/` never touch the DOM or timers, so they can be tested without a browser.
`ui/` never decides game logic; `app.js` is the only place where the two meet.

## Saved history

Every **finished** match with at least one round is saved automatically (matches you restart or leave early are not; free play is saved when you press Finish):
when it started, the mode, setting and difficulty, the final score, and every round (your move and the AI's).

- **Where it lives:** in your browser's `localStorage`, under the key `rodinarps:history`. It never leaves your device;
  there is no server, no account and no tracking. Cookies are not used.
- **It belongs to one browser:** each browser, each browser profile and each web address has its own copy.
- **What clears it:** deleting a site's data, or "cookies and other site data" in your browser's clear-data dialog,
  or a cleaner set to remove it. Clearing only the *cached images and files* does not.
- **Backups:** the history screen has **Export backup** (a `.json` file you keep) and **Import backup**
  (merges a backup into the current history and skips matches that are already saved). Export before you clear browser data.
- **Limits:** the newest 500 matches are kept. If the browser blocks or fills its storage, the game still works; it just can't save.
- **Free play** is saved with `mode: "free"` and `setting: 0`.
- **Older data:** matches saved before difficulty levels existed (format version 1, with `cpuScore`) are read as Medium matches
  against the AI and saved in the current format (version 2) the next time something is added. Old backup files still import.
- **Changing the saved format:** saved data is validated when read (`isMatchRecord`, `upgradeRecord`). If you change the shape of
  `MatchRecord`, bump `RECORD_VERSION` in `src/core/record.js` and convert old data instead of dropping it.

## Offline and installable

After the first visit the whole game is stored on the device, so it opens and plays **without internet**, and it can be
installed like an app. It is a Progressive Web App built by hand, with no extra libraries.

- **How it works:** `sw.js` keeps every file of the game in a cache (the list is `PRECACHE_URLS`, written by hand) and answers from it.
  Every time the game is opened, each file is shown from the device at once and downloaded again in the background.
  The worker is only switched on for the real website: on `localhost` it stays off, so your edits show at once
  (add `?sw` to the address to try it there; opening it without `?sw` removes it again).
- **Installing:** Chrome, Edge and Android show an **Install app** button on the menu (or use the browser's own install option).
  On iPhone and iPad use Safari's **Share → Add to Home Screen**.
- **Updates:** a new release is downloaded in the background when someone visits, and is shown the next time they open the game
  (reload twice to see it right away). You do not need to change anything in `sw.js` for that. Only when you *delete or rename*
  a file, also change `CACHE_NAME` (`rodinarps-1` to `rodinarps-2`) so the old copies are thrown away.
- **Saved data:** history and preferences live in `localStorage`, so they keep working offline. An app added to the iPhone
  Home Screen may keep its own separate storage; use **Export backup / Import backup** to move a history across.
- **Testing it:** run a local server, open `localhost:8000/?sw`, then in the browser's developer tools
  (Application → Service Workers) tick **Offline** and reload.
- **Icons:** `icons/` holds the 192px, 512px, maskable and Apple icons, made from `favicon.svg` on the game's purple
  background. Keep the hand inside the middle ~55% of the maskable one, because Android crops it to different shapes.
- **Turning it off:** removing the registration is not enough, because browsers keep an installed worker. Ship a `sw.js` that
  calls `registration.unregister()` first.

## Self-contained by design

The game makes **no requests to any other site**: no CDN, no web-font service, no analytics.

- **Fonts** – DM Sans and Space Grotesk (latin) and Cairo (Arabic) are bundled in `src/assets/fonts/`
  (variable `woff2`, subsets) under the SIL Open Font License 1.1.
- **Emoji and symbols** – no emoji or special characters are drawn by the visitor's operating system.
  The hands and result icons are Twemoji (CC BY 4.0) and the interface icons are Lucide (ISC), all inlined as SVG
  from `src/ui/iconSvg.js`, so the game looks the same on every device.
- **Licenses** – see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); the full texts are in `licenses/`
  and are published with the game.
- **Enforced by the browser** – `index.html` carries a `Content-Security-Policy` that only allows
  same-origin scripts, styles and fonts, so an accidental external link is blocked instead of silently loading.
- **Enforced by the tests** – `tests/self-contained.test.js` fails if `index.html` or anything in `src/` contains an
  external URL, or a character the bundled fonts don't cover (e.g. an emoji typed by mistake).

What is still outside the project:

- **The test tool** (Vitest) comes from npm and is only used to run the tests; its version is pinned in `package-lock.json`
  and nothing from it ships with the game.
- **Hosting** – GitHub Pages is just one option: `.github/workflows/deploy.yml` runs the tests and then publishes the game's files
  exactly as they are (`index.html`, `sw.js`, `manifest.webmanifest`, `favicon.svg`, `early-language.js`, `needs-server.js`,
  `icons/`, `licenses/` and `src/`). Any web server that can serve static files works the same way: upload those files.

## License

The game's code is released under the [MIT License](LICENSE) © 2026 AbuKaram01.
The bundled fonts and icons keep their own licenses, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Author

AbuKaram01 · <abukaram01@proton.me>
