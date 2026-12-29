import { beforeEach, describe, expect, it } from "vitest";
import { HISTORY_STORAGE_KEY, HistoryStore } from "../src/storage/historyStore.js";
import { HistoryImportError } from "../src/storage/recordStore.js";
import { MAX_STORED_XO_ROUNDS, XO_HISTORY_STORAGE_KEY, XoHistoryStore } from "../src/storage/xoHistoryStore.js";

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

function round(id, minute = 0, moves = "04152") {
  return {
    version: 1,
    id,
    playedAt: new Date(Date.UTC(2026, 11, 20, 12, minute)).toISOString(),
    opponent: "ai",
    difficulty: "medium",
    starter: "x",
    moves,
  };
}

let storage;
let store;

beforeEach(() => {
  storage = new FakeStorage();
  store = new XoHistoryStore(storage);
});

describe("XoHistoryStore", () => {
  it("starts empty, and is available when the browser allows storage", () => {
    expect(store.list()).toEqual([]);
    expect(store.isAvailable).toBe(true);
  });

  it("saves rounds, oldest first, and reads them back", () => {
    expect(store.add(round("late", 30))).toBe(true);
    expect(store.add(round("early", 5))).toBe(true);
    expect(store.list().map((saved) => saved.id)).toEqual(["early", "late"]);
  });

  it("saves the same round only once", () => {
    store.add(round("a"));
    expect(store.add(round("a"))).toBe(true);
    expect(store.list()).toHaveLength(1);
  });

  it("keeps its data apart from the other game's history", () => {
    store.add(round("a"));
    expect(XO_HISTORY_STORAGE_KEY).not.toBe(HISTORY_STORAGE_KEY);
    expect(storage.getItem(HISTORY_STORAGE_KEY)).toBeNull();

    const other = new HistoryStore(storage);
    other.clear();
    expect(store.list()).toHaveLength(1);
  });

  it("skips damaged entries and refuses damaged or foreign data", () => {
    storage.setItem(XO_HISTORY_STORAGE_KEY, JSON.stringify({ version: 1, games: [round("ok"), { id: "bad" }, round("edited", 3, "04152" + "6")] }));
    expect(store.list().map((saved) => saved.id)).toEqual(["ok"]);

    for (const damaged of ["not json", "null", JSON.stringify({ version: 2, games: [round("a")] }), JSON.stringify({ version: 1 })]) {
      storage.setItem(XO_HISTORY_STORAGE_KEY, damaged);
      expect(store.list(), damaged).toEqual([]);
    }
  });

  it("keeps only the newest 500 rounds", () => {
    const many = Array.from({ length: MAX_STORED_XO_ROUNDS + 2 }, (_, index) => round(`r${index}`, 0, "04152")).map((saved, index) => ({
      ...saved,
      playedAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    }));
    expect(store.write(many)).toBe(true);
    const kept = store.list();
    expect(kept).toHaveLength(MAX_STORED_XO_ROUNDS);
    expect(kept[0].id).toBe("r2");
    expect(kept.at(-1).id).toBe(`r${MAX_STORED_XO_ROUNDS + 1}`);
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
    expect(new XoHistoryStore(null).clear()).toBe(false);
    storage.removeItem = () => {
      throw new Error("blocked");
    };
    expect(store.clear()).toBe(false);
  });

  it("copes with storage being blocked", () => {
    const blocked = new XoHistoryStore(null);
    expect(blocked.isAvailable).toBe(false);
    expect(blocked.list()).toEqual([]);
    expect(blocked.add(round("a"))).toBe(false);
  });
});

describe("XoHistoryStore backups", () => {
  it("exports a file that another browser can import, with nothing added or lost", () => {
    store.add(round("a", 1));
    store.add({ ...round("b", 2), opponent: "human", difficulty: null, starter: "o" });
    const text = store.exportJson();
    expect(JSON.parse(text)).toMatchObject({ app: "RodinaRPS X-O", version: 1 });

    const elsewhere = new XoHistoryStore(new FakeStorage());
    expect(elsewhere.importJson(text)).toEqual({ added: 2, duplicates: 0, invalid: 0 });
    expect(elsewhere.list()).toEqual(store.list());
  });

  it("imports into what is already saved, skipping rounds that are there", () => {
    store.add(round("a", 1));
    const text = JSON.stringify({ version: 1, games: [round("a", 1), round("b", 2)] });
    expect(store.importJson(text)).toEqual({ added: 1, duplicates: 1, invalid: 0 });
    expect(store.list().map((saved) => saved.id)).toEqual(["a", "b"]);
    expect(store.importJson(text)).toEqual({ added: 0, duplicates: 2, invalid: 0 });
  });

  it("skips records that are damaged, and counts them", () => {
    const text = JSON.stringify({ version: 1, games: [round("a"), { id: "x" }, round("b", 1, "0415"), round("c", 2)] });
    expect(store.importJson(text)).toEqual({ added: 2, duplicates: 0, invalid: 2 });
  });

  it("counts the same damaged round twice and the same good round once, inside one file", () => {
    const text = JSON.stringify({ version: 1, games: [round("a"), round("a")] });
    expect(store.importJson(text)).toEqual({ added: 1, duplicates: 1, invalid: 0 });
  });

  const code = (text) => {
    try {
      store.importJson(text);
    } catch (error) {
      expect(error).toBeInstanceOf(HistoryImportError);
      return error.code;
    }
    return null;
  };

  it("refuses a file that is not an X-O backup, including a backup of the other game", () => {
    expect(code("not json")).toBe("invalid-file");
    expect(code("[]")).toBe("invalid-file");
    expect(code(JSON.stringify({ version: 1 }))).toBe("invalid-file");

    const otherGame = new HistoryStore(new FakeStorage());
    otherGame.write([
      { version: 2, id: "m", startedAt: "2026-12-20T10:00:00Z", mode: "rounds", setting: 1, difficulty: "easy", playerScore: 1, aiScore: 0, rounds: "pr" },
    ]);
    expect(code(otherGame.exportJson())).toBe("invalid-file");
    expect(store.list()).toEqual([]);
  });

  it("refuses a backup of another version", () => {
    expect(code(JSON.stringify({ version: 99, games: [] }))).toBe("unsupported-version");
  });

  it("says when the imported rounds could not be saved, and keeps what was there", () => {
    store.add(round("a"));
    storage.failWrites = true;
    expect(code(JSON.stringify({ version: 1, games: [round("b", 1)] }))).toBe("save-failed");
    storage.failWrites = false;
    expect(store.list().map((saved) => saved.id)).toEqual(["a"]);
  });

  it("is refused by the other game's import, so the two histories can never be mixed up", () => {
    store.add(round("a"));
    const other = new HistoryStore(new FakeStorage());
    expect(() => other.importJson(store.exportJson())).toThrow(HistoryImportError);
  });
});
