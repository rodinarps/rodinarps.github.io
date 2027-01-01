import { describe, expect, it } from "vitest";
import { MAX_SUDOKU_HINTS, boardToText, computeSudokuStats, isSolvedRecord, isSudokuRecord, previousBest, textToBoard } from "../src/core/sudokuRecord.js";
import { PUZZLE, PUZZLE_TEXT, SOLUTION_TEXT, fixtureGame } from "./sudokuFixtures.js";

const record = (overrides = {}) => ({ ...fixtureGame().toRecord(), ...overrides });
const solved = (id, difficulty, elapsed, errors) => record({ id, difficulty, elapsed, errors, values: SOLUTION_TEXT, notes: new Array(81).fill(0), finishedAt: "2026-12-30T13:00:00.000Z" });

describe("the text of a board", () => {
  it("turns a board into 81 characters and back", () => {
    expect(boardToText(PUZZLE)).toBe(PUZZLE_TEXT);
    expect(textToBoard(PUZZLE_TEXT)).toEqual(PUZZLE);
  });
});

describe("checking a saved game", () => {
  it("accepts what a game saves, in progress or solved", () => {
    expect(isSudokuRecord(record())).toBe(true);
    expect(isSudokuRecord(solved("s1", "hard", 300, 0))).toBe(true);
  });

  it("refuses what is not an object, or has another version", () => {
    for (const value of [null, undefined, 3, "text", [], {}]) expect(isSudokuRecord(value)).toBe(false);
    expect(isSudokuRecord(record({ version: 2 }))).toBe(false);
  });

  it("refuses a bad id, level or setting", () => {
    expect(isSudokuRecord(record({ id: "" }))).toBe(false);
    expect(isSudokuRecord(record({ id: "x".repeat(65) }))).toBe(false);
    expect(isSudokuRecord(record({ id: 5 }))).toBe(false);
    expect(isSudokuRecord(record({ difficulty: "extreme" }))).toBe(false);
    expect(isSudokuRecord(record({ showErrors: "yes" }))).toBe(false);
  });

  it("refuses dates that cannot be read", () => {
    expect(isSudokuRecord(record({ startedAt: "yesterday" }))).toBe(false);
    expect(isSudokuRecord(record({ updatedAt: 5 }))).toBe(false);
    expect(isSudokuRecord(record({ finishedAt: "later" }))).toBe(false);
    expect(isSudokuRecord(record({ finishedAt: undefined }))).toBe(false);
  });

  it("refuses counts that are not believable", () => {
    for (const change of [{ elapsed: -1 }, { elapsed: 1.5 }, { elapsed: 1e9 }, { errors: -1 }, { errors: 10_000 }, { hints: MAX_SUDOKU_HINTS + 1 }, { hints: -1 }]) {
      expect(isSudokuRecord(record(change)), JSON.stringify(change)).toBe(false);
    }
  });

  it("refuses boards that are not 81 digits, and values that change a given", () => {
    expect(isSudokuRecord(record({ puzzle: PUZZLE_TEXT.slice(1) }))).toBe(false);
    expect(isSudokuRecord(record({ puzzle: `a${PUZZLE_TEXT.slice(1)}` }))).toBe(false);
    expect(isSudokuRecord(record({ values: PUZZLE_TEXT.slice(1) }))).toBe(false);
    const givenAt = PUZZLE_TEXT.search(/[1-9]/);
    const changed = `${PUZZLE_TEXT.slice(0, givenAt)}${(Number(PUZZLE_TEXT[givenAt]) % 9) + 1}${PUZZLE_TEXT.slice(givenAt + 1)}`;
    expect(isSudokuRecord(record({ values: changed }))).toBe(false);
  });

  it("refuses notes that are not 81 masks of nine bits, or that sit in a filled cell", () => {
    expect(isSudokuRecord(record({ notes: [] }))).toBe(false);
    expect(isSudokuRecord(record({ notes: new Array(81).fill(512) }))).toBe(false);
    expect(isSudokuRecord(record({ notes: new Array(81).fill(-1) }))).toBe(false);
    expect(isSudokuRecord(record({ notes: new Array(81).fill(0.5) }))).toBe(false);
    const filled = new Array(81).fill(0);
    filled[PUZZLE_TEXT.search(/[1-9]/)] = 1;
    expect(isSudokuRecord(record({ notes: filled }))).toBe(false);
  });
});

describe("the numbers of the history", () => {
  it("counts games solved and games still going", () => {
    const stats = computeSudokuStats([record({ id: "a" }), solved("b", "easy", 400, 0), solved("c", "easy", 380, 2)]);
    expect(stats).toMatchObject({ solved: 2, inProgress: 1 });
    expect(isSolvedRecord(solved("b", "easy", 1, 0))).toBe(true);
    expect(isSolvedRecord(record())).toBe(false);
  });

  it("keeps the best time and the count apart for games without mistakes and with mistakes, level by level", () => {
    const { levels } = computeSudokuStats([
      solved("a", "easy", 500, 0), solved("b", "easy", 420, 0), solved("c", "easy", 300, 3), solved("d", "hard", 900, 1), record({ id: "e", difficulty: "hard" }),
    ]);
    expect(levels.easy.clean).toEqual({ count: 2, best: 420 });
    expect(levels.easy.withMistakes).toEqual({ count: 1, best: 300 });
    expect(levels.hard.clean).toEqual({ count: 0, best: null });
    expect(levels.hard.withMistakes).toEqual({ count: 1, best: 900 });
    expect(levels.medium.clean).toEqual({ count: 0, best: null });
    expect(Object.keys(levels)).toEqual(["easy", "medium", "hard", "expert"]);
  });

  it("counts a game that hid its mistakes as played without mistakes", () => {
    const { levels } = computeSudokuStats([{ ...solved("a", "medium", 700, 0), showErrors: false }]);
    expect(levels.medium.clean.count).toBe(1);
  });

  it("knows the time that a game just solved has to beat", () => {
    const games = [solved("a", "easy", 500, 0), solved("b", "easy", 420, 0), solved("c", "easy", 450, 2)];
    expect(previousBest(games, games[1])).toBe(500);
    expect(previousBest(games, games[0])).toBe(420);
    expect(previousBest(games, games[2])).toBeNull(); // the only game of its category
    expect(previousBest([solved("n", "expert", 1, 0)], solved("n", "expert", 1, 0))).toBeNull();
  });
});
