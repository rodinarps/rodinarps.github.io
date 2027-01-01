// Generates every sound effect of the game from scratch: nothing is recorded or copied from anywhere.
//
//   node tools/generate-sounds.js
//
// writes src/assets/sounds/<cue>.wav (16-bit mono PCM, 22.05 kHz). The sounds are sums of sine partials with an
// exponential decay, tuned to equal temperament (A4 = 440 Hz), so they are plain arithmetic: the same script gives
// the same files. Which cues exist, how loud each kind is and how long it may be is decided in
// src/core/sounds.js (the same file the game reads), so the files cannot drift from the catalogue.
//
// Every cue is then scaled to the loudness of its level (EBU R 128 momentary loudness, see loudness.js) and
// checked against the -1 dBFS peak ceiling. tests/sound-files.test.js measures the committed files again.

import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { SOUND_CUES, SOUND_LEVELS, SOUND_PEAK_CEILING_DB, soundFileName } from "../src/core/sounds.js";
import { maxMomentaryLoudness, truePeakDb } from "./loudness.js";
import { encodeWav } from "./wav.js";

export const SAMPLE_RATE = 22_050;
const OUTPUT_FOLDER = new URL("../src/assets/sounds/", import.meta.url);

/** Every cue ends with this fade to silence, so no file can end with a click. */
const END_FADE_SECONDS = 0.015;

// Pitch: note names to frequencies (equal temperament, A4 = 440 Hz, middle C = C4).

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function frequencyOf(name) {
  const match = /^([A-G])([b#]?)(\d)$/.exec(name);
  if (!match) throw new Error(`Bad note name: ${name}`);
  const [, letter, accidental, octave] = match;
  const midi = 12 * (Number(octave) + 1) + SEMITONES[letter] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

// Timbres: each partial is [frequency ratio, amplitude, decay scale]. `decay` is the time constant of the
// fundamental in seconds. Fewer, softer upper partials give a darker sound.

const TIMBRES = {
  // Soft mallet on a bar: the sound of the round results and the match cues.
  mallet: { attack: 0.004, decay: 0.16, partials: [[1, 1, 1], [2, 0.32, 0.5], [3, 0.14, 0.33], [4, 0.06, 0.25]] },
  // Rounder and darker, for losing: the upper partials are quieter.
  dark: { attack: 0.008, decay: 0.2, partials: [[1, 1, 1], [2, 0.14, 0.5], [3, 0.04, 0.33]] },
  // Almost pure and very short, for interface feedback.
  glass: { attack: 0.002, decay: 0.045, partials: [[1, 1, 1], [2, 0.18, 0.5], [3, 0.05, 0.3]] },
  // Odd harmonics only (a hollow, buzzy tone), for errors.
  pulse: { attack: 0.004, decay: 0.07, partials: [[1, 1, 1], [3, 0.33, 0.6], [5, 0.2, 0.4]] },
  // The X-O family. A knock on wood: a short, dry tone with a hollow upper partial.
  wood: { attack: 0.001, decay: 0.03, partials: [[1, 1, 1], [2.35, 0.5, 0.45], [3.9, 0.2, 0.3]] },
  // A plucked metal tine (kalimba): a clear tone that rings and fades, with a faint metallic upper partial.
  pluck: { attack: 0.002, decay: 0.3, partials: [[1, 1, 1], [2, 0.28, 0.5], [3, 0.12, 0.3], [5.4, 0.1, 0.1]] },
  // The same, softer and darker, for losing.
  pluckDark: { attack: 0.005, decay: 0.3, partials: [[1, 1, 1], [2, 0.1, 0.5], [3, 0.03, 0.3]] },
  // Bell or gong: inharmonic partials that die away at different speeds.
  gong: { attack: 0.002, decay: 0.55, partials: [[1, 1, 1], [2, 0.5, 0.7], [2.76, 0.7, 0.6], [5.4, 0.35, 0.3], [8.93, 0.15, 0.2]] },
};

/** One note: starts at `at` seconds, is held for `dur` seconds, then released. `cents` bends the pitch over its length. */
function note(at, name, dur, timbre, { gain = 1, decay, cents = 0 } = {}) {
  return { kind: "note", at, frequency: frequencyOf(name), dur, timbre: TIMBRES[timbre], gain, decay, cents };
}

/** A short woodblock-like click (a damped sine plus a burst of noise), for the countdown. */
function click(at, frequency, gain = 1) {
  return { kind: "click", at, frequency, gain };
}

/**
 * Filtered noise with a quick rise and a fall, for a page being turned. `bright` is how much of the high end is
 * kept, from 0 to 1.
 */
function noise(at, dur, { bright = 0.5, gain = 1 } = {}) {
  return { kind: "noise", at, dur, bright, gain };
}

/**
 * A pencil on paper, for the marks being drawn and the line that strikes a win. The sound of a pencil is noise
 * with a grain (its loudness flickers as the graphite catches on the paper), filtered to a scratchy band, with a
 * soft thump when the tip lands. `bright` goes from its first to its last value over the stroke (a fast stroke
 * is brighter), `grain` is how many times a second the flicker changes, `pressure` shapes the stroke (it swells
 * and fades), and `scrub` makes the hand go back and forth that many times a second.
 */
function pencil(at, dur, { bright = [0.5, 0.6], grain = 90, gain = 1, scrub = 0, seed = 1 } = {}) {
  return { kind: "pencil", at, dur, bright, grain, gain, scrub, seed };
}

/** The notes of every cue: the musical design. Lengths are in seconds and stay under the catalogue's maxMs. */
const DESIGN = {
  // Rising major triad (C E G): winning. The third makes it bright, the rise makes it a gain.
  "round-win": { length: 0.55, parts: [note(0, "C5", 0.1, "mallet"), note(0.085, "E5", 0.1, "mallet"), note(0.17, "G5", 0.32, "mallet", { decay: 0.16 })] },
  // Falling notes in a darker timbre, sliding a little lower: losing.
  "round-lose": { length: 0.55, parts: [note(0, "G4", 0.2, "dark"), note(0.17, "Eb4", 0.32, "dark", { cents: -35 })] },
  // The same pitch twice, on an open fifth (no third): no direction, neither major nor minor, so neutral.
  "round-tie": { length: 0.45, parts: [note(0, "D5", 0.13, "mallet", { gain: 0.9 }), note(0.15, "D5", 0.25, "mallet", { gain: 0.9 }), note(0.15, "A5", 0.25, "mallet", { gain: 0.35 })] },
  // Fifth up, fourth up, a held octave: "ready, go". No third, so it does not promise a win.
  "match-start": { length: 0.85, parts: [note(0, "C5", 0.14, "mallet"), note(0.11, "G5", 0.14, "mallet"), note(0.24, "C6", 0.55, "mallet", { decay: 0.22 })] },
  // The round-win arpeggio, then the whole C major chord held.
  "match-win": {
    length: 1.7,
    parts: [
      note(0, "C5", 0.12, "mallet"), note(0.1, "E5", 0.12, "mallet"), note(0.2, "G5", 0.12, "mallet"),
      note(0.3, "C6", 1.3, "mallet", { decay: 0.5 }), note(0.3, "G5", 1.3, "mallet", { gain: 0.5, decay: 0.5 }),
      note(0.3, "E5", 1.3, "mallet", { gain: 0.5, decay: 0.5 }), note(0.3, "C5", 1.3, "mallet", { gain: 0.5, decay: 0.5 }),
    ],
  },
  // The round-lose steps, one more, and a minor third left sinking: losing the match.
  "match-lose": {
    length: 1.5,
    parts: [
      note(0, "G4", 0.32, "dark"), note(0.3, "Eb4", 0.32, "dark"),
      note(0.6, "C4", 0.85, "dark", { decay: 0.4, cents: -30 }), note(0.6, "Eb4", 0.85, "dark", { gain: 0.45, decay: 0.4, cents: -30 }),
    ],
  },
  // The round-tie notes, then the open fifth held: finished, but neither side won.
  "match-tie": {
    length: 1.3,
    parts: [
      note(0, "D5", 0.14, "mallet", { gain: 0.9 }), note(0.16, "D5", 0.14, "mallet", { gain: 0.9 }),
      note(0.34, "D5", 0.9, "mallet", { gain: 0.8, decay: 0.35 }), note(0.34, "A5", 0.9, "mallet", { gain: 0.5, decay: 0.35 }),
      note(0.34, "A4", 0.9, "mallet", { gain: 0.35, decay: 0.35 }),
    ],
  },
  // One soft gong strike: the clock ended, which is not good or bad news by itself.
  "time-up": { length: 1.1, parts: [note(0, "C4", 1.0, "gong", { decay: 0.55 })] },
  // Two equal pulses, high and quick: attention, but not yet an emergency.
  "time-low": { length: 0.3, parts: [note(0, "A5", 0.08, "mallet", { decay: 0.05 }), note(0.12, "A5", 0.1, "mallet", { decay: 0.05 })] },
  tick: { length: 0.07, parts: [click(0, 1300)] },
  tap: { length: 0.07, parts: [note(0, "A5", 0.05, "glass", { decay: 0.025 })] },
  // X-O. A student drawing on a notebook. The marks are pencil strokes, timed like the pen drawing them on the screen:
  // X is two strokes (a pause between them, the hand going back to the other corner), O is one longer, rounder
  // stroke. The line that strikes a win is a scribble, back and forth. A refused move is two dull knocks, like
  // tapping the pencil on the desk.
  "xo-x": {
    length: 0.58,
    parts: [pencil(0, 0.24, { bright: [0.5, 0.7], grain: 95, seed: 11 }), pencil(0.28, 0.24, { bright: [0.7, 0.5], grain: 105, gain: 0.95, seed: 12 })],
  },
  "xo-o": { length: 0.46, parts: [pencil(0, 0.42, { bright: [0.45, 0.6], grain: 70, scrub: 0, seed: 21 })] },
  // Two dull knocks, low: the move is refused.
  "xo-blocked": { length: 0.28, dcBlock: true, parts: [note(0, "D3", 0.1, "wood", { decay: 0.045 }), note(0.12, "D3", 0.1, "wood", { decay: 0.045 })] },
  "xo-tap": { length: 0.06, parts: [note(0, "G5", 0.04, "wood", { decay: 0.018 })] },
  // The pencil strikes the line: scribbling that pulses about 13 times a second.
  "xo-strike": { length: 0.44, parts: [pencil(0, 0.4, { bright: [0.55, 0.65], grain: 110, scrub: 7, seed: 31 })] },
  // A page turns.
  "xo-new": { length: 0.36, parts: [noise(0, 0.3, { bright: 0.35 })] },
  // Saved: two plucked notes rising (G then D), short and bright: it worked.
  // Sudoku. A digit: a tick of graphite and a plucked C4, which the game plays higher for a bigger digit.
  "su-write": { length: 0.3, parts: [pencil(0, 0.045, { bright: [0.6, 0.7], grain: 120, gain: 0.45, seed: 51 }), note(0, "C4", 0.22, "pluck", { decay: 0.1 })] },
  // A note in pencil: a small dry tick, high and quiet.
  "su-note": { length: 0.07, parts: [note(0, "E6", 0.04, "wood", { decay: 0.015 })] },
  // A rubber on paper: rougher and brighter than a pencil, with a faster to-and-fro.
  "su-erase": { length: 0.3, parts: [pencil(0, 0.26, { bright: [0.78, 0.7], grain: 160, scrub: 16, seed: 61 })] },
  // Falling, the mirror of "saved" (G5 up to D6): the change goes back.
  "su-undo": { length: 0.24, parts: [note(0, "D6", 0.07, "pluck", { decay: 0.06 }), note(0.07, "G5", 0.14, "pluck", { decay: 0.08 })] },
  // Two dark notes falling a minor third: wrong.
  "su-wrong": { length: 0.44, parts: [note(0, "B4", 0.12, "pluckDark", { decay: 0.12 }), note(0.11, "G4", 0.26, "pluckDark", { decay: 0.15, cents: -25 })] },
  // An open fifth (A and E) with its octave, rising: help, with no promise of a win.
  "su-hint": {
    length: 0.52,
    parts: [note(0, "A5", 0.1, "pluck", { decay: 0.12 }), note(0.09, "E6", 0.36, "pluck", { decay: 0.2 }), note(0.09, "A6", 0.36, "pluck", { gain: 0.35, decay: 0.2 })],
  },
  // The G major arpeggio, rising: a unit is complete.
  "su-done": {
    length: 0.68,
    parts: [note(0, "G5", 0.08, "pluck"), note(0.07, "B5", 0.08, "pluck"), note(0.14, "D6", 0.1, "pluck"), note(0.21, "G6", 0.44, "pluck", { decay: 0.18 })],
  },
  // A run up the G pentatonic scale, then the chord held: the puzzle is solved.
  "su-win": {
    length: 1.65,
    parts: [
      note(0, "G5", 0.1, "pluck"), note(0.09, "A5", 0.1, "pluck"), note(0.18, "B5", 0.1, "pluck"), note(0.27, "D6", 0.1, "pluck"),
      note(0.36, "E6", 0.1, "pluck"), note(0.45, "G6", 1.1, "pluck", { decay: 0.45 }), note(0.45, "D6", 1.1, "pluck", { gain: 0.5, decay: 0.45 }),
      note(0.45, "B5", 1.1, "pluck", { gain: 0.5, decay: 0.45 }), note(0.45, "G5", 1.1, "pluck", { gain: 0.5, decay: 0.45 }),
    ],
  },
  // Mirrored wooden notes: down to pause, up to resume.
  "su-pause": { length: 0.15, parts: [note(0, "D5", 0.05, "wood", { decay: 0.03 }), note(0.06, "A4", 0.07, "wood", { decay: 0.035 })] },
  "su-resume": { length: 0.15, parts: [note(0, "A4", 0.05, "wood", { decay: 0.03 }), note(0.06, "D5", 0.07, "wood", { decay: 0.035 })] },
  "xo-saved": { length: 0.4, parts: [note(0, "G5", 0.08, "pluck", { decay: 0.1 }), note(0.08, "D6", 0.22, "pluck", { decay: 0.14 })] },
  // Win: plucked G major arpeggio (G B D G) rising, then the chord left ringing.
  "xo-win": {
    length: 1.4,
    parts: [
      note(0, "G4", 0.1, "pluck"), note(0.09, "B4", 0.1, "pluck"), note(0.18, "D5", 0.1, "pluck"),
      note(0.27, "G5", 1.0, "pluck", { decay: 0.4 }), note(0.27, "D5", 1.0, "pluck", { gain: 0.5, decay: 0.4 }),
      note(0.27, "B4", 1.0, "pluck", { gain: 0.5, decay: 0.4 }), note(0.27, "G4", 1.0, "pluck", { gain: 0.5, decay: 0.4 }),
    ],
  },
  // Lose: E minor, falling (B G E), darker, with a low E under the last note, sinking a little.
  "xo-lose": {
    length: 1.2,
    parts: [
      note(0, "B4", 0.22, "pluckDark"), note(0.22, "G4", 0.22, "pluckDark"),
      note(0.44, "E4", 0.7, "pluckDark", { decay: 0.3, cents: -25 }), note(0.44, "E3", 0.7, "pluckDark", { gain: 0.6, decay: 0.3, cents: -25 }),
    ],
  },
  // Draw: the same note twice, then an open fifth (A and E, no third) left ringing: neutral.
  "xo-draw": {
    length: 0.9,
    parts: [
      note(0, "A4", 0.16, "pluck"), note(0.18, "A4", 0.16, "pluck"),
      note(0.36, "A4", 0.45, "pluck", { decay: 0.25 }), note(0.36, "E5", 0.45, "pluck", { gain: 0.5, decay: 0.25 }),
    ],
  },

  // Mirrored pairs: rising for opening and resuming, falling for closing and pausing.
  open: { length: 0.13, parts: [note(0, "C6", 0.05, "glass"), note(0.055, "G6", 0.07, "glass")] },
  close: { length: 0.13, parts: [note(0, "G6", 0.05, "glass"), note(0.055, "C6", 0.07, "glass")] },
  pause: { length: 0.13, parts: [note(0, "E6", 0.05, "glass"), note(0.055, "C6", 0.07, "glass")] },
  resume: { length: 0.13, parts: [note(0, "C6", 0.05, "glass"), note(0.055, "E6", 0.07, "glass")] },
  // A small rising major triad, high and quick.
  success: { length: 0.4, parts: [note(0, "C6", 0.09, "glass", { decay: 0.07 }), note(0.07, "E6", 0.09, "glass", { decay: 0.07 }), note(0.14, "G6", 0.25, "glass", { decay: 0.1 })] },
  // Two low pulses on a minor second (A and B flat). The two tones beat about 13 times a second, a rough sound
  // that people hear as "wrong".
  error: {
    length: 0.32,
    parts: [
      note(0, "A3", 0.11, "pulse"), note(0, "Bb3", 0.11, "pulse"),
      note(0.15, "A3", 0.12, "pulse"), note(0.15, "Bb3", 0.12, "pulse"),
    ],
  },
};

// Synthesis

/** A small seeded random generator, so the noise in the clicks (and so the files) is the same every run. */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function renderNote(buffer, { at, frequency, dur, timbre, gain, decay, cents }) {
  const start = Math.round(at * SAMPLE_RATE);
  const count = Math.round((dur + END_FADE_SECONDS) * SAMPLE_RATE);
  const tau = decay ?? timbre.decay;
  const release = Math.round(END_FADE_SECONDS * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < count && start + i < buffer.length; i += 1) {
    const t = i / SAMPLE_RATE;
    const bend = 2 ** ((cents * Math.min(1, t / dur)) / 1200);
    phase += (2 * Math.PI * frequency * bend) / SAMPLE_RATE;

    let value = 0;
    for (const [ratio, amplitude, scale] of timbre.partials) {
      if (frequency * ratio * bend >= SAMPLE_RATE / 2) continue; // never above the Nyquist limit
      const rise = t < timbre.attack ? t / timbre.attack : 1;
      value += amplitude * rise * Math.exp(-t / (tau * scale)) * Math.sin(ratio * phase);
    }
    // After `dur` the note is released over a short fade instead of being cut.
    const held = i < count - release ? 1 : (count - i) / release;
    buffer[start + i] += gain * value * held;
  }
}

function renderClick(buffer, { at, frequency, gain }) {
  const start = Math.round(at * SAMPLE_RATE);
  const random = seededRandom(1234);
  const count = Math.round(0.06 * SAMPLE_RATE);
  let previous = 0;
  for (let i = 0; i < count && start + i < buffer.length; i += 1) {
    const t = i / SAMPLE_RATE;
    const rise = Math.min(1, t / 0.0015);
    const body = Math.exp(-t / 0.011) * Math.sin(2 * Math.PI * frequency * t);
    const raw = random() * 2 - 1;
    const noise = (raw - previous) * 0.5 * Math.exp(-t / 0.003); // the difference of the noise keeps only its highs
    previous = raw;
    const fade = i < count - 80 ? 1 : (count - i) / 80;
    buffer[start + i] += gain * rise * fade * (body + 0.35 * noise);
  }
}

function renderNoise(buffer, { at, dur, bright, gain }) {
  const start = Math.round(at * SAMPLE_RATE);
  const count = Math.round(dur * SAMPLE_RATE);
  const random = seededRandom(8765);
  let fast = 0; // follows the noise quickly: keeps the highs up to the `bright` cut-off
  let slow = 0; // follows it slowly: subtracted, so the lows are removed and a band is left
  const fade = Math.round(0.02 * SAMPLE_RATE);
  for (let i = 0; i < count && start + i < buffer.length; i += 1) {
    const t = i / SAMPLE_RATE;
    const raw = random() * 2 - 1;
    fast += (0.15 + 0.7 * bright) * (raw - fast);
    slow += 0.04 * (raw - slow);
    const band = fast - slow;

    const envelope = Math.min(1, t / 0.02) * Math.exp(-t / 0.09);
    const out = i < count - fade ? 1 : (count - i) / fade;
    buffer[start + i] += gain * envelope * out * band;
  }
}

function renderPencil(buffer, { at, dur, bright, grain, gain, scrub, seed }) {
  const start = Math.round(at * SAMPLE_RATE);
  const count = Math.round(dur * SAMPLE_RATE);
  const random = seededRandom(seed);
  const fade = Math.round(0.018 * SAMPLE_RATE);
  const grainEvery = SAMPLE_RATE / grain;
  let fast = 0; // follows the noise quickly: keeps the highs, up to the brightness of the moment
  let slow = 0; // follows it slowly: subtracted, so the lows are taken out and a scratchy band is left
  let tip = 0; // a dull low noise, for the tip landing on the paper
  let flicker = 1;
  let flickerTarget = 1;
  let nextFlicker = 0;

  for (let i = 0; i < count && start + i < buffer.length; i += 1) {
    const t = i / SAMPLE_RATE;
    const progress = Math.min(1, t / dur);
    const raw = random() * 2 - 1;

    const light = bright[0] + (bright[1] - bright[0]) * progress;
    fast += (0.2 + 0.7 * light) * (raw - fast);
    slow += 0.05 * (raw - slow);
    const band = fast - slow;

    // The graphite catches and lets go at random, so the loudness flickers, smoothly.
    if (i >= nextFlicker) {
      flickerTarget = 0.4 + 0.6 * random();
      nextFlicker = i + Math.round(grainEvery * (0.5 + random()));
    }
    flicker += 0.25 * (flickerTarget - flicker);

    const pressure = Math.sin(Math.PI * progress) ** 0.45; // the hand presses harder in the middle of a stroke
    const back = scrub > 0 ? 0.35 + 0.65 * Math.abs(Math.sin(Math.PI * scrub * t)) : 1; // back and forth
    const rise = Math.min(1, t / 0.006);

    tip += 0.06 * (raw - tip);
    const landing = t < 0.012 ? tip * 6 * (1 - t / 0.012) * Math.min(1, t / 0.0015) : 0; // it starts from nothing, so no click

    const out = i < count - fade ? 1 : (count - i) / fade;
    buffer[start + i] += gain * out * (rise * pressure * back * flicker * band + 0.5 * landing);
  }
}

/**
 * A very low note that dies away inside a few cycles leaves a lasting push of the speaker cone to one side (a DC
 * offset). A one-pole high-pass at about 25 Hz takes it out without touching the start of the sound.
 */
function blockDc(buffer) {
  const coefficient = 1 - (2 * Math.PI * 25) / SAMPLE_RATE;
  let previousInput = 0;
  let previousOutput = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const input = buffer[i];
    previousOutput = coefficient * (previousOutput + input - previousInput);
    previousInput = input;
    buffer[i] = previousOutput;
  }
}

function render({ length, parts, dcBlock = false }) {
  const buffer = new Float64Array(Math.round(length * SAMPLE_RATE));
  const renderers = { note: renderNote, click: renderClick, noise: renderNoise, pencil: renderPencil };
  for (const part of parts) renderers[part.kind](buffer, part);
  if (dcBlock) blockDc(buffer);

  const fade = Math.round(END_FADE_SECONDS * SAMPLE_RATE);
  for (let i = 0; i < fade; i += 1) buffer[buffer.length - 1 - i] *= i / fade;
  buffer[buffer.length - 1] = 0;
  return buffer;
}

/** Scales a rendered cue to its level's loudness, but never past the peak ceiling. Returns the samples and the readings. */
export function normalize(samples, targetLufs) {
  const before = maxMomentaryLoudness(samples, SAMPLE_RATE);
  let gain = 10 ** ((targetLufs - before) / 20);

  let scaled = samples.map((value) => value * gain);
  const peak = truePeakDb(scaled);
  if (peak > SOUND_PEAK_CEILING_DB) {
    gain *= 10 ** ((SOUND_PEAK_CEILING_DB - peak) / 20);
    scaled = samples.map((value) => value * gain);
  }
  return {
    samples: scaled,
    loudness: maxMomentaryLoudness(scaled, SAMPLE_RATE),
    peak: truePeakDb(scaled),
    limitedByPeak: peak > SOUND_PEAK_CEILING_DB,
  };
}

export function buildCue(cue) {
  const design = DESIGN[cue];
  if (!design) throw new Error(`No design for the cue "${cue}"`);
  return normalize(render(design), SOUND_LEVELS[SOUND_CUES[cue].level]);
}

function main() {
  mkdirSync(OUTPUT_FOLDER, { recursive: true });

  const unknown = Object.keys(DESIGN).filter((cue) => !(cue in SOUND_CUES));
  if (unknown.length > 0) throw new Error(`Designed cues missing from src/core/sounds.js: ${unknown.join(", ")}`);

  let total = 0;
  console.log("cue           ms   target   loudness   peak(dBTP)   bytes");
  for (const cue of Object.keys(SOUND_CUES)) {
    const { samples, loudness, peak, limitedByPeak } = buildCue(cue);
    const bytes = encodeWav(samples, SAMPLE_RATE);
    writeFileSync(new URL(soundFileName(cue), OUTPUT_FOLDER), bytes);
    total += bytes.length;
    const target = SOUND_LEVELS[SOUND_CUES[cue].level];
    console.log(
      `${cue.padEnd(12)} ${String(Math.round((samples.length / SAMPLE_RATE) * 1000)).padStart(5)} ${target.toFixed(1).padStart(8)} ${loudness.toFixed(1).padStart(10)} ${peak.toFixed(1).padStart(12)} ${String(bytes.length).padStart(7)}${limitedByPeak ? "  (limited by the peak ceiling)" : ""}`,
    );
  }
  console.log(`Wrote ${Object.keys(SOUND_CUES).length} files, ${(total / 1024).toFixed(0)} KB, to src/assets/sounds/`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
