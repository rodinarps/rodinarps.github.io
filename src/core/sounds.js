import { LOW_TIME_THRESHOLD_SECONDS } from "./constants.js";

/*
 * The sound design of the game: which sound belongs to which event, and why.
 * No page code here, so the choices below are fully tested (tests/sounds.test.js, tests/sound-files.test.js).
 *
 * The rules the sounds follow (the references are listed in README.md):
 *
 * 1. A sound is played only when it tells the player something: a result, a change of state, a warning, a
 *    confirmation. Pure decoration is left out, and every sound is also shown on screen, so nothing is
 *    announced by sound alone (WCAG 1.3.3, 1.4.1).
 * 2. Direction of pitch carries the meaning (earcon design, Brewster): rising = success or "more", falling =
 *    failure or "less", flat = neutral. Major triads sound positive, minor ones sad, and an open fifth (no third)
 *    is neutral, so it is used for draws and for "time is up".
 * 3. Cues form a family: the match-end cues are longer versions of the round cues (same notes, plus a held chord),
 *    and opposite actions use mirrored notes (open/close, pause/resume).
 * 4. Urgency follows the research on warning sounds (Edworthy): faster and higher means more urgent. The last
 *    seconds of a timed match therefore tick faster in pitch, one semitone more per second.
 * 5. Loudness follows importance: 2 to 3 LU between neighbouring kinds of cue, 9 LU from the quietest to the loudest.
 *    It is measured with ITU-R BS.1770 / EBU R 128 (momentary loudness, K-weighted, 400 ms window), and the peaks
 *    stay below -1 dBFS, with room left for two cues sounding at once.
 * 6. Every cue is shorter than 2 seconds, and any chain of cues is shorter than 3 seconds (WCAG 1.4.2).
 * 7. Sound is never forced: it starts only after the player's first click or key press (browser autoplay rules),
 *    and a button in the top bar turns it off for good (see ui/soundToggle.js).
 */

/** How loud each kind of cue is: momentary loudness in LUFS (EBU R 128: K-weighted, 400 ms window). */
export const SOUND_LEVELS = {
  /** Taps, opening and closing, pause and resume: they only confirm an action, so they are the quietest. */
  ui: -26,
  /** The countdown ticks of the last seconds. */
  tick: -24,
  /** Success and error notices. */
  notice: -22,
  /** The result of one round, and the "time is running out" warning. */
  result: -20,
  alert: -20,
  /** Start and end of a match: the moments the player should not miss. */
  milestone: -17,
};

/** The loudest a sample may be, in dBFS (EBU R 128 allows -1 dBTP; the files are kept just under it). */
export const SOUND_PEAK_CEILING_DB = -1;

/** How far a file's loudness may be from its level's target, in LU. */
export const SOUND_LEVEL_TOLERANCE_LU = 1;

/**
 * Every cue. `group` is a choke group: a new cue of the same group cuts the one still sounding, so fast play
 * never piles sounds on top of each other. `maxMs` is the longest the file may be.
 */
export const SOUND_CUES = {
  "round-win": { group: "round", level: "result", maxMs: 600, event: "You win a round" },
  "round-lose": { group: "round", level: "result", maxMs: 600, event: "You lose a round" },
  "round-tie": { group: "round", level: "result", maxMs: 600, event: "A round ends in a tie" },
  "match-start": { group: "match", level: "milestone", maxMs: 900, event: "A match starts (also after a restart)" },
  "match-win": { group: "match", level: "milestone", maxMs: 1700, event: "You win the match" },
  "match-lose": { group: "match", level: "milestone", maxMs: 1500, event: "The AI wins the match" },
  "match-tie": { group: "match", level: "milestone", maxMs: 1300, event: "The match ends in a tie" },
  "time-up": { group: "match", level: "milestone", maxMs: 1100, event: "The clock of a timed match runs out" },
  "time-low": { group: "alert", level: "alert", maxMs: 400, event: "Thirty seconds are left" },
  tick: { group: "tick", level: "tick", maxMs: 100, event: "Each of the last five seconds" },
  tap: { group: "ui", level: "ui", maxMs: 150, event: "A choice in a menu, a language switch, navigation" },
  open: { group: "ui", level: "ui", maxMs: 200, event: "The settings dialog opens" },
  close: { group: "ui", level: "ui", maxMs: 200, event: "The settings dialog is cancelled, or a free-play session ends with nothing scored" },
  pause: { group: "ui", level: "ui", maxMs: 200, event: "A timed match is paused" },
  resume: { group: "ui", level: "ui", maxMs: 200, event: "A timed match is resumed" },
  success: { group: "notice", level: "notice", maxMs: 450, event: "A backup is saved or imported, history cleared, the app is installed" },
  error: { group: "notice", level: "notice", maxMs: 450, event: "Something failed or was refused (also a + or - button at its limit)" },

  // The X-O games have a sound identity of their own: a student drawing on a notebook (pencil strokes, a page
  // turning, a pencil tapped on the desk) and plucked strings (kalimba) for the results, where the other game has
  // mallets and bells, and notes built on G and E instead of C. The rules above apply to them in the same way.
  "xo-x": { group: "xo-mark", level: "notice", maxMs: 600, event: "X is drawn: two strokes of a pencil" },
  "xo-o": { group: "xo-mark", level: "notice", maxMs: 500, event: "O is drawn: one longer, rounder stroke of a pencil" },
  "xo-blocked": { group: "xo-mark", level: "notice", maxMs: 300, event: "A move is refused: a taken cell, or not your turn" },
  "xo-strike": { group: "xo-result", level: "result", maxMs: 450, event: "The pencil strikes the winning line" },
  "xo-win": { group: "xo-result", level: "milestone", maxMs: 1400, event: "You win a round of X-O (or someone does, between two players)" },
  "xo-lose": { group: "xo-result", level: "milestone", maxMs: 1200, event: "The computer wins a round of X-O" },
  "xo-draw": { group: "xo-result", level: "milestone", maxMs: 900, event: "A round of X-O ends in a draw" },
  "xo-saved": { group: "xo-ui", level: "notice", maxMs: 450, event: "A backup is saved or imported, or the history cleared (X-O screen)" },
  "xo-new": { group: "xo-ui", level: "notice", maxMs: 400, event: "A page is turned: the X-O screen opens, or a new round starts" },
  "xo-tap": { group: "xo-ui", level: "ui", maxMs: 100, event: "A button of the X-O screen" },
};

export const SOUND_CUE_IDS = Object.keys(SOUND_CUES);

export function isSoundCue(value) {
  return typeof value === "string" && Object.hasOwn(SOUND_CUES, value);
}

/** The file name of a cue, inside src/assets/sounds/. */
export function soundFileName(cue) {
  return `${cue}.wav`;
}

/** Seconds of silence between two cues played one after the other. */
export const SEQUENCE_GAP_SECONDS = 0.12;

/** The seconds of the countdown that tick, and how much higher each tick is than the one before (semitones). */
export const COUNTDOWN_TICKS = 5;
export const COUNTDOWN_STEP_CENTS = 100;

// Which cue for which event

/** The sound of one round, from the player's point of view ("win", "lose" or "tie"). */
export function roundCue(result) {
  return `round-${result}`;
}

/**
 * The sound of the end of a match. It follows the same rule as the final banner (ui/messages.js), so the sound
 * and the words never disagree: nothing scored means no verdict, so there is no verdict sound either.
 */
export function matchEndCue(playerScore, aiScore) {
  if (playerScore === 0 && aiScore === 0) return null;
  if (playerScore > aiScore) return "match-win";
  if (aiScore > playerScore) return "match-lose";
  return "match-tie";
}

/**
 * What ending a free-play session by hand sounds. The player pressed the button, so it always answers: with the
 * verdict, or with the closing sound when nothing was scored (there is no verdict to give then).
 */
export function finishCues(playerScore, aiScore) {
  return [matchEndCue(playerScore, aiScore) ?? "close"];
}

/** What a + or - button in the settings dialog sounds: a tap if the number moved, the refusal sound at the limit. */
export function stepCue(changed) {
  return changed ? "tap" : "error";
}

/** The cues that close a match, in order. A timed match first sounds the clock running out. */
export function matchEndCues({ playerScore, aiScore, byClock }) {
  const verdict = matchEndCue(playerScore, aiScore);
  return [...(byClock ? ["time-up"] : []), ...(verdict ? [verdict] : [])];
}

/**
 * What the countdown of a timed match sounds, given the seconds left (after the clock moved): a warning at the
 * point where the timer turns red, then one tick per second that rises by a semitone each time.
 * Returns `null` when nothing sounds.
 */
export function countdownCue(secondsLeft) {
  if (secondsLeft === LOW_TIME_THRESHOLD_SECONDS) return { cue: "time-low", detuneCents: 0 };
  if (secondsLeft >= 1 && secondsLeft <= COUNTDOWN_TICKS) {
    return { cue: "tick", detuneCents: (COUNTDOWN_TICKS - secondsLeft) * COUNTDOWN_STEP_CENTS };
  }
  return null;
}

export function pauseCue(paused) {
  return paused ? "pause" : "resume";
}

// X-O

/** The sound of drawing a mark: X (two strokes, lower) and O (one stroke, higher) are told apart by ear. */
export function xoMarkCue(mark) {
  return mark === "x" ? "xo-x" : "xo-o";
}

/**
 * The cue for the result of a whole sitting after "End game" (see xoSession.js): the ending of a round, without the
 * pencil strike, since no line was made. Nothing sounds if no round was played.
 */
export function xoSittingCues(outcome) {
  if (outcome === null) return [];
  return [outcome === "draw" ? "xo-draw" : outcome === "lose" ? "xo-lose" : "xo-win"];
}

/**
 * The cues of one move of Ultimate X-O: the mark being drawn, then (if the move took a small board) the pencil
 * striking it, or (if the move ended the round) the same ending as ordinary X-O. `boardResult` is what the move
 * made of its small board ("x", "o", "draw", or `null` if it is still open) and `outcome` how the round ended for the
 * person ("win", "lose", "draw", or `null` while it goes on). One strike is enough when the move also ends the round.
 */
export function ultimateMoveCues(mark, boardResult, outcome) {
  const cues = [xoMarkCue(mark)];
  if (outcome !== null) cues.push(...xoEndCues(outcome));
  else if (boardResult === "x" || boardResult === "o") cues.push("xo-strike");
  return cues;
}

/**
 * The cues that close a round of X-O, for the outcome as the person at the screen sees it ("win", "lose" or
 * "draw"). A line was made, so the pencil strikes it first; a draw has no line to strike.
 */
export function xoEndCues(outcome) {
  if (outcome === "draw") return ["xo-draw"];
  return ["xo-strike", outcome === "lose" ? "xo-lose" : "xo-win"];
}
