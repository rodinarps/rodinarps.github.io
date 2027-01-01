import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { LOW_TIME_THRESHOLD_SECONDS } from "../src/core/constants.js";
import {
  COUNTDOWN_STEP_CENTS,
  COUNTDOWN_TICKS,
  SEQUENCE_GAP_SECONDS,
  SOUND_CUES,
  SOUND_CUE_IDS,
  SOUND_LEVELS,
  countdownCue,
  finishCues,
  isSoundCue,
  matchEndCue,
  matchEndCues,
  pauseCue,
  roundCue,
  soundFileName,
  stepCue,
  SUDOKU_DIGIT_CENTS,
  sudokuDigitCues,
  sudokuHintCues,
  sudokuPauseCue,
  sudokuWriteCue,
  ultimateMoveCues,
  xoEndCues,
  xoMarkCue,
} from "../src/core/sounds.js";
import { finalBanner } from "../src/ui/messages.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("the sound catalogue", () => {
  it("gives every cue a known level, a group and a length limit", () => {
    for (const [cue, spec] of Object.entries(SOUND_CUES)) {
      expect(Object.hasOwn(SOUND_LEVELS, spec.level), `${cue}: ${spec.level}`).toBe(true);
      expect(spec.group, cue).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(spec.maxMs, cue).toBeGreaterThan(0);
      expect(spec.event.length, cue).toBeGreaterThan(5);
    }
  });

  it("is quietest for taps and loudest for the start and end of a match: loudness follows importance", () => {
    const { ui, tick, notice, result, alert, milestone } = SOUND_LEVELS;
    expect(ui).toBeLessThan(tick);
    expect(tick).toBeLessThan(notice);
    expect(notice).toBeLessThan(result);
    expect(result).toBe(alert);
    expect(result).toBeLessThan(milestone);
    expect(milestone - ui).toBeLessThanOrEqual(9);
  });

  it("keeps every single cue under 2 seconds", () => {
    for (const [cue, spec] of Object.entries(SOUND_CUES)) expect(spec.maxMs, cue).toBeLessThanOrEqual(2000);
  });

  it("keeps even the longest chain of cues under 3 seconds (WCAG 1.4.2, technique G60)", () => {
    const seconds = (cue) => SOUND_CUES[cue].maxMs / 1000;
    const chain = (cues) => cues.reduce((sum, cue) => sum + seconds(cue), 0) + SEQUENCE_GAP_SECONDS * (cues.length - 1);

    const longestVerdict = Math.max(...["match-win", "match-lose", "match-tie"].map(seconds));
    expect(chain(["round-win", "match-win"])).toBeLessThan(3);
    expect(chain(["time-up"]) + SEQUENCE_GAP_SECONDS + longestVerdict).toBeLessThan(3);
    expect(chain(["round-lose", "match-lose"])).toBeLessThan(3);
    // X-O: the last mark, the pencil striking the line, then the verdict.
    for (const verdict of ["xo-win", "xo-lose"]) expect(chain(["xo-x", "xo-strike", verdict]), verdict).toBeLessThan(3);
    expect(chain(["xo-o", "xo-draw"])).toBeLessThan(3);
  });

  it("knows its cues and names their files", () => {
    expect(isSoundCue("round-win")).toBe(true);
    expect(isSoundCue("toString")).toBe(false);
    expect(isSoundCue(undefined)).toBe(false);
    expect(soundFileName("round-win")).toBe("round-win.wav");
  });
});

describe("which sound belongs to which event", () => {
  it("has one sound for each way a round can end", () => {
    expect(roundCue("win")).toBe("round-win");
    expect(roundCue("lose")).toBe("round-lose");
    expect(roundCue("tie")).toBe("round-tie");
  });

  it("says the same thing as the final banner: the sound of a match and its words never disagree", () => {
    const toneToCue = { win: "match-win", lose: "match-lose", tie: "match-tie" };
    for (let player = 0; player <= 4; player += 1) {
      for (let ai = 0; ai <= 4; ai += 1) {
        const { tone } = finalBanner(player, ai);
        const expected = player === 0 && ai === 0 ? null : toneToCue[tone];
        expect(matchEndCue(player, ai), `${player} - ${ai}`).toBe(expected);
      }
    }
  });

  it("plays no verdict when nothing was scored", () => {
    expect(matchEndCues({ playerScore: 0, aiScore: 0, byClock: false })).toEqual([]);
    expect(matchEndCues({ playerScore: 0, aiScore: 0, byClock: true })).toEqual(["time-up"]);
  });

  it("sounds the clock running out before the verdict of a timed match", () => {
    expect(matchEndCues({ playerScore: 3, aiScore: 1, byClock: true })).toEqual(["time-up", "match-win"]);
    expect(matchEndCues({ playerScore: 1, aiScore: 3, byClock: false })).toEqual(["match-lose"]);
    expect(matchEndCues({ playerScore: 2, aiScore: 2, byClock: false })).toEqual(["match-tie"]);
  });

  it("warns once, when the timer turns red, then ticks the last five seconds one semitone higher each time", () => {
    expect(countdownCue(LOW_TIME_THRESHOLD_SECONDS)).toEqual({ cue: "time-low", detuneCents: 0 });
    for (const left of [LOW_TIME_THRESHOLD_SECONDS + 1, 31, 29, 20, 10, COUNTDOWN_TICKS + 1, 0]) {
      expect(countdownCue(left), String(left)).toBeNull();
    }

    const ticks = Array.from({ length: COUNTDOWN_TICKS }, (_, index) => countdownCue(COUNTDOWN_TICKS - index));
    expect(ticks.map((tick) => tick.cue)).toEqual(Array(COUNTDOWN_TICKS).fill("tick"));
    expect(ticks.map((tick) => tick.detuneCents)).toEqual([0, 100, 200, 300, 400]);
    expect(COUNTDOWN_STEP_CENTS).toBe(100);
  });

  it("always answers when the player ends a free-play session: the verdict, or the closing sound if nothing was scored", () => {
    expect(finishCues(3, 1)).toEqual(["match-win"]);
    expect(finishCues(1, 3)).toEqual(["match-lose"]);
    expect(finishCues(2, 2)).toEqual(["match-tie"]);
    expect(finishCues(0, 0)).toEqual(["close"]);
  });

  it("taps when + or - moves the number and refuses at the limit, so the sound never promises a change that did not happen", () => {
    expect(stepCue(true)).toBe("tap");
    expect(stepCue(false)).toBe("error");
  });

  it("uses mirrored sounds for pausing and resuming", () => {
    expect(pauseCue(true)).toBe("pause");
    expect(pauseCue(false)).toBe("resume");
  });
});

describe("the sounds of X-O", () => {
  it("tells X and O apart by ear", () => {
    expect(xoMarkCue("x")).toBe("xo-x");
    expect(xoMarkCue("o")).toBe("xo-o");
  });

  it("strikes the line before the verdict, and strikes nothing in a draw", () => {
    expect(xoEndCues("win")).toEqual(["xo-strike", "xo-win"]);
    expect(xoEndCues("lose")).toEqual(["xo-strike", "xo-lose"]);
    expect(xoEndCues("draw")).toEqual(["xo-draw"]);
  });

  it("sounds a move of Ultimate X-O: the mark, then the pencil if it took a small board, or the ending if it ended the round", () => {
    expect(ultimateMoveCues("x", null, null)).toEqual(["xo-x"]);
    expect(ultimateMoveCues("o", "draw", null)).toEqual(["xo-o"]); // a drawn board has nothing to strike
    expect(ultimateMoveCues("x", "x", null)).toEqual(["xo-x", "xo-strike"]);
    expect(ultimateMoveCues("o", "o", null)).toEqual(["xo-o", "xo-strike"]);
    // The move that ends the round gives one strike, not two: the ending has its own.
    expect(ultimateMoveCues("x", "x", "win")).toEqual(["xo-x", "xo-strike", "xo-win"]);
    expect(ultimateMoveCues("o", "o", "lose")).toEqual(["xo-o", "xo-strike", "xo-lose"]);
    expect(ultimateMoveCues("x", "draw", "draw")).toEqual(["xo-x", "xo-draw"]);
  });

  it("has its own group of cues, none of them shared with the rock-paper-scissors sounds", () => {
    const own = SOUND_CUE_IDS.filter((cue) => cue.startsWith("xo-"));
    expect(own).toHaveLength(10);
    for (const cue of own) expect(SOUND_CUES[cue].group, cue).toMatch(/^xo-/);
    for (const cue of SOUND_CUE_IDS.filter((id) => !id.startsWith("xo-"))) expect(SOUND_CUES[cue].group, cue).not.toMatch(/^xo-/);
  });
});

describe("the sounds of Sudoku", () => {
  const right = { correct: true, completed: [], solved: false };

  it("sounds a bigger digit higher, on the notes of one scale, so digits can be told apart by ear", () => {
    expect(SUDOKU_DIGIT_CENTS).toHaveLength(9);
    for (let digit = 2; digit <= 9; digit += 1) {
      const step = SUDOKU_DIGIT_CENTS[digit - 1] - SUDOKU_DIGIT_CENTS[digit - 2];
      expect([200, 300], `${digit - 1} to ${digit}`).toContain(step); // whole tones and minor thirds: C D E G A
    }
    expect(sudokuWriteCue(1)).toEqual({ cue: "su-write", detuneCents: 0 });
    expect(sudokuWriteCue(9)).toEqual({ cue: "su-write", detuneCents: 1900 });
  });

  it("follows a wrong digit with the falling sound, and a right digit that completes a unit with the rising one", () => {
    expect(sudokuDigitCues(4, right, true)).toEqual([sudokuWriteCue(4)]);
    expect(sudokuDigitCues(4, { ...right, correct: false }, true)).toEqual([sudokuWriteCue(4), "su-wrong"]);
    expect(sudokuDigitCues(4, { ...right, completed: ["row"] }, true)).toEqual([sudokuWriteCue(4), "su-done"]);
    expect(sudokuDigitCues(4, { ...right, completed: ["row", "column", "box"] }, true)).toEqual([sudokuWriteCue(4), "su-done"]);
  });

  it("sounds the same for every digit of a game that hides its mistakes, until the puzzle is solved", () => {
    const hidden = (result) => sudokuDigitCues(7, result, false);
    expect(hidden(right)).toEqual([sudokuWriteCue(7)]);
    expect(hidden({ ...right, correct: false })).toEqual([sudokuWriteCue(7)]);
    expect(hidden({ ...right, completed: ["box"] })).toEqual([sudokuWriteCue(7)]);
    expect(hidden({ correct: true, completed: ["row", "column", "box"], solved: true })).toEqual([sudokuWriteCue(7), "su-win"]);
  });

  it("ends the puzzle with the win, and nothing between", () => {
    for (const showErrors of [true, false]) {
      expect(sudokuDigitCues(2, { correct: true, completed: ["row", "column", "box"], solved: true }, showErrors)).toEqual([sudokuWriteCue(2), "su-win"]);
    }
  });

  it("sounds a hint, and then what it completed", () => {
    expect(sudokuHintCues({ completed: [], solved: false })).toEqual(["su-hint"]);
    expect(sudokuHintCues({ completed: ["box"], solved: false })).toEqual(["su-hint", "su-done"]);
    expect(sudokuHintCues({ completed: ["box"], solved: true })).toEqual(["su-hint", "su-win"]);
  });

  it("uses mirrored sounds for pausing and resuming", () => {
    expect(sudokuPauseCue(true)).toBe("su-pause");
    expect(sudokuPauseCue(false)).toBe("su-resume");
  });

  it("has its own group of cues, none of them shared with the other games", () => {
    const own = SOUND_CUE_IDS.filter((cue) => cue.startsWith("su-"));
    expect(own).toHaveLength(10);
    for (const cue of own) expect(SOUND_CUES[cue].group, cue).toMatch(/^su-/);
    for (const cue of SOUND_CUE_IDS.filter((id) => !id.startsWith("su-"))) expect(SOUND_CUES[cue].group, cue).not.toMatch(/^su-/);
  });

  it("keeps the longest chain of cues under 3 seconds", () => {
    const seconds = (cue) => SOUND_CUES[cue].maxMs / 1000;
    const chain = (cues) => cues.reduce((sum, cue) => sum + seconds(cue), 0) + SEQUENCE_GAP_SECONDS * (cues.length - 1);
    expect(chain(["su-write", "su-win"])).toBeLessThan(3);
    expect(chain(["su-hint", "su-win"])).toBeLessThan(3);
    expect(chain(["su-write", "su-wrong"])).toBeLessThan(3);
  });
});

describe("every cue is used, and the game plays only cues that exist", () => {
  const app = ["src/app.js", "src/ui/paperScreen.js", "src/ui/notebookScreen.js", "src/ui/xoScreen.js", "src/ui/ultimateScreen.js", "src/ui/sudokuScreen.js"].map(read).join("");

  it("has no cue that nothing plays", () => {
    const quoted = [...app.matchAll(/"([a-z]+(?:-[a-z]+)*)"/g)].map((match) => match[1]).filter(isSoundCue);
    const fromRules = [
      roundCue("win"), roundCue("lose"), roundCue("tie"),
      matchEndCue(1, 0), matchEndCue(0, 1), matchEndCue(1, 1),
      ...matchEndCues({ playerScore: 0, aiScore: 0, byClock: true }),
      pauseCue(true), pauseCue(false),
      countdownCue(LOW_TIME_THRESHOLD_SECONDS).cue, countdownCue(1).cue,
      xoMarkCue("x"), xoMarkCue("o"), ...xoEndCues("win"), ...xoEndCues("lose"), ...xoEndCues("draw"),
      sudokuWriteCue(1).cue, ...sudokuDigitCues(1, { correct: false, completed: [], solved: false }, true).filter((cue) => typeof cue === "string"),
      ...sudokuDigitCues(1, { correct: true, completed: ["row"], solved: false }, true).filter((cue) => typeof cue === "string"),
      ...sudokuHintCues({ completed: ["row"], solved: true }), sudokuPauseCue(true), sudokuPauseCue(false),
    ];

    const used = new Set([...quoted, ...fromRules]);
    expect([...used].sort()).toEqual([...SOUND_CUE_IDS].sort());
  });

  it("only asks the player for cues that exist, and the toasts only for a good or a bad sound", () => {
    const asked = [...app.matchAll(/\.play\("([^"]+)"/g)].map((match) => match[1]);
    expect(asked.length).toBeGreaterThanOrEqual(5);
    for (const cue of asked) expect(isSoundCue(cue), cue).toBe(true);

    const tones = [...app.matchAll(/this\.notify\(.*?(?:"(success|error)"|cleared \? "success" : "error")\)/g)];
    expect(tones.length).toBeGreaterThanOrEqual(7);
    // Every other toast goes through notify(), which plays the sound; only "restarted" has the match-start sound instead.
    expect(app).not.toMatch(/this\.view\.showToast\((?!message\)|t\("msg\.restarted"\))/);
  });
});
