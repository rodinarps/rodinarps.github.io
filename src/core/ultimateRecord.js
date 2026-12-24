import { XO_DIFFICULTIES, XO_MARKS, XO_OPPONENTS } from "./xo.js";
import { generateMatchId } from "./record.js";
import { UX_BOARDS, UX_CELLS, applyMove, legalMoves, newPosition } from "./ultimatePosition.js";

/*
 * What is saved of a finished round of Ultimate X-O, and the statistics worked out from the saved rounds. Like the
 * records of ordinary X-O (xoRecord.js) it is the replay of the round: who started and the cells played in order,
 * each as two digits (the small board, then the cell in it: "47" is the cell 7 of the board 4). The result is never
 * stored, only worked out, and the whole record is checked when it is read: every move must have been allowed
 * where the previous one sent the player, and the round must end exactly when someone wins or every board is decided.
 */

export const UX_RECORD_VERSION = 1;

const MAX_ID_LENGTH = 64;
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
export function createUltimateRecord(game, { id = generateMatchId(), now = new Date() } = {}) {
  return {
    version: UX_RECORD_VERSION,
    id,
    playedAt: now.toISOString(),
    opponent: game.opponent,
    difficulty: game.opponent === "ai" ? game.difficulty : null,
    starter: game.starter,
    moves: game.moves.map((index) => `${Math.floor(index / 9)}${index % 9}`).join(""),
  };
}

/** Runtime check for data read from storage or an imported file: it can be old, damaged or edited by hand. */
export function isUltimateRecord(value) {
  if (typeof value !== "object" || value === null) return false;
  const record = value;
  return (
    record.version === UX_RECORD_VERSION &&
    typeof record.id === "string" &&
    record.id.length > 0 &&
    record.id.length <= MAX_ID_LENGTH &&
    typeof record.playedAt === "string" &&
    !Number.isNaN(Date.parse(record.playedAt)) &&
    XO_OPPONENTS.includes(record.opponent) &&
    (record.opponent === "ai" ? XO_DIFFICULTIES.includes(record.difficulty) : record.difficulty === null) &&
    replayUltimate(record.starter, record.moves) !== null
  );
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
  const vsComputer = { games: 0, wins: 0, losses: 0, draws: 0, bestStreak: 0 };
  const levels = Object.fromEntries(XO_DIFFICULTIES.map((level) => [level, { games: 0, wins: 0, losses: 0, draws: 0 }]));
  const smallBoards = { won: 0, lost: 0, drawn: 0 };
  const cells = Array(9).fill(0);
  const vsPerson = { games: 0, xWins: 0, oWins: 0, draws: 0 };
  let streak = 0;

  for (const record of records) {
    const outcome = ultimateRecordOutcome(record);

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
  }

  return { rounds: records.length, vsComputer, levels, smallBoards, cells, vsPerson };
}
