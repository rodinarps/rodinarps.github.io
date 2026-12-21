import { MAX_IMPORT_BYTES, TOAST_DURATION_MS } from "../core/constants.js";
import { xoEndCues, xoMarkCue } from "../core/sounds.js";
import { XO_AI_DELAY_MS, XO_DIFFICULTIES, XoGame } from "../core/xo.js";
import { computeXoStats, createXoRecord, xoRecordBoard, xoRecordOutcome } from "../core/xoRecord.js";
import { t } from "../i18n/index.js";
import { DelayedAction } from "../utils/timers.js";
import { make, requireElement } from "./dom.js";
import { downloadTextFile } from "./download.js";
import { formatMatchDate, formatPercent, formatXoBackupFileName } from "./format.js";
import { xoImportErrorMessage, xoImportMessage } from "./messages.js";
import { SoundToggle } from "./soundToggle.js";
import { createMark } from "./xoMarks.js";

/** How far past the first and last cell of a winning line the pencil goes, in board units (the board is 300 wide). */
const STRIKE_OVERSHOOT = 22;
const MAX_LISTED_ROUNDS = 30;
/** The sound that goes with each kind of notice on this screen (the wooden family, not the other game's bells). */
const NOTICE_CUE = { success: "xo-saved", error: "xo-blocked" };
const OUTCOME_LABEL = { win: "history.win", lose: "history.loss", draw: "history.tie", x: "xoh.result.x", o: "xoh.result.o" };
const OUTCOME_TONE = { win: "win", lose: "lose", draw: "draw", x: "win", o: "lose" };

/** The middle of a cell on the 300 by 300 board. */
const centerOf = (cell) => ({ x: 50 + 100 * (cell % 3), y: 50 + 100 * Math.floor(cell / 3) });

/** The pencil line through a winning line: a little curved, so it looks drawn by hand. */
function strikePath(line) {
  const from = centerOf(line[0]);
  const to = centerOf(line[2]);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const ux = (to.x - from.x) / length;
  const uy = (to.y - from.y) / length;
  const start = { x: from.x - ux * STRIKE_OVERSHOOT, y: from.y - uy * STRIKE_OVERSHOOT };
  const end = { x: to.x + ux * STRIKE_OVERSHOOT, y: to.y + uy * STRIKE_OVERSHOOT };
  const bend = { x: (start.x + end.x) / 2 - uy * 4, y: (start.y + end.y) / 2 + ux * 4 };
  return `M${start.x} ${start.y} Q${bend.x} ${bend.y} ${end.x} ${end.y}`;
}

/**
 * The X-O screen: a page of a squared notebook that covers the rest of the app while it is open. It has two
 * views, the game and its history. The rules and the computer's play are in core/xo.js, what is saved in
 * core/xoRecord.js, and which sound goes with which moment in core/sounds.js; this class connects them to the page.
 */
export class XoScreen {
  screen = requireElement("#xo-screen");
  opener = requireElement("#open-xo");
  shell = requireElement(".app-shell");
  title = requireElement("#xo-title");
  backButton = requireElement("#xo-back");
  status = requireElement("#xo-status");
  strike = requireElement("#xo-strike-path");
  difficultyGroup = requireElement("#xo-difficulty-group");
  gameView = requireElement("#xo-game-view");
  historyView = requireElement("#xo-history-view");
  historyTitle = requireElement("#xo-history-title");
  historyOpener = requireElement("#xo-history-open");
  toast = requireElement("#xo-toast");
  cells = [...this.screen.querySelectorAll(".xo-cell")];
  opponentButtons = [...this.screen.querySelectorAll("[data-opponent]")];
  difficultyButtons = [...this.screen.querySelectorAll("[data-difficulty]")];
  soundToggle = new SoundToggle("#xo-sound-toggle");
  aiTimer = new DelayedAction();
  toastTimer = new DelayedAction();
  /** The winning line that is drawn on the board now, so a redraw for a new language does not restart its animation. */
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
    this.game = new XoGame({ opponent: "ai", difficulty: "medium", random });
  }

  get isOpen() {
    return !this.screen.hidden;
  }

  bind({ onToggleSound }) {
    this.opener.addEventListener("click", () => this.open());
    this.backButton.addEventListener("click", () => this.goBack());
    requireElement("#xo-home").addEventListener("click", () => this.close());
    requireElement("#xo-new-round").addEventListener("click", () => this.newRound());
    this.historyOpener.addEventListener("click", () => this.showHistory());
    this.soundToggle.bind(onToggleSound);

    for (const button of this.opponentButtons) button.addEventListener("click", () => this.setOpponent(button.dataset.opponent));
    for (const button of this.difficultyButtons) button.addEventListener("click", () => this.setDifficulty(button.dataset.difficulty));
    this.cells.forEach((cell, index) => cell.addEventListener("click", () => this.onCell(index)));
    this.screen.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.goBack();
    });

    const importInput = requireElement("#xoh-import-input");
    requireElement("#xoh-export").addEventListener("click", () => this.exportHistory());
    requireElement("#xoh-clear").addEventListener("click", () => this.clearHistory());
    requireElement("#xoh-import").addEventListener("click", () => importInput.click());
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

  close() {
    this.aiTimer.cancel();
    this.toastTimer.cancel();
    this.toast.classList.remove("visible");
    this.screen.hidden = true;
    this.shell.inert = false;
    document.body.classList.remove("xo-open");
    this.sound.stopAll();
    this.sound.play("xo-tap");
    this.opener.focus({ preventScroll: true });
  }

  /** Back one step: from the history to the game, from the game to the home screen. */
  goBack() {
    if (this.view === "history") {
      this.sound.play("xo-tap");
      this.setView("game");
      this.historyOpener.focus({ preventScroll: true });
      this.scheduleAi();
    } else {
      this.close();
    }
  }

  showHistory() {
    this.aiTimer.cancel(); // the computer waits while the history is on screen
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

  onCell(index) {
    const result = this.game.place(index);
    if (!result.ok) {
      this.sound.play("xo-blocked"); // a taken cell, a finished round, or the computer's turn
      return;
    }
    this.afterMove(result);
  }

  /** What follows any move, the person's or the computer's: its sound (and the verdict's), the screen, the next move. */
  afterMove(result) {
    const cues = [xoMarkCue(result.mark)];
    if (result.finished) cues.push(...xoEndCues(this.game.outcome()));
    const soundLength = this.sound.playSequence(cues);
    this.render();

    if (result.finished) this.saveRound(soundLength);
    else this.scheduleAi();
  }

  scheduleAi() {
    if (!this.game.isAiTurn()) return;
    this.aiTimer.schedule(() => {
      const result = this.game.aiMove();
      if (result.ok) this.afterMove(result);
    }, XO_AI_DELAY_MS);
  }

  newRound() {
    this.aiTimer.cancel();
    this.game.newRound();
    this.sound.stopAll();
    this.sound.play("xo-new");
    this.render();
    this.scheduleAi();
  }

  /** Changing the opponent starts a new sitting: the scores of one opponent do not carry over to another. */
  setOpponent(opponent) {
    this.sound.play("xo-tap");
    if (opponent === this.game.opponent) return;
    this.aiTimer.cancel();
    this.game = new XoGame({ opponent, difficulty: this.game.difficulty, random: this.random });
    this.render();
  }

  /** The new level applies from the computer's next move; the round and the scores go on. */
  setDifficulty(difficulty) {
    this.sound.play("xo-tap");
    this.game.setDifficulty(difficulty);
    this.render();
  }

  // The history

  /** Only finished rounds are saved: a round that is abandoned by starting another one is not. */
  saveRound(afterSeconds) {
    if (this.history.add(createXoRecord(this.game, { now: this.now() }))) return;
    if (this.warnedAboutStorage) return;
    this.warnedAboutStorage = true;
    this.notify(t("xoh.notSaved"), "error", afterSeconds); // after the sounds of the move, so it does not cut them
  }

  exportHistory() {
    if (this.history.list().length === 0) {
      this.notify(t("msg.nothingToExport"), "error");
      return;
    }
    this.download(formatXoBackupFileName(this.now()), this.history.exportJson());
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
      this.notify(xoImportErrorMessage(error), "error");
    }
  }

  clearHistory() {
    if (!this.confirm(t("xoh.confirmClear"))) return;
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

    requireElement("#xo-label-x").textContent = t(againstComputer ? "xo.score.you" : "xo.score.x");
    requireElement("#xo-label-o").textContent = t(againstComputer ? "xo.score.computer" : "xo.score.o");
    requireElement("#xo-label-draws").textContent = t("xo.score.draws");
    requireElement("#xo-score-x").textContent = String(game.scores.x);
    requireElement("#xo-score-o").textContent = String(game.scores.o);
    requireElement("#xo-score-draws").textContent = String(game.scores.draws);

    const { text, tone } = this.statusLine();
    this.status.textContent = text;
    this.status.dataset.tone = tone;

    const locked = game.status !== "playing" || game.isAiTurn();
    this.cells.forEach((cell, index) => this.renderCell(cell, index, locked));
    this.renderStrike();
  }

  statusLine() {
    const { game } = this;
    if (game.status === "draw") return { text: t("xo.status.draw"), tone: "draw" };
    if (game.status === "won") {
      if (game.opponent === "human") return { text: t("xo.status.winner", { mark: game.winner.mark.toUpperCase() }), tone: "win" };
      return game.outcome() === "win" ? { text: t("xo.status.win"), tone: "win" } : { text: t("xo.status.lose"), tone: "lose" };
    }
    if (game.opponent === "human") return { text: t("xo.status.turn", { mark: game.turn.toUpperCase() }), tone: "neutral" };
    return { text: t(game.isAiTurn() ? "xo.status.computerTurn" : "xo.status.yourTurn"), tone: "neutral" };
  }

  renderCell(cell, index, locked) {
    const mark = this.game.board[index];
    // A mark is only replaced when it changes, so the ones already drawn are not drawn again.
    if ((cell.dataset.mark ?? null) !== mark) {
      cell.replaceChildren(...(mark ? [createMark(mark)] : []));
      if (mark) cell.dataset.mark = mark;
      else delete cell.dataset.mark;
    }
    const state = mark ? mark.toUpperCase() : t("xo.cell.empty");
    cell.setAttribute("aria-label", t("xo.cell", { row: Math.floor(index / 3) + 1, col: (index % 3) + 1, state }));
    // aria-disabled, not disabled: the button stays focusable, and pressing it answers with the refusal sound.
    cell.setAttribute("aria-disabled", String(mark !== null || locked));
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
    const stats = computeXoStats(records);
    const { vsComputer, vsPerson } = stats;

    requireElement("#xoh-games").textContent = String(vsComputer.games);
    requireElement("#xoh-wins").textContent = String(vsComputer.wins);
    requireElement("#xoh-losses").textContent = String(vsComputer.losses);
    requireElement("#xoh-winrate").textContent = formatPercent(vsComputer.wins, vsComputer.games);

    const summary = [t("history.ties", { count: vsComputer.draws }), t("xoh.summary.streak", { count: vsComputer.bestStreak })];
    if (vsPerson.games > 0) summary.push(t("xoh.summary.human", { count: vsPerson.games, x: vsPerson.xWins, o: vsPerson.oWins }));
    requireElement("#xoh-summary").textContent = summary.join(" · ");

    this.renderLevels(stats);
    this.renderHeat(stats);
    this.renderRounds(records);

    const hasRounds = records.length > 0;
    requireElement("#xoh-export").disabled = !hasRounds;
    requireElement("#xoh-clear").disabled = !hasRounds;
    requireElement("#xoh-import").disabled = !this.history.isAvailable;
    requireElement("#xoh-note").textContent = t(this.history.isAvailable ? "xoh.noteAvailable" : "xoh.noteUnavailable");
  }

  renderLevels(stats) {
    requireElement("#xoh-levels").replaceChildren(
      ...XO_DIFFICULTIES.map((level) => {
        const { games, wins } = stats.levels[level];
        const fill = make("span", "xo-level-fill");
        fill.style.width = `${games === 0 ? 0 : (wins / games) * 100}%`;
        const bar = make("span", "xo-level-bar");
        bar.setAttribute("aria-hidden", "true");
        bar.append(fill);

        const row = make("li", "xo-level-row");
        row.append(
          make("span", "xo-level-name", t(`difficulty.${level}`)),
          bar,
          make("span", "xo-level-meta", t("xoh.levelMeta", { games, rate: formatPercent(wins, games) })),
        );
        return row;
      }),
    );
  }

  /** The nine cells, shaded by how often the person put an X there. */
  renderHeat(stats) {
    const most = Math.max(...stats.cells);
    requireElement("#xoh-heat").replaceChildren(
      ...stats.cells.map((count, index) => {
        const cell = make("div", "xo-heat-cell", String(count));
        cell.dataset.level = String(count === 0 ? 0 : Math.max(1, Math.ceil((count / most) * 4)));
        cell.setAttribute("aria-label", t("xoh.cellTimes", { row: Math.floor(index / 3) + 1, col: (index % 3) + 1, count }));
        return cell;
      }),
    );
  }

  renderRounds(records) {
    const newestFirst = records.slice(-MAX_LISTED_ROUNDS).reverse();
    const list = requireElement("#xoh-list");
    const empty = requireElement("#xoh-empty");
    const note = requireElement("#xoh-list-note");

    list.replaceChildren(...newestFirst.map(roundRow));
    list.hidden = records.length === 0;
    empty.textContent = t("xoh.empty");
    empty.hidden = records.length > 0;

    const hasMore = records.length > newestFirst.length;
    note.hidden = !hasMore;
    if (hasMore) note.textContent = t("xoh.latest", { shown: newestFirst.length, total: records.length });
  }
}

/** One saved round: the board it ended on, who it was against and when, and how it ended. */
function roundRow(record) {
  const outcome = xoRecordOutcome(record);

  const mini = make("div", "xo-mini");
  mini.setAttribute("aria-hidden", "true");
  for (const mark of xoRecordBoard(record)) {
    const cell = make("span", "", mark ? mark.toUpperCase() : "");
    if (mark) cell.dataset.mark = mark;
    mini.append(cell);
  }

  const setup =
    record.opponent === "ai" ? t("xoh.row.computer", { level: t(`difficulty.${record.difficulty}`) }) : t("xoh.row.human");
  const info = make("div", "xo-game-info");
  info.append(make("span", "xo-game-setup", setup), make("span", "xo-game-date", formatMatchDate(record.playedAt)));

  const badge = make("span", "xo-badge", t(OUTCOME_LABEL[outcome]));
  badge.dataset.tone = OUTCOME_TONE[outcome];

  const row = make("li", "xo-game-row");
  row.append(mini, info, badge);
  return row;
}
