import { MAX_SUDOKU_HINTS, SUDOKU_RECORD_VERSION, boardToText, textToBoard } from "./sudokuRecord.js";
import { PEERS, SUDOKU_CELLS, SUDOKU_SIZE, UNITS, boxOf, columnOf, digitsOf, generatePuzzle, rowOf, solve } from "./sudoku.js";
import { generateMatchId } from "./record.js";

export { MAX_SUDOKU_HINTS };

const bitOf = (digit) => 1 << (digit - 1);
const REFUSED = Object.freeze({ ok: false });

/**
 * One game of Sudoku: the puzzle, what the player has written (digits and pencil notes), the mistakes, the hints and the
 * time. It knows the rules and nothing of the page: the screen asks it to do things and shows what it answers.
 *
 * Every method that changes the board answers `{ ok: false }` when it refuses (the game is solved, the cell is a given,
 * nothing to do) and `{ ok: true, ... }` otherwise, with what the screen needs to know to react (to make a sound, say).
 * Mistakes are counted only when the game shows them: a game that hides them keeps `errors` at zero, so the count
 * never tells the player something that the board does not.
 */
export class SudokuGame {
  /** What changes can be taken back: each entry holds the cells that the change touched, as they were before it. */
  #undoStack = [];
  #now;
  #random;

  /**
   * Use `SudokuGame.create` for a new game and `SudokuGame.restore` for a saved one.
   * @param {object} data The fields of the game (see `toRecord`).
   * @param {{ now?: () => Date, random?: () => number }} [options]
   */
  constructor(data, { now = () => new Date(), random = Math.random } = {}) {
    this.id = data.id;
    this.difficulty = data.difficulty;
    this.showErrors = data.showErrors;
    this.puzzle = data.puzzle;
    this.solution = data.solution;
    this.values = [...data.values];
    this.notes = [...data.notes];
    this.errors = data.errors;
    this.hintsUsed = data.hintsUsed;
    this.elapsed = data.elapsed;
    this.startedAt = data.startedAt;
    this.finishedAt = data.finishedAt;
    this.#now = now;
    this.#random = random;
  }

  /** A new game of a level. */
  static create(difficulty, { showErrors = true, now = () => new Date(), random = Math.random } = {}) {
    const { puzzle, solution } = generatePuzzle(difficulty, random);
    const startedAt = now().toISOString();
    return new SudokuGame(
      { id: generateMatchId(), difficulty, showErrors, puzzle, solution, values: puzzle, notes: new Array(SUDOKU_CELLS).fill(0), errors: 0, hintsUsed: 0, elapsed: 0, startedAt, finishedAt: null },
      { now, random },
    );
  }

  /** A saved game, or `null` if its puzzle has no solution (the data was damaged; see `isSudokuRecord`). */
  static restore(record, { now = () => new Date(), random = Math.random } = {}) {
    const puzzle = textToBoard(record.puzzle);
    const solution = solve(puzzle);
    if (solution === null) return null;
    return new SudokuGame(
      {
        id: record.id, difficulty: record.difficulty, showErrors: record.showErrors, puzzle, solution, values: textToBoard(record.values),
        notes: record.notes, errors: record.errors, hintsUsed: record.hints, elapsed: record.elapsed, startedAt: record.startedAt, finishedAt: record.finishedAt,
      },
      { now, random },
    );
  }

  /** What is saved of the game (see sudokuRecord.js). */
  toRecord() {
    return {
      version: SUDOKU_RECORD_VERSION,
      id: this.id,
      difficulty: this.difficulty,
      showErrors: this.showErrors,
      startedAt: this.startedAt,
      updatedAt: this.#now().toISOString(),
      finishedAt: this.finishedAt,
      elapsed: this.elapsed,
      errors: this.errors,
      hints: this.hintsUsed,
      puzzle: boardToText(this.puzzle),
      values: boardToText(this.values),
      notes: [...this.notes],
    };
  }

  get solved() {
    return this.finishedAt !== null;
  }

  get hintsLeft() {
    return MAX_SUDOKU_HINTS - this.hintsUsed;
  }

  get canUndo() {
    return !this.solved && this.#undoStack.length > 0;
  }

  isGiven(cell) {
    return this.puzzle[cell] !== 0;
  }

  /** Whether the cell can be written in: not a given, and the game is not over. */
  isEditable(cell) {
    return !this.solved && !this.isGiven(cell);
  }

  /** Whether the cell holds a wrong digit that the game shows as a mistake (it shows them only if it was started so). */
  isMistake(cell) {
    return this.showErrors && !this.isGiven(cell) && this.values[cell] !== 0 && this.values[cell] !== this.solution[cell];
  }

  /** How many of a digit are still to be placed: nine, less the ones on the board (a wrong one counts as placed). */
  remaining(digit) {
    return Math.max(0, SUDOKU_SIZE - this.values.filter((value) => value === digit).length);
  }

  /** One second of play. */
  tick() {
    if (!this.solved) this.elapsed += 1;
  }

  /** Writes a digit in a cell, in place of what was there. */
  enter(cell, digit) {
    if (!this.isEditable(cell)) return REFUSED;
    if (this.values[cell] === digit) return { ok: true, changed: false };
    return this.#write(cell, digit);
  }

  /** Turns a pencil note on or off in an empty cell. */
  toggleNote(cell, digit) {
    if (!this.isEditable(cell) || this.values[cell] !== 0) return REFUSED;
    this.#remember([cell]);
    this.notes[cell] ^= bitOf(digit);
    return { ok: true, on: (this.notes[cell] & bitOf(digit)) !== 0 };
  }

  /** Empties a cell: its digit and its notes. */
  erase(cell) {
    if (!this.isEditable(cell)) return REFUSED;
    if (this.values[cell] === 0 && this.notes[cell] === 0) return { ok: true, changed: false };
    this.#remember([cell]);
    this.values[cell] = 0;
    this.notes[cell] = 0;
    return { ok: true, changed: true };
  }

  /** Takes back the last change (a digit, a note, an erasing, a hint). Mistakes and hints that were counted stay counted. */
  undo() {
    if (!this.canUndo) return REFUSED;
    const changes = this.#undoStack.pop();
    for (const { cell, value, notes } of changes) {
      this.values[cell] = value;
      this.notes[cell] = notes;
    }
    return { ok: true, cell: changes[0].cell };
  }

  /**
   * Fills a cell with its right digit. The cell asked for is used if it can be helped (it is not a given and not right
   * yet); otherwise a random one that can. A hint is spent for it, and stays spent when it is erased or undone.
   */
  hint(preferredCell = null) {
    if (this.solved || this.hintsLeft <= 0) return REFUSED;
    const needsHelp = (cell) => !this.isGiven(cell) && this.values[cell] !== this.solution[cell];
    const candidates = Array.from({ length: SUDOKU_CELLS }, (_, cell) => cell).filter(needsHelp);
    if (candidates.length === 0) return REFUSED;

    const cell = preferredCell !== null && needsHelp(preferredCell) ? preferredCell : candidates[Math.floor(this.#random() * candidates.length)];
    this.hintsUsed += 1;
    return { ...this.#write(cell, this.solution[cell]), cell };
  }

  /** The digits written as notes in a cell. */
  notesOf(cell) {
    return digitsOf(this.notes[cell]);
  }

  /** Writes a digit: the cell's notes go, and so does the digit from the notes of the cells that see it (right or not). */
  #write(cell, digit) {
    const touched = [cell, ...PEERS[cell].filter((peer) => this.notes[peer] & bitOf(digit))];
    this.#remember(touched);
    this.values[cell] = digit;
    this.notes[cell] = 0;
    for (const peer of PEERS[cell]) this.notes[peer] &= ~bitOf(digit);

    const correct = digit === this.solution[cell];
    if (!correct && this.showErrors) this.errors += 1;
    const completed = correct ? this.#completedUnits(cell) : [];
    const solved = this.values.every((value, index) => value === this.solution[index]);
    if (solved) this.finishedAt = this.#now().toISOString();
    return { ok: true, changed: true, correct, completed, solved };
  }

  /** Which of the row, the column and the box of a cell are now complete and right (the cell just made them so). */
  #completedUnits(cell) {
    const units = { row: UNITS.row[rowOf(cell)], column: UNITS.column[columnOf(cell)], box: UNITS.box[boxOf(cell)] };
    return Object.entries(units)
      .filter(([, cells]) => cells.every((member) => this.values[member] === this.solution[member]))
      .map(([kind]) => kind);
  }

  #remember(cells) {
    this.#undoStack.push(cells.map((cell) => ({ cell, value: this.values[cell], notes: this.notes[cell] })));
  }
}
