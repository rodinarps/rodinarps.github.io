import { XO_DIFFICULTIES, XO_OPPONENTS, otherMark } from "./xo.js";
import { chooseUltimateMove } from "./ultimateAi.js";
import { UX_CELLS, applyMove, legalMoves, newPosition } from "./ultimatePosition.js";

/*
 * One sitting of Ultimate X-O: the position, whose turn it is, and the score over the rounds. The rules of the
 * position itself (legal moves, small and big wins) are in ultimatePosition.js; this works like XoGame (xo.js).
 */

export { UX_BOARDS, UX_CELLS } from "./ultimatePosition.js";

/**
 * One sitting of Ultimate X-O: the position, whose turn it is, and the score over the rounds. Against the computer
 * the person is X and the computer is O; between two people they take turns on the same device. It works like
 * XoGame (core/xo.js), for the bigger board.
 */
export class UltimateGame {
  opponent;
  difficulty;
  random;

  position = newPosition("x");
  /** Who made the first move of the current round. It alternates, so neither side always starts. */
  starter = "x";
  /** The cells played in the current round, in order (0 to 80). With `starter` it is enough to replay the round. */
  moves = [];
  /** "playing", "won" or "draw". */
  status = "playing";
  /** `{ mark, line }` once someone has three small boards in a line. */
  winner = null;
  scores = { x: 0, o: 0, draws: 0 };

  constructor({ opponent = "ai", difficulty = "medium", random = Math.random } = {}) {
    if (!XO_OPPONENTS.includes(opponent)) throw new Error(`Unknown opponent: ${opponent}`);
    if (!XO_DIFFICULTIES.includes(difficulty)) throw new Error(`Unknown difficulty: ${difficulty}`);
    this.opponent = opponent;
    this.difficulty = difficulty;
    this.random = random;
  }

  get turn() {
    return this.position.turn;
  }

  isAiTurn() {
    return this.opponent === "ai" && this.status === "playing" && this.position.turn === "o";
  }

  /** A move by the person at the screen. Returns `{ ok: false, reason }` when it is refused. */
  place(index) {
    if (this.status !== "playing") return { ok: false, reason: "finished" };
    if (this.isAiTurn()) return { ok: false, reason: "waiting" };
    return this.put(index);
  }

  aiMove() {
    if (!this.isAiTurn()) return { ok: false, reason: "not-ai-turn" };
    return this.put(chooseUltimateMove(this.position, this.difficulty, this.random));
  }

  put(index) {
    if (!Number.isInteger(index) || index < 0 || index >= UX_CELLS) return { ok: false, reason: "invalid" };
    if (this.position.cells[index] !== null) return { ok: false, reason: "occupied" };
    if (!legalMoves(this.position).includes(index)) return { ok: false, reason: "wrong-board" };

    const mark = this.position.turn;
    const before = this.position.owners[Math.floor(index / 9)];
    applyMove(this.position, index);
    this.moves.push(index);

    const after = this.position.owners[Math.floor(index / 9)];
    if (this.position.winner) {
      this.status = "won";
      this.winner = this.position.winner;
      this.scores[mark] += 1;
    } else if (this.position.finished) {
      this.status = "draw";
      this.scores.draws += 1;
    }
    return {
      ok: true,
      index,
      board: Math.floor(index / 9),
      cell: index % 9,
      mark,
      /** What this move made of its small board: "x", "o" or "draw", or `null` if the board is still open. */
      boardResult: before === null ? after : null,
      status: this.status,
      finished: this.status !== "playing",
    };
  }

  /** How the finished round went for the person at the screen: "win", "lose" or "draw" (`null` while playing). */
  outcome() {
    if (this.status === "draw") return "draw";
    if (this.status !== "won") return null;
    if (this.opponent === "human") return "win";
    return this.winner.mark === "x" ? "win" : "lose";
  }

  /** Starts the next round. The first move passes to the other side if the round was finished. */
  newRound() {
    if (this.status !== "playing") this.starter = otherMark(this.starter);
    this.position = newPosition(this.starter);
    this.moves = [];
    this.status = "playing";
    this.winner = null;
  }

  setDifficulty(difficulty) {
    if (!XO_DIFFICULTIES.includes(difficulty)) throw new Error(`Unknown difficulty: ${difficulty}`);
    this.difficulty = difficulty;
  }
}
