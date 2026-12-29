import { beforeEach, describe, expect, it } from "vitest";
import { UltimateGame } from "../src/core/ultimate.js";
import { createUltimateRecord } from "../src/core/ultimateRecord.js";
import { legalMoves } from "../src/core/ultimatePosition.js";
import { createXoRecord } from "../src/core/xoRecord.js";
import { XoGame } from "../src/core/xo.js";
import { HISTORY_STORAGE_KEY, HistoryStore } from "../src/storage/historyStore.js";
import { HistoryImportError } from "../src/storage/recordStore.js";
import { MAX_STORED_ULTIMATE_ROUNDS, ULTIMATE_HISTORY_STORAGE_KEY, UltimateHistoryStore } from "../src/storage/ultimateHistoryStore.js";
import { XO_HISTORY_STORAGE_KEY, XoHistoryStore } from "../src/storage/xoHistoryStore.js";

class FakeStorage {
  data = new Map();
  failWrites = false;

  getItem(key) {
    return this.data.get(key) ?? null;
  }

  setItem(key, value) {
    if (this.failWrites) throw new DOMException("full", "QuotaExceededError");
    this.data.set(key, value);
  }

  removeItem(key) {
    this.data.delete(key);
  }
}

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A real finished round, played with random moves, saved as a record with the given id and minute. */
function round(id, minute = 0, { seed = 1, opponent = "ai", starter = "x" } = {}) {
  const random = seeded(seed);
  const game = new UltimateGame({ opponent, difficulty: "medium", random });
  if (starter === "o") {
    game.starter = "o";
    game.newRound();
    game.starter = "o";
  }
  while (game.status === "playing") {
    const moves = legalMoves(game.position);
    game.put(moves[Math.floor(random() * moves.length)]);
  }
  return { ...createUltimateRecord(game, { id, now: new Date(Date.UTC(2026, 11, 23, 12, minute)) }) };
}

let storage;
let store;

beforeEach(() => {
  storage = new FakeStorage();
  store = new UltimateHistoryStore(storage);
});

describe("UltimateHistoryStore", () => {
  it("starts empty, and is available when the browser allows storage", () => {
    expect(store.list()).toEqual([]);
    expect(store.isAvailable).toBe(true);
  });

  it("saves rounds, oldest first, and reads them back", () => {
    expect(store.add(round("late", 30, { seed: 1 }))).toBe(true);
    expect(store.add(round("early", 5, { seed: 2 }))).toBe(true);
    expect(store.list().map((saved) => saved.id)).toEqual(["early", "late"]);
  });

  it("saves the same round only once", () => {
    store.add(round("a"));
    expect(store.add(round("a"))).toBe(true);
    expect(store.list()).toHaveLength(1);
  });

  it("keeps its data apart from the other games' histories", () => {
    store.add(round("a"));
    expect(new Set([ULTIMATE_HISTORY_STORAGE_KEY, XO_HISTORY_STORAGE_KEY, HISTORY_STORAGE_KEY]).size).toBe(3);
    expect(storage.getItem(XO_HISTORY_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(HISTORY_STORAGE_KEY)).toBeNull();

    new XoHistoryStore(storage).clear();
    new HistoryStore(storage).clear();
    expect(store.list()).toHaveLength(1);
  });

  it("skips damaged entries and refuses damaged or foreign data", () => {
    const ok = round("ok");
    storage.setItem(ULTIMATE_HISTORY_STORAGE_KEY, JSON.stringify({ version: 1, games: [ok, { id: "bad" }, { ...ok, id: "edited", moves: `${ok.moves}00` }] }));
    expect(store.list().map((saved) => saved.id)).toEqual(["ok"]);

    for (const damaged of ["not json", "null", JSON.stringify({ version: 2, games: [ok] }), JSON.stringify({ version: 1 })]) {
      storage.setItem(ULTIMATE_HISTORY_STORAGE_KEY, damaged);
      expect(store.list(), damaged).toEqual([]);
    }
  });

  it("keeps only the newest 500 rounds", () => {
    const template = round("template");
    const many = Array.from({ length: MAX_STORED_ULTIMATE_ROUNDS + 2 }, (_, index) => ({
      ...template,
      id: `r${index}`,
      playedAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    }));
    expect(store.write(many)).toBe(true);
    const kept = store.list();
    expect(kept).toHaveLength(MAX_STORED_ULTIMATE_ROUNDS);
    expect(kept[0].id).toBe("r2");
    expect(kept.at(-1).id).toBe(`r${MAX_STORED_ULTIMATE_ROUNDS + 1}`);
  });

  it("reports a round that could not be saved", () => {
    storage.failWrites = true;
    expect(store.add(round("a"))).toBe(false);
    expect(store.list()).toEqual([]);
  });

  it("clears the history, and says if it could not", () => {
    store.add(round("a"));
    expect(store.clear()).toBe(true);
    expect(store.list()).toEqual([]);
    expect(new UltimateHistoryStore(null).clear()).toBe(false);
    storage.removeItem = () => {
      throw new Error("blocked");
    };
    expect(store.clear()).toBe(false);
  });

  it("copes with storage being blocked", () => {
    const blocked = new UltimateHistoryStore(null);
    expect(blocked.isAvailable).toBe(false);
    expect(blocked.list()).toEqual([]);
    expect(blocked.add(round("a"))).toBe(false);
  });
});

describe("UltimateHistoryStore backups", () => {
  it("exports a file that another browser can import, with nothing added or lost", () => {
    store.add(round("a", 1, { seed: 1 }));
    store.add(round("b", 2, { seed: 2, opponent: "human", starter: "o" }));
    const text = store.exportJson();
    expect(JSON.parse(text)).toMatchObject({ app: "RodinaRPS Ultimate X-O", version: 1 });

    const elsewhere = new UltimateHistoryStore(new FakeStorage());
    expect(elsewhere.importJson(text)).toEqual({ added: 2, duplicates: 0, invalid: 0 });
    expect(elsewhere.list()).toEqual(store.list());
  });

  it("imports into what is already saved, skipping rounds that are there", () => {
    store.add(round("a", 1));
    const text = JSON.stringify({ version: 1, games: [round("a", 1), round("b", 2, { seed: 3 })] });
    expect(store.importJson(text)).toEqual({ added: 1, duplicates: 1, invalid: 0 });
    expect(store.list().map((saved) => saved.id)).toEqual(["a", "b"]);
    expect(store.importJson(text)).toEqual({ added: 0, duplicates: 2, invalid: 0 });
  });

  it("skips records that are damaged, and counts them", () => {
    const good = round("a");
    const text = JSON.stringify({ version: 1, games: [good, { id: "x" }, { ...round("b", 1, { seed: 2 }), moves: "4040" }, round("c", 2, { seed: 3 })] });
    expect(store.importJson(text)).toEqual({ added: 2, duplicates: 0, invalid: 2 });
  });

  const code = (target, text) => {
    try {
      target.importJson(text);
    } catch (error) {
      expect(error).toBeInstanceOf(HistoryImportError);
      return error.code;
    }
    return null;
  };

  it("refuses a file that is not an Ultimate X-O backup", () => {
    expect(code(store, "not json")).toBe("invalid-file");
    expect(code(store, "[]")).toBe("invalid-file");
    expect(code(store, JSON.stringify({ version: 1 }))).toBe("invalid-file");
    expect(code(store, JSON.stringify({ version: 99, games: [] }))).toBe("unsupported-version");
  });

  it("says when the imported rounds could not be saved, and keeps what was there", () => {
    store.add(round("a"));
    storage.failWrites = true;
    expect(code(store, JSON.stringify({ version: 1, games: [round("b", 1, { seed: 2 })] }))).toBe("save-failed");
    storage.failWrites = false;
    expect(store.list().map((saved) => saved.id)).toEqual(["a"]);
  });

  it("never mixes with the other two games: each refuses the backups of the others", () => {
    store.add(round("a"));
    const ultimate = store.exportJson();

    const xoGame = new XoGame({ opponent: "human" });
    for (const cell of [0, 3, 1, 4, 2]) xoGame.place(cell);
    const xo = new XoHistoryStore(new FakeStorage());
    xo.add(createXoRecord(xoGame, { id: "x1" }));
    const xoBackup = xo.exportJson();

    const rps = new HistoryStore(new FakeStorage());
    rps.write([{ version: 2, id: "m", startedAt: "2026-12-20T10:00:00Z", mode: "rounds", setting: 1, difficulty: "easy", playerScore: 1, aiScore: 0, rounds: "pr" }]);
    const rpsBackup = rps.exportJson();

    expect(code(store, xoBackup)).toBe("invalid-file");
    expect(code(store, rpsBackup)).toBe("invalid-file");
    expect(code(new XoHistoryStore(new FakeStorage()), ultimate)).toBe("invalid-file");
    expect(code(new HistoryStore(new FakeStorage()), ultimate)).toBe("invalid-file");
    expect(store.list()).toHaveLength(1);
  });
});
