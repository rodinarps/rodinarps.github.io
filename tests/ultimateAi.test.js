import { describe, expect, it } from "vitest";
import { UltimateGame } from "../src/core/ultimate.js";
import {
  UX_HARD_CARELESS_CHANCE,
  UX_SEARCH_DEPTH,
  chooseUltimateMove,
  evaluate,
  searchMove,
  sensibleMove,
} from "../src/core/ultimateAi.js";
import { applyMove, bigWinner, legalMoves, newPosition, smallResult } from "../src/core/ultimatePosition.js";
import { XO_DIFFICULTIES } from "../src/core/xo.js";

const at = (board, cell) => board * 9 + cell;

function build(marks, { next = null, turn = "x" } = {}) {
  const position = newPosition(turn);
  for (const [name, mark] of marks) position.cells[name] = mark;
  for (let board = 0; board < 9; board += 1) position.owners[board] = smallResult(position.cells, board);
  position.next = next !== null && position.owners[next] === null ? next : null;
  position.winner = bigWinner(position.owners);
  position.finished = position.winner !== null || position.owners.every((owner) => owner !== null);
  position.marks = marks.length;
  return position;
}

const line = (board, cells, mark) => cells.map((cell) => [at(board, cell), mark]);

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

describe("the computer's moves", () => {
  it("are always allowed, at every level, through whole games", () => {
    for (const level of XO_DIFFICULTIES) {
      for (const seed of [1, 2]) {
        const random = seeded(seed);
        const game = new UltimateGame({ opponent: "human", random });
        while (game.status === "playing") {
          const move = chooseUltimateMove(game.position, level, random);
          expect(legalMoves(game.position), `${level}: ${move}`).toContain(move);
          expect(game.put(move).ok).toBe(true);
        }
      }
    }
  });

  it("do not exist once the game is over", () => {
    const position = build([...line(0, [0, 1, 2], "x"), ...line(1, [0, 1, 2], "x"), ...line(2, [0, 1, 2], "x")]);
    for (const level of XO_DIFFICULTIES) expect(chooseUltimateMove(position, level), level).toBeNull();
  });

  it("refuse a level that does not exist", () => {
    expect(() => chooseUltimateMove(newPosition(), "nightmare")).toThrow("Unknown difficulty");
  });

  it("leave the position exactly as it was, however deep the search", () => {
    const position = build([...line(4, [0, 4], "x"), ...line(4, [1], "o"), [at(0, 3), "o"]], { next: 4, turn: "x" });
    const before = JSON.stringify(position);
    for (const level of XO_DIFFICULTIES) chooseUltimateMove(position, level, seeded(5));
    searchMove(position, 5, seeded(5));
    expect(JSON.stringify(position)).toBe(before);
  });
});

describe("the tactics of medium, hard and extreme", () => {
  // X has taken boards 0 and 1 and is sent to board 2, where it has two in a line: the cell 2 wins board 2 and the game.
  const gameWinning = () =>
    build([...line(0, [0, 1, 2], "x"), ...line(1, [0, 1, 2], "x"), ...line(2, [0, 1], "x"), [at(5, 0), "o"], [at(5, 1), "o"]], { next: 2, turn: "x" });
  // X can take board 3 with the cell 2, and is not near winning the game.
  const takesBoard = () => build([...line(3, [0, 1], "x"), ...line(3, [3, 4], "o")], { next: 3, turn: "x" });
  // O threatens to take board 3 with the cell 2; X has no line of its own there.
  const mustBlock = () => build([...line(3, [0, 1], "o"), [at(3, 4), "x"]], { next: 3, turn: "x" });

  it("take the win of the game when it is there", () => {
    for (const level of ["medium", "hard", "extreme"]) {
      for (const seed of [1, 2, 3]) {
        expect(chooseUltimateMove(gameWinning(), level, seeded(seed)), `${level} ${seed}`).toBe(at(2, 2));
      }
    }
  });

  it("take a small board when they can", () => {
    for (const level of ["medium", "hard", "extreme"]) {
      for (const seed of [1, 2, 3]) expect(chooseUltimateMove(takesBoard(), level, seeded(seed)), `${level} ${seed}`).toBe(at(3, 2));
    }
  });

  it("medium blocks a small board the opponent was about to take", () => {
    for (const seed of [1, 2, 3, 4]) expect(sensibleMove(mustBlock(), seeded(seed))).toBe(at(3, 2));
  });

  it("hard, even when it is careless, still wins and blocks: a careless move is a medium move", () => {
    expect(UX_HARD_CARELESS_CHANCE).toBe(0.2);
    // A random number below the chance makes the move careless.
    const careless = () => 0.1;
    expect(chooseUltimateMove(gameWinning(), "hard", careless)).toBe(at(2, 2));
    expect(chooseUltimateMove(takesBoard(), "hard", careless)).toBe(at(3, 2));
  });

  it("extreme and hard see that a move can send the opponent to a board where they win the game", () => {
    // O has boards 0 and 1 and two in a line in board 2. X is free to play anywhere; sending O to board 2 loses.
    const position = build(
      [...line(0, [0, 1, 2], "o"), ...line(1, [0, 1, 2], "o"), ...line(2, [0, 1], "o"), [at(4, 4), "x"], [at(5, 4), "x"], [at(6, 4), "x"]],
      { next: null, turn: "x" },
    );
    for (const level of ["hard", "extreme"]) {
      for (const seed of [1, 2, 3]) {
        const careful = () => (seed + 0.5) / 10 + 0.5; // above the careless chance: always the search
        const move = chooseUltimateMove(position, level, careful);
        expect(move % 9, `${level} ${seed}: played the cell ${move % 9}, sending O to the board that wins`).not.toBe(2);
      }
    }
  });

  it("evaluate a position the same for both sides, with the sign changed", () => {
    const position = build([...line(0, [0, 1, 2], "x"), ...line(4, [0, 4], "o"), [at(7, 3), "x"]], { next: null, turn: "x" });
    expect(evaluate(position, "x")).toBe(-evaluate(position, "o"));
    expect(evaluate(position, "x")).toBeGreaterThan(0); // X owns a board
  });

  it("evaluate a drawn board as dead: it helps neither side to make a line", () => {
    const drawn = build([...line(0, [0, 1, 2], "x"), ...line(2, [0, 1, 2], "x")]);
    drawn.owners[1] = "draw";
    const open = build([...line(0, [0, 1, 2], "x"), ...line(2, [0, 1, 2], "x")]);
    expect(evaluate(open, "x")).toBeGreaterThan(evaluate(drawn, "x"));
  });
});

describe("the levels get harder in the right order", () => {
  function playGame(levelX, levelO, seed) {
    const random = seeded(seed);
    const game = new UltimateGame({ opponent: "human", random });
    while (game.status === "playing") game.put(chooseUltimateMove(game.position, game.position.turn === "x" ? levelX : levelO, random));
    return game.status === "draw" ? 0.5 : game.winner.mark === "x" ? 1 : 0;
  }

  /** The score of `stronger` against `weaker` over `games` games, from 0 to 1, a draw counting half, each side playing X in turn. */
  function score(stronger, weaker, games, firstSeed) {
    let total = 0;
    for (let index = 0; index < games; index += 1) {
      total += index % 2 === 0 ? playGame(stronger, weaker, firstSeed + index) : 1 - playGame(weaker, stronger, firstSeed + index);
    }
    return total / games;
  }

  // The games are played with fixed random numbers, so the scores are the same on every run. The thresholds are
  // well under what was measured in 40-game tournaments (0.93, 0.78 and 0.88), to leave room for small changes.
  it("medium beats easy", () => {
    expect(score("medium", "easy", 20, 1000)).toBeGreaterThan(0.75);
  });

  it("hard beats medium", () => {
    expect(score("hard", "medium", 20, 2000)).toBeGreaterThan(0.65);
  });

  it("extreme beats hard", () => {
    expect(score("extreme", "hard", 14, 3000)).toBeGreaterThan(0.7);
  });

  it("looks further ahead at each searching level", () => {
    expect(UX_SEARCH_DEPTH.hard).toBeLessThan(UX_SEARCH_DEPTH.extreme);
  });
});
