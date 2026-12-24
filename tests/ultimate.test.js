import { describe, expect, it } from "vitest";
import { UltimateGame, UX_CELLS } from "../src/core/ultimate.js";
import { applyMove, bigWinner, legalMoves, newPosition, smallResult, undoMove } from "../src/core/ultimatePosition.js";

/** A cell is named board * 9 + cell: `at(4, 7)` is the cell 7 of the small board 4. */
const at = (board, cell) => board * 9 + cell;

/** A position set up by hand: `marks` is a list of [name, mark], `next` and `turn` as in the position itself. */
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

/** All three cells of a line of one small board, for one mark. */
const line = (board, cells, mark) => cells.map((cell) => [at(board, cell), mark]);

/** A full small board with no line (X O X / X O O / O X X). */
const drawnBoard = (board) => "xoxxoooxx".split("").map((mark, cell) => [at(board, cell), mark]);

/** A random function that follows a fixed sequence of numbers, for playing out games the same way every time. */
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

describe("small boards", () => {
  it("are open until a line is made or they are full", () => {
    expect(smallResult(newPosition().cells, 0)).toBeNull();
    expect(smallResult(build(line(3, [0, 1], "x")).cells, 3)).toBeNull();
  });

  it("belong to whoever makes a line in them, and only in that board", () => {
    const cells = build(line(2, [0, 4, 8], "o")).cells;
    expect(smallResult(cells, 2)).toBe("o");
    expect(smallResult(cells, 1)).toBeNull();
    expect(smallResult(build(line(8, [2, 5, 8], "x")).cells, 8)).toBe("x");
  });

  it("are a draw, owned by nobody, when they fill up with no line", () => {
    expect(smallResult(build(drawnBoard(5)).cells, 5)).toBe("draw");
  });
});

describe("the whole board", () => {
  it("is won by three small boards in a line, for either mark", () => {
    expect(bigWinner(["x", "x", "x", null, null, null, null, null, null])).toEqual({ mark: "x", line: [0, 1, 2] });
    expect(bigWinner([null, "o", null, null, "o", null, null, "o", null])).toEqual({ mark: "o", line: [1, 4, 7] });
    expect(bigWinner(["o", null, null, null, "o", null, null, null, "o"])).toEqual({ mark: "o", line: [0, 4, 8] });
  });

  it("is not won through a drawn board, which belongs to nobody", () => {
    expect(bigWinner(["x", "draw", "x", null, null, null, null, null, null])).toBeNull();
    expect(bigWinner(["draw", "draw", "draw", null, null, null, null, null, null])).toBeNull();
    expect(bigWinner(["x", "o", "x", "o", "x", "o", "o", "x", "o"])).toBeNull();
  });
});

describe("where the next move may go", () => {
  it("is anywhere at the start", () => {
    const position = newPosition();
    expect(legalMoves(position)).toHaveLength(81);
  });

  it("is the board named by the cell that was just played", () => {
    const position = newPosition();
    applyMove(position, at(4, 7));
    expect(position.next).toBe(7);
    expect(legalMoves(position)).toEqual(Array.from({ length: 9 }, (_, cell) => at(7, cell)));
    expect(position.turn).toBe("o");
  });

  it("is only the free cells of that board", () => {
    const position = build([[at(7, 0), "x"], [at(7, 8), "o"]], { next: 7 });
    expect(legalMoves(position)).toEqual([1, 2, 3, 4, 5, 6, 7].map((cell) => at(7, cell)));
  });

  it("is any open board when the board it points to was already won", () => {
    const position = newPosition();
    position.cells.splice(0, 81, ...build(line(6, [0, 1, 2], "x")).cells);
    position.owners[6] = "x";
    applyMove(position, at(1, 6)); // sends O to board 6, which X has won
    expect(position.next).toBeNull();
    const moves = legalMoves(position);
    expect(moves.some((name) => Math.floor(name / 9) === 6)).toBe(false);
    expect(moves).toHaveLength(81 - 9 - 1); // every cell outside board 6, minus the one just played
  });

  it("is any open board when the board it points to is full", () => {
    const position = build(drawnBoard(2));
    expect(position.owners[2]).toBe("draw");
    applyMove(position, at(0, 2));
    expect(position.next).toBeNull();
    expect(legalMoves(position).every((name) => Math.floor(name / 9) !== 2)).toBe(true);
  });

  it("has nothing once the game is over", () => {
    const position = build([...line(0, [0, 1, 2], "x"), ...line(1, [0, 1, 2], "x"), ...line(2, [0, 1, 2], "x")]);
    expect(position.finished).toBe(true);
    expect(legalMoves(position)).toEqual([]);
  });
});

describe("playing a move", () => {
  it("puts the mark down, hands over the turn, and counts the marks", () => {
    const position = newPosition();
    applyMove(position, at(0, 0));
    expect(position.cells[0]).toBe("x");
    expect(position.turn).toBe("o");
    expect(position.marks).toBe(1);
  });

  it("gives the small board to whoever makes a line, and sends the opponent by the cell played", () => {
    const position = build([...line(0, [0, 1], "x"), [at(0, 3), "o"], [at(0, 4), "o"]], { next: 0 });
    applyMove(position, at(0, 2));
    expect(position.owners[0]).toBe("x");
    expect(position.next).toBe(2);
  });

  it("ends the game when the third small board of a line is won", () => {
    const position = build([...line(0, [0, 1, 2], "x"), ...line(1, [0, 1, 2], "x"), ...line(2, [0, 1], "x"), [at(5, 0), "o"], [at(5, 1), "o"]], { next: 2 });
    applyMove(position, at(2, 2));
    expect(position.winner).toEqual({ mark: "x", line: [0, 1, 2] });
    expect(position.finished).toBe(true);
  });

  it("ends the game as a draw when every board is decided and there is no line", () => {
    const owners = ["x", "o", "x", "o", "x", "o", "o", "x", null];
    const position = newPosition();
    for (let board = 0; board < 8; board += 1) {
      const result = owners[board] === "x" ? line(board, [0, 1, 2], "x") : line(board, [0, 1, 2], "o");
      for (const [name, mark] of result) position.cells[name] = mark;
      position.owners[board] = owners[board];
    }
    // The last board is one move from a draw: X O X / X O O / O X . (the free cell is 8, which X takes)
    for (const [name, mark] of drawnBoard(8).slice(0, 8)) position.cells[name] = mark;
    position.next = 8;
    applyMove(position, at(8, 8));
    expect(position.owners[8]).toBe("draw");
    expect(position.winner).toBeNull();
    expect(position.finished).toBe(true);
  });

  it("can be taken back, move after move, to the position it started from", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const random = seeded(seed);
      const position = newPosition();
      const start = JSON.stringify(position);
      const undos = [];
      while (!position.finished) {
        const moves = legalMoves(position);
        undos.push(applyMove(position, moves[Math.floor(random() * moves.length)]));
      }
      while (undos.length > 0) undoMove(position, undos.pop());
      expect(JSON.stringify(position), `seed ${seed}`).toBe(start);
    }
  });
});

describe("a game", () => {
  it("starts with X, the person, free to play anywhere", () => {
    const game = new UltimateGame({ difficulty: "easy" });
    expect(game.turn).toBe("x");
    expect(game.status).toBe("playing");
    expect(game.isAiTurn()).toBe(false);
    expect(game.scores).toEqual({ x: 0, o: 0, draws: 0 });
  });

  it("refuses unknown settings", () => {
    expect(() => new UltimateGame({ opponent: "robot" })).toThrow("opponent");
    expect(() => new UltimateGame({ difficulty: "nightmare" })).toThrow("difficulty");
    expect(() => new UltimateGame().setDifficulty("nightmare")).toThrow("difficulty");
  });

  it("refuses a move that is not allowed, with the reason, and keeps the turn", () => {
    const game = new UltimateGame({ opponent: "human" });
    game.place(at(4, 7)); // O must now play in board 7
    expect(game.place(at(2, 3))).toEqual({ ok: false, reason: "wrong-board" });
    expect(game.place(at(4, 7))).toEqual({ ok: false, reason: "occupied" });
    for (const name of [-1, 81, 1.5, "7", null]) expect(game.place(name), String(name)).toEqual({ ok: false, reason: "invalid" });
    expect(game.turn).toBe("o");
    expect(game.place(at(7, 0)).ok).toBe(true);
  });

  it("tells what a move made of its small board", () => {
    const game = new UltimateGame({ opponent: "human" });
    for (const name of [at(0, 0), at(0, 3), at(3, 0), at(0, 4)]) game.place(name); // O has 3 and 4 in board 0
    // X to move in board 4 (sent there by O's cell 4)... X plays elsewhere to reach a position where O completes a line
    const result = game.place(at(4, 0));
    expect(result.boardResult).toBeNull();
    expect(game.place(at(0, 5))).toMatchObject({ ok: true, mark: "o", boardResult: "o", board: 0, cell: 5 });
    expect(game.position.owners[0]).toBe("o");
  });

  it("is won by three small boards in a line, counted once, and then refuses moves", () => {
    const game = new UltimateGame({ opponent: "human" });
    // X owns boards 0 and 1 and is one move from board 2, where it has been sent.
    game.position = build([...line(0, [0, 1, 2], "x"), ...line(1, [0, 1, 2], "x"), ...line(2, [0, 1], "x"), [at(5, 0), "o"], [at(5, 1), "o"]], { next: 2 });
    expect(game.place(at(2, 2))).toMatchObject({ ok: true, boardResult: "x", status: "won", finished: true });
    expect(game.status).toBe("won");
    expect(game.winner).toEqual({ mark: "x", line: [0, 1, 2] });
    expect(game.scores).toEqual({ x: 1, o: 0, draws: 0 });
    expect(game.outcome()).toBe("win");
    expect(game.place(at(3, 3))).toEqual({ ok: false, reason: "finished" });
  });

  it("is a draw when the last open board is drawn and no three boards are in a line", () => {
    const game = new UltimateGame({ opponent: "human" });
    const owners = ["x", "o", "x", "o", "x", "o", "o", "x"];
    const marks = owners.flatMap((owner, board) => line(board, [0, 1, 2], owner));
    game.position = build([...marks, ...drawnBoard(8).slice(0, 8)], { next: 8, turn: "x" });
    expect(game.position.winner).toBeNull();
    expect(game.place(at(8, 8))).toMatchObject({ ok: true, boardResult: "draw", status: "draw" });
    expect(game.scores).toEqual({ x: 0, o: 0, draws: 1 });
    expect(game.outcome()).toBe("draw");
  });

  it("plays complete random games, in the same way every time, with consistent results", () => {
    const outcomes = new Set();
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed);
      const game = new UltimateGame({ opponent: "human" });
      while (game.status === "playing") {
        const moves = legalMoves(game.position);
        expect(game.place(moves[Math.floor(random() * moves.length)]).ok).toBe(true);
      }
      expect(game.moves).toHaveLength(game.position.marks);
      expect(new Set(game.moves).size).toBe(game.moves.length);
      expect(game.position.finished).toBe(true);
      if (game.status === "won") {
        expect(game.winner).toEqual(bigWinner(game.position.owners));
        expect(game.scores[game.winner.mark]).toBe(1);
      } else {
        expect(game.winner).toBeNull();
        expect(game.scores.draws).toBe(1);
      }
      outcomes.add(game.status);
    }
    expect(outcomes.has("won")).toBe(true);
  });

  it("says how a round went for the person at the screen", () => {
    const won = new UltimateGame({ opponent: "human" });
    won.status = "won";
    won.winner = { mark: "o", line: [0, 1, 2] };
    expect(won.outcome()).toBe("win"); // between two people, whoever wins, someone at the screen has won

    const vsComputer = new UltimateGame({ opponent: "ai" });
    vsComputer.status = "won";
    vsComputer.winner = { mark: "o", line: [0, 1, 2] };
    expect(vsComputer.outcome()).toBe("lose");
    vsComputer.winner = { mark: "x", line: [0, 1, 2] };
    expect(vsComputer.outcome()).toBe("win");
    vsComputer.status = "draw";
    expect(vsComputer.outcome()).toBe("draw");
    expect(new UltimateGame().outcome()).toBeNull();
  });

  it("lets the computer answer, and only when it is its turn", () => {
    const game = new UltimateGame({ difficulty: "easy", random: seeded(3) });
    expect(game.aiMove()).toEqual({ ok: false, reason: "not-ai-turn" });
    game.place(at(4, 4));
    expect(game.isAiTurn()).toBe(true);
    expect(game.place(at(4, 0))).toEqual({ ok: false, reason: "waiting" });

    const reply = game.aiMove();
    expect(reply).toMatchObject({ ok: true, mark: "o", board: 4 }); // it had to play in board 4
    expect(game.turn).toBe("x");
  });

  it("starts a new round on an empty board, with the first move passing to the other side", () => {
    const game = new UltimateGame({ opponent: "human" });
    const random = seeded(9);
    while (game.status === "playing") {
      const moves = legalMoves(game.position);
      game.place(moves[Math.floor(random() * moves.length)]);
    }
    const scores = { ...game.scores };
    game.newRound();
    expect(game.position.cells.every((cell) => cell === null)).toBe(true);
    expect(game.moves).toEqual([]);
    expect(game.status).toBe("playing");
    expect(game.starter).toBe("o");
    expect(game.turn).toBe("o");
    expect(game.scores).toEqual(scores);
    expect(UX_CELLS).toBe(81);
  });

  it("keeps the first move with the same side when a round is abandoned", () => {
    const game = new UltimateGame({ opponent: "human" });
    game.place(at(0, 0));
    game.newRound();
    expect(game.starter).toBe("x");
  });
});
