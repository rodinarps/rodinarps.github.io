# Architecture

RodinaRPS is a static web app: ES modules, CSS and a service worker, served
exactly as they are in the repository. There is no build step and no runtime
dependency. The game rules are pure functions and classes with no page code,
so they are fully tested; the interface only draws them.

## Layers

```mermaid
flowchart TD
    MAIN["main.js — wires everything, then starts App"] --> APP["app.js — connects a match to the page"]
    APP --> UI["ui/ — everything that touches the page"]
    APP --> CORE["core/ — rules, AI, records, sound catalogue"]
    UI --> STO["storage/ — history and preferences"]
    UI --> CORE
    STO --> CORE
    UI --> I18N["i18n/ — Arabic and English text"]
    STO --> I18N
```

`core/` imports nothing from the other layers. `storage/` and `ui/` both use
it, and `storage/` takes a storage object as an argument, so tests pass in a
fake.

## Layout

```
index.html             The page
sw.js                  Offline worker
manifest.webmanifest   Makes the game installable
early-language.js      Runs before the first paint: no flash of the wrong language
needs-server.js        Explains why opening index.html as a file does not work
src/
├── main.js, app.js    Start-up and wiring
├── pwa.js             Worker registration and the install button
├── core/              Rules, AI, records, sound catalogue
├── ui/                Screens, dialogs, sound player, icons
├── storage/           localStorage wrapper and the stores
├── i18n/              ar.js, en.js and the translator
├── utils/             Timer helper
├── styles/            main.css, xo.css
└── assets/            fonts/, sounds/
Notice/                Licenses of the bundled fonts and icons
tools/                 Sound generator and loudness meter (not published)
tests/                 Vitest suite
```

| Module | Responsibility |
|--------|----------------|
| `core/match.js`, `rules.js`, `settings.js` | One session: scores, history, time or rounds left; the move that beats another; input checks, including Arabic-Indic digits |
| `core/opponent.js`, `predictors.js`, `difficulty.js` | The AI: predictors, and which levels use which |
| `core/record.js`, `stats.js` | The saved form of a match and the statistics worked out from it |
| `core/xo.js`, `xoRecord.js` | X-O rules, the computer's levels, saved rounds |
| `core/roundRecord.js` | What the saved rounds of X-O and Ultimate X-O have in common: the fields around the moves, their check, the statistics of how rounds ended |
| `core/ultimate*.js` | Ultimate X-O: position, game, computer, saved rounds |
| `core/sudoku.js`, `sudokuGame.js`, `sudokuRecord.js` | Sudoku: the solver and the generator of puzzles; one game (digits, notes, undo, hints, mistakes); what is saved and the numbers of the history |
| `core/sounds.js` | Which sound belongs to which event, with its loudness |
| `ui/view.js`, `settingsDialog.js`, `historyView.js` | The Rock Paper Scissors screen, its settings dialog and its history |
| `ui/notebookScreen.js` | The page of a notebook game, with everything X-O and Ultimate X-O do the same way (turns, computer, sitting, history, backups) |
| `ui/paperScreen.js` | A page of notebook paper, for all three games: opening and closing, views, notes, sound button, backups |
| `ui/xoScreen.js`, `ultimateScreen.js` | The two games on that page: only their boards, their sounds and their status lines |
| `ui/sudokuScreen.js` | The Sudoku page: board, digits, tools, clock, new game page and history |
| `ui/notebookHistory.js`, `strike.js` | The history lists and heat map of the X-O games; the pencil line through a winning row |
| `ui/sound.js`, `soundToggle.js` | Sound player and the speaker button |
| `ui/language.js`, `icons.js`, `iconSvg.js` | Language and direction switch; inline SVG icons |
| `storage/recordStore.js` | The shared way a history is saved, listed, exported and imported |
| `storage/historyStore.js`, `xoHistoryStore.js`, `ultimateHistoryStore.js`, `sudokuHistoryStore.js`, `preferences.js` | What differs per game (key, file shape); the remembered language, level and sound setting |

## Rock Paper Scissors

The AI chooses its move from the rounds already played, before it sees the
player's, so it cannot cheat. It guesses the next move with predictors
(overall frequency, recent frequency, what follows the last one or two
moves, and how the player reacts to winning, losing and tying) and plays the
move that beats the guess. Levels differ in the guess:

| Level | Behavior |
|-------|----------|
| Easy | Mostly random; sometimes lets the player win |
| Medium | Counters the most-played move |
| Hard | Also uses sequences and cycles |
| Extreme | Combines five methods and follows whichever has been working best |

## X-O and Ultimate X-O

Both games have an engine in `core/` and a notebook-style screen in `ui/`.
The player is X against the computer, or two people share the device.

* **X-O** levels are move probabilities (`moveWeights` in `xo.js`): any free
  cell; win or block; perfect play except one move in five; perfect play.
* **Ultimate X-O** is too large to solve, so levels differ in search depth:
  any allowed move; win or block a small board; two moves ahead (one in five
  is a Medium move); four moves ahead.
* **Levels are measured, not assumed.** Tests play the levels against each
  other, with fixed random numbers, and fail if a level stops beating the one
  below it.

## Sudoku

* **Levels are the number of givens** (`SUDOKU_CLUES` in `sudoku.js`): 42, 35,
  29 and 24. The generator takes digits out of a full board one at a time and
  keeps a digit whenever taking it out would leave more than one solution, so
  every puzzle has exactly one. A puzzle is made in a few milliseconds.
* **A game is saved while it is played**, as the puzzle, what is written, the
  notes, the mistakes, the hints and the seconds. The solution is not saved: it
  is worked out again when the game is opened, so a damaged game is refused.
* **Mistakes are counted only in a game that shows them.** A game that hides
  them sounds and looks the same for a right digit and a wrong one (see
  `sudokuDigitCues` in `sounds.js`).
* **The clock runs only while the game is on screen** and not paused. Hiding
  the page pauses it, and a game that is taken up again waits paused.
* **The sound of a digit is one file** (`su-write`), played higher for a bigger
  digit: the player can pitch it, as the countdown already does.

## Saved data

Everything is in `localStorage`, behind a wrapper that survives browsers where
touching storage throws.

| Key | Content | Kept |
|-----|---------|------|
| `rodinarps:history` | Rock Paper Scissors matches | Newest 500 |
| `rodinarps:xo-history` | X-O rounds | Newest 500 |
| `rodinarps:ultimate-history` | Ultimate X-O rounds | Newest 500 |
| `rodinarps:sudoku-history` | Sudoku games, solved or not | Newest 200 |
| `rodinarps:sudoku-state` | Which game is open, and what a new game starts with | — |
| `rodinarps:preferences` | Language, level, sound | — |

* **A record is its replay.** An X-O round is saved as who started and the
  cells played in order; the board, winner and result are worked out when
  needed. Every record is replayed when it is read, so an edited or damaged
  entry is refused.
* **The four histories never mix.** Each backup names its game, and the
  other stores reject it.
* **Backups** are exported and imported as JSON files through the same checks.
  Older record shapes are upgraded when read.

## Offline and updates

On the first visit `sw.js` stores every file listed in `PRECACHE_URLS`. After
that the game opens and plays without a connection and can be installed.

* Only same-origin `GET` requests are handled; only successful, same-origin
  responses are stored.
* Each file is served from the device at once and re-downloaded in the
  background, so a release appears the next time the game opens.
* Deleting or renaming a file means bumping `CACHE_NAME`, which discards the
  old copies.
* The worker stays off on `localhost`, so edits show immediately; add `?sw`
  to the address to try it.
* The license folder and the worker itself are not stored.

## Language

`i18n/ar.js` and `en.js` hold every text; `t(key, params)` fills the
placeholders. The page is written in Arabic. `early-language.js` switches it
to English direction before it is drawn when English is the saved language,
and keeps it hidden until `main.js` has translated it. Messages travel as keys,
not finished text, so they re-translate when the language changes.

## Sound design

Sounds are original. `tools/generate-sounds.js` calculates every file from
scratch (no recordings or samples), so any of them can be tuned or replaced.
Each sound answers an event the player needs to know about, and everything
it says is also on screen.

* **Loudness follows importance**, measured as broadcasters do (ITU-R BS.1770
  K-weighting, EBU R 128 momentary loudness): taps −26 LUFS, countdown ticks
  −24, notices −22, round results −20, match start and end −17. Peaks stay
  under −1 dBFS ([EBU R 128](https://tech.ebu.ch/docs/r/r128v4_0.pdf)).
* **Short and never forced.** A cue is under 2 seconds and a chain of cues
  under 3. Audio starts only after a user gesture
  ([WCAG 1.4.2](https://www.w3.org/WAI/WCAG21/Understanding/audio-control.html),
  [autoplay rules](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)).
* **Earcon design.** Rhythm, register and timbre tell sounds apart and related
  events share a motif
  ([Brewster's guidelines](https://www.dcs.gla.ac.uk/~stephen/earcon_guidelines.shtml)).
  Pitch direction, major and minor are Western conventions, so none is the
  only signal.
* **Urgency** rises with pitch and speed: the last seconds tick one semitone
  higher each time (Edworthy, Loxley & Dennis, 1991, *Improving auditory
  warning design*, Human Factors 33).
* **One sound per event.** Fast play cuts the previous round sound, and
  leaving a match silences whatever was still playing.
* **X-O has its own identity:** wood and plucked strings instead of mallets
  and bells, in G and E instead of C.

`tests/sound-files.test.js` measures the real files against these limits and
checks the pitch direction of each result.

## Testing and publishing

`npm test` runs Vitest. Besides the game rules, the suite guards what a build
tool would otherwise catch: every import ends in `.js`, paths in `index.html`
are relative, every game file is in `PRECACHE_URLS` and in the deploy copy
list, sizes use `rem`, no source file makes an external request, and every
sound file is listed and within its loudness and length limits.

`.github/workflows/deploy.yml` has two jobs. `build` runs the tests, copies
the game's files into `_site` and uploads them; `deploy` publishes that
artifact to GitHub Pages, so a failed publication can be retried without
uploading twice. It runs on every push to `main` and by hand. Any static host
works with the files listed in that workflow.
