import { xoEndCues, xoMarkCue } from "../core/sounds.js";
import { XO_AI_DELAY_MS, XoGame } from "../core/xo.js";
import { t } from "../i18n/index.js";
import { DelayedAction } from "../utils/timers.js";
import { requireElement } from "./dom.js";
import { SoundToggle } from "./soundToggle.js";
import { createMark } from "./xoMarks.js";

/** How far past the first and last cell of a winning line the pencil goes, in board units (the board is 300 wide). */
const STRIKE_OVERSHOOT = 22;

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
 * The X-O screen: a page of a squared notebook that covers the rest of the app while it is open. The rules and
 * the computer's play are in core/xo.js, and which sound goes with which moment in core/sounds.js; this class
 * connects them to the page.
 */
export class XoScreen {
  screen = requireElement("#xo-screen");
  opener = requireElement("#open-xo");
  shell = requireElement(".app-shell");
  title = requireElement("#xo-title");
  status = requireElement("#xo-status");
  strike = requireElement("#xo-strike-path");
  difficultyGroup = requireElement("#xo-difficulty-group");
  cells = [...this.screen.querySelectorAll(".xo-cell")];
  opponentButtons = [...this.screen.querySelectorAll("[data-opponent]")];
  difficultyButtons = [...this.screen.querySelectorAll("[data-difficulty]")];
  soundToggle = new SoundToggle("#xo-sound-toggle");
  aiTimer = new DelayedAction();
  /** The winning line that is drawn on the board now, so a redraw for a new language does not restart its animation. */
  drawnLine = null;

  game;
  sound;
  random;

  constructor({ sound, random = Math.random }) {
    this.sound = sound;
    this.random = random;
    this.game = new XoGame({ opponent: "ai", difficulty: "medium", random });
  }

  get isOpen() {
    return !this.screen.hidden;
  }

  bind({ onToggleSound }) {
    this.opener.addEventListener("click", () => this.open());
    requireElement("#xo-back").addEventListener("click", () => this.close());
    requireElement("#xo-home").addEventListener("click", () => this.close());
    requireElement("#xo-new-round").addEventListener("click", () => this.newRound());
    this.soundToggle.bind(onToggleSound);

    for (const button of this.opponentButtons) button.addEventListener("click", () => this.setOpponent(button.dataset.opponent));
    for (const button of this.difficultyButtons) button.addEventListener("click", () => this.setDifficulty(button.dataset.difficulty));
    this.cells.forEach((cell, index) => cell.addEventListener("click", () => this.onCell(index)));
    this.screen.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.close();
    });
    this.render();
  }

  // Opening and closing

  open() {
    if (this.isOpen) return;
    this.sound.stopAll();
    this.sound.play("xo-new"); // a page is turned
    this.screen.hidden = false;
    this.shell.inert = true; // nothing behind the page can be reached by keyboard or screen reader while it is open
    document.body.classList.add("xo-open");
    this.screen.scrollTop = 0;
    this.render();
    this.title.focus();
    this.scheduleAi();
  }

  close() {
    this.aiTimer.cancel();
    this.screen.hidden = true;
    this.shell.inert = false;
    document.body.classList.remove("xo-open");
    this.sound.stopAll();
    this.sound.play("xo-tap");
    this.opener.focus({ preventScroll: true });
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
    this.sound.playSequence(cues);
    this.render();
    if (!result.finished) this.scheduleAi();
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

  // Drawing the screen

  refreshLanguage() {
    this.render();
  }

  renderSound(enabled) {
    this.soundToggle.render(enabled);
  }

  render() {
    const { game } = this;
    const againstComputer = game.opponent === "ai";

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
}
