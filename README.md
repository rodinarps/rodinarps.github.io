# RodinaRPS

Rock Paper Scissors against an AI that learns your habits, in Arabic or
English, with X-O, Ultimate X-O and Sudoku alongside. Made for my sister Rodina.

Plain JavaScript and CSS: no framework, no build step, no tracking.

## Features

- **Two modes:** Time (1–60 minutes) and Rounds (1–100). The rounds dialog also has an
  "Unlimited" button beside its numbers, which is Free Play: no clock, no limit, and you
  finish the match yourself.
- **Four difficulty levels:** Easy, Medium, Hard and Extreme.
- **Arabic and English**, with a right-to-left layout.
- **X-O and Ultimate X-O** (tic-tac-toe) on notebook-style screens, against
  the computer at the same four levels or against a second player.
- **Sudoku** on a notebook-style page: four levels with one solution each,
  pencil notes, undo, hints, fast mode, a clock that pauses, a saved game that
  waits where you left it, and a history with best times.
- **Match history:** totals, win rate and favorite moves, with backup export
  and import.
- **Original sound effects**, with a button to turn them off.
- **Offline and installable**, on any screen size.
- **Private:** everything stays in your browser. No server, no accounts, no
  requests to other sites.

## Play

The game is plain files, so it needs only a web server:

```bash
python -m http.server 8000
```

Open `localhost:8000`. Opening `index.html` directly does not work, because
browsers refuse to run it that way.

To install it, use **Install app** (Chrome, Edge, Android) or
**Share → Add to Home Screen** (iPhone, iPad).

## Difficulty

The AI picks its move before it sees yours, so it never cheats. It guesses
your next move and plays the one that beats it; the levels differ in how good
the guess is.

| Level | How it plays |
|-------|--------------|
| **Easy** | Mostly random, and sometimes lets you win |
| **Medium** | Counters the move you play most |
| **Hard** | Also spots sequences and cycles |
| **Extreme** | Combines five methods and follows whichever works best |

## Your data

Finished matches are saved in your browser (the newest 500) and never leave
your device. Clearing the site data also clears the history, so use **Export
backup** first and **Import backup** to restore it.

## Development

```bash
npm install
npm test        # needs Node.js 20.19+ (or 22.12+)
```

The only npm dependency is the test runner. The offline worker is off on
`localhost`; add `?sw` to the address to try it. See
[ARCHITECTURE.md](ARCHITECTURE.md) for what the tests enforce, and run
`node tools/generate-sounds.js` to regenerate the sounds.

## Publishing

`.github/workflows/deploy.yml` runs the tests and publishes the game to GitHub
Pages on every push to `main`. Any host that serves static files also works.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): how the code is organised
- [SECURITY.md](SECURITY.md): security model and reporting
- [Notice/](Notice/): licenses of the bundled fonts and icons

## Built on

[DM Sans](https://github.com/googlefonts/dm-fonts) ·
[Space Grotesk](https://github.com/floriankarsten/space-grotesk) ·
[Cairo](https://github.com/Gue3bara/Cairo) ·
[Lemonada](https://github.com/Gue3bara/Lemonada) ·
[Twemoji](https://github.com/jdecked/twemoji) ·
[Lucide](https://lucide.dev)

## License

MIT © 2026 AbuKaram01 (see [LICENSE](LICENSE)). The sound effects are original
work under the same license. The bundled fonts and icons keep their own
licenses, listed in [Notice/](Notice/).

AbuKaram01 · <abukaram01@proton.me>
