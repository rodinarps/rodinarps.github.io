import { describe, expect, it } from "vitest";
import { MAX_SUDOKU_HINTS, SudokuGame } from "../src/core/sudokuGame.js";
import { PEERS, rowOf } from "../src/core/sudoku.js";
import { isSudokuRecord } from "../src/core/sudokuRecord.js";
import { PUZZLE, SOLUTION, emptyCell, fixtureGame, seeded } from "./sudokuFixtures.js";

/** Fills every cell with its right digit except the ones listed. */
function fillAllBut(game, ...skipped) {
  for (let cell = 0; cell < 81; cell += 1) {
    if (game.isGiven(cell) || skipped.includes(cell)) continue;
    game.enter(cell, SOLUTION[cell]);
  }
}

describe("a new game", () => {
  it("starts from a made puzzle, with nothing written, no mistakes, no hints used and no time", () => {
    const game = SudokuGame.create("medium", { random: seeded(3), now: () => new Date("2026-12-30T10:00:00Z") });
    expect(game.difficulty).toBe("medium");
    expect(game.values).toEqual(game.puzzle);
    expect(game.notes.every((mask) => mask === 0)).toBe(true);
    expect([game.errors, game.hintsUsed, game.elapsed]).toEqual([0, 0, 0]);
    expect(game.startedAt).toBe("2026-12-30T10:00:00.000Z");
    expect(game.finishedAt).toBeNull();
    expect(game.solved).toBe(false);
    expect(game.showErrors).toBe(true);
  });

  it("can be started with its mistakes hidden", () => {
    expect(SudokuGame.create("easy", { showErrors: false, random: seeded(1) }).showErrors).toBe(false);
  });
});

describe("writing digits", () => {
  it("fills an empty cell, and tells whether the digit is right", () => {
    const game = fixtureGame();
    const { cell, right } = emptyCell();
    expect(game.enter(cell, right)).toMatchObject({ ok: true, changed: true, correct: true, solved: false });
    expect(game.values[cell]).toBe(right);
    expect(game.errors).toBe(0);
    expect(game.isMistake(cell)).toBe(false);
  });

  it("counts a wrong digit as a mistake and marks it, each time one is written", () => {
    const game = fixtureGame();
    const { cell, wrong } = emptyCell();
    expect(game.enter(cell, wrong)).toMatchObject({ ok: true, correct: false });
    expect(game.errors).toBe(1);
    expect(game.isMistake(cell)).toBe(true);
    const another = (wrong % 9) + 1 === SOLUTION[cell] ? ((wrong + 1) % 9) + 1 : (wrong % 9) + 1;
    game.enter(cell, another);
    expect(game.errors).toBe(2);
  });

  it("replaces a digit with another, and writing the same digit again changes nothing", () => {
    const game = fixtureGame();
    const { cell, right, wrong } = emptyCell();
    game.enter(cell, wrong);
    expect(game.enter(cell, right)).toMatchObject({ ok: true, correct: true });
    expect(game.values[cell]).toBe(right);
    expect(game.isMistake(cell)).toBe(false);
    expect(game.enter(cell, right)).toEqual({ ok: true, changed: false });
    expect(game.errors).toBe(1);
  });

  it("never changes a given", () => {
    const game = fixtureGame();
    const given = PUZZLE.findIndex((digit) => digit !== 0);
    expect(game.enter(given, (PUZZLE[given] % 9) + 1)).toEqual({ ok: false });
    expect(game.erase(given)).toEqual({ ok: false });
    expect(game.toggleNote(given, 1)).toEqual({ ok: false });
    expect(game.values[given]).toBe(PUZZLE[given]);
  });

  it("counts no mistakes, and marks none, in a game that hides them", () => {
    const game = fixtureGame({ showErrors: false });
    const { cell, wrong } = emptyCell();
    expect(game.enter(cell, wrong)).toMatchObject({ ok: true, correct: false });
    expect(game.errors).toBe(0);
    expect(game.isMistake(cell)).toBe(false);
  });

  it("counts how many of each digit are left to place", () => {
    const game = fixtureGame();
    const ones = PUZZLE.filter((digit) => digit === 1).length;
    expect(game.remaining(1)).toBe(9 - ones);
    const { cell, wrong } = emptyCell();
    game.enter(cell, wrong);
    expect(game.remaining(wrong)).toBe(9 - PUZZLE.filter((digit) => digit === wrong).length - 1);
  });
});

describe("pencil notes", () => {
  it("turns a note on and off in an empty cell", () => {
    const game = fixtureGame();
    const { cell } = emptyCell();
    expect(game.toggleNote(cell, 4)).toEqual({ ok: true, on: true });
    expect(game.toggleNote(cell, 7)).toEqual({ ok: true, on: true });
    expect(game.notesOf(cell)).toEqual([4, 7]);
    expect(game.toggleNote(cell, 4)).toEqual({ ok: true, on: false });
    expect(game.notesOf(cell)).toEqual([7]);
  });

  it("writes notes only in empty cells", () => {
    const game = fixtureGame();
    const { cell, right } = emptyCell();
    game.enter(cell, right);
    expect(game.toggleNote(cell, 1)).toEqual({ ok: false });
  });

  it("clears the notes of a cell when a digit is written in it, and the digit from the notes of the cells that see it", () => {
    const game = fixtureGame();
    const { cell, right } = emptyCell();
    const peer = PEERS[cell].find((other) => !game.isGiven(other));
    const stranger = Array.from({ length: 81 }, (_, other) => other).find((other) => !game.isGiven(other) && other !== cell && !PEERS[cell].includes(other));
    game.toggleNote(cell, 1);
    game.toggleNote(peer, right);
    game.toggleNote(peer, 2);
    game.toggleNote(stranger, right);

    game.enter(cell, right);
    expect(game.notesOf(cell)).toEqual([]);
    expect(game.notesOf(peer)).toEqual([2]);
    expect(game.notesOf(stranger)).toEqual([right]);

    // A wrong digit clears them too, so the notes never tell the player whether the digit was right.
    const second = emptyCell(5);
    const secondPeer = PEERS[second.cell].find((other) => !game.isGiven(other) && other !== cell);
    game.toggleNote(secondPeer, second.wrong);
    game.enter(second.cell, second.wrong);
    expect(game.notesOf(secondPeer)).not.toContain(second.wrong);
  });
});

describe("erasing and taking back", () => {
  it("erases the digit and the notes of a cell", () => {
    const game = fixtureGame();
    const { cell, right } = emptyCell();
    game.enter(cell, right);
    expect(game.erase(cell)).toEqual({ ok: true, changed: true });
    expect(game.values[cell]).toBe(0);
    game.toggleNote(cell, 3);
    expect(game.erase(cell)).toEqual({ ok: true, changed: true });
    expect(game.notesOf(cell)).toEqual([]);
    expect(game.erase(cell)).toEqual({ ok: true, changed: false });
  });

  it("takes back the last change, one at a time, with the notes that it cleared", () => {
    const game = fixtureGame();
    const { cell, right } = emptyCell();
    const peer = PEERS[cell].find((other) => !game.isGiven(other));
    game.toggleNote(peer, right);
    game.enter(cell, right);
    expect(game.notesOf(peer)).toEqual([]);

    expect(game.canUndo).toBe(true);
    expect(game.undo()).toEqual({ ok: true, cell });
    expect(game.values[cell]).toBe(0);
    expect(game.notesOf(peer)).toEqual([right]);
    expect(game.undo()).toEqual({ ok: true, cell: peer });
    expect(game.notesOf(peer)).toEqual([]);
    expect(game.canUndo).toBe(false);
    expect(game.undo()).toEqual({ ok: false });
  });

  it("does not take back the mistakes it counted, or the hints it spent", () => {
    const game = fixtureGame();
    const { cell, wrong } = emptyCell();
    game.enter(cell, wrong);
    game.undo();
    expect(game.errors).toBe(1);
    game.hint();
    game.undo();
    expect(game.hintsUsed).toBe(1);
  });

  it("takes back an erasing", () => {
    const game = fixtureGame();
    const { cell, right } = emptyCell();
    game.enter(cell, right);
    game.erase(cell);
    game.undo();
    expect(game.values[cell]).toBe(right);
  });
});

describe("hints", () => {
  it("fills the cell that is asked for, with its right digit, and spends a hint", () => {
    const game = fixtureGame();
    const { cell, right } = emptyCell(3);
    expect(game.hint(cell)).toMatchObject({ ok: true, cell, correct: true });
    expect(game.values[cell]).toBe(right);
    expect(game.hintsUsed).toBe(1);
    expect(game.hintsLeft).toBe(MAX_SUDOKU_HINTS - 1);
    expect(game.errors).toBe(0);
  });

  it("helps another cell when the one asked for is a given or is already right", () => {
    const game = fixtureGame();
    const given = PUZZLE.findIndex((digit) => digit !== 0);
    const first = game.hint(given);
    expect(first.ok).toBe(true);
    expect(first.cell).not.toBe(given);
    const again = game.hint(first.cell);
    expect(again.cell).not.toBe(first.cell);
  });

  it("corrects a cell that holds a wrong digit", () => {
    const game = fixtureGame();
    const { cell, right, wrong } = emptyCell(2);
    game.enter(cell, wrong);
    game.hint(cell);
    expect(game.values[cell]).toBe(right);
  });

  it("gives three hints in a game, and no more, whatever is erased or taken back", () => {
    const game = fixtureGame();
    for (let hint = 0; hint < MAX_SUDOKU_HINTS; hint += 1) expect(game.hint().ok).toBe(true);
    expect(game.hintsLeft).toBe(0);
    expect(game.hint()).toEqual({ ok: false });
    game.undo();
    game.erase(game.values.findIndex((value, cell) => !game.isGiven(cell) && value !== 0));
    expect(game.hint()).toEqual({ ok: false });
    expect(game.hintsUsed).toBe(MAX_SUDOKU_HINTS);
  });
});

describe("finishing", () => {
  it("tells that a right digit has just completed the row it is in", () => {
    const game = fixtureGame();
    const cells = PUZZLE.map((digit, cell) => (digit === 0 && rowOf(cell) === 0 ? cell : -1)).filter((cell) => cell !== -1);
    const results = cells.map((cell) => game.enter(cell, SOLUTION[cell]));
    expect(results.slice(0, -1).some((result) => result.completed.includes("row"))).toBe(false);
    expect(results.at(-1).completed).toContain("row");
  });

  it("tells that the last digit of the board completed its row, its column and its box", () => {
    const game = fixtureGame();
    const last = PUZZLE.lastIndexOf(0);
    fillAllBut(game, last);
    expect(game.enter(last, SOLUTION[last]).completed).toEqual(["row", "column", "box"]);
  });

  it("completes nothing with a wrong digit", () => {
    const game = fixtureGame();
    const { cell, wrong } = emptyCell();
    expect(game.enter(cell, wrong).completed).toEqual([]);
  });

  it("is solved when every cell is right, and then refuses everything and stops the clock", () => {
    const game = fixtureGame();
    const last = PUZZLE.lastIndexOf(0);
    fillAllBut(game, last);
    expect(game.solved).toBe(false);
    game.tick();
    expect(game.elapsed).toBe(1);

    expect(game.enter(last, SOLUTION[last])).toMatchObject({ ok: true, correct: true, solved: true });
    expect(game.solved).toBe(true);
    expect(game.finishedAt).toMatch(/^2026-12-30T/);

    expect(game.enter(last, 1)).toEqual({ ok: false });
    expect(game.erase(last)).toEqual({ ok: false });
    expect(game.hint()).toEqual({ ok: false });
    expect(game.undo()).toEqual({ ok: false });
    game.tick();
    expect(game.elapsed).toBe(1);
  });

  it("is not solved by filling every cell with digits that are not all right", () => {
    const game = fixtureGame({ showErrors: false });
    const last = PUZZLE.lastIndexOf(0);
    fillAllBut(game, last);
    game.enter(last, (SOLUTION[last] % 9) + 1);
    expect(game.solved).toBe(false);
    game.enter(last, SOLUTION[last]);
    expect(game.solved).toBe(true);
  });
});

describe("saving and taking up a game", () => {
  it("is saved as a record that passes the check, and taken up again exactly as it was", () => {
    const game = fixtureGame();
    const { cell, wrong } = emptyCell();
    game.enter(cell, wrong);
    game.enter(emptyCell(1).cell, emptyCell(1).right);
    game.toggleNote(emptyCell(2).cell, 6);
    game.hint(emptyCell(4).cell);
    game.tick();
    game.tick();

    const record = game.toRecord();
    expect(isSudokuRecord(record)).toBe(true);
    expect(record).toMatchObject({ id: "game-1", difficulty: "easy", errors: 1, hints: 1, elapsed: 2, finishedAt: null });
    expect(JSON.parse(JSON.stringify(record))).toEqual(record);

    const restored = SudokuGame.restore(record);
    expect(restored.values).toEqual(game.values);
    expect(restored.notes).toEqual(game.notes);
    expect(restored.solution).toEqual(SOLUTION);
    expect([restored.errors, restored.hintsUsed, restored.elapsed]).toEqual([1, 1, 2]);
    expect(restored.toRecord()).toEqual({ ...record, updatedAt: restored.toRecord().updatedAt });
  });

  it("is restored with its finishing date, and still solved", () => {
    const game = fixtureGame();
    fillAllBut(game);
    const restored = SudokuGame.restore(game.toRecord());
    expect(restored.solved).toBe(true);
    expect(restored.finishedAt).toBe(game.finishedAt);
  });

  it("is not restored if its puzzle has no solution", () => {
    const record = fixtureGame().toRecord();
    const broken = { ...record, puzzle: `55${record.puzzle.slice(2)}`, values: `55${record.values.slice(2)}` };
    expect(SudokuGame.restore(broken)).toBeNull();
  });
});
