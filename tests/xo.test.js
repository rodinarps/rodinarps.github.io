import { describe, expect, it } from "vitest";
import {
  XO_DIFFICULTIES,
  XO_HARD_CARELESS_CHANCE,
  XO_LINES,
  XoGame,
  bestCells,
  chooseMove,
  emptyBoard,
  emptyCells,
  isFull,
  moveWeights,
  otherMark,
  winnerOf,
} from "../src/core/xo.js";

/** A board from a picture: "xo-" per row, so the tests read like the game. */
function board(...rows) {
  return rows.join("").split("").map((character) => (character === "-" ? null : character));
}

/** A random function that returns the given numbers one after the other, then the last one again. */
function sequence(...values) {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
}

describe("the board", () => {
  it("starts empty", () => {
    expect(emptyBoard()).toEqual(Array(9).fill(null));
    expect(emptyCells(emptyBoard())).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(isFull(emptyBoard())).toBe(false);
  });

  it("has exactly the eight winning lines: three rows, three columns, two diagonals", () => {
    expect(XO_LINES).toHaveLength(8);
    expect(new Set(XO_LINES.map((line) => line.join()))).toHaveProperty("size", 8);
    for (const line of XO_LINES) expect(new Set(line).size).toBe(3);
  });

  it("finds a winner on every line, for both marks, and reports the line", () => {
    for (const mark of ["x", "o"]) {
      for (const line of XO_LINES) {
        const filled = emptyBoard();
        for (const cell of line) filled[cell] = mark;
        expect(winnerOf(filled)).toEqual({ mark, line });
      }
    }
  });

  it("finds no winner when nobody has three in a row", () => {
    expect(winnerOf(emptyBoard())).toBeNull();
    expect(winnerOf(board("xo-", "-x-", "o--"))).toBeNull();
    expect(winnerOf(board("xox", "oxo", "oxo"))).toBeNull();
  });

  it("knows when it is full, and swaps marks", () => {
    expect(isFull(board("xox", "oxo", "oxo"))).toBe(true);
    expect(isFull(board("xox", "oxo", "ox-"))).toBe(false);
    expect(otherMark("x")).toBe("o");
    expect(otherMark("o")).toBe("x");
  });
});

describe("perfect play", () => {
  it("takes a win when there is one", () => {
    expect(bestCells(board("xx-", "oo-", "---"), "x")).toEqual([2]);
    expect(bestCells(board("xx-", "oo-", "---"), "o")).toEqual([5]);
  });

  it("blocks a loss when it cannot win", () => {
    expect(bestCells(board("xx-", "-o-", "---"), "o")).toEqual([2]);
  });

  it("answers a corner with the centre: any other reply loses", () => {
    expect(bestCells(board("x--", "---", "---"), "o")).toEqual([4]);
  });

  it("does not change the board it is given", () => {
    const given = board("x--", "-o-", "---");
    const copy = [...given];
    bestCells(given, "x");
    expect(given).toEqual(copy);
  });
});

describe("the computer's levels", () => {
  it("returns no move on a full board", () => {
    for (const difficulty of XO_DIFFICULTIES) expect(chooseMove(board("xox", "oxo", "oxo"), "x", difficulty)).toBeNull();
  });

  it("refuses a level that does not exist", () => {
    expect(() => chooseMove(emptyBoard(), "o", "impossible")).toThrow("Unknown X-O difficulty");
  });

  it("easy plays any free cell, and only a free one", () => {
    const free = board("xo-", "xo-", "---");
    for (const value of [0, 0.2, 0.5, 0.99]) expect(emptyCells(free)).toContain(chooseMove(free, "o", "easy", () => value));
    expect(chooseMove(free, "o", "easy", () => 0)).toBe(2);
    expect(chooseMove(free, "o", "easy", () => 0.99)).toBe(8);
  });

  it("medium wins first, blocks second, and otherwise plays any free cell", () => {
    expect(chooseMove(board("xx-", "oo-", "---"), "o", "medium", () => 0)).toBe(5); // wins instead of blocking
    expect(chooseMove(board("xx-", "-o-", "---"), "o", "medium", () => 0)).toBe(2); // blocks
    expect(chooseMove(board("x--", "---", "---"), "o", "medium", () => 0)).toBe(1); // nothing to win or block
  });

  it("hard plays the best move, except for one move in five, which is a medium move", () => {
    expect(XO_HARD_CARELESS_CHANCE).toBe(0.2);
    const open = board("x--", "---", "---");
    // Eight free cells: the best one (the centre) gets 80% plus its share of the careless 20%, the others 2.5% each.
    const weights = new Map(moveWeights(open, "o", "hard"));
    expect(weights.get(4)).toBeCloseTo(0.8 + 0.2 / 8, 10);
    for (const cell of [1, 2, 3, 5, 6, 7, 8]) expect(weights.get(cell)).toBeCloseTo(0.2 / 8, 10);
    expect(chooseMove(open, "o", "hard", () => 0.5)).toBe(4);
    expect(chooseMove(open, "o", "hard", () => 0)).toBe(1);
  });

  it("hard never overlooks a win or a block, even when it is careless", () => {
    // O must take the win at 5; a careless move is a medium move, which takes it too.
    expect(moveWeights(board("xx-", "oo-", "---"), "o", "hard").find(([cell]) => cell === 5)[1]).toBe(1);
    expect(moveWeights(board("xx-", "-o-", "---"), "o", "hard").find(([cell]) => cell === 2)[1]).toBe(1);
  });

  it("extreme always plays the best move", () => {
    const open = board("x--", "---", "---");
    for (const value of [0, 0.1, 0.5, 0.99]) expect(chooseMove(open, "o", "extreme", () => value)).toBe(4);
  });

  /** Can a person who plays the best moves beat this level, when the computer's choices are fixed? */
  function canBeBeaten(difficulty, computerMark) {
    const humanMark = otherMark(computerMark);
    const search = (current, turn) => {
      const win = winnerOf(current);
      if (win) return win.mark === humanMark;
      if (isFull(current)) return false;
      if (turn === computerMark) {
        const move = chooseMove(current, computerMark, difficulty, () => 0.99);
        return search(current.map((cell, index) => (index === move ? computerMark : cell)), humanMark);
      }
      return emptyCells(current).some((cell) => search(current.map((c, index) => (index === cell ? humanMark : c)), computerMark));
    };
    return search(emptyBoard(), "x");
  }

  it("easy and medium can be beaten, whichever side they play", () => {
    for (const difficulty of ["easy", "medium"]) {
      expect(canBeBeaten(difficulty, "o"), `${difficulty} as O`).toBe(true);
      expect(canBeBeaten(difficulty, "x"), `${difficulty} as X`).toBe(true);
    }
  });

  it("extreme can never be beaten, whichever side it plays and whatever the opponent tries", () => {
    expect(canBeBeaten("extreme", "o")).toBe(false);
    expect(canBeBeaten("extreme", "x")).toBe(false);
  });

});

describe("a game against the computer", () => {
  /** Plays the person's moves, letting the computer answer each time, and returns the game. */
  function play(game, ...cells) {
    for (const cell of cells) {
      const result = game.place(cell);
      if (result.ok && game.isAiTurn()) game.aiMove();
    }
    return game;
  }

  it("starts with X, the person, to move on an empty board", () => {
    const game = new XoGame({ difficulty: "easy" });
    expect(game.turn).toBe("x");
    expect(game.status).toBe("playing");
    expect(game.board).toEqual(emptyBoard());
    expect(game.isAiTurn()).toBe(false);
    expect(game.scores).toEqual({ x: 0, o: 0, draws: 0 });
  });

  it("refuses unknown settings", () => {
    expect(() => new XoGame({ opponent: "robot" })).toThrow("opponent");
    expect(() => new XoGame({ difficulty: "nightmare" })).toThrow("difficulty");
    expect(() => new XoGame().setDifficulty("nightmare")).toThrow("difficulty");
  });

  it("hands the turn to the computer after a move, and refuses a second move meanwhile", () => {
    const game = new XoGame({ difficulty: "easy", random: () => 0 });
    expect(game.place(4)).toMatchObject({ ok: true, cell: 4, mark: "x", finished: false });
    expect(game.isAiTurn()).toBe(true);
    expect(game.place(0)).toEqual({ ok: false, reason: "waiting" });

    expect(game.aiMove()).toMatchObject({ ok: true, mark: "o", cell: 0 });
    expect(game.turn).toBe("x");
    expect(game.aiMove()).toEqual({ ok: false, reason: "not-ai-turn" });
  });

  it("refuses a taken cell and a cell that does not exist, without losing the turn", () => {
    const game = new XoGame({ difficulty: "easy", random: () => 0 });
    game.place(4);
    game.aiMove();
    expect(game.place(4)).toEqual({ ok: false, reason: "occupied" });
    expect(game.place(0)).toEqual({ ok: false, reason: "occupied" });
    for (const cell of [-1, 9, 1.5, "1", null]) expect(game.place(cell), String(cell)).toEqual({ ok: false, reason: "invalid" });
    expect(game.turn).toBe("x");
  });

  it("counts a win, stores the line, and refuses further moves", () => {
    const game = new XoGame({ difficulty: "easy", random: () => 0.99 });
    play(game, 0, 1, 2); // the computer takes the last free cells, so X gets the top row
    expect(game.status).toBe("won");
    expect(game.winner).toEqual({ mark: "x", line: [0, 1, 2] });
    expect(game.scores).toEqual({ x: 1, o: 0, draws: 0 });
    expect(game.outcome()).toBe("win");
    expect(game.place(5)).toEqual({ ok: false, reason: "finished" });
  });

  it("counts a loss for the person", () => {
    const game = new XoGame({ difficulty: "extreme", random: () => 0 });
    play(game, 0, 8, 2); // a weak player against the perfect one
    expect(game.status).toBe("won");
    expect(game.winner.mark).toBe("o");
    expect(game.outcome()).toBe("lose");
    expect(game.scores).toEqual({ x: 0, o: 1, draws: 0 });
  });

  it("counts a draw when the board fills up with no line", () => {
    const game = new XoGame({ opponent: "human" });
    for (const cell of [0, 1, 2, 4, 3, 5, 7, 6, 8]) expect(game.place(cell).ok).toBe(true);
    expect(game.status).toBe("draw");
    expect(game.winner).toBeNull();
    expect(game.outcome()).toBe("draw");
    expect(game.scores).toEqual({ x: 0, o: 0, draws: 1 });
  });

  it("has no outcome while the round is on", () => {
    expect(new XoGame().outcome()).toBeNull();
  });

  it("lets the first move alternate, so the computer starts the second round", () => {
    const game = new XoGame({ difficulty: "easy", random: () => 0.99 });
    play(game, 0, 1, 2);
    game.newRound();
    expect(game.board).toEqual(emptyBoard());
    expect(game.status).toBe("playing");
    expect(game.starter).toBe("o");
    expect(game.isAiTurn()).toBe(true);
    expect(game.scores.x).toBe(1);

    expect(game.aiMove().ok).toBe(true);
    play(game, 0);
    game.place(1);
    game.newRound();
    expect(game.starter).toBe("o"); // an abandoned round does not pass the first move on
    expect(game.isAiTurn()).toBe(true);
  });

  it("lets the difficulty change in the middle of a round, and keeps the score", () => {
    const game = new XoGame({ difficulty: "easy", random: () => 0 });
    game.place(4);
    game.setDifficulty("extreme");
    expect(game.difficulty).toBe("extreme");
    expect(game.board[4]).toBe("x");
  });
});

describe("a game between two people", () => {
  it("alternates X and O on the same device, and never makes the computer move", () => {
    const game = new XoGame({ opponent: "human" });
    expect(game.place(0)).toMatchObject({ ok: true, mark: "x" });
    expect(game.isAiTurn()).toBe(false);
    expect(game.place(4)).toMatchObject({ ok: true, mark: "o" });
    expect(game.place(1)).toMatchObject({ ok: true, mark: "x" });
    expect(game.aiMove()).toEqual({ ok: false, reason: "not-ai-turn" });
  });

  it("counts a win for whoever made the line, and calls it a win for the people at the screen", () => {
    const game = new XoGame({ opponent: "human" });
    for (const cell of [0, 3, 1, 4, 8, 5]) game.place(cell); // O gets the middle row
    expect(game.winner.mark).toBe("o");
    expect(game.scores).toEqual({ x: 0, o: 1, draws: 0 });
    expect(game.outcome()).toBe("win");
  });

  it("hands the first move to the other player in the next round", () => {
    const game = new XoGame({ opponent: "human" });
    for (const cell of [0, 3, 1, 4, 2]) game.place(cell);
    game.newRound();
    expect(game.turn).toBe("o");
    expect(game.place(4)).toMatchObject({ ok: true, mark: "o" });
  });
});

describe("the levels get harder in the right order", () => {
  /** Every position that can come up in a game, with whose turn it is. */
  const positions = (() => {
    const found = new Map();
    const walk = (current, turn) => {
      const key = current.join(",") + turn;
      if (found.has(key) || winnerOf(current) || isFull(current)) return;
      found.set(key, { board: current, turn });
      for (const cell of emptyCells(current)) walk(current.map((value, index) => (index === cell ? turn : value)), otherMark(turn));
    };
    walk(emptyBoard(), "x");
    return [...found.values()];
  })();

  const winningCells = (current, mark) =>
    emptyCells(current).filter((cell) => winnerOf(current.map((value, index) => (index === cell ? mark : value))));

  it("medium, hard and extreme never overlook a win, and never overlook a single threat that has to be blocked", () => {
    expect(positions.length).toBeGreaterThan(4000);
    for (const difficulty of ["medium", "hard", "extreme"]) {
      for (const { board: current, turn } of positions) {
        const weights = moveWeights(current, turn, difficulty);
        const wins = winningCells(current, turn);
        const threats = winningCells(current, otherMark(turn));
        // With two threats at once no block can help, and perfect play treats every move as lost, so only one threat counts.
        const allowed = wins.length > 0 ? wins : threats.length === 1 ? threats : [];
        if (allowed.length === 0) continue;
        for (const [cell, probability] of weights) {
          if (probability > 0) expect(allowed, `${difficulty}: ${current.join(",")} ${turn} plays ${cell}`).toContain(cell);
        }
      }
    }
  });

  it("easy, on the other hand, does overlook them: that is what makes it easy", () => {
    const weights = moveWeights(board("xx-", "-o-", "---"), "o", "easy");
    expect(weights.find(([cell]) => cell === 2)[1]).toBeLessThan(0.2);
  });

  it("gives probabilities that add up to 1, for free cells only", () => {
    for (const difficulty of XO_DIFFICULTIES) {
      for (const { board: current, turn } of positions) {
        const weights = moveWeights(current, turn, difficulty);
        expect(weights.reduce((sum, [, probability]) => sum + probability, 0)).toBeCloseTo(1, 9);
        for (const [cell] of weights) expect(current[cell]).toBeNull();
      }
    }
  });

  /**
   * What a person at the other side can expect against a level, from 0 (always loses) to 1 (always wins), a draw
   * counting half. `person` is how that person plays: "best" always finds the best move, otherwise it is the
   * level whose moves they make (a casual person plays like "medium", a beginner like "easy").
   */
  function expectedScore(level, person, computerMark) {
    const memo = new Map();
    const value = (current, turn) => {
      const key = current.join(",") + turn;
      if (memo.has(key)) return memo.get(key);

      const win = winnerOf(current);
      let result;
      if (win) result = win.mark === computerMark ? 0 : 1;
      else if (isFull(current)) result = 0.5;
      else if (turn === computerMark) {
        result = moveWeights(current, turn, level).reduce(
          (sum, [cell, probability]) => sum + probability * value(current.map((v, index) => (index === cell ? turn : v)), otherMark(turn)),
          0,
        );
      } else if (person === "best") {
        result = Math.max(...emptyCells(current).map((cell) => value(current.map((v, index) => (index === cell ? turn : v)), otherMark(turn))));
      } else {
        result = moveWeights(current, turn, person).reduce(
          (sum, [cell, probability]) => sum + probability * value(current.map((v, index) => (index === cell ? turn : v)), otherMark(turn)),
          0,
        );
      }
      memo.set(key, result);
      return result;
    };
    return value(emptyBoard(), "x");
  }

  // Against three kinds of person, on either side of the board, the score of the person must fall at every step.
  // (Hard once overlooked wins and blocks at random, and a casual player did better against it than against Medium.)
  describe.each([
    ["a person who always finds the best move", "best"],
    ["a casual person (plays like medium)", "medium"],
    ["a beginner (plays any free cell)", "easy"],
  ])("against %s", (_name, person) => {
    it.each(["o", "x"])("each level is harder than the one before, with the computer as %s", (computerMark) => {
      const scores = XO_DIFFICULTIES.map((level) => expectedScore(level, person, computerMark));
      for (let step = 1; step < scores.length; step += 1) {
        expect(scores[step], `${XO_DIFFICULTIES[step]} against ${XO_DIFFICULTIES[step - 1]}: ${scores.map((s) => s.toFixed(3))}`).toBeLessThan(scores[step - 1]);
      }
    });
  });

  it("leaves the best person nothing but a draw against extreme, and something to win against hard", () => {
    for (const computerMark of ["o", "x"]) {
      expect(expectedScore("extreme", "best", computerMark)).toBeCloseTo(0.5, 10);
      expect(expectedScore("hard", "best", computerMark)).toBeGreaterThan(0.5);
    }
  });
});
