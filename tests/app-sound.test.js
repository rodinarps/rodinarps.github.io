import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app.js";
import { COUNTDOWN_TICKS, roundCue } from "../src/core/sounds.js";

// The App with stand-ins for the page, the storage and the sound player: these tests check which sound is asked
// for at which moment of a match, without a browser.

/** An object whose every method is a spy, unless it is given one. */
const spies = (given = {}) =>
  new Proxy(given, {
    get(target, name) {
      if (!(name in target)) target[name] = vi.fn();
      return target[name];
    },
  });

function setUp({ confirm = true } = {}) {
  const sound = {
    enabled: true,
    log: [],
    play(cue, options) {
      this.log.push(options ? ["play", cue, options] : ["play", cue]);
    },
    playSequence(cues) {
      this.log.push(["sequence", cues]);
    },
    stopAll() {
      this.log.push(["stopAll"]);
    },
    setEnabled(value) {
      this.enabled = value;
      this.log.push(["setEnabled", value]);
    },
  };
  const settingsDialog = { open: vi.fn(), onRejectedSubmit: null };
  const history = {
    isAvailable: true,
    list: vi.fn(() => []),
    add: vi.fn(() => true),
    clear: vi.fn(() => true),
    importJson: vi.fn(() => ({ added: 1, duplicates: 0, invalid: 0 })),
  };
  const preferencesStore = { save: vi.fn(() => true) };
  const soundToggle = { bind: vi.fn(), render: vi.fn() };
  const xo = { bind: vi.fn(), renderSound: vi.fn(), refreshLanguage: vi.fn(), isOpen: false };
  const ultimate = { bind: vi.fn(), renderSound: vi.fn(), refreshLanguage: vi.fn(), isOpen: false };
  const sudoku = { bind: vi.fn(), renderSound: vi.fn(), refreshLanguage: vi.fn(), isOpen: false };
  const view = spies({ confirm: vi.fn(() => confirm) });

  const app = new App(view, settingsDialog, spies(), history, preferencesStore, { language: "ar", difficulty: "easy" }, sound, soundToggle, [xo, ultimate, sudoku]);
  app.start();
  sound.log.length = 0;
  return { app, sound, settingsDialog, history, preferencesStore, soundToggle, view, xo, ultimate, sudoku };
}

/** Starts a match the way the player does: through the settings dialog. */
async function startMatch(context, mode, setting) {
  // Free play has no card or dialog of its own: it is "unlimited" in the rounds dialog, which answers with its mode.
  context.settingsDialog.open.mockResolvedValueOnce({ mode, setting, difficulty: "easy" });
  await context.app.chooseSettings(mode === "free" ? "rounds" : mode);
  context.sound.log.length = 0;
}

const verdictCues = (result, byClock) => [
  ...(byClock ? ["time-up"] : []),
  ...(result === "win" ? ["match-win"] : result === "lose" ? ["match-lose"] : []),
];

beforeEach(() => {
  vi.useFakeTimers();
  globalThis.window = globalThis;
});

afterEach(() => {
  vi.useRealTimers();
  delete globalThis.window;
});

describe("the sounds of the menus", () => {
  it("shows the state of the sound button when the game opens", () => {
    const { soundToggle } = setUp();
    expect(soundToggle.render).toHaveBeenCalledWith(true);
    expect(soundToggle.bind).toHaveBeenCalledTimes(1);
  });

  it("opens the settings dialog with a sound, and starts the match with the start sound", async () => {
    const context = setUp();
    context.settingsDialog.open.mockResolvedValueOnce({ mode: "rounds", setting: 5, difficulty: "easy" });
    await context.app.chooseSettings("rounds");
    expect(context.sound.log).toEqual([["play", "open"], ["stopAll"], ["play", "match-start"]]);
  });

  it("closes the dialog with the mirrored sound when it is cancelled, and starts nothing", async () => {
    const context = setUp();
    context.settingsDialog.open.mockResolvedValueOnce(null);
    await context.app.chooseSettings("time");
    expect(context.sound.log).toEqual([["play", "open"], ["play", "close"]]);
  });

  it("refuses a number that is not allowed with the error sound", () => {
    const { settingsDialog, sound } = setUp();
    settingsDialog.onRejectedSubmit();
    expect(sound.log).toEqual([["play", "error"]]);
  });

  it("starts again with the start sound, and silences the old match first", async () => {
    const context = setUp();
    await startMatch(context, "rounds", 5);
    context.app.requestRestart();
    expect(context.sound.log).toEqual([["stopAll"], ["play", "match-start"]]);
  });

  it("silences everything when the player leaves for the menu, and answers with a tap like the history's back button", async () => {
    const context = setUp();
    await startMatch(context, "rounds", 5);
    context.app.requestHome();
    expect(context.sound.log).toEqual([["stopAll"], ["play", "tap"]]);
  });

  it("makes no sound when the player changes their mind about leaving", async () => {
    const context = setUp({ confirm: false });
    await startMatch(context, "rounds", 5);
    context.app.requestHome();
    context.app.requestRestart();
    expect(context.sound.log).toEqual([]);
  });

  it("taps when + or - moves the number, and refuses when it is already at its limit", () => {
    const { settingsDialog, sound } = setUp();
    settingsDialog.onStep(true);
    settingsDialog.onStep(false);
    expect(sound.log).toEqual([["play", "tap"], ["play", "error"]]);
  });
});

describe("the sounds of a round", () => {
  it("plays the result of the round, the way the banner and the colours show it", async () => {
    const context = setUp();
    const seen = new Set();
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await startMatch(context, "rounds", 5);
      context.app.playRound(["rock", "paper", "scissors"][attempt % 3]);
      const { result } = context.app.match.rounds[0];
      seen.add(result);
      expect(context.sound.log).toEqual([["sequence", [roundCue(result)]]]);
    }
    expect([...seen].sort()).toEqual(["lose", "tie", "win"]);
  });

  it("adds the verdict of the match after the sound of the last round, one chain so they never overlap", async () => {
    const context = setUp();
    const seen = new Set();
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await startMatch(context, "rounds", 1);
      context.app.playRound(["rock", "paper", "scissors"][attempt % 3]);
      const { result } = context.app.match.rounds[0];
      seen.add(result);
      expect(context.sound.log).toEqual([["sequence", [roundCue(result), ...verdictCues(result, false)]]]);
    }
    expect(seen.size).toBe(3);
  });

  it("makes no verdict sound for a match nobody scored in, like the banner that says no scores", async () => {
    const context = setUp();
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await startMatch(context, "rounds", 1);
      context.app.playRound("rock");
      if (context.app.match.rounds[0].result === "tie") {
        expect(context.sound.log).toEqual([["sequence", ["round-tie"]]]);
        return;
      }
    }
    throw new Error("no tie in 60 rounds");
  });
});

describe("the sounds of a timed match", () => {
  it("warns at thirty seconds, ticks the last five, and ends with the clock sound", async () => {
    const context = setUp();
    await startMatch(context, "time", 1);
    vi.advanceTimersByTime(60_000);

    const ticks = Array.from({ length: COUNTDOWN_TICKS }, (_, index) => ["play", "tick", { detuneCents: index * 100 }]);
    expect(context.sound.log).toEqual([["play", "time-low", { detuneCents: 0 }], ...ticks, ["sequence", ["time-up"]]]);
  });

  it("announces the verdict after the clock sound when something was scored", async () => {
    const context = setUp();
    await startMatch(context, "time", 1);
    context.app.playRound("rock");
    const { result } = context.app.match.rounds[0];
    context.sound.log.length = 0;

    vi.advanceTimersByTime(60_000);
    expect(context.sound.log.at(-1)).toEqual(["sequence", verdictCues(result, true)]);
  });

  it("pauses and resumes with mirrored sounds, and counts down nothing while paused", async () => {
    const context = setUp();
    await startMatch(context, "time", 1);

    context.app.togglePause();
    vi.advanceTimersByTime(40_000);
    context.app.togglePause();
    expect(context.sound.log).toEqual([["play", "pause"], ["play", "resume"]]);
  });

  it("stops counting down once the player leaves", async () => {
    const context = setUp();
    await startMatch(context, "time", 1);
    context.app.requestHome();
    context.sound.log.length = 0;
    vi.advanceTimersByTime(60_000);
    expect(context.sound.log).toEqual([]);
  });
});

describe("the sounds of free play", () => {
  it("sounds the verdict when the player ends the session, without the clock sound", async () => {
    const context = setUp();
    const seen = new Set();
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await startMatch(context, "free", 0);
      context.app.playRound(["rock", "paper", "scissors"][attempt % 3]);
      const { result } = context.app.match.rounds[0];
      seen.add(result);
      context.sound.log.length = 0;

      context.app.requestFinish();
      // A tie leaves 0 - 0: no verdict, so the session closes with the closing sound instead.
      const expected = result === "tie" ? ["close"] : verdictCues(result, false);
      expect(context.sound.log).toEqual([["sequence", expected]]);
    }
    expect(seen.size).toBe(3);
  });

  it("closes with the closing sound when the player ends a session in which nothing was played", async () => {
    const context = setUp();
    await startMatch(context, "free", 0);
    context.app.requestFinish();
    expect(context.sound.log).toEqual([["sequence", ["close"]]]);
  });
});

describe("the sounds of notices", () => {
  it("says no to an export with nothing to export", () => {
    const { app, sound, view } = setUp();
    app.exportHistory();
    expect(sound.log).toEqual([["play", "error"]]);
    expect(view.showToast).toHaveBeenCalled();
  });

  it("says yes when the history is cleared, and no when it cannot be", () => {
    const { app, sound, history } = setUp();
    app.clearHistory();
    history.clear.mockReturnValueOnce(false);
    app.clearHistory();
    expect(sound.log).toEqual([["play", "success"], ["play", "error"]]);
  });

  it("says yes to an imported backup, and no to a file that is too big or damaged", async () => {
    const { app, sound, history } = setUp();
    await app.importHistory({ size: 10, text: async () => "[]" });
    expect(sound.log.pop()).toEqual(["play", "success"]);

    await app.importHistory({ size: 99_000_000, text: async () => "" });
    expect(sound.log.pop()).toEqual(["play", "error"]);

    history.importJson.mockImplementationOnce(() => {
      throw new Error("damaged");
    });
    await app.importHistory({ size: 10, text: async () => "{" });
    expect(sound.log.pop()).toEqual(["play", "error"]);
  });

  it("says no when a finished match cannot be saved, but only the first time, like the toast", async () => {
    const context = setUp();
    context.history.add.mockReturnValue(false);
    context.settingsDialog.open.mockResolvedValue({ mode: "rounds", setting: 1, difficulty: "easy" });
    const errors = () => context.sound.log.filter(([kind, cue]) => kind === "play" && cue === "error").length;

    await context.app.chooseSettings("rounds");
    context.app.playRound("rock");
    expect(errors()).toBe(1);

    await context.app.chooseSettings("rounds");
    context.app.playRound("rock");
    expect(errors()).toBe(1);
  });
});

describe("the sound button", () => {
  it("turns sound off silently and remembers it, then turns it on with a tap and remembers that too", () => {
    const { app, sound, soundToggle, preferencesStore } = setUp();

    app.toggleSound();
    expect(sound.log).toEqual([["setEnabled", false]]);
    expect(preferencesStore.save).toHaveBeenLastCalledWith({ sound: false });
    expect(soundToggle.render).toHaveBeenLastCalledWith(false);

    app.toggleSound();
    expect(sound.log).toEqual([["setEnabled", false], ["setEnabled", true], ["play", "tap"]]);
    expect(preferencesStore.save).toHaveBeenLastCalledWith({ sound: true });
    expect(soundToggle.render).toHaveBeenLastCalledWith(true);
  });
});

describe("a page that is hidden during a timed match", () => {
  it("pauses the match, so the clock stops while nobody is looking", async () => {
    const context = setUp();
    await startMatch(context, "time", 1);
    vi.advanceTimersByTime(3000);
    const remaining = context.app.match.remaining;

    context.app.pauseForHiddenPage();

    expect(context.app.match.status).toBe("paused");
    expect(context.view.setPaused).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(10_000);
    expect(context.app.match.remaining).toBe(remaining);
  });

  it("does not resume a match that was already paused by the player", async () => {
    const context = setUp();
    await startMatch(context, "time", 1);
    context.app.togglePause();
    context.app.pauseForHiddenPage();
    expect(context.app.match.status).toBe("paused");
  });

  it("leaves a match that has no clock alone", async () => {
    const context = setUp();
    await startMatch(context, "rounds", 5);
    context.app.pauseForHiddenPage();
    expect(context.app.match.status).toBe("playing");
  });

  it("does nothing when there is no match", () => {
    const { app } = setUp();
    expect(() => app.pauseForHiddenPage()).not.toThrow();
  });
});

describe("unlimited, chosen in the rounds dialog", () => {
  it("starts free play, with its finish button and no clock, and remembers the number of rounds for the next time", async () => {
    const context = setUp();
    await startMatch(context, "rounds", 30);
    context.app.stopTimers();
    await startMatch(context, "free", 0);
    expect(context.app.match.mode).toBe("free");
    expect(context.view.setFinishVisible).toHaveBeenLastCalledWith(true);
    expect(context.view.setPauseVisible).toHaveBeenLastCalledWith(false);
    expect(context.app.lastSetting.rounds).toBe(30);
  });

  it("opens the rounds dialog with unlimited chosen again after a game of it, and with a number after a game of rounds", async () => {
    const context = setUp();
    await startMatch(context, "free", 0);
    context.settingsDialog.open.mockResolvedValueOnce(null);
    await context.app.chooseSettings("rounds");
    expect(context.settingsDialog.open).toHaveBeenLastCalledWith("rounds", 10, "easy", true);

    await startMatch(context, "rounds", 60);
    context.settingsDialog.open.mockResolvedValueOnce(null);
    await context.app.chooseSettings("rounds");
    expect(context.settingsDialog.open).toHaveBeenLastCalledWith("rounds", 60, "easy", false);
  });

  it("never offers unlimited in the time dialog", async () => {
    const context = setUp();
    await startMatch(context, "free", 0);
    context.settingsDialog.open.mockResolvedValueOnce(null);
    await context.app.chooseSettings("time");
    expect(context.settingsDialog.open).toHaveBeenLastCalledWith("time", 10, "easy", false);
  });
});
