/*
 * The sitting of an X-O game (ordinary or Ultimate): what the people at the screen may do and when, and how a
 * sitting ended. No page code, so it is tested (tests/xoSession.test.js). It is the same for both games.
 *
 * A sitting is a run of rounds with a score. A round that is on cannot be interrupted by changing things that
 * belong between rounds (the opponent, the level), by starting another round or by opening the history. The only
 * way out of it is to end the game, which asks first.
 *
 * Nothing on the screen changes by itself: a finished round stays on the board until the person starts the next
 * one (so it can be looked at, or photographed), and after "End game" the result of the sitting stays on screen
 * until the person leaves, so the history can still be opened.
 */

/**
 * What can be done now. `moves` is how many moves the current round has, `status` is "playing", "won" or "draw",
 * `ended` is true while the result of the sitting is on screen after "End game".
 * - `roundOn`: a round has started and is not finished.
 * - `settings`: the opponent and the level can be changed.
 * - `history`: the history can be opened.
 * - `newRound`: a new round can be started: when the last one is finished, or, after "End game", a new sitting.
 */
export function sittingControls({ moves, status, ended }) {
  const roundOn = moves > 0 && status === "playing" && !ended;
  return { roundOn, settings: !roundOn && !ended, history: !roundOn, newRound: ended || status !== "playing" };
}

/**
 * How the whole sitting went, from the scores: against the computer it is "win", "lose" or "draw" for the person
 * (who is X); between two people it is "x", "o" or "draw". `null` when no round was finished.
 */
export function sittingOutcome({ opponent, scores }) {
  if (scores.x + scores.o + scores.draws === 0) return null;
  if (scores.x === scores.o) return "draw";
  if (opponent === "human") return scores.x > scores.o ? "x" : "o";
  return scores.x > scores.o ? "win" : "lose";
}
