# RodinaRPS

Rock Paper Scissors against an AI that learns your habits, in Arabic or English.
Made for my sister Rodina.

Plain JavaScript and CSS: no framework, no build step, no tracking.

## Features

- **Three game modes:** Time (1–60 minutes), Rounds (1–100) and Free Play.
- **Four difficulty levels:** Easy, Medium, Hard and Extreme.
- **Arabic and English**, with a right-to-left layout.
- **A second and a third game, X-O and Ultimate X-O (tic-tac-toe)**, on their own notebook-style screens with their own look and sounds (see [X-O](#x-o) and [Ultimate X-O](#ultimate-x-o)).
- **Match history:** totals, win rate, favorite moves, and backup export / import.
- **Sound effects** for every moment that needs one (see [Sound](#sound)), with a button to turn them off.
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

## X-O

A button on the home screen opens X-O, a page of a squared notebook: a pencil-drawn board, a red pen for X and a blue
pen for O (the marks are drawn stroke by stroke, and the line that strikes a win is drawn too). It has its own look
and its own sounds, so it does not feel like a copy of the first game.

- **Against the computer** (you are X, the computer is O) at the same four levels as the other game: *Easy* plays any
  free cell, *Medium* wins or blocks when it can, *Hard* plays perfectly except one move in five, which is a *Medium*
  move (so it never overlooks an obvious win or block), and *Extreme* plays perfectly, so the best you can do is a
  draw. The levels are defined as move probabilities (`moveWeights` in `src/core/xo.js`), so `tests/xo.test.js` measures
  their strength exactly, against a perfect player, a casual one and a beginner, on either side of the board: each
  level must score worse for the person than the one before. (An earlier Hard made random blunders, including missing
  a win or a block, and a casual player did better against it than against Medium. That is what the test now rules out.)
  **Or two players** on the same device.
- The first move alternates from round to round, and the score of the sitting is kept until you change the opponent.
- **A history of its own**, separate from the other game's (the "History" button on the X-O page). Every finished
  round is saved in this browser, and only there: against the computer or another player, the level, when it was played
  and the cells in order (that is enough to replay it, so a record is checked completely when it is read, and a file
  edited by hand is refused). The page shows your rounds, wins, losses and win rate against the computer, your best
  winning streak, the results at each level, a board shaded by where you put your X, and the latest rounds with the
  board each one ended on. **Export a backup, import one and clear the history** work as in the other game; a backup
  of the other game is refused, and the reverse, so the two histories never mix.
- The page covers the rest of the app while it is open (the app behind it is made inert, so keyboard and screen
  readers stay on the page), `Escape` goes back, and every cell is a labelled button ("Row 1, column 2: X").
- It follows the language and the sound button, works offline, and needs nothing from outside: its handwriting font
  (Lemonada) is bundled with its license, like the other fonts.

## Ultimate X-O

The version of X-O in which every cell of the board holds a small X-O board of its own: nine boards of nine cells, 81
in all. It has its own card on the home screen, next to the classic X-O, and the same notebook page, wooden sounds,
language and sound buttons.

- **The rules.** The cell you play in a small board decides which small board your opponent must play in next. If that
  board is already decided (won, or full), they may play in any open board. Three in a row wins a small board, and a
  small board that fills up with no line is a draw and belongs to nobody. Three small boards in a row win the game, and a
  drawn board breaks the line for both sides. The board where the next move must go is shaded (strongly when it is
  forced, lightly on every open board when the choice is free), the last move is marked, and a won board is covered by
  a big mark with its cells faded. Only the cells that can be played are reached with the Tab key.
- **Against the computer** at the same four levels, or two players on the same device. The game is far too big to solve
  (ordinary X-O is solved, so Extreme can never be beaten there; this one cannot be), so the levels differ in how far the
  computer looks ahead, and they are **measured by playing them against each other**: *Easy* plays any allowed move;
  *Medium* wins the game or a small board when it can and blocks a small board you were about to take; *Hard* looks two
  moves ahead (its own and your answer), except that one move in five is a Medium move, so it never overlooks an
  obvious win; *Extreme* looks four moves ahead and thinks for a fraction of a second. In 40-game tournaments, with
  each side playing first in turn, Medium scored 0.93 against Easy, Hard 0.78 against Medium and Extreme 0.88 against
  Hard (`tests/ultimateAi.test.js` plays the same kind of games, with fixed random numbers, and fails if a level stops
  beating the one below it).
- **A history of its own**, apart from the other two (the "History" button on its page), with the same export, import
  and clear. A round is saved as who started and the cells played in order, two digits each (the small board, then the
  cell in it), and every record is replayed, move by move under the rule of where each move had to go, when it is read:
  a file edited by hand is refused. The page shows your rounds, wins, losses and win rate against the computer, your best
  winning streak, the small boards you won, lost and drew, the results at each level, a board shaded by where in a small
  board you put your X, and the latest rounds with the result on the big board. A backup of one game is refused by the
  other two.
- **Sound.** No new files: the marks are the X-O ones, taking a small board is the pencil strike, and the end of a round
  is the same win, loss or draw.

## Sound

Every sound answers an event the player needs to know about, and everything it says is also on screen, so the game
is fully playable without sound. The sounds start only after your first click or key press, and the speaker button
in the top bar turns them off (the choice is remembered).

| Event | Sound | Why it sounds like that |
|---|---|---|
| You win / lose / tie a round | rising major triad / two falling notes, darker / the same note twice | pitch direction carries the meaning; no third (neither major nor minor) for a tie |
| A match starts | rising fifth and fourth, held octave | open intervals: "ready", without promising a win |
| The match ends | the round motif, longer and with a held chord (win, lose or tie) | same notes as the round sound, so the two are recognised as one family |
| Time is up (timed mode) | one soft gong, then the verdict | the clock ending is neither good nor bad |
| 30 seconds left, last 5 seconds | two pulses, then a tick that rises one semitone per second | higher and faster means more urgent; it is also when the timer turns red |
| Pause / resume, open / cancel the settings | mirrored note pairs, falling and rising | opposite actions, mirrored sounds |
| Menu choices, language switch, leaving a match for the menu | a very short tap | feedback only |
| + or - in the settings | a tap, or the error sound when the number is already at its limit | the sound never says "changed" when nothing changed |
| Ending a free-play session | the verdict, or the closing sound if nothing was scored | pressing the button always gets an answer |
| Backup saved, imported, history cleared, app installed / something failed | small rising triad / two low pulses on a minor second | the rough beating of a minor second is heard as "wrong" |

The rules behind the choices, and the checks that keep them true (`tests/sound-files.test.js` measures the real files):

- **Loudness follows importance** and is measured the way broadcasters do (ITU-R BS.1770 K-weighting, EBU R 128 momentary
  loudness): taps −26 LUFS, notices −22, round results −20, the start and end of a match −17. Peaks stay under −1 dBFS
  (the true-peak limit of [EBU R 128](https://tech.ebu.ch/docs/r/r128v4_0.pdf)), so nothing clips.
- **Short and never forced.** Every cue is under 2 seconds and any chain of cues under 3, and audio is never started
  without a user gesture ([WCAG 1.4.2](https://www.w3.org/WAI/WCAG21/Understanding/audio-control.html),
  [browser autoplay rules](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)).
- **Earcon design** (rhythm, register and timbre tell sounds apart; related events share a motif):
  [Brewster's guidelines](https://www.dcs.gla.ac.uk/~stephen/earcon_guidelines.shtml). Rising and falling pitch for
  gain and loss, and major or minor sounding bright or sad, are conventions of Western music, which is why none of
  them is the only signal.
- **Urgency** rises with pitch and speed, so the last seconds tick higher each time
  (Edworthy, Loxley & Dennis, 1991, *Improving auditory warning design*, Human Factors 33).
- **One sound per event.** Fast play cuts the previous round sound instead of piling them up, and leaving a match
  silences whatever it was still playing.

X-O has a sound identity of its own, built the same way: wood and plucked strings (a kalimba) instead of mallets and
bells, and the keys of G and E instead of C. X is two low knocks (two strokes) and O one higher, rounder knock, so they
are told apart by ear; a win is a rising G major arpeggio, a loss a falling E minor one, a draw the same note twice
with an open fifth; the winning line is struck by a pencil scribble, a new round is a page turning, a refused move
(a taken cell, or the computer's turn) is two dull low knocks, and a saved or imported backup is two plucked notes rising. The loudness, length and peak limits above apply to them
too, and `tests/sound-files.test.js` checks the pitch direction of each result in the files themselves.

The sounds are **original**: `node tools/generate-sounds.js` calculates all of them from scratch (no recordings, no
samples), so the files in `src/assets/sounds/` can be regenerated, tuned or replaced. To use recorded sounds instead,
keep the file names (one per cue in `src/core/sounds.js`) and add the new files' licenses to `licenses/` and
`THIRD_PARTY_NOTICES.md`; the tests will check that they are not too loud, too long or clipped.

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
- Every sound file must be listed in `src/core/sounds.js`, be no longer than its limit, and have the loudness of its
  level. After changing a sound, run `node tools/generate-sounds.js` (it prints each file's loudness and peak).

The offline worker is switched off on `localhost`, so your edits show at once. Add `?sw` to the address to try it.

## Project structure

```
index.html            the page
sw.js                 offline support
manifest.webmanifest  makes the game installable
src/
  core/               game rules (xo.js is X-O and its computer, ultimate*.js is Ultimate X-O: position, game, computer and saved records) and the sound catalogue; no page code, fully tested
  ui/                 everything that touches the page (xoScreen.js and ultimateScreen.js are the two X-O pages, with their histories)
  i18n/               Arabic and English text
  storage/            saved history (one store for each of the three games) and preferences
  styles/main.css     all the styling
  assets/sounds/      the sound effects (generated by tools/generate-sounds.js)
tools/                sound generator and loudness meter (not published with the game)
tests/                automated tests
```

## Publishing

`.github/workflows/deploy.yml` runs the tests and publishes the game to GitHub Pages on every push to `main`.
Any host that serves static files also works: upload the files listed in that workflow.

## License

MIT © 2026 AbuKaram01 (see [LICENSE](LICENSE)). The sound effects are original work under the same
license (see [licenses/Sound-effects-MIT.txt](licenses/Sound-effects-MIT.txt)). The bundled fonts and icons keep their own
licenses, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

AbuKaram01 · <abukaram01@proton.me>
