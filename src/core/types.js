/**
 * The shapes of the data used across the game, written as JSDoc so editors can understand them.
 * Nothing here runs: it only describes the data. The project is plain JavaScript and has no compiler.
 *
 * @typedef {"rock" | "paper" | "scissors"} Choice
 *
 * @typedef {"time" | "rounds" | "free"} Mode
 *   time: a clock. rounds: a fixed number of rounds. free: no limit, you decide when to stop.
 *
 * @typedef {"time" | "rounds"} CountedMode
 *   The modes that have a setting (minutes or a number of rounds).
 *
 * @typedef {"easy" | "medium" | "hard" | "extreme"} Difficulty
 *
 * @typedef {"win" | "tie" | "lose"} RoundResult
 *
 * @typedef {"playing" | "paused" | "finished"} MatchStatus
 *
 * @typedef {object} RoundPair
 *   What each side played in one round.
 * @property {Choice} playerChoice
 * @property {Choice} aiChoice
 *
 * @typedef {RoundPair & { result: RoundResult }} RoundOutcome
 *
 * @typedef {object} MatchRecord
 *   One finished match, as saved in the browser. Bump `version` if the shape ever changes.
 * @property {2} version
 * @property {string} id Unique id, used to skip duplicates when importing a backup.
 * @property {string} startedAt When the match started (ISO 8601).
 * @property {Mode} mode
 * @property {number} setting Minutes (time mode), number of rounds (rounds mode), or 0 (free play has no setting).
 * @property {Difficulty} difficulty
 * @property {number} playerScore
 * @property {number} aiScore
 * @property {string} rounds Two letters per round: the player's move, then the AI's (r = rock, p = paper, s = scissors).
 */

export {};
