import { beforeEach, describe, expect, it } from "vitest";
import { HISTORY_STORAGE_KEY, HistoryStore } from "../src/storage/historyStore.js";
import { HistoryImportError } from "../src/storage/recordStore.js";
import { MAX_STORED_SUDOKU_GAMES, SUDOKU_HISTORY_STORAGE_KEY, SUDOKU_STATE_STORAGE_KEY, SudokuHistoryStore } from "../src/storage/sudokuHistoryStore.js";
import { XO_HISTORY_STORAGE_KEY } from "../src/storage/xoHistoryStore.js";
import { SOLUTION_TEXT, fixtureGame } from "./sudokuFixtures.js";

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

const game = (id, minute, overrides = {}) => ({ ...fixtureGame().toRecord(), id, startedAt: new Date(Date.UTC(2026, 11, 30, 10, minute)).toISOString(), ...overrides });

let storage;
let store;
beforeEach(() => {
  storage = new FakeStorage();
  store = new SudokuHistoryStore(storage);
});

describe("the games", () => {
  it("starts empty, and keeps a game that is saved", () => {
    expect(store.list()).toEqual([]);
    expect(store.save(game("a", 1))).toBe(true);
    expect(store.list()).toEqual([game("a", 1)]);
  });

  it("replaces a game that is saved again, so a game can be saved as it is played", () => {
    store.save(game("a", 1));
    store.save(game("b", 2));
    store.save(game("a", 1, { elapsed: 90, errors: 2 }));
    const saved = store.list();
    expect(saved).toHaveLength(2);
    expect(saved.find((record) => record.id === "a")).toMatchObject({ elapsed: 90, errors: 2 });
  });

  it("lists the games in the order they were started", () => {
    store.save(game("late", 30));
    store.save(game("early", 5));
    expect(store.list().map((record) => record.id)).toEqual(["early", "late"]);
  });

  it("keeps the newest games when there are too many", () => {
    for (let index = 0; index < MAX_STORED_SUDOKU_GAMES + 5; index += 1) store.save(game(`g${index}`, index % 60, { startedAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString() }));
    const ids = store.list().map((record) => record.id);
    expect(ids).toHaveLength(MAX_STORED_SUDOKU_GAMES);
    expect(ids).not.toContain("g0");
    expect(ids).toContain(`g${MAX_STORED_SUDOKU_GAMES + 4}`);
  });

  it("skips damaged games and refuses data of another shape", () => {
    storage.setItem(SUDOKU_HISTORY_STORAGE_KEY, JSON.stringify({ version: 1, games: [game("ok", 1), { id: "broken" }, null, "text"] }));
    expect(store.list().map((record) => record.id)).toEqual(["ok"]);
    storage.setItem(SUDOKU_HISTORY_STORAGE_KEY, "not json");
    expect(store.list()).toEqual([]);
    storage.setItem(SUDOKU_HISTORY_STORAGE_KEY, JSON.stringify({ version: 9, games: [game("ok", 1)] }));
    expect(store.list()).toEqual([]);
  });

  it("copes with storage that is blocked or full", () => {
    expect(new SudokuHistoryStore(null).save(game("a", 1))).toBe(false);
    expect(new SudokuHistoryStore(null).list()).toEqual([]);
    storage.failWrites = true;
    expect(store.save(game("a", 1))).toBe(false);
    expect(store.saveState({ currentId: "a" })).toBe(false);
  });

  it("is kept apart from the histories of the other games", () => {
    expect(new Set([SUDOKU_HISTORY_STORAGE_KEY, SUDOKU_STATE_STORAGE_KEY, HISTORY_STORAGE_KEY, XO_HISTORY_STORAGE_KEY]).size).toBe(4);
    store.save(game("a", 1));
    expect(new HistoryStore(storage).list()).toEqual([]);
  });

  it("can be cleared", () => {
    store.save(game("a", 1));
    expect(store.clear()).toBe(true);
    expect(store.list()).toEqual([]);
  });
});

describe("what is open and what a new game starts with", () => {
  it("is empty at first", () => {
    expect(store.loadState()).toEqual({ currentId: null, difficulty: null, showErrors: null });
  });

  it("keeps the parts that are not changed", () => {
    expect(store.saveState({ currentId: "a", difficulty: "hard" })).toBe(true);
    expect(store.saveState({ showErrors: false })).toBe(true);
    expect(store.loadState()).toEqual({ currentId: "a", difficulty: "hard", showErrors: false });
    store.saveState({ currentId: null });
    expect(store.loadState()).toEqual({ currentId: null, difficulty: "hard", showErrors: false });
  });

  it("ignores parts that are damaged, and the whole when it cannot be read", () => {
    storage.setItem(SUDOKU_STATE_STORAGE_KEY, JSON.stringify({ currentId: 5, difficulty: ["easy"], showErrors: "yes" }));
    expect(store.loadState()).toEqual({ currentId: null, difficulty: null, showErrors: null });
    storage.setItem(SUDOKU_STATE_STORAGE_KEY, "{oops");
    expect(store.loadState()).toEqual({ currentId: null, difficulty: null, showErrors: null });
    storage.setItem(SUDOKU_STATE_STORAGE_KEY, "null");
    expect(store.loadState()).toEqual({ currentId: null, difficulty: null, showErrors: null });
    expect(new SudokuHistoryStore(null).loadState()).toEqual({ currentId: null, difficulty: null, showErrors: null });
  });
});

describe("backups", () => {
  it("exports the games and imports them again, skipping the ones already saved", () => {
    store.save(game("a", 1));
    store.save(game("b", 2, { finishedAt: "2026-12-30T13:00:00.000Z", values: SOLUTION_TEXT, notes: new Array(81).fill(0) }));
    const backup = store.exportJson();
    expect(JSON.parse(backup)).toMatchObject({ app: "RodinaRPS Sudoku", version: 1 });

    const other = new SudokuHistoryStore(new FakeStorage());
    expect(other.importJson(backup)).toEqual({ added: 2, duplicates: 0, invalid: 0 });
    expect(other.importJson(backup)).toEqual({ added: 0, duplicates: 2, invalid: 0 });
    expect(other.list()).toEqual(store.list());
  });

  it("counts the games of a backup that are damaged", () => {
    const text = JSON.stringify({ app: "RodinaRPS Sudoku", version: 1, games: [game("a", 1), { id: "x" }] });
    expect(store.importJson(text)).toEqual({ added: 1, duplicates: 0, invalid: 1 });
  });

  it("refuses a file of another game, another version, or no backup at all", () => {
    const refuse = (text) => {
      try {
        store.importJson(text);
      } catch (error) {
        expect(error).toBeInstanceOf(HistoryImportError);
        return error.code;
      }
      return null;
    };
    expect(refuse("not json")).toBe("invalid-file");
    expect(refuse(JSON.stringify({ app: "RodinaRPS X-O", version: 1, games: [] }))).toBe("invalid-file");
    expect(refuse(JSON.stringify({ version: 1, matches: [] }))).toBe("invalid-file");
    expect(refuse(JSON.stringify({ app: "RodinaRPS Sudoku", version: 7, games: [] }))).toBe("unsupported-version");
    storage.failWrites = true;
    expect(refuse(JSON.stringify({ app: "RodinaRPS Sudoku", version: 1, games: [game("a", 1)] }))).toBe("save-failed");
  });
});
