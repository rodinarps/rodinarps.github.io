import { MAX_RECORD_ID_LENGTH } from "./constants.js";
import { SUDOKU_CELLS, SUDOKU_DIFFICULTIES, SUDOKU_SIZE } from "./sudoku.js";

/*
 * What is saved of a game of Sudoku, and what the numbers of the history are made of. Unlike a round of X-O, a game
 * is saved while it is still being played (so it can be taken up again), and changes until it is solved.
 */

export const SUDOKU_RECORD_VERSION = 1;

/** The most hints a game may use. */
export const MAX_SUDOKU_HINTS = 3;

/** The longest a game may have been played, in seconds: a hundred days. Beyond that the data is not believable. */
const MAX_ELAPSED_SECONDS = 100 * 24 * 3600;
const MAX_ERRORS = 9999;
const BOARD_TEXT = new RegExp(`^[0-9]{${SUDOKU_CELLS}}$`);
const ALL_NOTES = (1 << SUDOKU_SIZE) - 1;

/** A board as text: 81 characters, "0" for an empty cell. */
export const boardToText = (board) => board.join("");

/** The board a text stands for (the text must be 81 digits). */
export const textToBoard = (text) => Array.from(text, Number);

const isCount = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
const isDate = (value) => typeof value === "string" && !Number.isNaN(Date.parse(value));

/**
 * Runtime check for data read from storage or an imported file: it can be old, damaged or edited by hand. It checks
 * the shape of the record, cheaply (this runs for every record each time the history is listed); that the puzzle can
 * be solved is checked when the game is opened.
 */
export function isSudokuRecord(value) {
  if (typeof value !== "object" || value === null) return false;
  if (value.version !== SUDOKU_RECORD_VERSION) return false;
  if (typeof value.id !== "string" || value.id.length === 0 || value.id.length > MAX_RECORD_ID_LENGTH) return false;
  if (!SUDOKU_DIFFICULTIES.includes(value.difficulty) || typeof value.showErrors !== "boolean") return false;
  if (!isDate(value.startedAt) || !isDate(value.updatedAt) || (value.finishedAt !== null && !isDate(value.finishedAt))) return false;
  if (!isCount(value.elapsed, MAX_ELAPSED_SECONDS) || !isCount(value.errors, MAX_ERRORS) || !isCount(value.hints, MAX_SUDOKU_HINTS)) return false;
  if (typeof value.puzzle !== "string" || !BOARD_TEXT.test(value.puzzle) || typeof value.values !== "string" || !BOARD_TEXT.test(value.values)) return false;
  if (!Array.isArray(value.notes) || value.notes.length !== SUDOKU_CELLS) return false;

  for (let cell = 0; cell < SUDOKU_CELLS; cell += 1) {
    if (value.puzzle[cell] !== "0" && value.values[cell] !== value.puzzle[cell]) return false; // a given was changed
    if (!isCount(value.notes[cell], ALL_NOTES) || (value.values[cell] !== "0" && value.notes[cell] !== 0)) return false;
  }
  return true;
}

/** Whether a game was solved (it has a finishing date). */
export const isSolvedRecord = (record) => record.finishedAt !== null;

/** Whether a solved game counts as played without mistakes (see the rules of the records). */
export const isCleanRecord = (record) => record.errors === 0;

/**
 * The numbers of the history and the records:
 * - `solved` and `inProgress`: how many games of each kind there are;
 * - `levels[level]`: for each level, the games solved without mistakes and with mistakes, each with how many there
 *   are and the best time among them (`null` while there is none).
 * A game that hides its mistakes never counts any, so it counts as played without mistakes.
 */
export function computeSudokuStats(records) {
  const category = () => ({ count: 0, best: null });
  const levels = Object.fromEntries(SUDOKU_DIFFICULTIES.map((level) => [level, { clean: category(), withMistakes: category() }]));
  let solved = 0;

  for (const record of records) {
    if (!isSolvedRecord(record)) continue;
    solved += 1;
    const entry = levels[record.difficulty][isCleanRecord(record) ? "clean" : "withMistakes"];
    entry.count += 1;
    entry.best = entry.best === null ? record.elapsed : Math.min(entry.best, record.elapsed);
  }
  return { solved, inProgress: records.length - solved, levels };
}

/**
 * The best time that a game that was just solved has beaten, for the message "a new record": the best time of the
 * games of its level and category before it, or `null` if there was none (the first game of a category is a record).
 */
export function previousBest(records, solvedRecord) {
  const others = records.filter((record) => record.id !== solvedRecord.id);
  const { levels } = computeSudokuStats(others);
  return levels[solvedRecord.difficulty][isCleanRecord(solvedRecord) ? "clean" : "withMistakes"].best;
}
