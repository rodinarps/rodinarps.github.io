import { describe, expect, it } from "vitest";
import { UltimateGame } from "../src/core/ultimate.js";
import {
  UX_RECORD_VERSION,
  computeUltimateStats,
  createUltimateRecord,
  isUltimateRecord,
  replayUltimate,
  ultimateRecordOutcome,
  ultimateRecordOwners,
} from "../src/core/ultimateRecord.js";
import { legalMoves } from "../src/core/ultimatePosition.js";

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let counter = 0;
/** A finished round played with random moves, saved as a record: { record, game }. */
function round({ seed, opponent = "ai", difficulty = "medium", starter = "x" }) {
  const random = seeded(seed);
  const game = new UltimateGame({ opponent: "human", random });
  game.opponent = opponent; // played by hand below, but saved the way the real game would
  game.difficulty = difficulty;
  game.starter = starter;
  game.newRound();
  game.starter = starter;
  game.position.turn = starter;
  while (game.status === "playing") {
    const moves = legalMoves(game.position);
    game.put(moves[Math.floor(random() * moves.length)]);
  }
  counter += 1;
  const record = createUltimateRecord(game, { id: `r${counter}`, now: new Date(Date.UTC(2026, 11, 23, 10, counter)) });
  return { record, game };
}

describe("replaying a round", () => {
  const { record } = round({ seed: 1 });

  it("gives the position the round ended in", () => {
    const position = replayUltimate(record.starter, record.moves);
    expect(position.finished).toBe(true);
    expect(position.marks).toBe(record.moves.length / 2);
  });

  it("refuses what could not have been a round", () => {
    const moves = record.moves;
    const bad = {
      "an unknown starter": ["z", moves],
      "moves that are not a string": ["x", [0, 1]],
      "letters": ["x", `${moves.slice(0, 4)}ab${moves.slice(6)}`],
      "an odd number of digits": ["x", moves.slice(0, -1)],
      "nothing": ["x", ""],
      "a round that was not finished": ["x", moves.slice(0, -2)],
      "a move after the round was over": ["x", `${moves}00`],
      "a cell that does not exist": ["x", `9${moves.slice(1)}`],
      "a cell played twice": ["x", moves.slice(0, 2) + moves.slice(0, 2) + moves.slice(4)],
      "more cells than the board has": ["x", "00".repeat(82)],
    };
    for (const [name, [starter, value]] of Object.entries(bad)) expect(replayUltimate(starter, value), name).toBeNull();
  });

  it("refuses a move that was not allowed where the last one sent the player", () => {
    // The first move is the cell 4 of board 4, so the next must be in board 4. A move into board 0 is not allowed.
    const illegal = `4400${record.moves.slice(4)}`;
    expect(replayUltimate("x", illegal)).toBeNull();
  });

  it("refuses a round whose moves were put in another order, whenever that makes a move illegal", () => {
    const moves = record.moves.match(/../g);
    let refused = 0;
    for (let index = 0; index + 1 < moves.length; index += 1) {
      const swapped = [...moves];
      [swapped[index], swapped[index + 1]] = [swapped[index + 1], swapped[index]];
      if (replayUltimate("x", swapped.join("")) === null) refused += 1;
    }
    expect(refused).toBeGreaterThan(moves.length / 2); // most swaps break the rule that the cell sends you to a board
  });
});

describe("saving a round", () => {
  it("records the round against the computer, with its level, as two digits per move", () => {
    const { record, game } = round({ seed: 2, opponent: "ai", difficulty: "hard" });
    expect(record).toMatchObject({ version: UX_RECORD_VERSION, opponent: "ai", difficulty: "hard", starter: "x" });
    expect(record.moves).toBe(game.moves.map((index) => `${Math.floor(index / 9)}${index % 9}`).join(""));
    expect(record.playedAt).toMatch(/^2026-12-23T10:/);
    expect(isUltimateRecord(record)).toBe(true);
  });

  it("records no level for a round between two people, and the starter of a later round", () => {
    const { record } = round({ seed: 3, opponent: "human", starter: "o" });
    expect(record.difficulty).toBeNull();
    expect(record.starter).toBe("o");
    expect(isUltimateRecord(record)).toBe(true);
  });

  it("gets an id of its own when none is given", () => {
    const game = new UltimateGame({ opponent: "human" });
    const random = seeded(4);
    while (game.status === "playing") {
      const moves = legalMoves(game.position);
      game.put(moves[Math.floor(random() * moves.length)]);
    }
    expect(createUltimateRecord(game).id.length).toBeGreaterThan(8);
  });
});

describe("checking a saved record", () => {
  const { record: good } = round({ seed: 5 });

  it("accepts a good record, for both kinds of opponent", () => {
    expect(isUltimateRecord(good)).toBe(true);
    expect(isUltimateRecord(round({ seed: 6, opponent: "human" }).record)).toBe(true);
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
      "moves of a round that was not finished": { ...good, moves: good.moves.slice(0, -2) },
      "moves edited by hand": { ...good, moves: `${good.moves}00` },
      "a record of ordinary X-O": { ...good, moves: "04152" },
    };
    for (const [name, value] of Object.entries(wrong)) expect(isUltimateRecord(value), name).toBe(false);
  });
});

describe("how a saved round ended", () => {
  it("agrees with the game that was played: a win, a loss or a draw for the person against the computer", () => {
    const seen = new Set();
    for (let seed = 10; seed < 40; seed += 1) {
      const { record, game } = round({ seed, opponent: "ai" });
      const expected = game.status === "draw" ? "draw" : game.winner.mark === "x" ? "win" : "lose";
      expect(ultimateRecordOutcome(record), `seed ${seed}`).toBe(expected);
      seen.add(expected);
    }
    expect(seen.has("win") && seen.has("lose")).toBe(true);
  });

  it("is X, O or a draw between two people", () => {
    for (let seed = 50; seed < 60; seed += 1) {
      const { record, game } = round({ seed, opponent: "human" });
      expect(ultimateRecordOutcome(record)).toBe(game.status === "draw" ? "draw" : game.winner.mark);
    }
  });

  it("is a loss when the computer started and made the line, because the person is always X", () => {
    const { record, game } = round({ seed: 61, opponent: "ai", starter: "o" });
    expect(ultimateRecordOutcome(record)).toBe(game.status === "draw" ? "draw" : game.winner.mark === "x" ? "win" : "lose");
  });

  it("gives who owned each small board at the end", () => {
    const { record, game } = round({ seed: 62 });
    expect(ultimateRecordOwners(record)).toEqual(game.position.owners);
    expect(ultimateRecordOwners(record)).toHaveLength(9);
  });
});

describe("statistics", () => {
  it("are empty for an empty history", () => {
    const stats = computeUltimateStats([]);
    expect(stats.rounds).toBe(0);
    expect(stats.vsComputer).toEqual({ games: 0, wins: 0, losses: 0, draws: 0, bestStreak: 0 });
    expect(stats.smallBoards).toEqual({ won: 0, lost: 0, drawn: 0 });
    expect(stats.cells).toEqual(Array(9).fill(0));
    expect(stats.vsPerson).toEqual({ games: 0, xWins: 0, oWins: 0, draws: 0 });
  });

  // A history made of played rounds, so that the numbers can be checked against the games themselves.
  const rounds = [
    ...[70, 71, 72, 73].map((seed) => round({ seed, opponent: "ai", difficulty: "easy" })),
    ...[74, 75, 76].map((seed) => round({ seed, opponent: "ai", difficulty: "hard" })),
    ...[77, 78, 79].map((seed) => round({ seed, opponent: "human" })),
  ];
  const stats = computeUltimateStats(rounds.map((entry) => entry.record));
  const againstComputer = rounds.filter((entry) => entry.record.opponent === "ai");
  const result = ({ game }) => (game.status === "draw" ? "draw" : game.winner.mark === "x" ? "win" : "lose");

  it("count the person's results against the computer, and leave the other rounds out", () => {
    expect(stats.rounds).toBe(10);
    expect(stats.vsComputer.games).toBe(7);
    expect(stats.vsComputer.wins).toBe(againstComputer.filter((entry) => result(entry) === "win").length);
    expect(stats.vsComputer.losses).toBe(againstComputer.filter((entry) => result(entry) === "lose").length);
    expect(stats.vsComputer.draws).toBe(againstComputer.filter((entry) => result(entry) === "draw").length);
  });

  it("split the results by level", () => {
    expect(stats.levels.easy.games).toBe(4);
    expect(stats.levels.hard.games).toBe(3);
    expect(stats.levels.medium.games + stats.levels.extreme.games).toBe(0);
    expect(stats.levels.easy.wins + stats.levels.hard.wins).toBe(stats.vsComputer.wins);
  });

  it("count the small boards won, lost and drawn in the rounds against the computer", () => {
    const owners = againstComputer.flatMap((entry) => entry.game.position.owners);
    expect(stats.smallBoards).toEqual({
      won: owners.filter((owner) => owner === "x").length,
      lost: owners.filter((owner) => owner === "o").length,
      drawn: owners.filter((owner) => owner === "draw").length,
    });
  });

  it("count where the person put an X, by place in the small board, over all boards", () => {
    const expected = Array(9).fill(0);
    for (const { game } of againstComputer) game.position.cells.forEach((mark, name) => mark === "x" && (expected[name % 9] += 1));
    expect(stats.cells).toEqual(expected);
    expect(stats.cells.reduce((sum, count) => sum + count, 0)).toBeGreaterThan(50);
  });

  it("count the rounds between two people", () => {
    const people = rounds.filter((entry) => entry.record.opponent === "human").map(({ game }) => (game.status === "draw" ? "draw" : game.winner.mark));
    expect(stats.vsPerson).toEqual({
      games: 3,
      xWins: people.filter((who) => who === "x").length,
      oWins: people.filter((who) => who === "o").length,
      draws: people.filter((who) => who === "draw").length,
    });
  });

  it("find the longest run of wins in a row, which a loss or a draw ends", () => {
    const records = rounds.filter((entry) => entry.record.opponent === "ai").map((entry) => entry.record);
    let run = 0;
    let best = 0;
    for (const entry of againstComputer) {
      run = result(entry) === "win" ? run + 1 : 0;
      best = Math.max(best, run);
    }
    expect(computeUltimateStats(records).vsComputer.bestStreak).toBe(best);
  });
});
