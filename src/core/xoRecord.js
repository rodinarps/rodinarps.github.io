import { XO_CELLS, XO_DIFFICULTIES, XO_MARKS, XO_OPPONENTS, emptyBoard, isFull, otherMark, winnerOf } from "./xo.js";
import { generateMatchId } from "./record.js";

/*
 * What is saved of a finished round of X-O, and the statistics worked out from the saved rounds.
 *
 * A round is saved as who started and the cells played, in order ("4083621" and so on). That is all that is
 * needed to replay it, so the board, the winner and the result are never stored: they are worked out when needed.
 * It also lets a record be checked completely when it is read from storage or from an imported file: the moves
 * must be legal, alternate between the two marks, and end exactly when someone wins or the board is full.
 */

export const XO_RECORD_VERSION = 1;

const MAX_ID_LENGTH = 64;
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
export function createXoRecord(game, { id = generateMatchId(), now = new Date() } = {}) {
  return {
    version: XO_RECORD_VERSION,
    id,
    playedAt: now.toISOString(),
    opponent: game.opponent,
    difficulty: game.opponent === "ai" ? game.difficulty : null,
    starter: game.starter,
    moves: game.moves.join(""),
  };
}

/**
 * Runtime check for data read from storage or an imported file: saved data can be old, damaged or edited by hand.
 */
export function isXoRecord(value) {
  if (typeof value !== "object" || value === null) return false;
  const record = value;
  return (
    record.version === XO_RECORD_VERSION &&
    typeof record.id === "string" &&
    record.id.length > 0 &&
    record.id.length <= MAX_ID_LENGTH &&
    typeof record.playedAt === "string" &&
    !Number.isNaN(Date.parse(record.playedAt)) &&
    XO_OPPONENTS.includes(record.opponent) &&
    (record.opponent === "ai" ? XO_DIFFICULTIES.includes(record.difficulty) : record.difficulty === null) &&
    replayRound(record.starter, record.moves) !== null
  );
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
  const vsComputer = { games: 0, wins: 0, losses: 0, draws: 0, bestStreak: 0 };
  const levels = Object.fromEntries(XO_DIFFICULTIES.map((level) => [level, { games: 0, wins: 0, losses: 0, draws: 0 }]));
  const cells = Array(XO_CELLS).fill(0);
  const vsPerson = { games: 0, xWins: 0, oWins: 0, draws: 0 };
  let streak = 0;

  for (const record of records) {
    const outcome = xoRecordOutcome(record);

    if (record.opponent === "human") {
      vsPerson.games += 1;
      if (outcome === "x") vsPerson.xWins += 1;
      else if (outcome === "o") vsPerson.oWins += 1;
      else vsPerson.draws += 1;
      continue;
    }

    const level = levels[record.difficulty];
    vsComputer.games += 1;
    level.games += 1;
    if (outcome === "win") {
      vsComputer.wins += 1;
      level.wins += 1;
      streak += 1;
      vsComputer.bestStreak = Math.max(vsComputer.bestStreak, streak);
    } else {
      streak = 0;
      if (outcome === "lose") {
        vsComputer.losses += 1;
        level.losses += 1;
      } else {
        vsComputer.draws += 1;
        level.draws += 1;
      }
    }
    xoRecordBoard(record).forEach((mark, cell) => {
      if (mark === "x") cells[cell] += 1;
    });
  }

  return { rounds: records.length, vsComputer, levels, cells, vsPerson };
}
