import { SudokuGame } from "../core/sudokuGame.js";
import { PEERS, SUDOKU_CELLS, SUDOKU_DIFFICULTIES, SUDOKU_SIZE, columnOf, rowOf } from "../core/sudoku.js";
import { computeSudokuStats, isSolvedRecord, previousBest } from "../core/sudokuRecord.js";
import { sudokuDigitCues, sudokuHintCues, sudokuPauseCue } from "../core/sounds.js";
import { t } from "../i18n/index.js";
import { RepeatingTimer } from "../utils/timers.js";
import { make } from "./dom.js";
import { formatClock, formatDay, formatMatchDate, formatSudokuBackupFileName } from "./format.js";
import { createIcon } from "./icons.js";
import { sudokuImportErrorMessage, sudokuImportMessage } from "./messages.js";
import { HISTORY_IO_ID_SUFFIXES, PaperScreen } from "./paperScreen.js";

/** What tells the Sudoku page from the other pages of notebook paper (see `PaperKind`). */
export const SUDOKU_KIND = {
  prefix: "su",
  historyPrefix: "suh",
  openerId: "open-su",
  views: ["new"],
  historyIds: ["solved", "clean", "mistakes", "open", "records", "list", "empty", "list-note", ...HISTORY_IO_ID_SUFFIXES],
  clearConfirmKey: "suh.confirmClear",
  backupFileName: formatSudokuBackupFileName,
  importMessage: sudokuImportMessage,
  importErrorMessage: sudokuImportErrorMessage,
};

/** What a new game starts with, until the player chooses otherwise. */
const DEFAULT_SETTINGS = { difficulty: "easy", showErrors: true };

/** Seconds between two saves of the time of a game that is being played (every change is saved at once). */
const SAVE_EVERY_SECONDS = 15;

/** The most games the history lists; the rest are in the backup. */
const MAX_LISTED_GAMES = 40;

/** The keys that move the selection, as the change of row and column they stand for. */
const ARROW_STEPS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

/**
 * The Sudoku page. The rules, the puzzles and the numbers of the history are in core/ (sudokuGame.js, sudoku.js,
 * sudokuRecord.js) and which sound goes with what in core/sounds.js; this class connects them to the page: the board
 * of 81 cells, the digits, the tools (undo, erase, notes, fast mode, hint), the clock, the new game page and the history.
 *
 * It has four views: the game, a page to start a new game, the history, and (inside the game) a cover over the board
 * while the game is paused or solved. A game is saved each time it changes, and taken up again where it was left, paused.
 */
export class SudokuScreen extends PaperScreen {
  /** The game on the board, or `null` while the page is closed. */
  game = null;
  /** The selected cell, or `null`. */
  selected = null;
  /** True while a digit written goes in as a pencil note. */
  notesMode = false;
  /** True in fast mode: a digit is chosen first, and then every cell tapped gets it. */
  fastMode = false;
  /** The digit chosen in fast mode, or `null`. */
  fastDigit = null;
  /** True while the game is paused: the clock stops and the board is covered. */
  paused = false;
  /** True when the game that was just solved beat the best time of its kind. */
  newRecord = false;
  /** What the new game page offers; chosen there, and remembered for the next time. */
  settings = { ...DEFAULT_SETTINGS };
  warnedAboutStorage = false;
  clock = new RepeatingTimer();
  cells = [];
  keys = [];

  /** @param {object} options What `PaperScreen` takes, and `random`, the source of the puzzles (for tests). */
  constructor({ random = Math.random, ...options }) {
    super(SUDOKU_KIND, options);
    this.random = random;

    this.levelButton = this.element("level");
    this.mistakesLabel = this.element("mistakes");
    this.timerLabel = this.element("timer");
    this.pauseButton = this.element("pause");
    this.boardElement = this.element("board");
    this.overlay = this.element("overlay");
    this.overlayTitle = this.element("overlay-title");
    this.overlayNote = this.element("overlay-note");
    this.overlayAction = this.element("overlay-action");
    this.pad = this.element("pad");
    this.tools = {
      undo: this.element("undo"),
      erase: this.element("erase"),
      notes: this.element("notes"),
      fast: this.element("fast"),
      hint: this.element("hint"),
    };
    this.hintLeft = this.element("hint-left");
    this.newButton = this.element("new");
    this.newTitle = this.element("new-title");
    this.levelChips = [...this.views.new.querySelectorAll("[data-level]")];
    this.showErrorsInput = this.element("show-errors");
    this.startButton = this.element("start");
    this.cancelButton = this.element("cancel");
    this.pendingLevel = DEFAULT_SETTINGS.difficulty;
  }

  bind({ onToggleSound }) {
    this.buildBoard();
    this.buildPad();
    this.bindPaper({ onToggleSound });

    this.levelButton.addEventListener("click", () => this.showNewGame());
    this.newButton.addEventListener("click", () => this.showNewGame());
    this.historyOpener.addEventListener("click", () => this.showHistory());
    this.pauseButton.addEventListener("click", () => this.togglePause());
    this.overlayAction.addEventListener("click", () => this.onOverlayAction());
    this.tools.undo.addEventListener("click", () => this.undo());
    this.tools.erase.addEventListener("click", () => this.erase());
    this.tools.hint.addEventListener("click", () => this.hint());
    this.tools.notes.addEventListener("click", () => this.toggleNotesMode());
    this.tools.fast.addEventListener("click", () => this.toggleFastMode());
    this.startButton.addEventListener("click", () => this.startNewGame());
    this.cancelButton.addEventListener("click", () => this.goBack());
    for (const chip of this.levelChips) {
      chip.addEventListener("click", () => {
        this.pendingLevel = chip.dataset.level;
        this.sound.play("xo-tap");
        this.renderNewGame();
      });
    }
    this.screen.addEventListener("keydown", (event) => this.onKey(event));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.onPageHidden();
    });
    window.addEventListener("pagehide", () => this.persist());
  }

  /** The 81 cells, real buttons, in reading order (so a cell's name is its index). */
  buildBoard() {
    this.cells = Array.from({ length: SUDOKU_CELLS }, (_, index) => {
      const cell = make("button", "su-cell");
      cell.type = "button";
      cell.addEventListener("click", () => this.onCell(index));
      return cell;
    });
    this.boardElement.replaceChildren(...this.cells);
  }

  /** The nine digits. */
  buildPad() {
    this.keys = Array.from({ length: SUDOKU_SIZE }, (_, index) => {
      const digit = index + 1;
      const key = make("button", "su-key");
      key.type = "button";
      key.append(make("span", "", String(digit)), make("span", "su-key-left"));
      key.addEventListener("click", () => this.onDigit(digit));
      return key;
    });
    this.pad.replaceChildren(...this.keys);
  }

  // Opening, closing and turning the page

  /** Takes up the game that was open (paused), or starts one with the last settings. */
  onOpening() {
    const state = this.history.loadState();
    this.settings = {
      difficulty: SUDOKU_DIFFICULTIES.includes(state.difficulty) ? state.difficulty : DEFAULT_SETTINGS.difficulty,
      showErrors: state.showErrors ?? DEFAULT_SETTINGS.showErrors,
    };
    this.selected = null;
    this.notesMode = false;
    this.fastMode = false;
    this.fastDigit = null;
    this.newRecord = false;

    const saved = state.currentId === null ? undefined : this.history.list().find((record) => record.id === state.currentId);
    const restored = saved ? SudokuGame.restore(saved, this.gameOptions()) : null;
    if (restored) {
      this.game = restored;
      this.paused = !restored.solved; // a game taken up again waits for the player
    } else {
      this.beginGame(this.settings.difficulty, this.settings.showErrors);
      if (saved) this.notify(t("su.loadFailed"), "error");
    }
  }

  close() {
    this.persist();
    this.clock.stop();
    this.game = null;
    this.hidePage();
  }

  /** Back one step: from another view to the game, and from the game to the home screen. */
  goBack() {
    if (this.view === "game") {
      this.close();
      return;
    }
    this.sound.play("xo-tap");
    this.setView("game");
    this.title.focus();
  }

  setView(view) {
    if (this.game) this.persist();
    super.setView(view);
  }

  showHistory() {
    this.sound.play("xo-new");
    this.setView("history");
    this.historyTitle.focus();
  }

  showNewGame() {
    this.pendingLevel = this.settings.difficulty;
    this.showErrorsInput.checked = this.settings.showErrors;
    this.sound.play("xo-new");
    this.setView("new");
    this.newTitle.focus();
  }

  // Games

  gameOptions() {
    return { now: this.now, random: this.random };
  }

  /** Puts a new game on the board, and remembers it as the one that is open. */
  beginGame(difficulty, showErrors) {
    this.game = SudokuGame.create(difficulty, { showErrors, ...this.gameOptions() });
    this.selected = null;
    this.paused = false;
    this.newRecord = false;
    this.persist();
  }

  startNewGame() {
    const showErrors = this.showErrorsInput.checked;
    this.settings = { difficulty: this.pendingLevel, showErrors };
    this.history.saveState(this.settings);
    this.beginGame(this.pendingLevel, showErrors);
    this.sound.play("xo-new");
    this.setView("game");
    this.title.focus();
  }

  /** Opens a game of the history on the board (paused, unless it is solved). */
  openGame(record) {
    const game = SudokuGame.restore(record, this.gameOptions());
    if (game === null) {
      this.notify(t("su.loadFailed"), "error");
      return;
    }
    this.persist();
    this.game = game;
    this.selected = null;
    this.paused = !game.solved;
    this.newRecord = false;
    this.history.saveState({ currentId: game.id });
    this.sound.play("xo-new");
    this.setView("game");
    this.title.focus();
  }

  /** Saves the game as it is. A browser that cannot save it is told about once. */
  persist() {
    if (!this.game) return;
    const saved = this.history.save(this.game.toRecord());
    this.history.saveState({ currentId: this.game.id });
    if (saved || this.warnedAboutStorage || !this.history.isAvailable) return;
    this.warnedAboutStorage = true;
    this.notify(t("su.notSaved"), "error");
  }

  // The clock

  /** The clock runs only while the game is on screen and is being played. */
  syncClock() {
    const running = this.game !== null && this.isOpen && this.view === "game" && !this.paused && !this.game.solved;
    if (!running) {
      this.clock.stop();
      return;
    }
    if (this.clock.id !== null) return;
    this.clock.start(() => this.onTick(), 1000);
  }

  onTick() {
    this.game.tick();
    this.timerLabel.textContent = formatClock(this.game.elapsed);
    if (this.game.elapsed % SAVE_EVERY_SECONDS === 0) this.persist();
  }

  togglePause() {
    if (!this.game || this.game.solved) return;
    this.paused = !this.paused;
    this.sound.play(sudokuPauseCue(this.paused));
    this.persist();
    this.render();
  }

  /** A page that is hidden (a locked phone, another tab) pauses the game, so the time is not lost. */
  onPageHidden() {
    if (!this.game || !this.isOpen || this.view !== "game" || this.paused || this.game.solved) return;
    this.paused = true;
    this.persist();
    this.render();
  }

  onOverlayAction() {
    if (this.game.solved) this.showNewGame();
    else this.togglePause();
  }

  // Playing

  /** True when the board takes moves: the game is on screen, is not paused and is not solved. */
  get playable() {
    return this.game !== null && !this.paused && !this.game.solved;
  }

  refuse() {
    this.sound.play("xo-blocked");
  }

  select(cell) {
    this.selected = cell;
    this.render();
  }

  onCell(index) {
    if (!this.playable) return;
    this.selected = index;
    if (this.fastMode && this.fastDigit !== null) this.apply(index, this.fastDigit);
    else this.render();
  }

  onDigit(digit) {
    if (!this.playable) {
      this.refuse();
      return;
    }
    if (this.fastMode) {
      this.fastDigit = this.fastDigit === digit ? null : digit;
      this.sound.play("xo-tap");
      this.render();
      return;
    }
    if (this.selected === null) {
      this.refuse();
      return;
    }
    this.apply(this.selected, digit);
  }

  /** Writes a digit, or a note of it, in a cell, with the sound of what happened. */
  apply(cell, digit) {
    if (this.notesMode) {
      const result = this.game.toggleNote(cell, digit);
      if (result.ok) this.sound.play("su-note");
      else this.refuse();
    } else {
      const result = this.game.enter(cell, digit);
      if (!result.ok) this.refuse();
      else if (result.changed) {
        this.sound.playSequence(sudokuDigitCues(digit, result, this.game.showErrors));
        if (result.solved) this.onSolved();
      }
    }
    this.persist();
    this.render();
  }

  erase() {
    if (!this.playable || this.selected === null) {
      this.refuse();
      return;
    }
    const result = this.game.erase(this.selected);
    if (!result.ok) this.refuse();
    else if (result.changed) this.sound.play("su-erase");
    this.persist();
    this.render();
  }

  undo() {
    const result = this.playable ? this.game.undo() : { ok: false };
    if (!result.ok) {
      this.refuse();
      return;
    }
    this.selected = result.cell;
    this.sound.play("su-undo");
    this.persist();
    this.render();
  }

  hint() {
    const result = this.playable ? this.game.hint(this.selected) : { ok: false };
    if (!result.ok) {
      this.refuse();
      return;
    }
    this.selected = result.cell;
    this.sound.playSequence(sudokuHintCues(result));
    if (result.solved) this.onSolved();
    this.persist();
    this.render();
  }

  toggleNotesMode() {
    if (!this.playable) {
      this.refuse();
      return;
    }
    this.notesMode = !this.notesMode;
    this.sound.play("xo-tap");
    this.render();
  }

  toggleFastMode() {
    if (!this.playable) {
      this.refuse();
      return;
    }
    this.fastMode = !this.fastMode;
    this.fastDigit = null;
    this.sound.play("xo-tap");
    this.render();
  }

  /** The puzzle has just been solved: whether it beat the best time of its kind is worked out before it is saved. */
  onSolved() {
    this.selected = null;
    const record = this.game.toRecord();
    const best = previousBest(this.history.list(), record);
    this.newRecord = best === null || record.elapsed < best;
  }

  /** The keyboard: digits write, 0 and Backspace erase, the arrows move, Ctrl+Z takes back (Escape is `PaperScreen`'s). */
  onKey(event) {
    if (this.view !== "game" || event.altKey || event.metaKey || !this.playable) return;

    const target = event.target;
    if (target instanceof HTMLButtonElement && (event.key === "Enter" || event.key === " ")) return; // the button's own press

    if (/^[1-9]$/.test(event.key) && !event.ctrlKey) this.onDigit(Number(event.key));
    else if (event.key === "0" || event.key === "Backspace" || event.key === "Delete") this.erase();
    else if ((event.key === "z" || event.key === "Z") && event.ctrlKey) this.undo();
    else if (event.key in ARROW_STEPS) this.moveSelection(...ARROW_STEPS[event.key]);
    else return;
    event.preventDefault();
  }

  moveSelection(rowStep, columnStep) {
    const from = this.selected ?? 0;
    const row = Math.min(SUDOKU_SIZE - 1, Math.max(0, rowOf(from) + (this.selected === null ? 0 : rowStep)));
    const column = Math.min(SUDOKU_SIZE - 1, Math.max(0, columnOf(from) + (this.selected === null ? 0 : columnStep)));
    this.select(row * SUDOKU_SIZE + column);
    this.cells[this.selected].focus({ preventScroll: true });
  }

  // Drawing the screen

  render() {
    this.renderNewGame();
    if (!this.game) return;
    this.renderInfo();
    this.renderBoard();
    this.renderPad();
    this.renderTools();
    this.renderOverlay();
    this.syncClock();
  }

  renderInfo() {
    const { game } = this;
    const level = t(`su.level.${game.difficulty}`);
    this.levelButton.textContent = level;
    this.levelButton.setAttribute("aria-label", t("su.level.aria", { level }));
    this.mistakesLabel.hidden = !game.showErrors;
    this.mistakesLabel.toggleAttribute("data-clean", game.errors === 0);
    this.mistakesLabel.textContent = t("su.mistakes", { count: game.errors });
    this.timerLabel.textContent = formatClock(game.elapsed);
    this.pauseButton.hidden = game.solved;
    this.pauseButton.setAttribute("aria-label", t(this.paused ? "game.resume" : "game.pause"));
    this.pauseButton.firstElementChild.replaceChildren(createIcon(this.paused ? "play" : "pause"));
    this.backButton.setAttribute("aria-label", t(this.view === "game" ? "xo.back" : "xoh.backToGame"));
  }

  /** The digit that is marked wherever it is on the board: the one chosen in fast mode, or the one in the selected cell. */
  get markedDigit() {
    if (this.fastMode) return this.fastDigit ?? 0;
    return this.selected === null ? 0 : this.game.values[this.selected];
  }

  renderBoard() {
    const { game, selected } = this;
    const peers = selected === null ? [] : PEERS[selected];
    const marked = this.markedDigit;
    this.boardElement.toggleAttribute("data-paused", this.paused);

    this.cells.forEach((cell, index) => {
      const value = game.values[index];
      cell.toggleAttribute("data-given", game.isGiven(index));
      cell.toggleAttribute("data-selected", index === selected);
      cell.toggleAttribute("data-peer", peers.includes(index));
      cell.toggleAttribute("data-same", marked !== 0 && value === marked && index !== selected);
      cell.toggleAttribute("data-wrong", game.isMistake(index));
      this.drawCell(cell, index, value);
    });
  }

  /** The digit of a cell, or its notes. A cell is redrawn only when what it shows has changed. */
  drawCell(cell, index, value) {
    const { game } = this;
    const notes = game.notesOf(index);
    const shown = value !== 0 ? `digit ${value}` : `notes ${notes.join("")}`; // a digit and a lone note of it must not look the same
    if (cell.dataset.shown !== shown) {
      cell.dataset.shown = shown;
      if (value !== 0) cell.textContent = String(value);
      else if (notes.length === 0) cell.replaceChildren();
      else cell.replaceChildren(this.notesGrid(notes));
    }

    let state;
    if (value === 0) state = notes.length === 0 ? t("su.cell.empty") : t("su.cell.notes", { digits: notes.join(", ") });
    else if (game.isGiven(index)) state = t("su.cell.given", { digit: value });
    else state = t(game.isMistake(index) ? "su.cell.wrong" : "su.cell.value", { digit: value });
    cell.setAttribute("aria-label", t("su.cell", { row: rowOf(index) + 1, col: columnOf(index) + 1, state }));
  }

  /** The notes of a cell: the digits 1 to 9 in their own places of a small 3 by 3. */
  notesGrid(notes) {
    const grid = make("span", "su-notes");
    for (let digit = 1; digit <= SUDOKU_SIZE; digit += 1) grid.append(make("span", "", notes.includes(digit) ? String(digit) : ""));
    return grid;
  }

  renderPad() {
    this.keys.forEach((key, index) => {
      const digit = index + 1;
      const left = this.game.remaining(digit);
      key.lastElementChild.textContent = String(left);
      key.setAttribute("aria-label", t("su.pad.key", { digit, left }));
      key.setAttribute("aria-disabled", String(!this.playable || left === 0));
      if (this.fastMode) key.setAttribute("aria-pressed", String(this.fastDigit === digit));
      else key.removeAttribute("aria-pressed");
    });
  }

  renderTools() {
    const { game, tools } = this;
    const playable = this.playable;
    tools.undo.setAttribute("aria-disabled", String(!playable || !game.canUndo));
    tools.erase.setAttribute("aria-disabled", String(!playable));
    tools.notes.setAttribute("aria-pressed", String(this.notesMode));
    tools.notes.setAttribute("aria-disabled", String(!playable));
    tools.fast.setAttribute("aria-pressed", String(this.fastMode));
    tools.fast.setAttribute("aria-disabled", String(!playable));
    tools.hint.setAttribute("aria-disabled", String(!playable || game.hintsLeft <= 0));
    tools.hint.setAttribute("aria-label", t("su.hint.aria", { left: game.hintsLeft }));
    this.hintLeft.textContent = game.hintsLeft > 0 ? String(game.hintsLeft) : "";
  }

  /** The cover over the board while the game is paused or solved. */
  renderOverlay() {
    const { game } = this;
    this.overlay.hidden = !this.paused && !game.solved;
    if (this.overlay.hidden) return;
    if (game.solved) {
      const values = { time: formatClock(game.elapsed), errors: game.errors, hints: game.hintsUsed };
      const note = t(game.showErrors ? "su.solved.note" : "su.solved.noteHidden", values);
      this.overlayTitle.textContent = t("su.solved.title");
      this.overlayNote.textContent = this.newRecord ? `${note}\n${t("su.solved.record")}` : note;
      this.overlayAction.textContent = t("su.newGame");
    } else {
      this.overlayTitle.textContent = t("su.paused.title");
      this.overlayNote.textContent = "";
      this.overlayAction.textContent = t("game.resume");
    }
    this.overlay.dataset.tone = this.newRecord && game.solved ? "record" : "neutral";
  }

  renderNewGame() {
    for (const chip of this.levelChips) chip.setAttribute("aria-pressed", String(chip.dataset.level === this.pendingLevel));
  }

  // Drawing the history

  renderHistory() {
    const records = this.history.list();
    const stats = computeSudokuStats(records);
    const { clean, withMistakes } = Object.values(stats.levels).reduce(
      (sum, level) => ({ clean: sum.clean + level.clean.count, withMistakes: sum.withMistakes + level.withMistakes.count }),
      { clean: 0, withMistakes: 0 },
    );
    const elements = this.historyElements;
    elements.solved.textContent = String(stats.solved);
    elements.clean.textContent = String(clean);
    elements.mistakes.textContent = String(withMistakes);
    elements.open.textContent = String(stats.inProgress);

    elements.records.replaceChildren(...SUDOKU_DIFFICULTIES.map((level) => this.recordRow(level, stats.levels[level])));
    this.renderGames(records);

    const hasGames = records.length > 0;
    elements.export.disabled = !hasGames;
    elements.clear.disabled = !hasGames;
    elements.import.disabled = !this.history.isAvailable;
    elements.note.textContent = t(this.history.isAvailable ? "suh.noteAvailable" : "suh.noteUnavailable");
  }

  /** The best times of a level, with and without mistakes. */
  recordRow(level, { clean, withMistakes }) {
    const time = (category) => (category.best === null ? "—" : formatClock(category.best));
    const meta = make("span", "su-record-meta");
    meta.append(make("span", "", t("suh.record.clean", { time: time(clean) })), make("span", "", t("suh.record.mistakes", { time: time(withMistakes) })));
    const row = make("li", "xo-level-row");
    row.append(make("span", "", t(`su.level.${level}`)), meta);
    return row;
  }

  /** The newest games, grouped by the day they were started. */
  renderGames(records) {
    const { list, empty, "list-note": note } = this.historyElements;
    const newestFirst = [...records].reverse().slice(0, MAX_LISTED_GAMES);
    const items = [];
    let day = null;
    for (const record of newestFirst) {
      const recordDay = formatDay(record.startedAt);
      if (recordDay !== day) {
        day = recordDay;
        items.push(make("li", "su-day", day));
      }
      items.push(this.gameRow(record));
    }
    list.replaceChildren(...items);
    list.hidden = records.length === 0;
    empty.textContent = t("suh.empty");
    empty.hidden = records.length > 0;

    const hasMore = records.length > newestFirst.length;
    note.hidden = !hasMore;
    if (hasMore) note.textContent = t("suh.latest", { shown: newestFirst.length, total: records.length });
  }

  /** One game of the history: a picture of the board, what it was, when, and whether it is solved. Pressing it opens the game. */
  gameRow(record) {
    const solved = isSolvedRecord(record);
    const mini = make("div", "su-mini");
    mini.setAttribute("aria-hidden", "true");
    for (let cell = 0; cell < SUDOKU_CELLS; cell += 1) {
      const dot = make("i");
      if (record.puzzle[cell] !== "0") dot.dataset.kind = "given";
      else if (record.values[cell] !== "0") dot.dataset.kind = "value";
      mini.append(dot);
    }

    const level = t(`su.level.${record.difficulty}`);
    const details = record.showErrors ? t("suh.row.details", { errors: record.errors, hints: record.hints }) : t("suh.row.detailsHidden", { hints: record.hints });
    const info = make("div", "xo-game-info");
    info.append(make("span", "xo-game-setup", `${level} · ${formatClock(record.elapsed)}`), make("span", "xo-game-date", details), make("span", "xo-game-date", formatMatchDate(record.startedAt)));

    const badge = make("span", "xo-badge", t(solved ? "suh.badge.solved" : "suh.badge.open"));
    badge.dataset.tone = solved ? "win" : "draw";

    const button = make("button");
    button.type = "button";
    button.setAttribute("aria-label", t("suh.row.aria", { level, state: badge.textContent }));
    button.append(mini, info, badge);
    button.addEventListener("click", () => this.openGame(record));

    const row = make("li", "xo-game-row su-game-row");
    row.append(button);
    return row;
  }
}
