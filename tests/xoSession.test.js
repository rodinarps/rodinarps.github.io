import { describe, expect, it } from "vitest";
import { XO_NEXT_ROUND_DELAY_MS, XO_SITTING_END_DELAY_MS, sittingControls, sittingOutcome } from "../src/core/xoSession.js";
import { RESULT_DISPLAY_DURATION_MS } from "../src/core/constants.js";
import { xoSittingCues } from "../src/core/sounds.js";

describe("what may be done during a sitting", () => {
  it("allows everything before the first move of a round, except starting a round that has not started", () => {
    expect(sittingControls({ moves: 0, status: "playing", ended: false })).toEqual({ roundOn: false, settings: true, history: true, newRound: false });
  });

  it("allows nothing but ending the game while a round is on", () => {
    for (const moves of [1, 4, 30]) {
      expect(sittingControls({ moves, status: "playing", ended: false })).toEqual({ roundOn: true, settings: false, history: false, newRound: false });
    }
  });

  it("allows everything again once the round is finished, including starting the next one at once", () => {
    for (const status of ["won", "draw"]) {
      expect(sittingControls({ moves: 9, status, ended: false })).toEqual({ roundOn: false, settings: true, history: true, newRound: true });
    }
  });

  it("allows nothing while the result of the sitting is on screen", () => {
    for (const [moves, status] of [[0, "playing"], [5, "playing"], [9, "won"]]) {
      expect(sittingControls({ moves, status, ended: true }), `${moves} ${status}`).toEqual({
        roundOn: moves > 0 && status === "playing",
        settings: false,
        history: false,
        newRound: false,
      });
    }
  });
});

describe("how a sitting ended", () => {
  const scores = (x, o, draws = 0) => ({ x, o, draws });

  it("is nothing when no round was finished", () => {
    expect(sittingOutcome({ opponent: "ai", scores: scores(0, 0) })).toBeNull();
    expect(sittingOutcome({ opponent: "human", scores: scores(0, 0) })).toBeNull();
  });

  it("is a win, a loss or a draw for the person against the computer, who is X", () => {
    expect(sittingOutcome({ opponent: "ai", scores: scores(3, 1) })).toBe("win");
    expect(sittingOutcome({ opponent: "ai", scores: scores(1, 3, 2) })).toBe("lose");
    expect(sittingOutcome({ opponent: "ai", scores: scores(2, 2) })).toBe("draw");
  });

  it("is X, O or a draw between two people", () => {
    expect(sittingOutcome({ opponent: "human", scores: scores(3, 1) })).toBe("x");
    expect(sittingOutcome({ opponent: "human", scores: scores(1, 3) })).toBe("o");
    expect(sittingOutcome({ opponent: "human", scores: scores(2, 2) })).toBe("draw");
  });

  it("is a draw when only drawn rounds were played, whoever the opponent is", () => {
    expect(sittingOutcome({ opponent: "ai", scores: scores(0, 0, 3) })).toBe("draw");
    expect(sittingOutcome({ opponent: "human", scores: scores(0, 0, 1) })).toBe("draw");
  });
});

describe("the times", () => {
  it("leave a finished round on the board about as long as the other game shows its result", () => {
    expect(XO_NEXT_ROUND_DELAY_MS).toBeLessThanOrEqual(RESULT_DISPLAY_DURATION_MS);
    expect(XO_NEXT_ROUND_DELAY_MS).toBeGreaterThanOrEqual(RESULT_DISPLAY_DURATION_MS - 1500);
    expect(XO_SITTING_END_DELAY_MS).toBe(RESULT_DISPLAY_DURATION_MS);
  });

  it("are longer than the sound of the verdict, which must not be cut off by the board being cleaned", () => {
    // The longest verdict is the win, at most 1.4 seconds, after the last mark and the pencil strike (about 1.1 seconds).
    expect(XO_NEXT_ROUND_DELAY_MS).toBeGreaterThan(3000);
  });
});

describe("the sound of a finished sitting", () => {
  it("is the ending of a round, without the strike, and nothing if nothing was played", () => {
    expect(xoSittingCues("win")).toEqual(["xo-win"]);
    expect(xoSittingCues("x")).toEqual(["xo-win"]);
    expect(xoSittingCues("o")).toEqual(["xo-win"]);
    expect(xoSittingCues("lose")).toEqual(["xo-lose"]);
    expect(xoSittingCues("draw")).toEqual(["xo-draw"]);
    expect(xoSittingCues(null)).toEqual([]);
  });
});
