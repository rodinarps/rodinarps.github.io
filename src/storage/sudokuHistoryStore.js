import { SUDOKU_RECORD_VERSION, isSudokuRecord } from "../core/sudokuRecord.js";
import { RecordStore } from "./recordStore.js";

/** Prefixed like the other keys, and different from the history of the other games: the histories never mix. */
export const SUDOKU_HISTORY_STORAGE_KEY = "rodinarps:sudoku-history";
/** Where the game that is open now is named, and what the next new game starts with. */
export const SUDOKU_STATE_STORAGE_KEY = "rodinarps:sudoku-state";
/** The oldest games are dropped beyond this, so the history can't grow forever. */
export const MAX_STORED_SUDOKU_GAMES = 200;

/**
 * The games of Sudoku, saved in the browser: the ones that are solved and the ones that are not. Unlike the history of
 * the other games, a game is saved while it is played and again each time it changes (see `RecordStore.save`).
 * Besides the games it remembers which one is open, and the settings of the next new game.
 */
export class SudokuHistoryStore extends RecordStore {
  constructor(storage) {
    super(storage, {
      storageKey: SUDOKU_HISTORY_STORAGE_KEY,
      appName: "RodinaRPS Sudoku",
      strictAppName: true,
      collection: "games",
      timestampField: "startedAt",
      maxRecords: MAX_STORED_SUDOKU_GAMES,
      exportVersion: SUDOKU_RECORD_VERSION,
      readableVersions: [SUDOKU_RECORD_VERSION],
      toRecord: (item) => (isSudokuRecord(item) ? item : null),
    });
  }

  /** `{ currentId, difficulty, showErrors }`: the game that was open, and what a new game starts with. Missing or damaged parts are `null`. */
  loadState() {
    const empty = { currentId: null, difficulty: null, showErrors: null };
    if (!this.storage) return empty;
    try {
      const saved = JSON.parse(this.storage.getItem(SUDOKU_STATE_STORAGE_KEY));
      if (typeof saved !== "object" || saved === null) return empty;
      return {
        currentId: typeof saved.currentId === "string" ? saved.currentId : null,
        difficulty: typeof saved.difficulty === "string" ? saved.difficulty : null,
        showErrors: typeof saved.showErrors === "boolean" ? saved.showErrors : null,
      };
    } catch {
      return empty;
    }
  }

  /** Changes the parts that are given and keeps the others. Returns `false` if it could not be saved. */
  saveState(changes) {
    if (!this.storage) return false;
    const next = { ...this.loadState(), ...changes };
    try {
      this.storage.setItem(SUDOKU_STATE_STORAGE_KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }
}
