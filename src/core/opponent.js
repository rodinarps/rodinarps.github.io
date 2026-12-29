import { CHOICES } from "./constants.js";
import { DEFAULT_DIFFICULTY, DIFFICULTY_PROFILES } from "./difficulty.js";
import { predictNextMove } from "./predictors.js";
import { counterTo, yieldTo } from "./rules.js";

/** A choice at random. `random` returns a number in [0, 1); it can be replaced so tests are deterministic. */
export function pickRandomChoice(random = Math.random) {
  return CHOICES[Math.floor(random() * CHOICES.length)];
}

/**
 * Picks the AI's move from the rounds already played (never from the player's current move).
 * It guesses what the player will do next and plays the move that beats that guess,
 * except for a share of rounds (set by the difficulty) where it just plays at random,
 * and, on the easiest level, sometimes deliberately plays a move that loses to its guess.
 */
export function chooseAiMove(rounds, difficulty = DEFAULT_DIFFICULTY, random = Math.random) {
  const { randomness, generosity, warmupRounds, predictors } = DIFFICULTY_PROFILES[difficulty];
  if (rounds.length < warmupRounds || random() < randomness) return pickRandomChoice(random);

  const predicted = predictNextMove(rounds, predictors);
  if (!predicted) return pickRandomChoice(random);

  const goesEasyOnYou = generosity > 0 && random() < generosity;
  return goesEasyOnYou ? yieldTo(predicted) : counterTo(predicted);
}
