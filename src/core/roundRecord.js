import { MAX_RECORD_ID_LENGTH } from "./constants.js";
import { XO_DIFFICULTIES, XO_OPPONENTS } from "./xo.js";
import { generateMatchId } from "./record.js";

/*
 * The parts of a saved round that X-O and Ultimate X-O have in common: the fields around the moves, how they are
 * checked, and the statistics that only need to know how each round ended. What the moves look like, how they are
 * replayed and what else is counted belongs to each game (xoRecord.js, ultimateRecord.js).
 */

/** Everything of a saved round but its moves: who played, when, and who started. */
export function createRoundRecord(version, game, moves, { id = generateMatchId(), now = new Date() } = {}) {
  return {
    version,
    id,
    playedAt: now.toISOString(),
    opponent: game.opponent,
    difficulty: game.opponent === "ai" ? game.difficulty : null,
    starter: game.starter,
    moves,
  };
}

/**
 * Whether the fields around the moves are right: the version, an id of a sensible length, a date that can be read, an
 * opponent that exists, and a level only when the opponent is the computer. The moves are checked by the game.
 */
export function hasRoundRecordFields(record, version) {
  return (
    record.version === version &&
    typeof record.id === "string" &&
    record.id.length > 0 &&
    record.id.length <= MAX_RECORD_ID_LENGTH &&
    typeof record.playedAt === "string" &&
    !Number.isNaN(Date.parse(record.playedAt)) &&
    XO_OPPONENTS.includes(record.opponent) &&
    (record.opponent === "ai" ? XO_DIFFICULTIES.includes(record.difficulty) : record.difficulty === null)
  );
}

/**
 * Counts how the saved rounds ended (oldest first, as the store keeps them). `outcomeOf` gives the outcome of a record:
 * "win", "lose" or "draw" against the computer, and "x", "o" or "draw" between two people. `onRoundAgainstComputer` is
 * called for every round against the computer, for what only one game counts.
 *
 * - `vsComputer`: the person's results against the computer, and the longest run of wins in a row.
 * - `levels`: the same results for each level of the computer.
 * - `vsPerson`: the rounds between two people.
 */
export function tallyRounds(records, outcomeOf, onRoundAgainstComputer) {
  const vsComputer = { games: 0, wins: 0, losses: 0, draws: 0, bestStreak: 0 };
  const levels = Object.fromEntries(XO_DIFFICULTIES.map((level) => [level, { games: 0, wins: 0, losses: 0, draws: 0 }]));
  const vsPerson = { games: 0, xWins: 0, oWins: 0, draws: 0 };
  let streak = 0;

  for (const record of records) {
    const outcome = outcomeOf(record);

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
    onRoundAgainstComputer(record);
  }

  return { vsComputer, levels, vsPerson };
}
