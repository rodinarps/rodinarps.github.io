import { XO_MARKS } from "./xo.js";
import { createRoundRecord, hasRoundRecordFields, tallyRounds } from "./roundRecord.js";
import { UX_BOARDS, UX_CELLS, applyMove, legalMoves, newPosition } from "./ultimatePosition.js";

/*
 * What is saved of a finished round of Ultimate X-O, and the statistics worked out from the saved rounds. Like the
 * records of ordinary X-O (xoRecord.js) it is the replay of the round: who started and the cells played in order,
 * each as two digits (the small board, then the cell in it: "47" is the cell 7 of the board 4). The result is never
 * stored, only worked out, and the whole record is checked when it is read: every move must have been allowed
 * where the previous one sent the player, and the round must end exactly when someone wins or every board is decided.
 */

export const UX_RECORD_VERSION = 1;

const MOVES_PATTERN = /^(?:[0-8]{2})+$/;

/**
 * Plays the moves back. Returns the final position, or `null` if they are not a complete and legal round.
 */
export function replayUltimate(starter, moves) {
  if (!XO_MARKS.includes(starter) || typeof moves !== "string" || !MOVES_PATTERN.test(moves) || moves.length > UX_CELLS * 2) return null;

  const position = newPosition(starter);
  for (let at = 0; at < moves.length; at += 2) {
    if (position.finished) return null; // a move after the round was already over
    const index = Number(moves[at]) * 9 + Number(moves[at + 1]);
    if (!legalMoves(position).includes(index)) return null;
    applyMove(position, index);
  }
  return position.finished ? position : null; // an unfinished round is not a record
}

/** Turns the round that has just finished into the record that gets saved. */
export function createUltimateRecord(game, options) {
  const moves = game.moves.map((index) => `${Math.floor(index / 9)}${index % 9}`).join("");
  return createRoundRecord(UX_RECORD_VERSION, game, moves, options);
}

/** Runtime check for data read from storage or an imported file: it can be old, damaged or edited by hand. */
export function isUltimateRecord(value) {
  if (typeof value !== "object" || value === null) return false;
  return hasRoundRecordFields(value, UX_RECORD_VERSION) && replayUltimate(value.starter, value.moves) !== null;
}

/**
 * How a saved round ended. Against the computer the person is X, so it is "win", "lose" or "draw". Between two
 * people it is "x" or "o" for whoever won, or "draw".
 */
export function ultimateRecordOutcome(record) {
  const { winner } = replayUltimate(record.starter, record.moves);
  if (winner === null) return "draw";
  if (record.opponent === "human") return winner.mark;
  return winner.mark === "x" ? "win" : "lose";
}

/** Who owned each small board when the round ended: 9 entries, each "x", "o", "draw" or `null` (never decided). */
export function ultimateRecordOwners(record) {
  return [...replayUltimate(record.starter, record.moves).owners];
}

/**
 * Statistics over saved rounds (oldest first, as the store keeps them).
 * - `vsComputer`: the person's results against the computer, and the longest run of wins in a row.
 * - `levels`: the same results for each level of the computer.
 * - `smallBoards`: the small boards the person won and lost, and the drawn ones, in those rounds.
 * - `cells`: how many times the person put an X in each of the 9 places of a small board, over all the rounds
 *   against the computer and all the small boards.
 * - `vsPerson`: the rounds between two people.
 */
export function computeUltimateStats(records) {
  const smallBoards = { won: 0, lost: 0, drawn: 0 };
  const cells = Array(9).fill(0);
  const { vsComputer, levels, vsPerson } = tallyRounds(records, ultimateRecordOutcome, (record) => {
    const position = replayUltimate(record.starter, record.moves);
    for (let board = 0; board < UX_BOARDS; board += 1) {
      const owner = position.owners[board];
      if (owner === "x") smallBoards.won += 1;
      else if (owner === "o") smallBoards.lost += 1;
      else if (owner === "draw") smallBoards.drawn += 1;
    }
    position.cells.forEach((mark, name) => {
      if (mark === "x") cells[name % 9] += 1;
    });
  });
  return { rounds: records.length, vsComputer, levels, smallBoards, cells, vsPerson };
}
