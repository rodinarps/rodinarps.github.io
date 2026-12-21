import { describe, expect, it } from "vitest";
import { XoGame } from "../src/core/xo.js";
import {
  XO_RECORD_VERSION,
  computeXoStats,
  createXoRecord,
  isXoRecord,
  replayRound,
  xoRecordBoard,
  xoRecordOutcome,
} from "../src/core/xoRecord.js";

// Rounds, as cells in the order they were played. X has the top row in the first; O has the middle row in the second.
const X_WINS = "04152"; // X: 0 1 2, O: 4 5
const O_WINS = "031485"; // X: 0 1 8, O: 3 4 5
const DRAW = "012435768";

let counter = 0;
function record({ opponent = "ai", difficulty = opponent === "ai" ? "medium" : null, starter = "x", moves = X_WINS, minute = counter } = {}) {
  counter += 1;
  return {
    version: XO_RECORD_VERSION,
    id: `round-${counter}`,
    playedAt: new Date(Date.UTC(2026, 11, 20, 12, minute)).toISOString(),
    opponent,
    difficulty,
    starter,
    moves,
  };
}

describe("replaying a round", () => {
  it("gives the board and the winner of a round that ended with a line", () => {
    const { board, winner } = replayRound("x", X_WINS);
    expect(winner).toEqual({ mark: "x", line: [0, 1, 2] });
    expect(board).toEqual(["x", "x", "x", null, "o", "o", null, null, null]);
    expect(replayRound("x", O_WINS).winner).toEqual({ mark: "o", line: [3, 4, 5] });
  });

  it("gives no winner for a draw", () => {
    const replayed = replayRound("x", DRAW);
    expect(replayed.winner).toBeNull();
    expect(replayed.board.every((cell) => cell !== null)).toBe(true);
  });

  it("starts with whoever started the round", () => {
    expect(replayRound("o", X_WINS).winner.mark).toBe("o");
  });

  it("refuses what could not have been a round", () => {
    const bad = [
      ["unknown starter", "z", X_WINS],
      ["not a string", "x", [0, 4, 1, 5, 2]],
      ["letters", "x", "04a52"],
      ["a cell that does not exist", "x", "04195"],
      ["too short to end", "x", "0415"],
      ["too long", "x", "0123456780"],
      ["a cell played twice", "x", "04140"],
      ["moves after the win", "x", `${X_WINS}3`],
      ["a round that was not finished", "x", "041536"],
    ];
    for (const [name, starter, moves] of bad) expect(replayRound(starter, moves), name).toBeNull();
  });
});

describe("saving a round", () => {
  it("records the round that has just finished against the computer", () => {
    // The easy computer, with its random choice fixed, always plays the first free cell: X takes the middle row.
    const game = new XoGame({ difficulty: "easy", random: () => 0 });
    for (const cell of [4, 5, 3]) {
      game.place(cell);
      if (game.isAiTurn()) game.aiMove();
    }
    expect(game.status).toBe("won");

    const saved = createXoRecord(game, { id: "abc", now: new Date("2026-12-20T10:30:00Z") });
    expect(saved).toEqual({
      version: 1,
      id: "abc",
      playedAt: "2026-12-20T10:30:00.000Z",
      opponent: "ai",
      difficulty: "easy",
      starter: "x",
      moves: "40513",
    });
    expect(isXoRecord(saved)).toBe(true);
    expect(xoRecordOutcome(saved)).toBe("win");
  });

  it("records no level for a round between two people, and the right starter after the first round", () => {
    const game = new XoGame({ opponent: "human" });
    for (const cell of [0, 3, 1, 4, 2]) game.place(cell);
    game.newRound();
    for (const cell of [0, 3, 1, 4, 8, 5]) game.place(cell); // O starts: O 0 1 8, X 3 4 5
    const saved = createXoRecord(game);
    expect(saved.opponent).toBe("human");
    expect(saved.difficulty).toBeNull();
    expect(saved.starter).toBe("o");
    expect(xoRecordOutcome(saved)).toBe("x");
    expect(isXoRecord(saved)).toBe(true);
    expect(saved.id.length).toBeGreaterThan(8);
  });

  it("starts a new move list for each round", () => {
    const game = new XoGame({ opponent: "human" });
    for (const cell of [0, 3, 1, 4, 2]) game.place(cell);
    expect(game.moves).toHaveLength(5);
    game.newRound();
    expect(game.moves).toEqual([]);
  });
});

describe("checking a saved record", () => {
  const good = record();

  it("accepts a good record, for both kinds of opponent", () => {
    expect(isXoRecord(good)).toBe(true);
    expect(isXoRecord(record({ opponent: "human" }))).toBe(true);
  });

  it("refuses everything that does not look like one", () => {
    const wrong = {
      "not an object": null,
      "a number": 5,
      "another version": { ...good, version: 2 },
      "no id": { ...good, id: "" },
      "a very long id": { ...good, id: "x".repeat(65) },
      "a date that is not a date": { ...good, playedAt: "yesterday" },
      "an opponent that does not exist": { ...good, opponent: "robot" },
      "no level against the computer": { ...good, difficulty: null },
      "a level that does not exist": { ...good, difficulty: "nightmare" },
      "a level between two people": { ...good, opponent: "human", difficulty: "easy" },
      "a starter that does not exist": { ...good, starter: "z" },
      "moves that are not a finished round": { ...good, moves: "0415" },
      "moves edited by hand": { ...good, moves: "04152" + "0" },
    };
    for (const [name, value] of Object.entries(wrong)) expect(isXoRecord(value), name).toBe(false);
  });
});

describe("how a saved round ended", () => {
  it("is a win, a loss or a draw for the person against the computer, who is X", () => {
    expect(xoRecordOutcome(record({ moves: X_WINS }))).toBe("win");
    expect(xoRecordOutcome(record({ moves: O_WINS }))).toBe("lose");
    expect(xoRecordOutcome(record({ moves: DRAW }))).toBe("draw");
    expect(xoRecordOutcome(record({ starter: "o", moves: X_WINS }))).toBe("lose"); // the computer started, and won
  });

  it("is X, O or a draw between two people", () => {
    expect(xoRecordOutcome(record({ opponent: "human", moves: X_WINS }))).toBe("x");
    expect(xoRecordOutcome(record({ opponent: "human", moves: O_WINS }))).toBe("o");
    expect(xoRecordOutcome(record({ opponent: "human", moves: DRAW }))).toBe("draw");
  });

  it("gives the board it ended on", () => {
    expect(xoRecordBoard(record({ moves: X_WINS }))).toEqual(["x", "x", "x", null, "o", "o", null, null, null]);
  });
});

describe("statistics", () => {
  it("are empty for an empty history", () => {
    const stats = computeXoStats([]);
    expect(stats.rounds).toBe(0);
    expect(stats.vsComputer).toEqual({ games: 0, wins: 0, losses: 0, draws: 0, bestStreak: 0 });
    expect(stats.cells).toEqual(Array(9).fill(0));
    expect(stats.vsPerson).toEqual({ games: 0, xWins: 0, oWins: 0, draws: 0 });
    for (const level of Object.values(stats.levels)) expect(level).toEqual({ games: 0, wins: 0, losses: 0, draws: 0 });
  });

  const history = [
    record({ difficulty: "easy", moves: X_WINS }),
    record({ difficulty: "easy", moves: X_WINS }),
    record({ difficulty: "medium", moves: X_WINS }),
    record({ difficulty: "medium", moves: O_WINS }), // ends the streak of three
    record({ difficulty: "hard", moves: X_WINS }),
    record({ difficulty: "hard", moves: DRAW }),
    record({ difficulty: "extreme", moves: DRAW }),
    record({ opponent: "human", moves: X_WINS }),
    record({ opponent: "human", moves: O_WINS }),
    record({ opponent: "human", moves: O_WINS }),
    record({ opponent: "human", moves: DRAW }),
  ];
  const stats = computeXoStats(history);

  it("count the person's results against the computer, and leave the other rounds out", () => {
    expect(stats.rounds).toBe(11);
    expect(stats.vsComputer).toMatchObject({ games: 7, wins: 4, losses: 1, draws: 2 });
  });

  it("find the longest run of wins in a row, which a loss or a draw ends", () => {
    expect(stats.vsComputer.bestStreak).toBe(3);
    expect(computeXoStats([record(), record(), record({ moves: DRAW }), record()]).vsComputer.bestStreak).toBe(2);
    expect(computeXoStats([record({ moves: DRAW }), record({ moves: O_WINS })]).vsComputer.bestStreak).toBe(0);
  });

  it("split the results by level", () => {
    expect(stats.levels).toEqual({
      easy: { games: 2, wins: 2, losses: 0, draws: 0 },
      medium: { games: 2, wins: 1, losses: 1, draws: 0 },
      hard: { games: 2, wins: 1, losses: 0, draws: 1 },
      extreme: { games: 1, wins: 0, losses: 0, draws: 1 },
    });
  });

  it("count where the person put an X against the computer, and nothing from rounds between two people", () => {
    // X wins: cells 0 1 2 (four times). O wins: cells 0 1 8 (once). Draws: cells 0 2 3 7 8 (twice).
    expect(stats.cells).toEqual([7, 5, 6, 2, 0, 0, 0, 2, 3]);
  });

  it("count the rounds between two people", () => {
    expect(stats.vsPerson).toEqual({ games: 4, xWins: 1, oWins: 2, draws: 1 });
  });

  it("count the person's X marks even when the computer started", () => {
    const computerStarted = computeXoStats([record({ starter: "o", moves: O_WINS })]);
    // O starts: O 0 1 8, X 3 4 5. The person (X) has the middle row and wins... no: O wins, but X's marks are 3 4 5.
    expect(computerStarted.cells).toEqual([0, 0, 0, 1, 1, 1, 0, 0, 0]);
  });
});
