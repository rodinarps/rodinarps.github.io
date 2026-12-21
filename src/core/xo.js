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

/**
 * How often "hard" plays carelessly instead of perfectly, so that it can be beaten. A careless move is a "medium"
 * move: it still takes a win and blocks a loss when it can, so Hard never looks silly in an obvious spot.
 */
export const XO_HARD_CARELESS_CHANCE = 0.2;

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

const boardKey = (board) => board.map((cell) => cell ?? "-").join("");

/** What each position is worth, so a position that is reached in several orders is worked out once. */
const valueCache = new Map();
const bestCellsCache = new Map();

/**
 * How good a position is for `me`, with `turn` to move: a win is worth more the sooner it comes (counted in
 * marks on the board, so the value of a position does not depend on where the search started), a loss costs less
 * the later it comes, and a draw is 0. This is minimax over the whole game, which is small enough to search fully.
 */
function valueOf(board, turn, me) {
  const key = `${me}${turn}${boardKey(board)}`;
  const known = valueCache.get(key);
  if (known !== undefined) return known;

  const marks = board.length - emptyCells(board).length;
  const win = winnerOf(board);
  let value;
  if (win) value = win.mark === me ? 10 - marks : marks - 10;
  else if (isFull(board)) value = 0;
  else {
    value = turn === me ? -Infinity : Infinity;
    for (const cell of emptyCells(board)) {
      board[cell] = turn;
      const next = valueOf(board, otherMark(turn), me);
      board[cell] = null;
      value = turn === me ? Math.max(value, next) : Math.min(value, next);
    }
  }
  valueCache.set(key, value);
  return value;
}

/** Every cell that gives `mark` the best result with perfect play on both sides. */
export function bestCells(board, mark) {
  const key = `${mark}${boardKey(board)}`;
  const known = bestCellsCache.get(key);
  if (known) return [...known];

  const work = [...board];
  const scored = emptyCells(work).map((cell) => {
    work[cell] = mark;
    const value = valueOf(work, otherMark(mark), mark);
    work[cell] = null;
    return { cell, value };
  });
  const best = Math.max(...scored.map((entry) => entry.value));
  const cells = scored.filter((entry) => entry.value === best).map((entry) => entry.cell);
  bestCellsCache.set(key, cells);
  return [...cells];
}

const uniform = (cells) => cells.map((cell) => [cell, 1 / cells.length]);

/** What "medium" plays: a win if there is one, else a block if one is needed, else any free cell. */
function sensibleWeights(board, mark) {
  const forced = winningCell(board, mark) ?? winningCell(board, otherMark(mark));
  return forced !== null ? [[forced, 1]] : uniform(emptyCells(board));
}

/** Mixes two lists of [cell, probability]: `share` of the first and the rest of the second. Sorted by cell. */
function blend(first, share, second) {
  const mixed = new Map();
  for (const [cell, probability] of first) mixed.set(cell, (mixed.get(cell) ?? 0) + probability * share);
  for (const [cell, probability] of second) mixed.set(cell, (mixed.get(cell) ?? 0) + probability * (1 - share));
  return [...mixed].sort((a, b) => a[0] - b[0]);
}

/**
 * How likely the computer is to play each free cell, as a list of [cell, probability] (empty if the board is
 * full). The levels are defined here, so their strength can be measured exactly, without playing games:
 * - easy: any free cell.
 * - medium: wins if it can, blocks you if it must, otherwise any free cell.
 * - hard: perfect play, except that one move in five (XO_HARD_CARELESS_CHANCE) is a medium move.
 * - extreme: perfect play. The best you can do against it is a draw.
 * Each level is at least as good as the one before in every position, so a harder level is never easier.
 */
export function moveWeights(board, mark, difficulty) {
  const free = emptyCells(board);
  if (free.length === 0) return [];

  switch (difficulty) {
    case "easy":
      return uniform(free);
    case "medium":
      return sensibleWeights(board, mark);
    case "hard":
      return blend(sensibleWeights(board, mark), XO_HARD_CARELESS_CHANCE, uniform(bestCells(board, mark)));
    case "extreme":
      return uniform(bestCells(board, mark));
    default:
      throw new Error(`Unknown X-O difficulty: ${difficulty}`);
  }
}

/**
 * The computer's move for `mark`, drawn from `moveWeights`, or `null` if the board is full.
 * `random` returns a number from 0 up to (not including) 1; it is a parameter so the tests can fix it.
 */
export function chooseMove(board, mark, difficulty, random = Math.random) {
  const weights = moveWeights(board, mark, difficulty);
  if (weights.length === 0) return null;

  const roll = random();
  let total = 0;
  for (const [cell, probability] of weights) {
    total += probability;
    if (roll < total) return cell;
  }
  return weights[weights.length - 1][0];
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
  /** The cells played in the current round, in order. With `starter` it is enough to replay the round. */
  moves = [];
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
    this.moves.push(cell);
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
    this.moves = [];
    this.turn = this.starter;
    this.status = "playing";
    this.winner = null;
  }

  setDifficulty(difficulty) {
    if (!XO_DIFFICULTIES.includes(difficulty)) throw new Error(`Unknown X-O difficulty: ${difficulty}`);
    this.difficulty = difficulty;
  }
}
