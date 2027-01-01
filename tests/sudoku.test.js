import { describe, expect, it } from "vitest";
import {
  PEERS, SUDOKU_CELLS, SUDOKU_CLUES, SUDOKU_DIFFICULTIES, UNITS, boxOf, columnOf, countSolutions, digitsOf, emptyBoard, generatePuzzle, isBoard,
  randomSolution, rowOf, solve,
} from "../src/core/sudoku.js";
import { PUZZLE, PUZZLE_TEXT, SOLUTION, seeded } from "./sudokuFixtures.js";

const isValidSolution = (board) =>
  Object.values(UNITS).every((units) => units.every((cells) => new Set(cells.map((cell) => board[cell])).size === 9 && cells.every((cell) => board[cell] >= 1 && board[cell] <= 9)));

describe("the shape of the board", () => {
  it("tells the row, the column and the box of a cell", () => {
    expect([rowOf(0), columnOf(0), boxOf(0)]).toEqual([0, 0, 0]);
    expect([rowOf(40), columnOf(40), boxOf(40)]).toEqual([4, 4, 4]);
    expect([rowOf(80), columnOf(80), boxOf(80)]).toEqual([8, 8, 8]);
    expect([rowOf(26), columnOf(26), boxOf(26)]).toEqual([2, 8, 2]);
    expect([rowOf(57), columnOf(57), boxOf(57)]).toEqual([6, 3, 7]);
  });

  it("has 27 groups of nine cells, and every cell is in exactly three of them", () => {
    const groups = Object.values(UNITS).flat();
    expect(groups).toHaveLength(27);
    for (const cells of groups) expect(new Set(cells).size).toBe(9);
    const counts = new Array(SUDOKU_CELLS).fill(0);
    for (const cell of groups.flat()) counts[cell] += 1;
    expect(new Set(counts)).toEqual(new Set([3]));
  });

  it("gives every cell 20 peers, and being a peer goes both ways", () => {
    for (let cell = 0; cell < SUDOKU_CELLS; cell += 1) {
      expect(PEERS[cell], String(cell)).toHaveLength(20);
      expect(PEERS[cell]).not.toContain(cell);
      for (const peer of PEERS[cell]) expect(PEERS[peer]).toContain(cell);
    }
  });

  it("lists the digits of a mask of bits", () => {
    expect(digitsOf(0)).toEqual([]);
    expect(digitsOf(0b100000101)).toEqual([1, 3, 9]);
    expect(digitsOf(0b111111111)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("knows what a board is", () => {
    expect(isBoard(emptyBoard())).toBe(true);
    expect(isBoard(PUZZLE)).toBe(true);
    expect(isBoard(PUZZLE.slice(1))).toBe(false);
    expect(isBoard([...PUZZLE.slice(1), 10])).toBe(false);
    expect(isBoard([...PUZZLE.slice(1), 1.5])).toBe(false);
    expect(isBoard("0".repeat(81))).toBe(false);
  });
});

describe("the solver", () => {
  it("solves a known puzzle, and finds that its solution is the only one", () => {
    expect(solve(PUZZLE)).toEqual(SOLUTION);
    expect(countSolutions(PUZZLE)).toBe(1);
  });

  it("counts several solutions when the puzzle has too few digits, and stops at the limit", () => {
    const loose = [...PUZZLE];
    for (let cell = 0; cell < 30; cell += 1) loose[cell] = 0;
    expect(countSolutions(loose)).toBe(2);
    expect(countSolutions(loose, 5)).toBe(5);
    expect(isValidSolution(solve(emptyBoard()))).toBe(true);
  });

  it("finds no solution when a digit is twice in a row, a column or a box, or when a cell has no digit left", () => {
    const twiceInRow = [...PUZZLE];
    twiceInRow[2] = 5; // 5 is already at the start of the row
    expect(solve(twiceInRow)).toBeNull();
    expect(countSolutions(twiceInRow)).toBe(0);

    const twiceInColumn = emptyBoard();
    twiceInColumn[0] = 7;
    twiceInColumn[72] = 7;
    expect(solve(twiceInColumn)).toBeNull();

    const twiceInBox = emptyBoard();
    twiceInBox[0] = 4;
    twiceInBox[20] = 4;
    expect(solve(twiceInBox)).toBeNull();

    // No cell is repeated, but the first cell can take no digit: 1 to 8 are in its row and 9 in its column.
    const stuck = emptyBoard();
    for (let digit = 1; digit <= 8; digit += 1) stuck[digit] = digit;
    stuck[9] = 9;
    expect(solve(stuck)).toBeNull();
  });

  it("does not change the board it is given", () => {
    const copy = [...PUZZLE];
    solve(PUZZLE);
    countSolutions(PUZZLE);
    expect(PUZZLE).toEqual(copy);
  });
});

describe("making puzzles", () => {
  it("makes a valid full board, and the same one for the same seed", () => {
    const first = randomSolution(seeded(7));
    expect(isValidSolution(first)).toBe(true);
    expect(randomSolution(seeded(7))).toEqual(first);
    expect(randomSolution(seeded(8))).not.toEqual(first);
  });

  for (const level of SUDOKU_DIFFICULTIES) {
    it(`makes a ${level} puzzle with one solution, and gives its solution`, () => {
      for (const seed of [1, 2, 3]) {
        const { puzzle, solution } = generatePuzzle(level, seeded(seed));
        expect(isValidSolution(solution)).toBe(true);
        puzzle.forEach((digit, cell) => {
          if (digit !== 0) expect(digit).toBe(solution[cell]);
        });
        expect(countSolutions(puzzle)).toBe(1);
        expect(solve(puzzle)).toEqual(solution);
        const clues = puzzle.filter((digit) => digit !== 0).length;
        expect(clues).toBeGreaterThanOrEqual(SUDOKU_CLUES[level]);
        expect(clues).toBeLessThanOrEqual(SUDOKU_CLUES[level] + 3);
      }
    });
  }

  it("makes harder puzzles with fewer givens", () => {
    const clues = SUDOKU_DIFFICULTIES.map((level) => SUDOKU_CLUES[level]);
    expect([...clues].sort((first, second) => second - first)).toEqual(clues);
    expect(new Set(clues).size).toBe(clues.length);
  });

  it("makes the same puzzle for the same seed, and refuses a level that does not exist", () => {
    expect(generatePuzzle("hard", seeded(5))).toEqual(generatePuzzle("hard", seeded(5)));
    expect(() => generatePuzzle("impossible")).toThrow("Unknown difficulty");
  });

  it("is quick enough to be made while the player waits, at every level", () => {
    for (const level of SUDOKU_DIFFICULTIES) {
      const started = performance.now();
      for (const seed of [11, 12, 13, 14]) generatePuzzle(level, seeded(seed));
      expect(performance.now() - started, level).toBeLessThan(4000);
    }
  });

  it("keeps the text of the fixture in step with its board", () => {
    expect(PUZZLE_TEXT).toHaveLength(81);
    expect(PUZZLE.join("")).toBe(PUZZLE_TEXT);
  });
});
