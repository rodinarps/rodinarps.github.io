import { XO_LINES, otherMark } from "./xo.js";

/*
 * Ultimate X-O: the position and its rules. No page code, so all of it is tested (tests/ultimate.test.js).
 *
 * The board is 9 small boards (numbered 0 to 8, row by row) of 9 cells each (also 0 to 8). A cell is named by its
 * place on the whole board, `board * 9 + cell` (0 to 80), which is how moves are stored.
 *
 * The rules: the cell you play in decides the small board your opponent must play in next (the cell number is the
 * board number). If that board is already decided (won, or full) they may play in any open board. Three in a row
 * wins a small board, and a small board that fills up with no line is a draw and belongs to nobody. Three small
 * boards in a row win the game.
 */

export const UX_BOARDS = 9;
export const UX_CELLS = 81;

/** Who owns a small board: "x", "o", "draw" (full, nobody won) or `null` while it is open. */
export function smallResult(cells, board) {
  const start = board * 9;
  for (const [a, b, c] of XO_LINES) {
    const mark = cells[start + a];
    if (mark !== null && mark === cells[start + b] && mark === cells[start + c]) return mark;
  }
  for (let cell = 0; cell < 9; cell += 1) if (cells[start + cell] === null) return null;
  return "draw";
}

/** Three small boards of the same mark in a line. A drawn board belongs to nobody, so it breaks the line for both. */
export function bigWinner(owners) {
  for (const line of XO_LINES) {
    const [a, b, c] = line;
    const mark = owners[a];
    if ((mark === "x" || mark === "o") && mark === owners[b] && mark === owners[c]) return { mark, line };
  }
  return null;
}

/** A game in progress. It is changed in place by `applyMove` and `undoMove`, which keeps the computer's search fast. */
export function newPosition(starter = "x") {
  return {
    cells: Array(UX_CELLS).fill(null),
    owners: Array(UX_BOARDS).fill(null),
    /** The board the next move must be in, or `null` when any open board will do. */
    next: null,
    turn: starter,
    winner: null,
    finished: false,
    marks: 0,
  };
}

/** Every move that is allowed now, as cell names (0 to 80). */
export function legalMoves(position) {
  if (position.finished) return [];
  const moves = [];
  for (let board = 0; board < UX_BOARDS; board += 1) {
    if (position.next !== null ? board !== position.next : position.owners[board] !== null) continue;
    for (let cell = 0; cell < 9; cell += 1) if (position.cells[board * 9 + cell] === null) moves.push(board * 9 + cell);
  }
  return moves;
}

/** Plays `index` for the side whose turn it is (it must be legal). Returns what is needed to take the move back. */
export function applyMove(position, index) {
  const board = Math.floor(index / 9);
  const cell = index % 9;
  const undo = {
    index,
    board,
    next: position.next,
    owner: position.owners[board],
    turn: position.turn,
    winner: position.winner,
    finished: position.finished,
  };

  position.cells[index] = position.turn;
  position.marks += 1;
  const result = smallResult(position.cells, board);
  if (result !== null) position.owners[board] = result;

  const winner = bigWinner(position.owners);
  if (winner) {
    position.winner = winner;
    position.finished = true;
  } else if (position.owners.every((owner) => owner !== null)) {
    position.finished = true;
  }

  position.next = position.owners[cell] === null ? cell : null;
  position.turn = otherMark(position.turn);
  return undo;
}

export function undoMove(position, undo) {
  position.cells[undo.index] = null;
  position.marks -= 1;
  position.owners[undo.board] = undo.owner;
  position.next = undo.next;
  position.turn = undo.turn;
  position.winner = undo.winner;
  position.finished = undo.finished;
}
