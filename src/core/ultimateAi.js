import { XO_LINES, otherMark } from "./xo.js";
import { applyMove, legalMoves, undoMove } from "./ultimatePosition.js";

/*
 * The computer's play in Ultimate X-O. The game is far too big to solve completely (that is possible for ordinary
 * X-O), so the levels differ in how many moves ahead the computer looks, and they are measured by playing them
 * against each other (tests/ultimateAi.test.js), not just assumed to be in the right order.
 * - easy: any allowed move.
 * - medium: wins the game or a small board if it can, blocks a small board you were about to win, otherwise any move.
 * - hard: looks 2 moves ahead (its move and your answer), except that one move in five is a medium move.
 * - extreme: looks 4 moves ahead, always.
 */

/** How often "hard" plays carelessly instead of searching. A careless move is a medium move, never a blunder. */
export const UX_HARD_CARELESS_CHANCE = 0.2;

/**
 * How many moves ahead (counting its own) each searching level looks. Measured in 40-game tournaments (see the
 * tests): hard scores 0.78 against medium, and extreme 0.88 against hard. Extreme's slowest move takes well under
 * a tenth of a second on a laptop, so the screen does not freeze while it thinks.
 */
export const UX_SEARCH_DEPTH = { hard: 2, extreme: 4 };

const WIN_SCORE = 100_000;
/** How much owning each small board is worth: the middle one takes part in the most lines. */
const BOARD_VALUE = [3, 2, 3, 2, 5, 2, 3, 2, 3];
const LINES_THROUGH = Array.from({ length: 9 }, (_, cell) => XO_LINES.filter((line) => line.includes(cell)));

const pick = (list, random) => list[Math.floor(random() * list.length)];

/** Would `mark` win the small board of `index` by playing there? (Looks only: the cell is left as it was.) */
function winsSmallBoard(cells, index, mark) {
  const start = index - (index % 9);
  const previous = cells[index];
  cells[index] = mark;
  const cell = index % 9;
  const wins = LINES_THROUGH[cell].some(([a, b, c]) => cells[start + a] === mark && cells[start + b] === mark && cells[start + c] === mark);
  cells[index] = previous;
  return wins;
}

/** The "medium" move. */
export function sensibleMove(position, random) {
  const moves = legalMoves(position);
  const me = position.turn;
  const other = otherMark(me);

  const winsGame = moves.filter((index) => {
    const undo = applyMove(position, index);
    const wins = position.winner !== null && position.winner.mark === me;
    undoMove(position, undo);
    return wins;
  });
  if (winsGame.length > 0) return pick(winsGame, random);

  const takesBoard = moves.filter((index) => winsSmallBoard(position.cells, index, me));
  if (takesBoard.length > 0) return pick(takesBoard, random);

  const blocks = moves.filter((index) => winsSmallBoard(position.cells, index, other));
  if (blocks.length > 0) return pick(blocks, random);

  return pick(moves, random);
}

/** How the position looks for `me`: boards owned, lines of boards in the making, and lines in the open boards. */
export function evaluate(position, me) {
  const other = otherMark(me);
  const { cells, owners } = position;
  let score = 0;

  for (let board = 0; board < 9; board += 1) {
    const owner = owners[board];
    if (owner === me) score += 20 + BOARD_VALUE[board] * 2;
    else if (owner === other) score -= 20 + BOARD_VALUE[board] * 2;
    else if (owner === null) {
      const start = board * 9;
      for (const [a, b, c] of XO_LINES) {
        let mine = 0;
        let theirs = 0;
        for (const cell of [cells[start + a], cells[start + b], cells[start + c]]) {
          if (cell === me) mine += 1;
          else if (cell === other) theirs += 1;
        }
        if (theirs === 0 && mine > 0) score += mine === 2 ? 5 : 1;
        else if (mine === 0 && theirs > 0) score -= theirs === 2 ? 5 : 1;
      }
      if (cells[start + 4] === me) score += 1;
      else if (cells[start + 4] === other) score -= 1;
    }
  }

  // Lines of small boards. A drawn board belongs to nobody, so a line through it can no longer be won.
  for (const [a, b, c] of XO_LINES) {
    let mine = 0;
    let theirs = 0;
    let dead = false;
    for (const owner of [owners[a], owners[b], owners[c]]) {
      if (owner === me) mine += 1;
      else if (owner === other) theirs += 1;
      else if (owner === "draw") dead = true;
    }
    if (dead) continue;
    if (theirs === 0) score += mine === 2 ? 40 : mine === 1 ? 8 : 0;
    else if (mine === 0) score -= theirs === 2 ? 40 : 8;
  }
  return score;
}

/** Tries the moves that win a small board first, then the ones that take one away from the opponent, then the middle. */
function ordered(position, moves) {
  const me = position.turn;
  const other = otherMark(me);
  const priority = (index) => (winsSmallBoard(position.cells, index, me) ? 3 : winsSmallBoard(position.cells, index, other) ? 2 : index % 9 === 4 ? 1 : 0);
  return moves
    .map((index) => ({ index, value: priority(index) }))
    .sort((first, second) => second.value - first.value)
    .map((entry) => entry.index);
}

/** Alpha-beta search (negamax): the score of the position for the side to move, looking `depth` moves ahead. */
function search(position, depth, alpha, beta, ply) {
  if (position.winner) return -(WIN_SCORE - ply); // the side that has just moved has won
  if (position.finished) return 0;
  if (depth === 0) return evaluate(position, position.turn);

  let best = -Infinity;
  for (const index of ordered(position, legalMoves(position))) {
    const undo = applyMove(position, index);
    const score = -search(position, depth - 1, -beta, -alpha, ply + 1);
    undoMove(position, undo);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** The best move found by looking `depth` moves ahead; moves that are equally good are chosen between at random. */
export function searchMove(position, depth, random) {
  let bestScore = -Infinity;
  let best = [];
  for (const index of ordered(position, legalMoves(position))) {
    const undo = applyMove(position, index);
    // Scores are whole numbers, so a window just under the best score so far still gives every tie its exact value.
    const score = -search(position, depth - 1, -Infinity, -(bestScore - 1), 1);
    undoMove(position, undo);
    if (score > bestScore) {
      bestScore = score;
      best = [index];
    } else if (score === bestScore) {
      best.push(index);
    }
  }
  return pick(best, random);
}

/** The computer's move for the side whose turn it is, or `null` if there is none. */
export function chooseUltimateMove(position, difficulty, random = Math.random) {
  const moves = legalMoves(position);
  if (moves.length === 0) return null;

  switch (difficulty) {
    case "easy":
      return pick(moves, random);
    case "medium":
      return sensibleMove(position, random);
    case "hard":
      return random() < UX_HARD_CARELESS_CHANCE ? sensibleMove(position, random) : searchMove(position, UX_SEARCH_DEPTH.hard, random);
    case "extreme":
      return searchMove(position, UX_SEARCH_DEPTH.extreme, random);
    default:
      throw new Error(`Unknown difficulty: ${difficulty}`);
  }
}
