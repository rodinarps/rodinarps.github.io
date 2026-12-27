import { MAX_IMPORT_BYTES, TOAST_DURATION_MS } from "../core/constants.js";
import { ultimateMoveCues, xoSittingCues } from "../core/sounds.js";
import { XO_AI_DELAY_MS } from "../core/xo.js";
import { UltimateGame } from "../core/ultimate.js";
import { legalMoves } from "../core/ultimatePosition.js";
import { computeUltimateStats, createUltimateRecord, ultimateRecordOutcome, ultimateRecordOwners } from "../core/ultimateRecord.js";
import { XO_NEXT_ROUND_DELAY_MS, XO_SITTING_END_DELAY_MS, sittingControls, sittingOutcome } from "../core/xoSession.js";
import { t } from "../i18n/index.js";
import { DelayedAction } from "../utils/timers.js";
import { make, requireElement } from "./dom.js";
import { downloadTextFile } from "./download.js";
import { formatPercent, formatUltimateBackupFileName } from "./format.js";
import { ultimateImportErrorMessage, xoImportMessage } from "./messages.js";
import { renderHeat, renderLevels, renderRounds, roundSetup } from "./notebookHistory.js";
import { SoundToggle } from "./soundToggle.js";
import { strikePath } from "./xoScreen.js";
import { createMark } from "./xoMarks.js";

/** The sound that goes with each kind of notice (the same wooden family as X-O). */
const NOTICE_CUE = { success: "xo-saved", error: "xo-blocked" };

/** The margin around the cells of each small board, in board units (a percentage of the board in the stylesheet). */
export const UX_BOARD_MARGIN = 9;

/**
 * The lines of the board, drawn like a pencil would: four long lines between the nine small boards, and four short
 * ones inside each of them. The coordinates are those of the 300 by 300 board; every small board has a margin of
 * 9 units (the stylesheet gives the cells the same margin), so the cells sit inside the short lines.
 */
export function boardLinesMarkup() {
  const big = ["M100 4 C98 90 102 210 100 296", "M200 5 C202 100 198 200 201 295", "M4 100 C90 102 210 98 296 100", "M5 201 C100 198 200 203 295 200"];
  const small = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const x = 100 * col + UX_BOARD_MARGIN;
      const y = 100 * row + UX_BOARD_MARGIN;
      const step = (100 - 2 * UX_BOARD_MARGIN) / 3;
      for (const k of [1, 2]) {
        const v = (x + step * k).toFixed(1);
        const h = (y + step * k).toFixed(1);
        small.push(`M${v} ${y + 2} C${(x + step * k - 0.8).toFixed(1)} ${y + 28} ${(x + step * k + 0.8).toFixed(1)} ${y + 54} ${v} ${y + 80}`);
        small.push(`M${x + 2} ${h} C${x + 28} ${(y + step * k + 0.8).toFixed(1)} ${x + 54} ${(y + step * k - 0.8).toFixed(1)} ${x + 80} ${h}`);
      }
    }
  }
  const paths = (list, name) => list.map((d) => `<path class="${name}" d="${d}" />`).join("");
  return paths(small, "ux-line-small") + paths(big, "ux-line-big");
}

/**
 * The Ultimate X-O screen: the same notebook page as X-O, with a board of nine boards. The rules and the computer
 * are in core/ultimate.js, what is saved in core/ultimateRecord.js, and which sound goes with which moment in
 * core/sounds.js. It works like XoScreen, which it is made after.
 */
export class UltimateScreen {
  screen = requireElement("#ux-screen");
  opener = requireElement("#open-ux");
  shell = requireElement(".app-shell");
  title = requireElement("#ux-title");
  backButton = requireElement("#ux-back");
  status = requireElement("#ux-status");
  strike = requireElement("#ux-strike-path");
  difficultyGroup = requireElement("#ux-difficulty-group");
  gameView = requireElement("#ux-game-view");
  historyView = requireElement("#ux-history-view");
  historyTitle = requireElement("#ux-history-title");
  historyOpener = requireElement("#ux-history-open");
  toast = requireElement("#ux-toast");
  boardsElement = requireElement("#ux-boards");
  opponentButtons = [...this.screen.querySelectorAll("[data-opponent]")];
  difficultyButtons = [...this.screen.querySelectorAll("[data-difficulty]")];
  soundToggle = new SoundToggle("#ux-sound-toggle");
  aiTimer = new DelayedAction();
  toastTimer = new DelayedAction();
  nextRoundTimer = new DelayedAction();
  endTimer = new DelayedAction();
  hint = requireElement("#ux-hint");
  endButton = requireElement("#ux-end");
  newRoundButton = requireElement("#ux-new-round");
  /** True while a finished round waits on the board to be cleaned for the next one. */
  waitingForNextRound = false;
  /** True while the result of the whole sitting is on screen, after "End game". */
  ended = false;
  /** The small boards (9 elements) and the cells (81 buttons, in the order of their names), built by `bind`. */
  smalls = [];
  cells = [];
  /** The winning line drawn on the board now, so a redraw for a new language does not restart its animation. */
  drawnLine = null;
  /** "game" or "history". */
  view = "game";
  warnedAboutStorage = false;

  game;
  sound;
  history;
  random;
  now;
  confirm;
  download;

  constructor({
    sound,
    history,
    random = Math.random,
    now = () => new Date(),
    confirm = (question) => window.confirm(question),
    download = downloadTextFile,
  }) {
    this.sound = sound;
    this.history = history;
    this.random = random;
    this.now = now;
    this.confirm = confirm;
    this.download = download;
    this.game = new UltimateGame({ opponent: "ai", difficulty: "medium", random });
  }

  get isOpen() {
    return !this.screen.hidden;
  }

  bind({ onToggleSound }) {
    requireElement("#ux-lines").innerHTML = boardLinesMarkup();
    this.buildBoards();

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

    const importInput = requireElement("#uxh-import-input");
    requireElement("#uxh-export").addEventListener("click", () => this.exportHistory());
    requireElement("#uxh-clear").addEventListener("click", () => this.clearHistory());
    requireElement("#uxh-import").addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", () => {
      const file = importInput.files?.[0];
      importInput.value = ""; // so choosing the same file again still counts as a change
      if (file) void this.importHistory(file);
    });
    this.render();
  }

  /** Nine small boards of nine cells each. The cells are real buttons, named in order: board * 9 + cell. */
  buildBoards() {
    this.smalls = Array.from({ length: 9 }, (_, board) => {
      const small = make("div", "ux-small");
      small.setAttribute("role", "group");
      for (let cell = 0; cell < 9; cell += 1) {
        const button = make("button", "ux-cell");
        button.type = "button";
        small.append(button);
      }
      return small;
    });
    this.boardsElement.replaceChildren(...this.smalls);
    this.cells = [...this.boardsElement.querySelectorAll(".ux-cell")];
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
    this.aiTimer.cancel();
    this.nextRoundTimer.cancel();
    this.endTimer.cancel();
    this.toastTimer.cancel();
    this.toast.classList.remove("visible");
    this.waitingForNextRound = false;
    this.ended = false;
    this.game = new UltimateGame({ opponent: this.game.opponent, difficulty: this.game.difficulty, random: this.random });
    this.screen.hidden = true;
    this.shell.inert = false;
    document.body.classList.remove("xo-open");
    this.sound.stopAll();
    this.sound.play("xo-tap");
    this.opener.focus({ preventScroll: true });
  }

  /** Back one step: from the history to the game, and from the game the game is ended (see `endGame`). */
  goBack() {
    if (this.view === "history") {
      this.setView("game");
      this.historyOpener.focus({ preventScroll: true });
      // The finished round that was on the board has waited long enough: it is cleaned now.
      if (this.game.status !== "playing") {
        this.startNextRound();
      } else {
        this.sound.play("xo-tap");
        this.scheduleAi();
      }
    } else {
      this.endGame();
    }
  }

  showHistory() {
    if (!this.controls().history) {
      this.refuse();
      return;
    }
    this.aiTimer.cancel(); // the computer waits while the history is on screen
    this.nextRoundTimer.cancel();
    this.waitingForNextRound = false;
    this.sound.play("xo-new");
    this.setView("history");
    this.historyTitle.focus();
  }

  setView(view) {
    this.view = view;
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
    const soundLength = this.sound.playSequence(ultimateMoveCues(result.mark, result.boardResult, result.finished ? this.game.outcome() : null));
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
    this.aiTimer.cancel();
    this.nextRoundTimer.cancel();
    this.waitingForNextRound = false;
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
    this.aiTimer.cancel();
    this.nextRoundTimer.cancel();
    this.waitingForNextRound = false;
    this.game = new UltimateGame({ opponent, difficulty: this.game.difficulty, random: this.random });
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

    this.aiTimer.cancel();
    this.nextRoundTimer.cancel();
    this.waitingForNextRound = false;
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
    if (this.history.add(createUltimateRecord(this.game, { now: this.now() }))) return;
    if (this.warnedAboutStorage) return;
    this.warnedAboutStorage = true;
    this.notify(t("xoh.notSaved"), "error", afterSeconds); // after the sounds of the move, so it does not cut them
  }

  exportHistory() {
    if (this.history.list().length === 0) {
      this.notify(t("msg.nothingToExport"), "error");
      return;
    }
    this.download(formatUltimateBackupFileName(this.now()), this.history.exportJson());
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
      this.notify(ultimateImportErrorMessage(error), "error");
    }
  }

  clearHistory() {
    if (!this.confirm(t("uxh.confirmClear"))) return;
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

    requireElement("#ux-label-x").textContent = t(againstComputer ? "xo.score.you" : "xo.score.x");
    requireElement("#ux-label-o").textContent = t(againstComputer ? "xo.score.computer" : "xo.score.o");
    requireElement("#ux-label-draws").textContent = t("xo.score.draws");
    requireElement("#ux-score-x").textContent = String(game.scores.x);
    requireElement("#ux-score-o").textContent = String(game.scores.o);
    requireElement("#ux-score-draws").textContent = String(game.scores.draws);

    const { text, tone } = this.statusLine();
    this.status.textContent = text;
    this.status.dataset.tone = tone;

    const locked = game.status !== "playing" || game.isAiTurn() || this.ended;
    const allowed = locked ? new Set() : new Set(legalMoves(game.position));
    this.smalls.forEach((small, board) => this.renderBoard(small, board, locked));
    this.cells.forEach((cell, index) => this.renderCell(cell, index, allowed));
    this.renderStrike();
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
    const forced = game.position.next !== null;
    if (game.opponent === "human") {
      return { text: t(forced ? "ux.status.turnForced" : "ux.status.turnFree", { mark: game.turn.toUpperCase() }), tone: "neutral" };
    }
    if (game.isAiTurn()) return { text: t("xo.status.computerTurn"), tone: "neutral" };
    return { text: t(forced ? "ux.status.yourTurnForced" : "ux.status.yourTurnFree"), tone: "neutral" };
  }

  /** A small board: its name, who owns it (shown by a big mark over it), and whether the next move must be in it. */
  renderBoard(small, board, locked) {
    const { position } = this.game;
    const owner = position.owners[board];
    const row = Math.floor(board / 3) + 1;
    const col = (board % 3) + 1;

    if (owner === null) delete small.dataset.owner;
    else small.dataset.owner = owner;

    // The highlighted board is where the next move must be; when any open board will do, they are all lightly shaded.
    const active = locked || owner !== null ? null : position.next === board ? "forced" : position.next === null ? "free" : null;
    if (active === null) delete small.dataset.active;
    else small.dataset.active = active;

    const label = owner === "x" || owner === "o" ? t("ux.board.won", { row, col, mark: owner.toUpperCase() }) : owner === "draw" ? t("ux.board.draw", { row, col }) : t("ux.board", { row, col });
    small.setAttribute("aria-label", label);

    // The big mark over a won board is only replaced when the owner changes, so it is not drawn again at every move.
    const shown = small.querySelector(".ux-owner")?.dataset.owner ?? null;
    if (shown !== (owner === null ? null : owner)) {
      small.querySelector(".ux-owner")?.remove();
      if (owner !== null) {
        const mark = make("span", "ux-owner");
        mark.dataset.owner = owner;
        mark.setAttribute("aria-hidden", "true");
        if (owner === "draw") mark.textContent = "=";
        else mark.append(createMark(owner));
        small.append(mark);
      }
    }
  }

  renderCell(cell, index, allowed) {
    const { position } = this.game;
    const mark = position.cells[index];
    // A mark is only replaced when it changes, so the ones already drawn are not drawn again.
    if ((cell.dataset.mark ?? null) !== mark) {
      cell.replaceChildren(...(mark ? [createMark(mark)] : []));
      if (mark) cell.dataset.mark = mark;
      else delete cell.dataset.mark;
    }

    const board = Math.floor(index / 9);
    const inBoard = index % 9;
    const state = mark ? mark.toUpperCase() : t("xo.cell.empty");
    cell.setAttribute(
      "aria-label",
      t("ux.cell", { br: Math.floor(board / 3) + 1, bc: (board % 3) + 1, row: Math.floor(inBoard / 3) + 1, col: (inBoard % 3) + 1, state }),
    );
    // aria-disabled, not disabled: the button stays focusable, and pressing it answers with the refusal sound.
    // Only the cells that can be played are reached with the Tab key, so it does not walk through all 81.
    const playable = allowed.has(index);
    cell.setAttribute("aria-disabled", String(!playable));
    cell.tabIndex = playable ? 0 : -1;

    // The last move is marked, so the person can see where the computer played.
    if (this.game.moves.at(-1) === index) cell.dataset.last = "true";
    else delete cell.dataset.last;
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
    const stats = computeUltimateStats(records);
    const { vsComputer, vsPerson, smallBoards } = stats;

    requireElement("#uxh-games").textContent = String(vsComputer.games);
    requireElement("#uxh-wins").textContent = String(vsComputer.wins);
    requireElement("#uxh-losses").textContent = String(vsComputer.losses);
    requireElement("#uxh-winrate").textContent = formatPercent(vsComputer.wins, vsComputer.games);

    const summary = [
      t("history.ties", { count: vsComputer.draws }),
      t("xoh.summary.streak", { count: vsComputer.bestStreak }),
      t("uxh.summary.boards", { won: smallBoards.won, lost: smallBoards.lost, drawn: smallBoards.drawn }),
    ];
    if (vsPerson.games > 0) summary.push(t("xoh.summary.human", { count: vsPerson.games, x: vsPerson.xWins, o: vsPerson.oWins }));
    requireElement("#uxh-summary").textContent = summary.join(" · ");

    renderLevels(requireElement("#uxh-levels"), stats.levels);
    renderHeat(requireElement("#uxh-heat"), stats.cells);
    renderRounds(
      { list: requireElement("#uxh-list"), empty: requireElement("#uxh-empty"), note: requireElement("#uxh-list-note") },
      records,
      (record) => ({ cells: ultimateRecordOwners(record), setup: roundSetup(record), outcome: ultimateRecordOutcome(record) }),
    );

    const hasRounds = records.length > 0;
    requireElement("#uxh-export").disabled = !hasRounds;
    requireElement("#uxh-clear").disabled = !hasRounds;
    requireElement("#uxh-import").disabled = !this.history.isAvailable;
    requireElement("#uxh-note").textContent = t(this.history.isAvailable ? "xoh.noteAvailable" : "xoh.noteUnavailable");
  }
}
