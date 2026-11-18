import { SECONDS_PER_MINUTE } from "./constants.js";
import { DEFAULT_DIFFICULTY } from "./difficulty.js";
import { chooseAiMove } from "./opponent.js";
import { determineRoundResult, verdictFromScores } from "./rules.js";

/**
 * One game session: scores, the player's move history and the remaining
 * time or rounds. Contains no DOM or timers, so it is easy to unit test.
 *
 * - "time" mode: `setting` is minutes; call `tick()` once per second.
 * - "rounds" mode: `setting` is the number of rounds.
 * - "free" mode: `setting` is 0. There is no clock and no round limit; `finish()` ends it.
 */
export class Match {
  total;
  mode;
  /** Minutes (time mode) or number of rounds (rounds mode). */
  setting;
  difficulty;
  startedAt;

  currentStatus = "playing";
  player = 0;
  ai = 0;
  left;
  outcomes = [];

  constructor(mode, setting, difficulty = DEFAULT_DIFFICULTY, startedAt = new Date()) {
    this.mode = mode;
    this.setting = setting;
    this.difficulty = difficulty;
    this.startedAt = startedAt;
    const isValid = mode === "free" ? setting === 0 : Number.isInteger(setting) && setting >= 1;
    if (!isValid) {
      throw new RangeError(`Invalid setting for ${mode} mode: ${setting}`);
    }
    this.total = mode === "time" ? setting * SECONDS_PER_MINUTE : setting;
    this.left = this.total;
  }

  get status() {
    return this.currentStatus;
  }

  get playerScore() {
    return this.player;
  }

  get aiScore() {
    return this.ai;
  }

  /** Seconds left (time mode) or rounds left (rounds mode). */
  get remaining() {
    return this.left;
  }

  /** 0–100: how much of the match has been used up. */
  get progressPercent() {
    return this.total === 0 ? 0 : ((this.total - this.left) / this.total) * 100;
  }

  /** Every round played so far, in order. */
  get rounds() {
    return this.outcomes;
  }

  /** Who is ahead right now, from the player's point of view. */
  get verdict() {
    return verdictFromScores(this.player, this.ai);
  }

  /** Plays one round. Returns `null` when the match is paused or finished. */
  playRound(playerChoice, random = Math.random) {
    if (this.currentStatus !== "playing") return null;

    const aiChoice = chooseAiMove(this.outcomes, this.difficulty, random);
    const result = determineRoundResult(playerChoice, aiChoice);
    const outcome = { playerChoice, aiChoice, result };
    this.outcomes.push(outcome);

    if (result === "win") this.player += 1;
    if (result === "lose") this.ai += 1;

    if (this.mode === "rounds") this.consumeOne();

    return outcome;
  }

  /** Advances the clock by one second. Only counts in time mode while playing. */
  tick() {
    if (this.mode === "time" && this.currentStatus === "playing") this.consumeOne();
  }

  /** Ends the match now. Free play has no end of its own, so this is how it finishes. */
  finish() {
    this.currentStatus = "finished";
  }

  /** Pauses or resumes a time-mode match. No-op otherwise. */
  togglePause() {
    if (this.mode !== "time") return;
    if (this.currentStatus === "playing") this.currentStatus = "paused";
    else if (this.currentStatus === "paused") this.currentStatus = "playing";
  }

  consumeOne() {
    this.left = Math.max(0, this.left - 1);
    if (this.left === 0) this.currentStatus = "finished";
  }
}
