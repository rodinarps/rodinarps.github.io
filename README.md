# RodinaRPS

Rock Paper Scissors against an AI that learns your habits, in Arabic or English.
Made for my sister Rodina.

Plain JavaScript and CSS: no framework, no build step, no tracking.

## Features

- **Three game modes:** Time (1–60 minutes), Rounds (1–100) and Free Play.
- **Four difficulty levels:** Easy, Medium, Hard and Extreme.
- **Arabic and English**, with a right-to-left layout.
- **Match history:** totals, win rate, favorite moves, and backup export / import.
- **Works offline** and installs like an app.
- **Fits any screen:** desktop, laptop, tablet and phone, in portrait and landscape.
- **Private:** everything stays in your browser. No server, no accounts, no requests to other sites.

## Play

The game is plain files, so it only needs a web server. From the project folder:

```bash
python -m http.server 8000
```

Then open `localhost:8000`. (Double-clicking `index.html` does not work: browsers refuse to run it that way.)

To install it, use the **Install app** button (Chrome, Edge, Android) or **Share → Add to Home Screen** (iPhone, iPad).

## Difficulty

The AI picks its move before it sees yours, so it never cheats. It guesses what you will play next and plays the move
that beats that guess. The levels differ in how good the guess is.

| Level | How it plays |
|---|---|
| **Easy** | Mostly random, and sometimes lets you win. |
| **Medium** | Counters the move you play most. |
| **Hard** | Also spots sequences and cycles in your moves. |
| **Extreme** | Combines five methods and follows whichever works best. |

## Your data

Finished matches are saved in your browser (the newest 500) and never leave your device. Clearing the browser's site data
also clears the history, so use **Export backup** on the history screen first, and **Import backup** to bring it back.

## Development

```bash
npm install
npm test        # needs Node.js 20.19+ (or 22.12+)
```

Only the tests use npm. The tests also catch these mistakes:

- Every `import` must end in `.js`, and paths in `index.html` must be relative (`src/main.js`, not `/src/main.js`).
- A new game file must be added to `PRECACHE_URLS` in `sw.js`, and a new top-level file or folder to the copy list in
  `.github/workflows/deploy.yml`. If you delete or rename a file, also change `CACHE_NAME` in `sw.js`.
- Write sizes in `rem`, not `px`, so the interface keeps scaling with the screen.

The offline worker is switched off on `localhost`, so your edits show at once. Add `?sw` to the address to try it.

## Project structure

```
index.html            the page
sw.js                 offline support
manifest.webmanifest  makes the game installable
src/
  core/               game rules (no page code, fully tested)
  ui/                 everything that touches the page
  i18n/               Arabic and English text
  storage/            saved history and preferences
  styles/main.css     all the styling
tests/                automated tests
```

## Publishing

`.github/workflows/deploy.yml` runs the tests and publishes the game to GitHub Pages on every push to `main`.
Any host that serves static files also works: upload the files listed in that workflow.

## License

MIT © 2026 AbuKaram01 (see [LICENSE](LICENSE)). The bundled fonts and icons keep their own licenses,
listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

AbuKaram01 · <abukaram01@proton.me>
