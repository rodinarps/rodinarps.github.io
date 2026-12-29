import { XO_CELLS, XO_MARKS, emptyBoard, isFull, otherMark, winnerOf } from "./xo.js";
import { createRoundRecord, hasRoundRecordFields, tallyRounds } from "./roundRecord.js";

/*
 * What is saved of a finished round of X-O, and the statistics worked out from the saved rounds.
 *
 * A round is saved as who started and the cells played, in order ("4083621" and so on). That is all that is
 * needed to replay it, so the board, the winner and the result are never stored: they are worked out when needed.
 * It also lets a record be checked completely when it is read from storage or from an imported file: the moves
 * must be legal, alternate between the two marks, and end exactly when someone wins or the board is full.
 */

export const XO_RECORD_VERSION = 1;

/** The shortest round is 5 moves (a win on the third mark of the first player); the longest fills the board. */
const MOVES_PATTERN = /^[0-8]{5,9}$/;

/**
 * Plays the moves back. Returns `{ board, winner }` (`winner` is `{ mark, line }` or `null` for a draw), or `null`
 * if they are not a complete and legal round.
 */
export function replayRound(starter, moves) {
  if (!XO_MARKS.includes(starter) || typeof moves !== "string" || !MOVES_PATTERN.test(moves)) return null;

  const board = emptyBoard();
  let turn = starter;
  let winner = null;
  for (const character of moves) {
    if (winner !== null) return null; // a move after the round was already over
    const cell = Number(character);
    if (board[cell] !== null) return null;
    board[cell] = turn;
    winner = winnerOf(board);
    turn = otherMark(turn);
  }
  if (winner === null && !isFull(board)) return null; // the round was not finished
  return { board, winner };
}

/** Turns the round that has just finished into the record that gets saved. */
export function createXoRecord(game, options) {
  return createRoundRecord(XO_RECORD_VERSION, game, game.moves.join(""), options);
}

/**
 * Runtime check for data read from storage or an imported file: saved data can be old, damaged or edited by hand.
 */
export function isXoRecord(value) {
  if (typeof value !== "object" || value === null) return false;
  return hasRoundRecordFields(value, XO_RECORD_VERSION) && replayRound(value.starter, value.moves) !== null;
}

/**
 * How a saved round ended. Against the computer the person is X, so it is "win", "lose" or "draw". Between two
 * people it is "x" or "o" for whoever won, or "draw".
 */
export function xoRecordOutcome(record) {
  const { winner } = replayRound(record.starter, record.moves);
  if (winner === null) return "draw";
  if (record.opponent === "human") return winner.mark;
  return winner.mark === "x" ? "win" : "lose";
}

/** The board a saved round ended on, as an array of 9 cells (`null`, "x" or "o"). */
export function xoRecordBoard(record) {
  return replayRound(record.starter, record.moves).board;
}

/**
 * Statistics over saved rounds (oldest first, as the store keeps them).
 * - `vsComputer`: the person's results against the computer, and the longest run of wins in a row.
 * - `levels`: the same results for each level of the computer.
 * - `cells`: how many times the person put an X in each cell, from all the rounds against the computer.
 * - `vsPerson`: the rounds between two people.
 */
export function computeXoStats(records) {
  const cells = Array(XO_CELLS).fill(0);
  const { vsComputer, levels, vsPerson } = tallyRounds(records, xoRecordOutcome, (record) => {
    xoRecordBoard(record).forEach((mark, cell) => {
      if (mark === "x") cells[cell] += 1;
    });
  });
  return { rounds: records.length, vsComputer, levels, cells, vsPerson };
}
