import { xoSittingCues } from "../core/sounds.js";
import { XO_AI_DELAY_MS } from "../core/xo.js";
import { sittingControls, sittingOutcome } from "../core/xoSession.js";
import { t } from "../i18n/index.js";
import { DelayedAction } from "../utils/timers.js";
import { formatPercent } from "./format.js";
import { xoImportMessage } from "./messages.js";
import { renderHeat, renderLevels, renderRounds, roundSetup } from "./notebookHistory.js";
import { HISTORY_IO_ID_SUFFIXES, PAPER_ID_SUFFIXES, PaperScreen } from "./paperScreen.js";
import { strikePath } from "./strike.js";

/** The ids a notebook screen needs in the page, after the prefix of its game: "xo" gives "xo-screen", "ux" gives "ux-screen". */
export const SCREEN_ID_SUFFIXES = [
  ...PAPER_ID_SUFFIXES, "status", "hint", "strike-path", "difficulty-group", "end", "new-round", "label-x", "label-o", "label-draws", "score-x",
  "score-o", "score-draws",
];

/** The same for its history page, after the prefix of the history: "xoh" gives "xoh-games", "uxh" gives "uxh-games". */
export const HISTORY_ID_SUFFIXES = ["games", "wins", "losses", "winrate", "summary", "levels", "heat", "list", "empty", "list-note", ...HISTORY_IO_ID_SUFFIXES];

/**
 * What tells one notebook game from the other, as plain data and pure functions. What has to touch the page is in the
 * subclasses (how the board is drawn, which sounds a move makes, what the status line says).
 *
 * @typedef {object} NotebookKind
 * @property {string} prefix The start of the ids of the game page ("xo" for "#xo-screen").
 * @property {string} historyPrefix The start of the ids of the history page ("xoh" for "#xoh-games").
 * @property {string} openerId The id of the button on the home screen that opens the page.
 * @property {string} clearConfirmKey The dictionary key of the question asked before the history is cleared.
 * @property {(game: object, options: { now: Date }) => object} createRecord Makes the record of a finished round.
 * @property {(records: object[]) => object} computeStats The numbers shown on the history page.
 * @property {(date: Date) => string} backupFileName The name of the file a backup is saved as.
 * @property {(error: unknown) => string} importErrorMessage The text for a backup that could not be read.
 */

/**
 * The page of a notebook game: a page of a squared notebook that covers the rest of the app while it is open. It has
 * two views, the game and its history. The rules and the computer's play are in core/ (xo.js, ultimate.js), what is
 * saved in core/*Record.js, and which sound goes with which moment in core/sounds.js; this class connects them to the
 * page. It holds everything the two games do the same way, and leaves the rest to `XoScreen` and `UltimateScreen`:
 *
 * - `renderBoard(locked)`: draws the cells (and the small boards).
 * - `moveCues(result)`: the sounds of a move.
 * - `turnLine()`: the status line while a round is on.
 * - `roundView(record)`: how a saved round is drawn in the history.
 * - `extraSummary(stats)` and `buildBoard()`: optional.
 */
export class NotebookScreen extends PaperScreen {
  /** True while the result of the whole sitting is on screen, after "End game". */
  ended = false;
  /** The winning line that is drawn on the board now, so a redraw for a new language does not restart its animation. */
  drawnLine = null;
  warnedAboutStorage = false;

  aiTimer = new DelayedAction();

  /**
   * @param {NotebookKind} kind
   * @param {object} options What `PaperScreen` takes, and:
   * @param {(settings: { opponent: string, difficulty: string }) => object} options.createGame Makes the game of a new sitting.
   */
  constructor(kind, { createGame, ...options }) {
    super({ ...kind, historyIds: HISTORY_ID_SUFFIXES, importMessage: xoImportMessage }, options);
    this.createGame = createGame;
    this.game = createGame({ opponent: "ai", difficulty: "medium" });

    this.status = this.element("status");
    this.hint = this.element("hint");
    this.strike = this.element("strike-path");
    this.difficultyGroup = this.element("difficulty-group");
    this.endButton = this.element("end");
    this.newRoundButton = this.element("new-round");
    this.opponentButtons = [...this.screen.querySelectorAll("[data-opponent]")];
    this.difficultyButtons = [...this.screen.querySelectorAll("[data-difficulty]")];
    this.scoreElements = {
      labelX: this.element("label-x"),
      labelO: this.element("label-o"),
      labelDraws: this.element("label-draws"),
      x: this.element("score-x"),
      o: this.element("score-o"),
      draws: this.element("score-draws"),
    };
  }

  // Hooks for the games (see the description of the class)

  /** Builds the part of the board that is made in code, before anything is bound to it. */
  buildBoard() {}

  /** Draws the board. `locked` is true when nobody can move now. */
  renderBoard(locked) {
    throw new Error(`${this.constructor.name} must draw its board (locked: ${locked})`);
  }

  /** The sounds of a move, in order. */
  moveCues(result) {
    throw new Error(`${this.constructor.name} must name the sounds of a move (${result.mark})`);
  }

  /** The status line while a round is on: `{ text, tone }`. */
  turnLine() {
    throw new Error(`${this.constructor.name} must say whose turn it is`);
  }

  /** How a saved round is drawn in the history list: `{ cells, setup, outcome }`. */
  roundView(record) {
    throw new Error(`${this.constructor.name} must draw a saved round (${record.id})`);
  }

  /** Parts of the summary line of the history that only this game has, after the streak. */
  extraSummary() {
    return [];
  }

  bind({ onToggleSound }) {
    this.buildBoard();
    this.bindPaper({ onToggleSound });

    this.endButton.addEventListener("click", () => this.endGame());
    this.newRoundButton.addEventListener("click", () => this.onNewRoundButton());
    this.historyOpener.addEventListener("click", () => this.showHistory());
    for (const button of this.opponentButtons) button.addEventListener("click", () => this.setOpponent(button.dataset.opponent));
    for (const button of this.difficultyButtons) button.addEventListener("click", () => this.setDifficulty(button.dataset.difficulty));
    this.cells.forEach((cell, index) => cell.addEventListener("click", () => this.onCell(index)));
    this.render();
  }

  // Opening, closing and turning the page

  onOpened() {
    this.scheduleAi();
  }

  /** Leaves the page for the home screen. The sitting is over, so the next visit starts with an empty score. */
  close() {
    this.cancelTimers();
    this.ended = false;
    this.game = this.createGame({ opponent: this.game.opponent, difficulty: this.game.difficulty });
    this.hidePage();
  }

  /** Back one step: from the history to the game as it was left, and from the game the game is ended (see `endGame`). */
  goBack() {
    if (this.view !== "history") {
      this.endGame();
      return;
    }
    this.setView("game");
    this.historyOpener.focus({ preventScroll: true });
    this.sound.play("xo-tap");
    this.scheduleAi();
  }

  showHistory() {
    if (!this.controls().history) {
      this.refuse();
      return;
    }
    this.cancelTimers(); // the computer waits while the history is on screen
    this.sound.play("xo-new");
    this.setView("history");
    this.historyTitle.focus();
  }

  // Playing

  /** What can be done now: during a round only "End game" (see core/xoSession.js). */
  controls() {
    return sittingControls({ moves: this.game.moves.length, status: this.game.status, ended: this.ended });
  }

  /** A press on something that cannot be done now answers with the refusal sound. */
  refuse() {
    this.sound.play("xo-blocked");
  }

  /** Stops what is waiting to happen on the board: the computer's move. */
  cancelTimers() {
    this.aiTimer.cancel();
  }

  onCell(index) {
    if (this.ended) {
      this.refuse();
      return;
    }
    const result = this.game.place(index);
    if (!result.ok) {
      this.refuse(); // a taken cell, the wrong board, a finished round, or the computer's turn
      return;
    }
    this.afterMove(result);
  }

  /** What follows any move, the person's or the computer's: its sounds, the screen, and the next move or the saving. */
  afterMove(result) {
    const soundLength = this.sound.playSequence(this.moveCues(result));
    this.render();

    if (result.finished) this.saveRound(soundLength); // the round stays on the board until the person starts the next one
    else this.scheduleAi();
  }

  scheduleAi() {
    if (this.ended || !this.game.isAiTurn()) return;
    this.aiTimer.schedule(() => {
      const result = this.game.aiMove();
      if (result.ok) this.afterMove(result);
    }, XO_AI_DELAY_MS);
  }

  /** Cleans the board for the next round of the sitting. */
  beginRound() {
    this.cancelTimers();
    this.game.newRound();
    this.startFreshBoard();
  }

  /** After "End game" the same button starts a new sitting, with the same opponent and level and an empty score. */
  beginSitting() {
    this.cancelTimers();
    this.ended = false;
    this.game = this.createGame({ opponent: this.game.opponent, difficulty: this.game.difficulty });
    this.startFreshBoard();
  }

  startFreshBoard() {
    this.sound.stopAll();
    this.sound.play("xo-new");
    this.render();
    this.scheduleAi();
  }

  /** The "New round" button: the next round once the last one is finished, a new sitting after "End game". It does nothing while a round is on. */
  onNewRoundButton() {
    if (!this.controls().newRound) {
      this.refuse();
      return;
    }
    if (this.ended) this.beginSitting();
    else this.beginRound();
  }

  /** Changing the opponent starts a new sitting: the scores of one opponent do not carry over to another. */
  setOpponent(opponent) {
    if (!this.controls().settings) {
      this.refuse();
      return;
    }
    this.sound.play("xo-tap");
    if (opponent === this.game.opponent) return;
    this.cancelTimers();
    this.game = this.createGame({ opponent, difficulty: this.game.difficulty });
    this.render();
  }

  /** The new level applies from the computer's next move, between rounds; the scores go on. */
  setDifficulty(difficulty) {
    if (!this.controls().settings) {
      this.refuse();
      return;
    }
    this.sound.play("xo-tap");
    this.game.setDifficulty(difficulty);
    this.render();
  }

  /**
   * "End game": the way to stop playing. If a round is on it asks first, and that round does not count. The result of
   * the whole sitting is then shown and stays on screen: the history can still be opened, "New round" starts a new
   * sitting, and the same button (now "Leave") or the back arrow goes to the home screen. Leaving without having
   * finished a round is quiet and immediate: there is nothing to show.
   */
  endGame() {
    if (this.ended) {
      this.close();
      return;
    }
    if (this.controls().roundOn && !this.confirm(t("xo.confirmEnd"))) return;

    this.cancelTimers();
    const outcome = sittingOutcome({ opponent: this.game.opponent, scores: this.game.scores });
    if (outcome === null) {
      this.close();
      return;
    }
    this.ended = true;
    this.sound.stopAll();
    this.sound.playSequence(xoSittingCues(outcome));
    this.render();
  }

  // The history

  /** Only finished rounds are saved: a round that is abandoned by starting another one is not. */
  saveRound(afterSeconds) {
    if (this.history.add(this.kind.createRecord(this.game, { now: this.now() }))) return;
    if (this.warnedAboutStorage) return;
    this.warnedAboutStorage = true;
    this.notify(t("xoh.notSaved"), "error", afterSeconds); // after the sounds of the move, so it does not cut them
  }

  // Drawing the screen

  render() {
    const { game } = this;
    const againstComputer = game.opponent === "ai";

    this.backButton.setAttribute("aria-label", t(this.view === "history" ? "xoh.backToGame" : "xo.back"));
    for (const button of this.opponentButtons) button.setAttribute("aria-pressed", String(button.dataset.opponent === game.opponent));
    for (const button of this.difficultyButtons) button.setAttribute("aria-pressed", String(button.dataset.difficulty === game.difficulty));
    this.difficultyGroup.hidden = !againstComputer;

    // What cannot be done now stays in sight but dimmed, and answers a press with the refusal sound.
    const controls = this.controls();
    for (const button of [...this.opponentButtons, ...this.difficultyButtons]) button.setAttribute("aria-disabled", String(!controls.settings));
    this.historyOpener.setAttribute("aria-disabled", String(!controls.history));
    this.newRoundButton.setAttribute("aria-disabled", String(!controls.newRound));
    this.endButton.textContent = t(this.ended ? "xo.leave" : "xo.end");
    this.hint.textContent = game.status !== "playing" && !this.ended ? t("xo.pressNewRound") : "";

    this.renderScores(againstComputer);

    const { text, tone } = this.statusLine();
    this.status.textContent = text;
    this.status.dataset.tone = tone;

    const locked = game.status !== "playing" || game.isAiTurn() || this.ended;
    this.renderBoard(locked);
    this.renderStrike();
  }

  renderScores(againstComputer) {
    const { scoreElements, game } = this;
    scoreElements.labelX.textContent = t(againstComputer ? "xo.score.you" : "xo.score.x");
    scoreElements.labelO.textContent = t(againstComputer ? "xo.score.computer" : "xo.score.o");
    scoreElements.labelDraws.textContent = t("xo.score.draws");
    scoreElements.x.textContent = String(game.scores.x);
    scoreElements.o.textContent = String(game.scores.o);
    scoreElements.draws.textContent = String(game.scores.draws);
  }

  /** The result of the whole sitting, shown after "End game". */
  sittingLine() {
    const { scores, opponent } = this.game;
    const outcome = sittingOutcome({ opponent, scores });
    if (outcome === "draw") return { text: t("xo.end.draw", { x: scores.x, o: scores.o }), tone: "draw" };
    if (opponent === "human") {
      const winner = outcome === "x" ? "x" : "o";
      const text = t("xo.end.winner", { mark: winner.toUpperCase(), mine: scores[winner], theirs: scores[winner === "x" ? "o" : "x"] });
      return { text, tone: "win" };
    }
    const text = t(outcome === "win" ? "xo.end.win" : "xo.end.lose", { mine: scores.x, theirs: scores.o });
    return { text, tone: outcome === "win" ? "win" : "lose" };
  }

  statusLine() {
    const { game } = this;
    if (this.ended) return this.sittingLine();
    if (game.status === "draw") return { text: t("xo.status.draw"), tone: "draw" };
    if (game.status === "won") {
      if (game.opponent === "human") return { text: t("xo.status.winner", { mark: game.winner.mark.toUpperCase() }), tone: "win" };
      return game.outcome() === "win" ? { text: t("xo.status.win"), tone: "win" } : { text: t("xo.status.lose"), tone: "lose" };
    }
    return this.turnLine();
  }

  renderStrike() {
    const { winner } = this.game;
    const line = winner ? winner.line.join() : null;
    if (line === this.drawnLine) return;
    this.drawnLine = line;
    this.strike.classList.remove("is-drawn");
    if (!winner) return;
    this.strike.setAttribute("d", strikePath(winner.line));
    // Reading the width makes the browser notice the class was removed, so adding it again restarts the drawing.
    void this.strike.getBoundingClientRect();
    this.strike.classList.add("is-drawn");
  }

  // Drawing the history

  renderHistory() {
    const records = this.history.list();
    const stats = this.kind.computeStats(records);
    const { vsComputer, vsPerson } = stats;
    const elements = this.historyElements;

    elements.games.textContent = String(vsComputer.games);
    elements.wins.textContent = String(vsComputer.wins);
    elements.losses.textContent = String(vsComputer.losses);
    elements.winrate.textContent = formatPercent(vsComputer.wins, vsComputer.games);

    const summary = [t("history.ties", { count: vsComputer.draws }), t("xoh.summary.streak", { count: vsComputer.bestStreak }), ...this.extraSummary(stats)];
    if (vsPerson.games > 0) summary.push(t("xoh.summary.human", { count: vsPerson.games, x: vsPerson.xWins, o: vsPerson.oWins }));
    elements.summary.textContent = summary.join(" · ");

    renderLevels(elements.levels, stats.levels);
    renderHeat(elements.heat, stats.cells);
    renderRounds({ list: elements.list, empty: elements.empty, note: elements["list-note"] }, records, (record) => ({
      ...this.roundView(record),
      setup: roundSetup(record),
    }));

    const hasRounds = records.length > 0;
    elements.export.disabled = !hasRounds;
    elements.clear.disabled = !hasRounds;
    elements.import.disabled = !this.history.isAvailable;
    elements.note.textContent = t(this.history.isAvailable ? "xoh.noteAvailable" : "xoh.noteUnavailable");
  }
}
