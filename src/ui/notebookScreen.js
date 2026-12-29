import { MAX_IMPORT_BYTES, TOAST_DURATION_MS } from "../core/constants.js";
import { xoSittingCues } from "../core/sounds.js";
import { XO_AI_DELAY_MS } from "../core/xo.js";
import { XO_NEXT_ROUND_DELAY_MS, XO_SITTING_END_DELAY_MS, sittingControls, sittingOutcome } from "../core/xoSession.js";
import { t } from "../i18n/index.js";
import { DelayedAction } from "../utils/timers.js";
import { requireElement } from "./dom.js";
import { downloadTextFile } from "./download.js";
import { formatPercent } from "./format.js";
import { xoImportMessage } from "./messages.js";
import { renderHeat, renderLevels, renderRounds, roundSetup } from "./notebookHistory.js";
import { SoundToggle } from "./soundToggle.js";
import { strikePath } from "./strike.js";

/** The sound that goes with each kind of notice on these screens (the wooden family, not the other game's bells). */
const NOTICE_CUE = { success: "xo-saved", error: "xo-blocked" };

/** The ids a notebook screen needs in the page, after the prefix of its game: "xo" gives "xo-screen", "ux" gives "ux-screen". */
export const SCREEN_ID_SUFFIXES = [
  "screen", "title", "back", "status", "hint", "strike-path", "difficulty-group", "game-view", "history-view", "history-title",
  "history-open", "toast", "end", "new-round", "sound-toggle", "label-x", "label-o", "label-draws", "score-x", "score-o", "score-draws",
];

/** The same for its history page, after the prefix of the history: "xoh" gives "xoh-games", "uxh" gives "uxh-games". */
export const HISTORY_ID_SUFFIXES = [
  "games", "wins", "losses", "winrate", "summary", "levels", "heat", "list", "empty", "list-note", "export", "clear", "import",
  "import-input", "note",
];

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
export class NotebookScreen {
  /** True while a finished round waits on the board to be cleaned for the next one. */
  waitingForNextRound = false;
  /** True while the result of the whole sitting is on screen, after "End game". */
  ended = false;
  /** The winning line that is drawn on the board now, so a redraw for a new language does not restart its animation. */
  drawnLine = null;
  /** "game" or "history". */
  view = "game";
  warnedAboutStorage = false;

  aiTimer = new DelayedAction();
  toastTimer = new DelayedAction();
  nextRoundTimer = new DelayedAction();
  endTimer = new DelayedAction();

  /**
   * @param {NotebookKind} kind
   * @param {object} options
   * @param {(settings: { opponent: string, difficulty: string }) => object} options.createGame Makes the game of a new sitting.
   */
  constructor(kind, { createGame, sound, history, now = () => new Date(), confirm = (question) => window.confirm(question), download = downloadTextFile }) {
    this.kind = kind;
    this.createGame = createGame;
    this.sound = sound;
    this.history = history;
    this.now = now;
    this.confirm = confirm;
    this.download = download;
    this.game = createGame({ opponent: "ai", difficulty: "medium" });

    const own = (suffix) => requireElement(`#${kind.prefix}-${suffix}`);
    this.screen = own("screen");
    this.opener = requireElement(`#${kind.openerId}`);
    this.shell = requireElement(".app-shell");
    this.title = own("title");
    this.backButton = own("back");
    this.status = own("status");
    this.hint = own("hint");
    this.strike = own("strike-path");
    this.difficultyGroup = own("difficulty-group");
    this.gameView = own("game-view");
    this.historyView = own("history-view");
    this.historyTitle = own("history-title");
    this.historyOpener = own("history-open");
    this.toast = own("toast");
    this.endButton = own("end");
    this.newRoundButton = own("new-round");
    this.soundToggle = new SoundToggle(`#${kind.prefix}-sound-toggle`);
    this.opponentButtons = [...this.screen.querySelectorAll("[data-opponent]")];
    this.difficultyButtons = [...this.screen.querySelectorAll("[data-difficulty]")];
    this.scoreElements = {
      labelX: own("label-x"),
      labelO: own("label-o"),
      labelDraws: own("label-draws"),
      x: own("score-x"),
      o: own("score-o"),
      draws: own("score-draws"),
    };

    const historyElement = (suffix) => requireElement(`#${kind.historyPrefix}-${suffix}`);
    this.historyElements = Object.fromEntries(HISTORY_ID_SUFFIXES.map((suffix) => [suffix, historyElement(suffix)]));
  }

  get isOpen() {
    return !this.screen.hidden;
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

    this.opener.addEventListener("click", () => this.open());
    this.backButton.addEventListener("click", () => this.goBack());
    this.endButton.addEventListener("click", () => this.endGame());
    this.newRoundButton.addEventListener("click", () => this.onNewRoundButton());
    this.historyOpener.addEventListener("click", () => this.showHistory());
    this.soundToggle.bind(onToggleSound);

    for (const button of this.opponentButtons) button.addEventListener("click", () => this.setOpponent(button.dataset.opponent));
    for (const button of this.difficultyButtons) button.addEventListener("click", () => this.setDifficulty(button.dataset.difficulty));
    this.cells.forEach((cell, index) => cell.addEventListener("click", () => this.onCell(index)));
    this.screen.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.goBack();
    });

    const { export: exportButton, clear, import: importButton, "import-input": importInput } = this.historyElements;
    exportButton.addEventListener("click", () => this.exportHistory());
    clear.addEventListener("click", () => this.clearHistory());
    importButton.addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", () => {
      const file = importInput.files?.[0];
      importInput.value = ""; // so choosing the same file again still counts as a change
      if (file) void this.importHistory(file);
    });
    this.render();
  }

  // Opening, closing and turning the page

  open() {
    if (this.isOpen) return;
    this.sound.stopAll();
    this.sound.play("xo-new"); // a page is turned
    this.screen.hidden = false;
    this.shell.inert = true; // nothing behind the page can be reached by keyboard or screen reader while it is open
    document.body.classList.add("xo-open");
    this.setView("game");
    this.title.focus();
    this.scheduleAi();
  }

  /** Leaves the page for the home screen. The sitting is over, so the next visit starts with an empty score. */
  close() {
    this.cancelTimers();
    this.endTimer.cancel();
    this.toastTimer.cancel();
    this.toast.classList.remove("visible");
    this.ended = false;
    this.game = this.createGame({ opponent: this.game.opponent, difficulty: this.game.difficulty });
    this.screen.hidden = true;
    this.shell.inert = false;
    document.body.classList.remove("xo-open");
    this.sound.stopAll();
    this.sound.play("xo-tap");
    this.opener.focus({ preventScroll: true });
  }

  /** Back one step: from the history to the game, and from the game the game is ended (see `endGame`). */
  goBack() {
    if (this.view !== "history") {
      this.endGame();
      return;
    }
    this.setView("game");
    this.historyOpener.focus({ preventScroll: true });
    // The finished round that was on the board has waited long enough: it is cleaned now.
    if (this.game.status !== "playing") {
      this.startNextRound();
    } else {
      this.sound.play("xo-tap");
      this.scheduleAi();
    }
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

  setView(view) {
    this.view = view;
    this.screen.dataset.view = view; // the stylesheet lets only the history scroll
    this.gameView.hidden = view !== "game";
    this.historyView.hidden = view !== "history";
    this.screen.scrollTop = 0;
    this.render();
    if (view === "history") this.renderHistory();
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

  /** Stops what is waiting to happen on the board: the computer's move and the cleaning of a finished round. */
  cancelTimers() {
    this.aiTimer.cancel();
    this.nextRoundTimer.cancel();
    this.waitingForNextRound = false;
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

  /** What follows any move, the person's or the computer's: its sounds, the screen, the next move or the cleaning. */
  afterMove(result) {
    if (result.finished) this.waitingForNextRound = true;
    const soundLength = this.sound.playSequence(this.moveCues(result));
    this.render();

    if (result.finished) {
      this.saveRound(soundLength);
      this.nextRoundTimer.schedule(() => this.startNextRound(), XO_NEXT_ROUND_DELAY_MS);
    } else {
      this.scheduleAi();
    }
  }

  scheduleAi() {
    if (!this.game.isAiTurn()) return;
    this.aiTimer.schedule(() => {
      const result = this.game.aiMove();
      if (result.ok) this.afterMove(result);
    }, XO_AI_DELAY_MS);
  }

  /** The finished round has stayed on the board long enough: the board is cleaned and the next round begins. */
  startNextRound() {
    if (this.ended || this.view !== "game" || !this.isOpen) return;
    this.beginRound();
  }

  beginRound() {
    this.cancelTimers();
    this.game.newRound();
    this.sound.stopAll();
    this.sound.play("xo-new");
    this.render();
    this.scheduleAi();
  }

  /** The "New round" button skips the wait after a round has finished. It does nothing while a round is on. */
  onNewRoundButton() {
    if (!this.controls().newRound) {
      this.refuse();
      return;
    }
    this.beginRound();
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
   * the whole sitting is shown for a few seconds (pressing the button again leaves at once), and then the page closes.
   * Leaving without having finished a round is quiet and immediate: there is nothing to show.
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
    this.endTimer.schedule(() => this.close(), XO_SITTING_END_DELAY_MS);
  }

  // The history

  /** Only finished rounds are saved: a round that is abandoned by starting another one is not. */
  saveRound(afterSeconds) {
    if (this.history.add(this.kind.createRecord(this.game, { now: this.now() }))) return;
    if (this.warnedAboutStorage) return;
    this.warnedAboutStorage = true;
    this.notify(t("xoh.notSaved"), "error", afterSeconds); // after the sounds of the move, so it does not cut them
  }

  exportHistory() {
    if (this.history.list().length === 0) {
      this.notify(t("msg.nothingToExport"), "error");
      return;
    }
    this.download(this.kind.backupFileName(this.now()), this.history.exportJson());
    this.notify(t("msg.backupDownloaded"), "success");
  }

  async importHistory(file) {
    if (file.size > MAX_IMPORT_BYTES) {
      this.notify(t("msg.fileTooLarge"), "error");
      return;
    }
    try {
      const summary = this.history.importJson(await file.text());
      this.renderHistory();
      this.notify(xoImportMessage(summary), "success");
    } catch (error) {
      this.notify(this.kind.importErrorMessage(error), "error");
    }
  }

  clearHistory() {
    if (!this.confirm(t(this.kind.clearConfirmKey))) return;
    const cleared = this.history.clear();
    this.renderHistory();
    this.notify(t(cleared ? "msg.historyCleared" : "msg.historyNotCleared"), cleared ? "success" : "error");
  }

  /** A note on the page, with the sound that says whether it is good news or not. */
  notify(message, tone, afterSeconds = 0) {
    this.toast.textContent = message;
    this.toast.classList.add("visible");
    this.toastTimer.schedule(() => this.toast.classList.remove("visible"), TOAST_DURATION_MS);
    this.sound.play(NOTICE_CUE[tone], { delay: afterSeconds });
  }

  // Drawing the screen

  refreshLanguage() {
    this.render();
    if (this.view === "history") this.renderHistory();
  }

  renderSound(enabled) {
    this.soundToggle.render(enabled);
  }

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
    this.hint.textContent = this.waitingForNextRound && !this.ended ? t("xo.nextSoon") : "";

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
