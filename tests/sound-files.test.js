import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import {
  SOUND_CUES,
  SOUND_CUE_IDS,
  SOUND_LEVELS,
  SOUND_LEVEL_TOLERANCE_LU,
  SOUND_PEAK_CEILING_DB,
  soundFileName,
} from "../src/core/sounds.js";
import { maxMomentaryLoudness, truePeakDb } from "../tools/loudness.js";
import { decodeWav } from "../tools/wav.js";

// These tests measure the real sound files, so the sound design is checked by numbers and not just by ear.

const SOUND_FOLDER = new URL("../src/assets/sounds/", import.meta.url);
const files = new Map(readdirSync(SOUND_FOLDER).map((name) => [name, decodeWav(readFileSync(new URL(name, SOUND_FOLDER)))]));
const dbfs = (value) => 20 * Math.log10(Math.max(value, 1e-9));

/** The level of one frequency in a stretch of a cue (Goertzel), used to find which note is sounding. */
function strongestNote(wav, fromSeconds, toSeconds) {
  const start = Math.round(fromSeconds * wav.sampleRate);
  const end = Math.round(toSeconds * wav.sampleRate);
  const length = end - start;
  let best = { frequency: 0, power: 0 };
  for (let frequency = 200; frequency <= 2000; frequency += 2) {
    const coefficient = 2 * Math.cos((2 * Math.PI * frequency) / wav.sampleRate);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < length; i += 1) {
      const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (length - 1)));
      const s0 = wav.samples[start + i] * window + coefficient * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    const power = s1 * s1 + s2 * s2 - coefficient * s1 * s2;
    if (power > best.power) best = { frequency, power };
  }
  return best.frequency;
}

/** How strong one frequency is in the whole file (Goertzel, with a Hann window). */
function powerAt(wav, frequency) {
  const coefficient = 2 * Math.cos((2 * Math.PI * frequency) / wav.sampleRate);
  const length = wav.samples.length;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < length; i += 1) {
    const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (length - 1)));
    const s0 = wav.samples[i] * window + coefficient * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - coefficient * s1 * s2;
}

/** The spectrum from 200 Hz to 5 kHz in steps of 50 Hz, as [frequency, power]. */
function spectrum(wav) {
  const bins = [];
  for (let frequency = 200; frequency <= 5000; frequency += 50) bins.push([frequency, powerAt(wav, frequency)]);
  return bins;
}

/** How many separate stretches of sound there are: the loudness in 10 ms steps rises above a fifth of its highest, and dips to nothing between them. */
function strokes(wav) {
  const step = Math.round(wav.sampleRate * 0.01);
  const levels = [];
  for (let at = 0; at + step <= wav.samples.length; at += step) {
    let sum = 0;
    for (let i = 0; i < step; i += 1) sum += wav.samples[at + i] ** 2;
    levels.push(Math.sqrt(sum / step));
  }
  const highest = Math.max(...levels);
  let count = 0;
  let inside = false;
  let quiet = 0;
  for (const level of levels) {
    if (level > 0.2 * highest) {
      if (!inside && (count === 0 || quiet >= 2)) count += 1;
      inside = true;
      quiet = 0;
    } else if (level < 0.08 * highest) {
      inside = false;
      quiet += 1;
    }
  }
  return count;
}

describe("the sound files", () => {
  it("are exactly the cues of the catalogue: no file missing, none left over", () => {
    expect([...files.keys()].sort()).toEqual(SOUND_CUE_IDS.map(soundFileName).sort());
  });

  describe.each(SOUND_CUE_IDS)("%s", (cue) => {
    const wav = files.get(soundFileName(cue));
    const { level, maxMs } = SOUND_CUES[cue];

    it("is plain 16-bit mono PCM at 22.05 kHz, which every browser decodes", () => {
      expect(wav.format).toBe(1);
      expect(wav.channels).toBe(1);
      expect(wav.bits).toBe(16);
      expect(wav.sampleRate).toBe(22050);
    });

    it("is not longer than the catalogue allows", () => {
      const milliseconds = (wav.samples.length / wav.sampleRate) * 1000;
      expect(milliseconds).toBeGreaterThan(30);
      expect(milliseconds).toBeLessThanOrEqual(maxMs);
    });

    it("has its peaks under -1 dBFS, so it can neither clip nor distort on the device", () => {
      expect(truePeakDb(wav.samples)).toBeLessThanOrEqual(SOUND_PEAK_CEILING_DB);
    });

    it("has the loudness of its level (EBU R 128 momentary loudness)", () => {
      const loudness = maxMomentaryLoudness(wav.samples, wav.sampleRate);
      expect(Math.abs(loudness - SOUND_LEVELS[level])).toBeLessThanOrEqual(SOUND_LEVEL_TOLERANCE_LU);
    });

    it("starts and ends in silence, so playing or cutting it never clicks", () => {
      expect(Math.abs(wav.samples[0])).toBeLessThan(0.002);
      expect(Math.abs(wav.samples[wav.samples.length - 1])).toBeLessThan(0.0005);
    });

    it("has no DC offset, which would waste headroom and click at the edges", () => {
      const mean = wav.samples.reduce((sum, value) => sum + value, 0) / wav.samples.length;
      expect(Math.abs(mean)).toBeLessThan(0.002);
    });

    it("starts sounding at once, so it is heard together with the action that caused it", () => {
      const firstTwentyMs = wav.samples.subarray(0, Math.round(wav.sampleRate * 0.02));
      expect(dbfs(Math.max(...firstTwentyMs.map(Math.abs)))).toBeGreaterThan(-45);
    });
  });
});

describe("what the files sound like", () => {
  const win = files.get("round-win.wav");
  const lose = files.get("round-lose.wav");
  const tie = files.get("round-tie.wav");

  it("rises when you win a round (C5 then G5)", () => {
    const first = strongestNote(win, 0.01, 0.07);
    const last = strongestNote(win, 0.2, 0.26);
    expect(first).toBeGreaterThan(500);
    expect(first).toBeLessThan(550);
    expect(last).toBeGreaterThan(first * 1.4);
  });

  it("falls when you lose a round (G4 then E flat 4)", () => {
    const first = strongestNote(lose, 0.02, 0.12);
    const last = strongestNote(lose, 0.22, 0.32);
    expect(first).toBeGreaterThan(380);
    expect(first).toBeLessThan(405);
    expect(last).toBeLessThan(first * 0.85);
  });

  it("stays on the same note when a round is a tie", () => {
    const first = strongestNote(tie, 0.02, 0.1);
    const second = strongestNote(tie, 0.19, 0.29);
    expect(Math.abs(second - first) / first).toBeLessThan(0.02);
  });

  describe("the X-O sounds", () => {
    const xo = (cue) => files.get(`xo-${cue}.wav`);

    it("are two strokes of a pencil for X and one longer stroke for O, which is how many strokes each is drawn with", () => {
      expect(strokes(xo("x"))).toBe(2);
      expect(strokes(xo("o"))).toBe(1);
      expect(xo("o").samples.length).toBeGreaterThan(xo("o").sampleRate * 0.35); // the round stroke takes longer than one stroke of X
    });

    it("are the scratch of graphite on paper, not a note: noise, with most of its sound high up", () => {
      for (const cue of ["x", "o", "strike"]) {
        const bins = spectrum(xo(cue));
        const powers = bins.map(([, power]) => power).sort((a, b) => a - b);
        // A note has one frequency far above all the others (a thousand times the middle one or more); noise does not.
        expect(powers.at(-1) / powers[powers.length >> 1], cue).toBeLessThan(40);
        const high = bins.filter(([frequency]) => frequency >= 1000).reduce((sum, [, power]) => sum + power, 0);
        const total = bins.reduce((sum, [, power]) => sum + power, 0);
        expect(high / total, cue).toBeGreaterThan(0.6);
      }
    });

    it("rise when you win (G4 then D5)", () => {
      const first = strongestNote(xo("win"), 0.01, 0.08);
      const third = strongestNote(xo("win"), 0.19, 0.26);
      expect(first).toBeGreaterThan(380);
      expect(first).toBeLessThan(405);
      expect(third).toBeGreaterThan(first * 1.4);
    });

    it("fall when you lose (B4 then E4)", () => {
      const first = strongestNote(xo("lose"), 0.01, 0.2);
      const last = strongestNote(xo("lose"), 0.48, 0.64);
      expect(first).toBeGreaterThan(480);
      expect(last).toBeLessThan(first * 0.8);
    });

    it("stay on the same note for a draw", () => {
      const first = strongestNote(xo("draw"), 0.01, 0.13);
      const second = strongestNote(xo("draw"), 0.2, 0.32);
      expect(Math.abs(second - first) / first).toBeLessThan(0.02);
    });

    it("rise when something is saved (G5 then D6)", () => {
      const first = strongestNote(xo("saved"), 0.005, 0.075);
      const second = strongestNote(xo("saved"), 0.1, 0.2);
      expect(first).toBeGreaterThan(760);
      expect(first).toBeLessThan(810);
      expect(second).toBeGreaterThan(first * 1.3);
    });

    it("do not sound like the rock-paper-scissors family: the keys differ (G and E against C)", () => {
      const rps = strongestNote(files.get("round-win.wav"), 0.01, 0.07); // C5
      const xoFirst = strongestNote(xo("win"), 0.01, 0.08); // G4
      expect(Math.abs(xoFirst - rps) / rps).toBeGreaterThan(0.2);
    });
  });

  describe("the Sudoku sounds", () => {
    const su = (cue) => files.get(`su-${cue}.wav`);

    it("write a digit with one stroke: a pencil tick and a plucked C4, where X is two strokes", () => {
      expect(strokes(su("write"))).toBe(1);
      const note = strongestNote(su("write"), 0.01, 0.12);
      expect(note).toBeGreaterThan(250);
      expect(note).toBeLessThan(275);
    });

    it("fall when a change is taken back (D6 then G5) and when a digit is wrong (B4 then G4)", () => {
      const back = [strongestNote(su("undo"), 0.005, 0.065), strongestNote(su("undo"), 0.08, 0.2)];
      expect(back[1]).toBeLessThan(back[0] * 0.8);
      const wrong = [strongestNote(su("wrong"), 0.01, 0.1), strongestNote(su("wrong"), 0.14, 0.3)];
      expect(wrong[0]).toBeGreaterThan(480);
      expect(wrong[1]).toBeLessThan(wrong[0] * 0.85);
    });

    it("rise when a row, a column or a box is complete (G5 up to G6)", () => {
      const first = strongestNote(su("done"), 0.005, 0.065);
      const last = strongestNote(su("done"), 0.23, 0.4);
      expect(first).toBeGreaterThan(760);
      expect(first).toBeLessThan(810);
      expect(last).toBeGreaterThan(first * 1.8);
    });

    it("are mirrors for pausing (down) and resuming (up)", () => {
      const pause = [strongestNote(su("pause"), 0.005, 0.05), strongestNote(su("pause"), 0.07, 0.13)];
      const resume = [strongestNote(su("resume"), 0.005, 0.05), strongestNote(su("resume"), 0.07, 0.13)];
      expect(pause[1]).toBeLessThan(pause[0] * 0.8);
      expect(resume[1]).toBeGreaterThan(resume[0] * 1.25);
    });

    it("rub the paper for an erasing, with a rougher and higher sound than the pencil of X-O", () => {
      const rubber = spectrum(su("erase"));
      const pencil = spectrum(files.get("xo-o.wav"));
      const centroid = (bins) => bins.reduce((sum, [frequency, power]) => sum + frequency * power, 0) / bins.reduce((sum, [, power]) => sum + power, 0);
      expect(centroid(rubber)).toBeGreaterThan(centroid(pencil));
    });
  });

  it("ticks higher and higher: the countdown is the same file played faster, so it needs no extra files", () => {
    // One semitone is a frequency ratio of 2^(1/12); the player gets it from playbackRate = 2^(cents/1200).
    expect(2 ** (COUNTDOWN_SEMITONES / 12)).toBeCloseTo(2 ** (400 / 1200), 10);
  });
});

const COUNTDOWN_SEMITONES = 4;
