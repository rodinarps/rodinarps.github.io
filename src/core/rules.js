import { CHOICES } from "./constants.js";

const BEATS = {
  rock: "scissors",
  paper: "rock",
  scissors: "paper",
};

/** The choice that beats the given one. */
const COUNTER = {
  rock: "paper",
  paper: "scissors",
  scissors: "rock",
};

/** The choice that loses to the given one. */
export function yieldTo(choice) {
  return BEATS[choice];
}

export function isChoice(value) {
  return CHOICES.includes(value);
}

export function counterTo(choice) {
  return COUNTER[choice];
}

/** Who is ahead, from the player's point of view. */
export function verdictFromScores(player, ai) {
  if (player > ai) return "win";
  if (player < ai) return "lose";
  return "tie";
}

export function determineRoundResult(player, ai) {
  if (player === ai) return "tie";
  return BEATS[player] === ai ? "win" : "lose";
}
