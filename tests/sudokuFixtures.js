import { SudokuGame } from "../src/core/sudokuGame.js";
import { textToBoard } from "../src/core/sudokuRecord.js";

/** A well-known puzzle with exactly one solution, and that solution. */
export const PUZZLE_TEXT = "530070000600195000098000060800060003400803001700020006060000280000419005000080079";
export const SOLUTION_TEXT = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";
export const PUZZLE = textToBoard(PUZZLE_TEXT);
export const SOLUTION = textToBoard(SOLUTION_TEXT);

/** A small seeded random generator (mulberry32), so the tests make the same puzzles every time. */
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The nth cell that is empty in the puzzle, with its right digit and a digit that is wrong for it. */
export function emptyCell(nth = 0) {
  const cells = PUZZLE.map((digit, cell) => (digit === 0 ? cell : -1)).filter((cell) => cell !== -1);
  const cell = cells[nth];
  return { cell, right: SOLUTION[cell], wrong: (SOLUTION[cell] % 9) + 1 };
}

/** A game of the fixture puzzle, with a clock that moves a minute each time it is read. */
export function fixtureGame({ showErrors = true, random = seeded(1) } = {}) {
  let minute = 0;
  const now = () => new Date(Date.UTC(2026, 11, 30, 12, minute++));
  return new SudokuGame(
    {
      id: "game-1", difficulty: "easy", showErrors, puzzle: PUZZLE, solution: SOLUTION, values: PUZZLE, notes: new Array(81).fill(0),
      errors: 0, hintsUsed: 0, elapsed: 0, startedAt: "2026-12-30T12:00:00.000Z", finishedAt: null,
    },
    { now, random },
  );
}
