import { xoEndCues, xoMarkCue } from "../core/sounds.js";
import { XoGame } from "../core/xo.js";
import { computeXoStats, createXoRecord, xoRecordBoard, xoRecordOutcome } from "../core/xoRecord.js";
import { t } from "../i18n/index.js";
import { formatXoBackupFileName } from "./format.js";
import { xoImportErrorMessage } from "./messages.js";
import { NotebookScreen } from "./notebookScreen.js";
import { setCellMark } from "./xoMarks.js";

/** What tells the classic X-O page from the other notebook pages (see `NotebookKind`). */
const XO_KIND = {
  prefix: "xo",
  historyPrefix: "xoh",
  openerId: "open-xo",
  clearConfirmKey: "xoh.confirmClear",
  createRecord: createXoRecord,
  computeStats: computeXoStats,
  backupFileName: formatXoBackupFileName,
  importErrorMessage: xoImportErrorMessage,
};

/** The classic X-O page: nine cells, three in a row to win. */
export class XoScreen extends NotebookScreen {
  cells = [...this.screen.querySelectorAll(".xo-cell")];

  constructor({ random = Math.random, ...options }) {
    super(XO_KIND, { ...options, createGame: (settings) => new XoGame({ ...settings, random }) });
  }

  /** The mark, and the ending of the round if the move ended it. */
  moveCues(result) {
    const cues = [xoMarkCue(result.mark)];
    if (result.finished) cues.push(...xoEndCues(this.game.outcome()));
    return cues;
  }

  turnLine() {
    const { game } = this;
    if (game.opponent === "human") return { text: t("xo.status.turn", { mark: game.turn.toUpperCase() }), tone: "neutral" };
    return { text: t(game.isAiTurn() ? "xo.status.computerTurn" : "xo.status.yourTurn"), tone: "neutral" };
  }

  renderBoard(locked) {
    this.cells.forEach((cell, index) => this.renderCell(cell, index, locked));
  }

  renderCell(cell, index, locked) {
    const mark = this.game.board[index];
    setCellMark(cell, mark);
    const state = mark ? mark.toUpperCase() : t("xo.cell.empty");
    cell.setAttribute("aria-label", t("xo.cell", { row: Math.floor(index / 3) + 1, col: (index % 3) + 1, state }));
    // aria-disabled, not disabled: the button stays focusable, and pressing it answers with the refusal sound.
    cell.setAttribute("aria-disabled", String(mark !== null || locked));
  }

  roundView(record) {
    return { cells: xoRecordBoard(record), outcome: xoRecordOutcome(record) };
  }
}
