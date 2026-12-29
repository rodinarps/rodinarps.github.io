import { ultimateMoveCues } from "../core/sounds.js";
import { UltimateGame } from "../core/ultimate.js";
import { legalMoves } from "../core/ultimatePosition.js";
import { computeUltimateStats, createUltimateRecord, ultimateRecordOutcome, ultimateRecordOwners } from "../core/ultimateRecord.js";
import { t } from "../i18n/index.js";
import { make, requireElement } from "./dom.js";
import { formatUltimateBackupFileName } from "./format.js";
import { ultimateImportErrorMessage } from "./messages.js";
import { NotebookScreen } from "./notebookScreen.js";
import { createMark, setCellMark } from "./xoMarks.js";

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

/** What tells the Ultimate page from the other notebook pages (see `NotebookKind`). */
const ULTIMATE_KIND = {
  prefix: "ux",
  historyPrefix: "uxh",
  openerId: "open-ux",
  clearConfirmKey: "uxh.confirmClear",
  createRecord: createUltimateRecord,
  computeStats: computeUltimateStats,
  backupFileName: formatUltimateBackupFileName,
  importErrorMessage: ultimateImportErrorMessage,
};

/**
 * The Ultimate X-O page: the same notebook page as X-O, with a board of nine boards. The rules and the computer are in
 * core/ultimate.js and what is saved in core/ultimateRecord.js; everything it does like X-O is in `NotebookScreen`.
 */
export class UltimateScreen extends NotebookScreen {
  boardsElement = requireElement("#ux-boards");
  /** The small boards (9 elements) and the cells (81 buttons, in the order of their names), built by `buildBoard`. */
  smalls = [];
  cells = [];

  constructor({ random = Math.random, ...options }) {
    super(ULTIMATE_KIND, { ...options, createGame: (settings) => new UltimateGame({ ...settings, random }) });
  }

  /** Draws the lines of the board and builds nine small boards of nine cells each. The cells are real buttons, named in order: board * 9 + cell. */
  buildBoard() {
    requireElement("#ux-lines").innerHTML = boardLinesMarkup();
    this.smalls = Array.from({ length: 9 }, () => {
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

  moveCues(result) {
    return ultimateMoveCues(result.mark, result.boardResult, result.finished ? this.game.outcome() : null);
  }

  turnLine() {
    const { game } = this;
    const forced = game.position.next !== null;
    if (game.opponent === "human") {
      return { text: t(forced ? "ux.status.turnForced" : "ux.status.turnFree", { mark: game.turn.toUpperCase() }), tone: "neutral" };
    }
    if (game.isAiTurn()) return { text: t("xo.status.computerTurn"), tone: "neutral" };
    return { text: t(forced ? "ux.status.yourTurnForced" : "ux.status.yourTurnFree"), tone: "neutral" };
  }

  extraSummary({ smallBoards }) {
    return [t("uxh.summary.boards", { won: smallBoards.won, lost: smallBoards.lost, drawn: smallBoards.drawn })];
  }

  roundView(record) {
    return { cells: ultimateRecordOwners(record), outcome: ultimateRecordOutcome(record) };
  }

  renderBoard(locked) {
    const allowed = locked ? new Set() : new Set(legalMoves(this.game.position));
    this.smalls.forEach((small, board) => this.renderSmallBoard(small, board, locked));
    this.cells.forEach((cell, index) => this.renderCell(cell, index, allowed));
  }

  /** A small board: its name, who owns it (shown by a big mark over it), and whether the next move must be in it. */
  renderSmallBoard(small, board, locked) {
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
    setCellMark(cell, mark);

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
}
