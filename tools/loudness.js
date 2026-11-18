// Loudness measurement after ITU-R BS.1770 (K-weighting) and EBU R 128 / Tech 3341 (momentary loudness, 400 ms),
// for mono signals at any sample rate. No dependencies: used by the sound generator and the tests.
//
// Two things differ from a broadcast meter, on purpose:
// - The K-weighting filters are designed for the file's own sample rate (the standard lists them for 48 kHz only).
// - A cue lasts well under a second, so "integrated loudness" (which needs 400 ms blocks) does not apply. The
//   loudest momentary reading is used instead: the sound is placed in silence and the 400 ms window slides over it.
//   Short sounds therefore read quieter than long ones of the same peak level, which matches how the ear adds up
//   energy over the first few hundred milliseconds.

const BLOCK_SECONDS = 0.4;
const STEP_SECONDS = 0.01;

function biquad(type, sampleRate, { gainDb, q, frequency }) {
  const A = 10 ** (gainDb / 40);
  const w0 = (2 * Math.PI * frequency) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const cos = Math.cos(w0);
  let b0, b1, b2, a0, a1, a2;
  if (type === "highShelf") {
    b0 = A * (A + 1 + (A - 1) * cos + 2 * Math.sqrt(A) * alpha);
    b1 = -2 * A * (A - 1 + (A + 1) * cos);
    b2 = A * (A + 1 + (A - 1) * cos - 2 * Math.sqrt(A) * alpha);
    a0 = A + 1 - (A - 1) * cos + 2 * Math.sqrt(A) * alpha;
    a1 = 2 * (A - 1 - (A + 1) * cos);
    a2 = A + 1 - (A - 1) * cos - 2 * Math.sqrt(A) * alpha;
  } else {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = (1 + cos) / 2;
    a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
  }
  return { b: [b0 / a0, b1 / a0, b2 / a0], a: [1, a1 / a0, a2 / a0] };
}

function filter({ b, a }, input) {
  const output = new Float64Array(input.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i += 1) {
    const x0 = input[i];
    const y0 = b[0] * x0 + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    output[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return output;
}

/** Stage 1 (head-related high shelf) and stage 2 (revised low-frequency B-curve high-pass) of BS.1770. */
export function kWeight(samples, sampleRate) {
  const shelf = biquad("highShelf", sampleRate, { gainDb: 3.99984385397, q: 0.7071752369554193, frequency: 1681.9744509555319 });
  const highPass = biquad("highPass", sampleRate, { gainDb: 0, q: 0.5003270373253953, frequency: 38.13547087613982 });
  return filter(highPass, filter(shelf, samples));
}

/** The loudest momentary loudness (LUFS) of a mono signal: K-weighted, 400 ms window, no gating. */
export function maxMomentaryLoudness(samples, sampleRate) {
  const weighted = kWeight(samples, sampleRate);
  const squares = new Float64Array(weighted.length + 1); // running sum of squares
  for (let i = 0; i < weighted.length; i += 1) squares[i + 1] = squares[i] + weighted[i] * weighted[i];

  const block = Math.round(BLOCK_SECONDS * sampleRate);
  const step = Math.max(1, Math.round(STEP_SECONDS * sampleRate));
  let loudest = 0;
  // The window ends at `end`; samples before the start of the file count as silence.
  for (let end = step; end <= weighted.length + block; end += step) {
    const last = Math.min(end, weighted.length);
    const first = Math.max(0, end - block);
    if (last <= first) continue;
    loudest = Math.max(loudest, (squares[last] - squares[first]) / block);
  }
  return loudest === 0 ? -Infinity : -0.691 + 10 * Math.log10(loudest);
}

/** Highest sample level in dBFS, after 4x oversampling (windowed-sinc), as an estimate of the true peak (dBTP). */
export function truePeakDb(samples) {
  const factor = 4;
  const taps = 12; // taps on each side, in input samples
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
  for (let i = 0; i < samples.length - 1; i += 1) {
    for (let phase = 1; phase < factor; phase += 1) {
      const offset = phase / factor;
      let value = 0;
      for (let k = -taps + 1; k <= taps; k += 1) {
        const index = i + k;
        if (index < 0 || index >= samples.length) continue;
        const x = k - offset;
        const sinc = Math.sin(Math.PI * x) / (Math.PI * x);
        const window = 0.5 * (1 + Math.cos((Math.PI * x) / taps)); // Hann
        value += samples[index] * sinc * window;
      }
      peak = Math.max(peak, Math.abs(value));
    }
  }
  return peak === 0 ? -Infinity : 20 * Math.log10(peak);
}
