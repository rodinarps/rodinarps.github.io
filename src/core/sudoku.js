/*
 * Sudoku: the board, the solver and the generator of puzzles. No page code, so it is tested on its own
 * (tests/sudoku.test.js).
 *
 * A board is an array of 81 numbers, row by row: 0 is an empty cell, 1 to 9 a digit. A puzzle is solved when every
 * row, every column and every 3 by 3 box has the digits 1 to 9 once. A good puzzle has exactly one solution, so it can
 * be solved by thinking alone; the generator makes sure of that.
 */

export const SUDOKU_SIZE = 9;
export const SUDOKU_CELLS = SUDOKU_SIZE * SUDOKU_SIZE;
const BOX_SIZE = 3;
const ALL_DIGITS = (1 << SUDOKU_SIZE) - 1; // the bits 0 to 8, one for each digit

export const SUDOKU_DIFFICULTIES = ["easy", "medium", "hard", "expert"];

/**
 * How many digits a puzzle of each level starts with: the fewer the givens, the harder the puzzle. The generator
 * removes digits one by one while the solution stays the only one, so a level is reached when no more can be removed
 * (an expert puzzle sometimes keeps one or two digits more than this).
 */
export const SUDOKU_CLUES = { easy: 42, medium: 35, hard: 29, expert: 24 };

/**
 * The most search steps the solver spends on one question while a puzzle is made. A digit that would make the puzzle
 * too hard to check in that time is simply kept, so making a puzzle never takes more than a moment.
 */
const GENERATION_STEP_BUDGET = 40_000;

export const rowOf = (cell) => Math.floor(cell / SUDOKU_SIZE);
export const columnOf = (cell) => cell % SUDOKU_SIZE;
export const boxOf = (cell) => Math.floor(rowOf(cell) / BOX_SIZE) * BOX_SIZE + Math.floor(columnOf(cell) / BOX_SIZE);

/** The cells of every row, every column and every box: the 27 groups that must hold the digits 1 to 9. */
export const UNITS = {
  row: Array.from({ length: SUDOKU_SIZE }, (_, row) => Array.from({ length: SUDOKU_SIZE }, (_, column) => row * SUDOKU_SIZE + column)),
  column: Array.from({ length: SUDOKU_SIZE }, (_, column) => Array.from({ length: SUDOKU_SIZE }, (_, row) => row * SUDOKU_SIZE + column)),
  box: Array.from({ length: SUDOKU_SIZE }, (_, box) => {
    const firstRow = Math.floor(box / BOX_SIZE) * BOX_SIZE;
    const firstColumn = (box % BOX_SIZE) * BOX_SIZE;
    return Array.from({ length: SUDOKU_SIZE }, (_, index) => (firstRow + Math.floor(index / BOX_SIZE)) * SUDOKU_SIZE + firstColumn + (index % BOX_SIZE));
  }),
};

/** The 20 cells that share a row, a column or a box with each cell: what a digit in that cell rules out. */
export const PEERS = Array.from({ length: SUDOKU_CELLS }, (_, cell) => {
  const peers = new Set([...UNITS.row[rowOf(cell)], ...UNITS.column[columnOf(cell)], ...UNITS.box[boxOf(cell)]]);
  peers.delete(cell);
  return [...peers];
});

const bitOf = (digit) => 1 << (digit - 1);

function countBits(mask) {
  let count = 0;
  for (let rest = mask; rest !== 0; rest &= rest - 1) count += 1;
  return count;
}

/** The digits in a mask of bits, lowest first. */
export function digitsOf(mask) {
  const digits = [];
  for (let digit = 1; digit <= SUDOKU_SIZE; digit += 1) if (mask & bitOf(digit)) digits.push(digit);
  return digits;
}

export function emptyBoard() {
  return new Array(SUDOKU_CELLS).fill(0);
}

/** Whether a value is a board: 81 numbers from 0 to 9. */
export function isBoard(value) {
  return Array.isArray(value) && value.length === SUDOKU_CELLS && value.every((digit) => Number.isInteger(digit) && digit >= 0 && digit <= SUDOKU_SIZE);
}

/**
 * Searches for solutions of a board by trying digits in the cell that has the fewest left (the cell that is most
 * likely to fail early, which keeps the search short). Stops after `limit` solutions, or after `maxSteps` steps.
 * Returns `{ count, first, complete }`: how many solutions were found, the first of them, and whether the search
 * ended by itself (false: it was cut short by the step budget).
 */
function search(board, { limit, maxSteps = Infinity, random = null }) {
  const grid = [...board];
  const rows = new Array(SUDOKU_SIZE).fill(0);
  const columns = new Array(SUDOKU_SIZE).fill(0);
  const boxes = new Array(SUDOKU_SIZE).fill(0);
  for (let cell = 0; cell < SUDOKU_CELLS; cell += 1) {
    if (grid[cell] === 0) continue;
    const bit = bitOf(grid[cell]);
    if (rows[rowOf(cell)] & bit || columns[columnOf(cell)] & bit || boxes[boxOf(cell)] & bit) return { count: 0, first: null, complete: true }; // a digit twice in a unit
    rows[rowOf(cell)] |= bit;
    columns[columnOf(cell)] |= bit;
    boxes[boxOf(cell)] |= bit;
  }

  const found = { count: 0, first: null, steps: 0, complete: true };

  function visit() {
    let bestCell = -1;
    let bestMask = 0;
    let bestCount = SUDOKU_SIZE + 1;
    for (let cell = 0; cell < SUDOKU_CELLS; cell += 1) {
      if (grid[cell] !== 0) continue;
      const mask = ~(rows[rowOf(cell)] | columns[columnOf(cell)] | boxes[boxOf(cell)]) & ALL_DIGITS;
      const count = countBits(mask);
      if (count < bestCount) {
        bestCell = cell;
        bestMask = mask;
        bestCount = count;
        if (count <= 1) break;
      }
    }

    if (bestCell === -1) {
      found.count += 1;
      found.first ??= [...grid];
      return found.count >= limit;
    }
    if (bestCount === 0) return false;
    found.steps += 1;
    if (found.steps > maxSteps) {
      found.complete = false;
      return true;
    }

    const digits = digitsOf(bestMask);
    if (random) shuffle(digits, random);
    const row = rowOf(bestCell);
    const column = columnOf(bestCell);
    const box = boxOf(bestCell);
    for (const digit of digits) {
      const bit = bitOf(digit);
      grid[bestCell] = digit;
      rows[row] |= bit;
      columns[column] |= bit;
      boxes[box] |= bit;
      const stop = visit();
      grid[bestCell] = 0;
      rows[row] &= ~bit;
      columns[column] &= ~bit;
      boxes[box] &= ~bit;
      if (stop) return true;
    }
    return false;
  }

  visit();
  return { count: found.count, first: found.first, complete: found.complete };
}

/** Fisher-Yates, in place. */
function shuffle(items, random) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

/** The solution of a board, or `null` if it has none. If it has several, one of them. */
export function solve(board) {
  return search(board, { limit: 1 }).first;
}

/** How many solutions a board has, counted up to `limit` (2 is enough to tell "exactly one" from "several"). */
export function countSolutions(board, limit = 2) {
  return search(board, { limit }).count;
}

/** A full, valid board with the digits in a random order. */
export function randomSolution(random = Math.random) {
  return search(emptyBoard(), { limit: 1, random }).first;
}

/**
 * Makes a puzzle of a level, with its solution. The puzzle starts as a full board; its cells are visited in a random
 * order, and a digit is taken out whenever the puzzle still has exactly one solution without it, until the level's
 * number of givens is reached or no digit can go.
 */
export function generatePuzzle(difficulty, random = Math.random) {
  if (!SUDOKU_DIFFICULTIES.includes(difficulty)) throw new Error(`Unknown difficulty: ${difficulty}`);
  const solution = randomSolution(random);
  const puzzle = [...solution];
  const order = shuffle(Array.from({ length: SUDOKU_CELLS }, (_, cell) => cell), random);
  let clues = SUDOKU_CELLS;

  for (const cell of order) {
    if (clues <= SUDOKU_CLUES[difficulty]) break;
    const digit = puzzle[cell];
    puzzle[cell] = 0;
    const { count, complete } = search(puzzle, { limit: 2, maxSteps: GENERATION_STEP_BUDGET });
    if (count === 1 && complete) clues -= 1;
    else puzzle[cell] = digit;
  }
  return { puzzle, solution };
}
