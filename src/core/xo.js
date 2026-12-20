/*
 * X-O (tic-tac-toe): the rules, and the computer's play. No page code, so all of it is tested (tests/xo.test.js).
 *
 * A board is an array of 9 cells, numbered row by row from the top left (0 1 2 / 3 4 5 / 6 7 8). A cell holds
 * `null`, "x" or "o". X always moves first in the first round, and the first move alternates after that.
 */

export const XO_CELLS = 9;
export const XO_MARKS = ["x", "o"];
export const XO_OPPONENTS = ["ai", "human"];
export const XO_DIFFICULTIES = ["easy", "medium", "hard", "extreme"];

/** The eight ways to win: three rows, three columns and two diagonals. */
export const XO_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/** How often "hard" plays a random move instead of the best one, so that it can be beaten. */
export const XO_HARD_MISTAKE_CHANCE = 0.2;

/** How long the computer "thinks" before it moves, so the move does not appear in the same instant as yours. */
export const XO_AI_DELAY_MS = 600;

export const emptyBoard = () => Array(XO_CELLS).fill(null);
export const otherMark = (mark) => (mark === "x" ? "o" : "x");
export const emptyCells = (board) => board.flatMap((cell, index) => (cell === null ? [index] : []));
export const isFull = (board) => board.every((cell) => cell !== null);

/** The mark that has three in a row and the line they are on, or `null`. */
export function winnerOf(board) {
  for (const line of XO_LINES) {
    const [a, b, c] = line;
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) return { mark: board[a], line };
  }
  return null;
}

/** A cell where `mark` would win at once, or `null`. */
function winningCell(board, mark) {
  return (
    emptyCells(board).find((cell) => {
      const next = [...board];
      next[cell] = mark;
      return winnerOf(next) !== null;
    }) ?? null
  );
}

/**
 * How good a position is for `me`, with `turn` to move: a win is worth more the sooner it comes, a loss costs
 * less the later it comes, and a draw is 0 (minimax over the whole game, which is small enough to search fully).
 */
function valueOf(board, turn, me, depth) {
  const win = winnerOf(board);
  if (win) return win.mark === me ? 10 - depth : depth - 10;
  if (isFull(board)) return 0;

  let best = turn === me ? -Infinity : Infinity;
  for (const cell of emptyCells(board)) {
    board[cell] = turn;
    const value = valueOf(board, otherMark(turn), me, depth + 1);
    board[cell] = null;
    best = turn === me ? Math.max(best, value) : Math.min(best, value);
  }
  return best;
}

/** Every cell that gives `mark` the best result with perfect play on both sides. */
export function bestCells(board, mark) {
  const work = [...board];
  const scored = emptyCells(work).map((cell) => {
    work[cell] = mark;
    const value = valueOf(work, otherMark(mark), mark, 1);
    work[cell] = null;
    return { cell, value };
  });
  const best = Math.max(...scored.map((entry) => entry.value));
  return scored.filter((entry) => entry.value === best).map((entry) => entry.cell);
}

/**
 * The computer's move for `mark`, or `null` if the board is full.
 * - easy: any free cell.
 * - medium: wins if it can, blocks you if it must, otherwise any free cell.
 * - hard: plays perfectly, except that one move in five is random.
 * - extreme: plays perfectly. The best you can do against it is a draw.
 * `random` returns a number from 0 up to (not including) 1; it is a parameter so the tests can fix it.
 */
export function chooseMove(board, mark, difficulty, random = Math.random) {
  const free = emptyCells(board);
  if (free.length === 0) return null;
  const pick = (cells) => cells[Math.floor(random() * cells.length)];

  switch (difficulty) {
    case "easy":
      return pick(free);
    case "medium":
      return winningCell(board, mark) ?? winningCell(board, otherMark(mark)) ?? pick(free);
    case "hard":
      return random() < XO_HARD_MISTAKE_CHANCE ? pick(free) : pick(bestCells(board, mark));
    case "extreme":
      return pick(bestCells(board, mark));
    default:
      throw new Error(`Unknown X-O difficulty: ${difficulty}`);
  }
}

/**
 * One sitting of X-O: the board, whose turn it is, and the score over the rounds. Against the computer the
 * player is always X and the computer is O; against another player the two take turns on the same device.
 */
export class XoGame {
  opponent;
  difficulty;
  random;

  board = emptyBoard();
  turn = "x";
  /** Who made the first move of the current round. It alternates, so neither side always starts. */
  starter = "x";
  /** "playing", "won" or "draw". */
  status = "playing";
  /** `{ mark, line }` once someone has won. */
  winner = null;
  scores = { x: 0, o: 0, draws: 0 };

  constructor({ opponent = "ai", difficulty = "medium", random = Math.random } = {}) {
    if (!XO_OPPONENTS.includes(opponent)) throw new Error(`Unknown X-O opponent: ${opponent}`);
    if (!XO_DIFFICULTIES.includes(difficulty)) throw new Error(`Unknown X-O difficulty: ${difficulty}`);
    this.opponent = opponent;
    this.difficulty = difficulty;
    this.random = random;
  }

  /** True when the computer is the one to move. */
  isAiTurn() {
    return this.opponent === "ai" && this.status === "playing" && this.turn === "o";
  }

  /** A move by the person at the screen. Returns `{ ok: false, reason }` when it is refused. */
  place(cell) {
    if (this.status !== "playing") return { ok: false, reason: "finished" };
    if (this.isAiTurn()) return { ok: false, reason: "waiting" };
    return this.put(cell);
  }

  /** The computer's move. Returns `{ ok: false, reason: "not-ai-turn" }` when it is not its turn. */
  aiMove() {
    if (!this.isAiTurn()) return { ok: false, reason: "not-ai-turn" };
    return this.put(chooseMove(this.board, this.turn, this.difficulty, this.random));
  }

  put(cell) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= XO_CELLS) return { ok: false, reason: "invalid" };
    if (this.board[cell] !== null) return { ok: false, reason: "occupied" };

    const mark = this.turn;
    this.board[cell] = mark;
    const winner = winnerOf(this.board);
    if (winner) {
      this.status = "won";
      this.winner = winner;
      this.scores[mark] += 1;
    } else if (isFull(this.board)) {
      this.status = "draw";
      this.scores.draws += 1;
    } else {
      this.turn = otherMark(mark);
    }
    return { ok: true, cell, mark, status: this.status, finished: this.status !== "playing" };
  }

  /**
   * How the finished round went for the person at the screen: "win", "lose" or "draw" (`null` while playing).
   * Between two players there is no "lose": whoever wins, someone at the screen has won.
   */
  outcome() {
    if (this.status === "draw") return "draw";
    if (this.status !== "won") return null;
    if (this.opponent === "human") return "win";
    return this.winner.mark === "x" ? "win" : "lose";
  }

  /** Starts the next round. The first move passes to the other side if the round was finished; an abandoned round keeps it. */
  newRound() {
    if (this.status !== "playing") this.starter = otherMark(this.starter);
    this.board = emptyBoard();
    this.turn = this.starter;
    this.status = "playing";
    this.winner = null;
  }

  setDifficulty(difficulty) {
    if (!XO_DIFFICULTIES.includes(difficulty)) throw new Error(`Unknown X-O difficulty: ${difficulty}`);
    this.difficulty = difficulty;
  }
}
