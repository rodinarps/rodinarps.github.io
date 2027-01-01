import { t } from "../i18n/index.js";
import { HistoryImportError } from "../storage/recordStore.js";

/**
 * What the banner is saying, kept as data (not as finished text) so it can be
 * written again in the other language when the player switches.
 */

export function roundBanner({ playerChoice, aiChoice, result }) {
  switch (result) {
    case "win":
      return {
        message: t("msg.roundWin", {
          winner: t(`choice.${playerChoice}`),
          beats: t(`beats.${playerChoice}`),
          loser: t(`choice.${aiChoice}`),
        }),
        tone: "win",
        icon: "party",
      };
    case "lose":
      return {
        message: t("msg.roundLose", {
          winner: t(`choice.${aiChoice}`),
          beats: t(`beats.${aiChoice}`),
          loser: t(`choice.${playerChoice}`),
        }),
        tone: "lose",
        icon: "skull",
      };
    case "tie":
      return { message: t("msg.roundTie", { move: t(`choice.${playerChoice}`) }), tone: "tie", icon: "handshake" };
  }
}

export function finalBanner(playerScore, aiScore) {
  const score = `${playerScore} — ${aiScore}`;

  if (playerScore === 0 && aiScore === 0) return { message: t("msg.finalNone"), tone: "tie" };
  if (playerScore > aiScore) return { message: t("msg.finalWin", { score }), tone: "win", icon: "trophy" };
  if (aiScore > playerScore) return { message: t("msg.finalLose", { score }), tone: "lose" };
  return { message: t("msg.finalTie", { score }), tone: "tie" };
}

export function buildBanner(state) {
  switch (state.kind) {
    case "welcome":
      return { message: t("msg.welcome"), tone: "neutral" };
    case "chooseMove":
      return { message: t("msg.chooseMove"), tone: "neutral" };
    case "paused":
      return { message: t("msg.paused"), tone: "neutral" };
    case "history":
      return { message: t("history.banner"), tone: "neutral" };
    case "round":
      return roundBanner(state.outcome);
    case "final":
      return finalBanner(state.playerScore, state.aiScore);
  }
}

/** "Imported matches: 4 · 2 already saved · 1 damaged." `doneKey` is the dictionary key of the first part, which names what was imported. */
function summarizeImport({ added, duplicates, invalid }, doneKey) {
  const parts = [t(doneKey, { added })];
  if (duplicates > 0) parts.push(t("import.duplicates", { count: duplicates }));
  if (invalid > 0) parts.push(t("import.invalid", { count: invalid }));
  return `${parts.join(" · ")}.`;
}

/** The text for a backup that could not be imported. `textKeys` gives the dictionary key for each failure code. */
function importFailureMessage(error, textKeys) {
  return error instanceof HistoryImportError ? t(textKeys[error.code]) : t("msg.importFailed");
}

const IMPORT_ERROR_TEXT = {
  "invalid-file": "import.invalidFile",
  "unsupported-version": "import.unsupportedVersion",
  "save-failed": "import.saveFailed",
};

const XO_IMPORT_ERROR_TEXT = {
  "invalid-file": "xoh.import.invalidFile",
  "unsupported-version": "import.unsupportedVersion",
  "save-failed": "xoh.import.saveFailed",
};

/** The result of importing a backup of the rock-paper-scissors history. */
export function importMessage(summary) {
  return summarizeImport(summary, "import.done");
}

export function importErrorMessage(error) {
  return importFailureMessage(error, IMPORT_ERROR_TEXT);
}

/** The same messages for the X-O histories: their rounds are "rounds", not "matches". */
export function xoImportMessage(summary) {
  return summarizeImport(summary, "xoh.import.done");
}

export function xoImportErrorMessage(error) {
  return importFailureMessage(error, XO_IMPORT_ERROR_TEXT);
}

const SUDOKU_IMPORT_ERROR_TEXT = {
  "invalid-file": "suh.import.invalidFile",
  "unsupported-version": "import.unsupportedVersion",
  "save-failed": "suh.import.saveFailed",
};

/** The same messages for the Sudoku history: its records are "games". */
export function sudokuImportMessage(summary) {
  return summarizeImport(summary, "suh.import.done");
}

export function sudokuImportErrorMessage(error) {
  return importFailureMessage(error, SUDOKU_IMPORT_ERROR_TEXT);
}

/** The same for the Ultimate X-O history: only the wording of "this is not a backup of it" is its own. */
export function ultimateImportErrorMessage(error) {
  return error instanceof HistoryImportError && error.code === "invalid-file" ? t("uxh.import.invalidFile") : xoImportErrorMessage(error);
}
