export const DIFFICULTIES = ["easy", "medium", "hard", "extreme"];
export const DEFAULT_DIFFICULTY = "medium";

export function isDifficulty(value) {
  return DIFFICULTIES.includes(value);
}

/**
 * Ways the AI can guess your next move (see predictors.ts):
 * - frequency: your most played move overall
 * - recentFrequency: your most played move in the last few rounds
 * - markov1 / markov2: what you usually play after your last one / last two moves
 * - reaction: how you change your move after winning, losing or tying
 */

/**
 * The AI never sees your current move: it only learns from rounds that are already over.
 * A harder level is simply a better learner, so nobody can beat a player who is truly random.
 */
export const DIFFICULTY_PROFILES = {
  easy: { randomness: 0.7, generosity: 0.5, warmupRounds: 5, predictors: ["frequency"] },
  // The original algorithm, so matches saved before difficulty levels existed count as medium.
  medium: { randomness: 0.3, generosity: 0, warmupRounds: 3, predictors: ["frequency"] },
  hard: { randomness: 0.15, generosity: 0, warmupRounds: 3, predictors: ["recentFrequency", "markov1"] },
  extreme: {
    randomness: 0.05,
    generosity: 0,
    warmupRounds: 2,
    predictors: ["frequency", "recentFrequency", "markov1", "markov2", "reaction"],
  },
};
