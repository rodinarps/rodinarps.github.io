import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { SEQUENCE_GAP_SECONDS, SOUND_CUES, SOUND_CUE_IDS } from "../src/core/sounds.js";
import { bindTapSounds, SoundPlayer, TAP_SELECTOR } from "../src/ui/sound.js";

// A stand-in for the browser's Web Audio: it records what the player asks for, and nothing is actually played.

class FakeParam {
  value = 1;
  calls = [];
  cancelScheduledValues(time) {
    this.calls.push(["cancel", time]);
  }
  setValueAtTime(value, time) {
    this.calls.push(["set", value, time]);
  }
  linearRampToValueAtTime(value, time) {
    this.calls.push(["ramp", value, time]);
  }
}

class FakeNode {
  connect() {}
  disconnect() {}
}

class FakeSource extends FakeNode {
  buffer = null;
  playbackRate = new FakeParam();
  onended = null;
  started = [];
  stopped = [];
  start(time) {
    this.started.push(time);
  }
  stop(time) {
    this.stopped.push(time);
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

class FakeContext {
  state = "suspended";
  currentTime = 0;
  destination = {};
  sources = [];
  gains = [];
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  decodeAudioData(bytes, resolve, reject) {
    if (bytes.broken) reject(new Error("cannot decode"));
    else resolve({ duration: bytes.duration });
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Every cue lasts exactly its catalogue limit, which makes the arithmetic of the tests easy to follow. */
const lengthOf = (cue) => SOUND_CUES[cue].maxMs / 1000;

/** A context that only decodes, like the browser's OfflineAudioContext. */
class FakeOffline {
  decodeAudioData(bytes, resolve, reject) {
    if (bytes.broken) reject(new Error("cannot decode"));
    else resolve({ duration: bytes.duration });
  }
}

function makePlayer({ enabled = true, broken = [], missing = [], offline = FakeOffline } = {}) {
  let context = null;
  class Context extends FakeContext {
    constructor() {
      super();
      context = this;
    }
  }
  const player = new SoundPlayer({
    enabled,
    AudioContextClass: Context,
    OfflineAudioContextClass: offline,
    folder: new URL("https://example.test/sounds/"),
    loadBytes: async (url) => {
      const cue = url.split("/").pop().replace(".wav", "");
      if (missing.includes(cue)) throw new Error("offline");
      return { duration: lengthOf(cue), broken: broken.includes(cue) };
    },
  });
  return { player, context: () => context };
}

async function unlockedPlayer(options) {
  const made = makePlayer(options);
  await made.player.preload();
  made.player.unlock();
  await flush();
  return made;
}

afterEach(() => {
  delete globalThis.document;
});

describe("SoundPlayer", () => {
  it("is silent until the player's first gesture unlocks audio", async () => {
    const { player, context } = makePlayer();
    await player.preload();
    expect(player.play("round-win")).toBe(0);
    expect(context()).toBeNull();

    player.unlock();
    await flush();
    expect(context().state).toBe("running");
    expect(player.play("round-win")).toBeCloseTo(lengthOf("round-win"));
  });

  it("downloads and decodes every file of the catalogue", async () => {
    const { player } = await unlockedPlayer();
    expect([...player.buffers.keys()].sort()).toEqual([...SOUND_CUE_IDS].sort());
  });

  describe("the first sound", () => {
    it("is decoded before anyone has clicked: preparing sounds does not need a gesture", async () => {
      const { player, context } = makePlayer();
      await player.preload();
      expect([...player.buffers.keys()].sort()).toEqual([...SOUND_CUE_IDS].sort());
      expect(context()).toBeNull(); // no audio context yet: nothing could have been played
    });

    it("plays at the very first click, with no waiting for anything to be decoded", async () => {
      const { player, context } = makePlayer();
      await player.preload();

      // The player's first click: the page unlocks audio, then the button asks for its tap, in the same instant.
      player.unlock();
      expect(player.play("tap")).toBeGreaterThan(0);
      expect(context().sources).toHaveLength(1);
    });

    it("is still decoded at the first click in a browser that cannot decode before it", async () => {
      const { player, context } = makePlayer({ offline: null });
      await player.preload();
      expect(player.buffers.size).toBe(0);

      player.unlock();
      await flush();
      expect(context().state).toBe("running");
      expect(player.play("tap")).toBeGreaterThan(0);
    });

    it("falls back the same way when the decode-only context cannot be created", async () => {
      const Broken = class {
        constructor() {
          throw new Error("not supported");
        }
      };
      const { player } = makePlayer({ offline: Broken });
      await player.preload();
      expect(player.buffers.size).toBe(0);

      player.unlock();
      await flush();
      expect(player.play("tap")).toBeGreaterThan(0);
    });

    it("decodes at 48 kHz, so the files are converted once and not at every play", async () => {
      const sizes = [];
      class Recording extends FakeOffline {
        constructor(channels, length, sampleRate) {
          super();
          sizes.push([channels, length, sampleRate]);
        }
      }
      const { player } = makePlayer({ offline: Recording });
      await player.preload();
      expect(sizes).toEqual([[1, 1, 48000]]); // one decoder, shared by every file
    });
  });

  it("starts a cue right away, or after a delay", async () => {
    const { player, context } = await unlockedPlayer();
    player.play("tap");
    context().currentTime = 1;
    player.play("success", { delay: 0.5 });
    expect(context().sources.map((source) => source.started)).toEqual([[0], [1.5]]);
  });

  it("raises the pitch of a cue by playing it faster: 100 cents is one semitone", async () => {
    const { player, context } = await unlockedPlayer();
    const length = player.play("tick", { detuneCents: 400 });
    expect(context().sources[0].playbackRate.value).toBeCloseTo(2 ** (400 / 1200), 10);
    expect(length).toBeCloseTo(lengthOf("tick") / 2 ** (400 / 1200), 10);
  });

  it("plays nothing, and creates nothing, when sound is off", async () => {
    const { player, context } = await unlockedPlayer({ enabled: false });
    expect(player.play("round-win")).toBe(0);
    expect(context().sources).toHaveLength(0);
  });

  it("goes quiet at once when sound is turned off, and works again when it is turned on", async () => {
    const { player, context } = await unlockedPlayer();
    player.play("match-win");
    player.setEnabled(false);
    expect(context().sources[0].stopped).toHaveLength(1);
    expect(player.play("round-win")).toBe(0);

    player.setEnabled(true);
    expect(player.play("round-win")).toBeGreaterThan(0);
  });

  it("does not play unknown cues", async () => {
    const { player, context } = await unlockedPlayer();
    expect(player.play("explosion")).toBe(0);
    expect(player.play("toString")).toBe(0);
    expect(context().sources).toHaveLength(0);
  });

  it("does not make a sound in a tab nobody is looking at", async () => {
    const { player, context } = await unlockedPlayer();
    globalThis.document = { hidden: true };
    expect(player.play("tick")).toBe(0);
    expect(context().sources).toHaveLength(0);
  });

  describe("cutting", () => {
    it("lets a new cue cut the one of its group that is still sounding, with a short fade so it does not click", async () => {
      const { player, context } = await unlockedPlayer();
      player.play("round-win");
      context().currentTime = 0.1;
      player.play("round-lose");

      const [first, second] = context().sources;
      expect(first.stopped).toHaveLength(1);
      expect(second.stopped).toHaveLength(0);
      const fade = context().gains[1].gain.calls.find(([type]) => type === "ramp");
      expect(fade[1]).toBe(0);
      expect(fade[2]).toBeGreaterThan(0.1);
      expect(fade[2]).toBeLessThan(0.13);
    });

    it("does not cut a cue of another group", async () => {
      const { player, context } = await unlockedPlayer();
      player.play("round-win");
      context().currentTime = 0.1;
      player.play("tap");
      expect(context().sources[0].stopped).toHaveLength(0);
    });

    it("does not cut a cue that has already ended", async () => {
      const { player, context } = await unlockedPlayer();
      player.play("round-win");
      context().currentTime = 5;
      player.play("round-lose");
      expect(context().sources[0].stopped).toHaveLength(0);
    });

    it("does not cut for a cue that is scheduled for later, so chains play in full", async () => {
      const { player, context } = await unlockedPlayer();
      player.play("time-up");
      context().currentTime = 0.2;
      player.play("match-win", { delay: 1 });
      expect(context().sources[0].stopped).toHaveLength(0);
    });
  });

  describe("chains", () => {
    it("plays cues one after the other with a short gap, and says how long the chain lasts", async () => {
      const { player, context } = await unlockedPlayer();
      const total = player.playSequence(["time-up", "match-win"]);

      const first = lengthOf("time-up");
      expect(context().sources.map((source) => source.started[0])).toEqual([0, first + SEQUENCE_GAP_SECONDS].map((value) => expect.closeTo(value, 10)));
      expect(total).toBeCloseTo(first + SEQUENCE_GAP_SECONDS + lengthOf("match-win"), 10);
      expect(total).toBeLessThan(3);
    });

    it("plays a cue of a chain higher when it asks for it, and the next one starts when the higher one is over", async () => {
      const { player, context } = await unlockedPlayer();
      const total = player.playSequence([{ cue: "su-write", detuneCents: 1200 }, "su-win"]);

      const octaveUp = lengthOf("su-write") / 2; // an octave higher plays twice as fast
      const [first, second] = context().sources;
      expect(first.playbackRate.value).toBeCloseTo(2, 10);
      expect(second.playbackRate.value).toBe(1);
      expect(second.started[0]).toBeCloseTo(octaveUp + SEQUENCE_GAP_SECONDS, 10);
      expect(total).toBeCloseTo(octaveUp + SEQUENCE_GAP_SECONDS + lengthOf("su-win"), 10);
    });

    it("plays nothing for an empty chain", async () => {
      const { player, context } = await unlockedPlayer();
      expect(player.playSequence([])).toBe(0);
      expect(context().sources).toHaveLength(0);
    });

    it("can be silenced as a whole, including the cues that have not started yet", async () => {
      const { player, context } = await unlockedPlayer();
      player.playSequence(["round-win", "match-win"]);
      player.stopAll();
      expect(context().sources.every((source) => source.stopped.length === 1)).toBe(true);
    });
  });

  describe("when things go wrong", () => {
    it("stays silent for a file that cannot be downloaded or decoded, and plays all the others", async () => {
      const { player } = await unlockedPlayer({ missing: ["tap"], broken: ["open"] });
      expect(player.play("tap")).toBe(0);
      expect(player.play("open")).toBe(0);
      expect(player.play("close")).toBeGreaterThan(0);
    });

    it("does nothing in a browser without Web Audio", async () => {
      const player = new SoundPlayer({ AudioContextClass: undefined, loadBytes: async () => ({ duration: 1 }) });
      await player.preload();
      expect(() => player.unlock()).not.toThrow();
      expect(player.play("tap")).toBe(0);
    });
  });

  describe("unlocking at the first gesture", () => {
    function fakePage() {
      const listeners = new Map();
      return {
        listeners,
        addEventListener: (type, handler) => listeners.set(type, handler),
        removeEventListener: (type) => listeners.delete(type),
      };
    }

    it("waits for a click, a tap or a key press, then stops listening", () => {
      const { player, context } = makePlayer();
      const page = fakePage();
      player.unlockOnFirstGesture(page);
      expect([...page.listeners.keys()].sort()).toEqual(["click", "keydown", "pointerup"]);
      expect(context()).toBeNull();

      page.listeners.get("pointerup")();
      expect(context().state).toBe("running");
      expect(page.listeners.size).toBe(0);
    });

    it("does not start audio for a player who has sound off, and keeps listening in case they turn it on", () => {
      const { player, context } = makePlayer({ enabled: false });
      const page = fakePage();
      player.unlockOnFirstGesture(page);
      page.listeners.get("click")();
      expect(context()).toBeNull();
      expect(page.listeners.size).toBe(3);
    });
  });
});

describe("tap sounds", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const dialog = readFileSync(new URL("../src/ui/settingsDialog.js", import.meta.url), "utf8");

  function press(target) {
    const play = vi.fn();
    let handler;
    bindTapSounds({ play }, { addEventListener: (_type, listener) => (handler = listener) });
    handler({ target });
    return play;
  }

  it("answers a press on a menu button with a tap", () => {
    expect(press({ closest: () => ({ disabled: false }) })).toHaveBeenCalledWith("tap");
  });

  it("stays silent for anything else, and for a button that is switched off", () => {
    expect(press({ closest: () => null })).not.toHaveBeenCalled();
    expect(press({ closest: () => ({ disabled: true }) })).not.toHaveBeenCalled();
    expect(press(null)).not.toHaveBeenCalled();
  });

  it("only lists buttons that exist", () => {
    const classes = [...TAP_SELECTOR.matchAll(/\.([a-z-]+)/g)].map((match) => match[1]);
    expect(classes.length).toBeGreaterThan(4);
    for (const name of classes) expect(html.includes(name) || dialog.includes(name), name).toBe(true);
  });

  it("leaves out every button that has a sound of its own, so one press never makes two sounds", () => {
    for (const own of ["choice-button", "mode-card", "pause-control", "cancel-button", "start-button", "sound-toggle", "stepper-button",
      "export-control", "import-control", "clear-control", "restart-control", "home-control", "finish-control"]) {
      expect(TAP_SELECTOR, own).not.toContain(own);
    }
  });
});
