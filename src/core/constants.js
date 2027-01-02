export const CHOICES = ["rock", "paper", "scissors"];
export const MODES = ["time", "rounds", "free"];

/** Limits and quick choices for the modes that take a number. Free play has none. */
export const MODE_CONFIG = {
  time: { presets: [5, 10, 15, 30, 60], defaultValue: 10, min: 1, max: 60 },
  // Besides its numbers, the rounds dialog offers "unlimited": the same game without a number of rounds, which is free play.
  rounds: { presets: [10, 30, 60, 90], defaultValue: 10, min: 1, max: 100, unlimitedMode: "free" },
};

export const SECONDS_PER_MINUTE = 60;

// UI timing
export const CLOCK_TICK_MS = 1_000;
export const RESULT_DISPLAY_DURATION_MS = 5_000;
export const TOAST_DURATION_MS = 3_000;
export const LOW_TIME_THRESHOLD_SECONDS = 30;

// History
/** Backup files bigger than this are refused before they are even read. */
export const MAX_IMPORT_BYTES = 5_000_000;

/** The longest id a saved record may have. A longer one in an imported file means the file is damaged or made by hand. */
export const MAX_RECORD_ID_LENGTH = 64;
