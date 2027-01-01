import { SEQUENCE_GAP_SECONDS, SOUND_CUES, SOUND_CUE_IDS, isSoundCue, soundFileName } from "../core/sounds.js";

/** Leaves 2 dB of headroom, so two cues sounding at the same time cannot clip. */
const MASTER_GAIN = 0.8;

/** A cue that is cut by another one of its group fades out over this long, so the cut does not click. */
const CUT_FADE_SECONDS = 0.012;

/** Browsers keep audio locked until the player does something. These are the actions that unlock it. */
const UNLOCK_EVENTS = ["pointerup", "click", "keydown"];

/**
 * The sounds are decoded before anyone has clicked, using a context that only decodes (it needs no gesture). They
 * are decoded at 48 kHz, the usual rate of the audio hardware, so they are converted once here and not at every play.
 */
const DECODE_SAMPLE_RATE = 48_000;

/** The buttons that answer a press with a quiet tap. Buttons with a sound of their own (such as + and -) are not here. */
export const TAP_SELECTOR = ".preset-button, .difficulty-button, .language-toggle, .history-link, .back-control";

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.arrayBuffer();
}

/** The callback form works in every browser that has Web Audio, including older Safari. */
function decode(context, bytes) {
  return new Promise((resolve, reject) => context.decodeAudioData(bytes, resolve, reject));
}

/** Plays the sound effects. Which cue belongs to which event is decided in core/sounds.js and in the screens. */
export class SoundPlayer {
  enabled;
  context = null;
  master = null;
  /** Files downloaded but not decoded yet. */
  pending = new Map();
  buffers = new Map();
  /** Cues that are sounding now or are scheduled: { cue, group, source, gain, startAt, endAt }. */
  voices = new Set();
  loading = null;
  /** A context that never plays, only decodes files: browsers let it do that without a click. */
  decoder = null;

  AudioContextClass;
  OfflineAudioContextClass;
  loadBytes;
  folder;

  constructor({
    enabled = true,
    AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext,
    OfflineAudioContextClass = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext,
    loadBytes = fetchBytes,
    folder = new URL("../assets/sounds/", import.meta.url),
  } = {}) {
    this.enabled = enabled;
    this.AudioContextClass = AudioContextClass;
    this.OfflineAudioContextClass = OfflineAudioContextClass;
    this.loadBytes = loadBytes;
    this.folder = folder;
  }

  /**
   * Downloads and decodes every file now, without waiting for a click, so the very first sound is ready: the
   * browsers only let a page start playing after a click, but they let it prepare sounds before that.
   */
  preload() {
    this.loading ??= Promise.allSettled(
      SOUND_CUE_IDS.map(async (cue) => {
        this.pending.set(cue, await this.loadBytes(new URL(soundFileName(cue), this.folder).href));
      }),
    ).then(() => this.decodePending());
    return this.loading;
  }

  /** What decodes the files: the real audio context once there is one, until then a decode-only one (or `null`). */
  decoderFor() {
    if (this.context) return this.context;
    if (this.decoder === null && this.OfflineAudioContextClass) {
      try {
        this.decoder = new this.OfflineAudioContextClass(1, 1, DECODE_SAMPLE_RATE);
      } catch {
        this.decoder = false; // this browser cannot do it: the files are decoded at the first click instead
      }
    }
    return this.decoder || null;
  }

  /** Decodes what has been downloaded. A file that fails to decode just stays silent. */
  async decodePending() {
    const context = this.decoderFor();
    if (!context) return;
    const cues = [...this.pending.keys()];
    await Promise.allSettled(
      cues.map(async (cue) => {
        const bytes = this.pending.get(cue);
        this.pending.delete(cue);
        this.buffers.set(cue, await decode(context, bytes));
      }),
    );
  }

  /** Creates the audio context and starts it. Must run inside a click or key press (the browsers' autoplay rule). */
  unlock() {
    if (!this.AudioContextClass) return;
    if (!this.context) {
      this.context = new this.AudioContextClass();
      this.master = this.context.createGain();
      this.master.gain.value = MASTER_GAIN;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === "suspended") void Promise.resolve(this.context.resume()).catch(() => {});
    void this.decodePending();
  }

  /** Unlocks audio at the player's first click, tap or key press, and then stops listening. */
  unlockOnFirstGesture(target = document) {
    const handler = () => {
      if (this.enabled) this.unlock();
      if (this.context?.state === "running") for (const type of UNLOCK_EVENTS) target.removeEventListener(type, handler, true);
    };
    for (const type of UNLOCK_EVENTS) target.addEventListener(type, handler, true);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (enabled) {
      this.unlock();
      void this.preload();
    } else {
      this.stopAll();
    }
  }

  /** How long a cue lasts, in seconds (its real length once it is loaded, the catalogue's limit before). */
  durationOf(cue) {
    return this.buffers.get(cue)?.duration ?? SOUND_CUES[cue].maxMs / 1000;
  }

  /**
   * Plays one cue, `delay` seconds from now. `detuneCents` raises its pitch (100 = one semitone), which is how
   * the countdown ticks rise. Returns how long the cue lasts, or 0 if nothing was played (muted, locked, not loaded).
   */
  play(cue, { delay = 0, detuneCents = 0 } = {}) {
    if (!this.enabled || !isSoundCue(cue)) return 0;
    if (globalThis.document?.hidden) return 0;
    const buffer = this.buffers.get(cue);
    const context = this.context;
    if (!context || !buffer) return 0;
    if (context.state === "suspended") void Promise.resolve(context.resume()).catch(() => {});

    const rate = 2 ** (detuneCents / 1200);
    const now = context.currentTime;
    const startAt = now + Math.max(0, delay);
    const { group } = SOUND_CUES[cue];
    // A cue that starts now cuts the one of its group that is still sounding: fast play never piles sounds up.
    if (delay <= 0) this.cutGroup(group, now);

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = context.createGain();
    source.connect(gain);
    gain.connect(this.master);

    const voice = { cue, group, source, gain, startAt, endAt: startAt + buffer.duration / rate };
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      gain.disconnect();
    };
    this.voices.add(voice);
    source.start(startAt);
    return buffer.duration / rate;
  }

  /**
   * Plays cues one after the other with a short gap. A cue is its name, or `{ cue, detuneCents }` for a cue that is
   * played higher. Returns the seconds the whole chain lasts.
   */
  playSequence(cues, { gap = SEQUENCE_GAP_SECONDS, delay = 0 } = {}) {
    let offset = delay;
    for (const entry of cues) {
      const { cue, detuneCents = 0 } = typeof entry === "string" ? { cue: entry } : entry;
      this.play(cue, { delay: offset, detuneCents });
      offset += this.durationOf(cue) / 2 ** (detuneCents / 1200) + gap; // a higher cue plays faster, so it is shorter
    }
    return Math.max(0, offset - gap - delay);
  }

  /** Silences everything that is sounding or scheduled: a match that is left must not go on making sounds. */
  stopAll() {
    const now = this.context?.currentTime ?? 0;
    for (const voice of [...this.voices]) this.fadeOut(voice, now);
  }

  cutGroup(group, now) {
    for (const voice of this.voices) {
      if (voice.group === group && voice.startAt <= now + 0.001 && voice.endAt > now) this.fadeOut(voice, now);
    }
  }

  fadeOut(voice, now) {
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.gain.linearRampToValueAtTime(0, now + CUT_FADE_SECONDS);
      voice.source.stop(now + CUT_FADE_SECONDS + 0.005);
    } catch {
      // Already finished: nothing to cut.
    }
    voice.endAt = now;
  }
}

/** Gives the quiet buttons of the menus their tap. Pressing one of them anywhere on the page counts. */
export function bindTapSounds(player, root = document) {
  root.addEventListener("click", (event) => {
    const button = event.target?.closest?.(TAP_SELECTOR);
    if (button && !button.disabled) player.play("tap");
  });
}
