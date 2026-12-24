import { UX_RECORD_VERSION, isUltimateRecord } from "../core/ultimateRecord.js";
import { HistoryImportError } from "./historyStore.js";

/** Prefixed like the other keys, and different from the history of the other games: they never mix. */
export const ULTIMATE_HISTORY_STORAGE_KEY = "rodinarps:ultimate-history";
/** Oldest rounds are dropped beyond this, so the history can't grow forever. */
export const MAX_STORED_ULTIMATE_ROUNDS = 500;
const EXPORT_APP_NAME = "RodinaRPS Ultimate X-O";

/** A backup of the rock-paper-scissors game has `matches`, not `games`, and one of the other X-O game names its game: neither is accepted here. */
function isUltimateHistoryDocument(value) {
  if (typeof value !== "object" || value === null) return false;
  const document = value;
  // A file that says which game it belongs to must say this one: the three histories never mix.
  if (document.app !== undefined && document.app !== EXPORT_APP_NAME) return false;
  return typeof document.version === "number" && Array.isArray(document.games);
}

/**
 * Saves finished rounds of Ultimate X-O in the browser. Everything stays on this device; nothing is sent anywhere.
 * Every method copes with storage being blocked or full. It works like XoHistoryStore, for this game.
 */
export class UltimateHistoryStore {
  storage;

  constructor(storage) {
    this.storage = storage;
  }

  get isAvailable() {
    return this.storage !== null;
  }

  /** Saved rounds, oldest first. Damaged entries are skipped. */
  list() {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(ULTIMATE_HISTORY_STORAGE_KEY);
      if (raw === null) return [];
      const parsed = JSON.parse(raw);
      if (!isUltimateHistoryDocument(parsed) || parsed.version !== UX_RECORD_VERSION) return [];
      return parsed.games.filter(isUltimateRecord);
    } catch {
      return [];
    }
  }

  /** Returns `false` if the round could not be saved. Adding the same round twice is harmless. */
  add(record) {
    const records = this.list();
    if (records.some((saved) => saved.id === record.id)) return true;
    return this.write([...records, record]);
  }

  /** Returns `false` if the history could not be deleted. */
  clear() {
    if (!this.storage) return false;
    try {
      this.storage.removeItem(ULTIMATE_HISTORY_STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  /** A backup file's text. It can be imported again later, here or in another browser. */
  exportJson() {
    return JSON.stringify({ app: EXPORT_APP_NAME, version: UX_RECORD_VERSION, games: this.list() }, null, 2);
  }

  /** Merges a backup into the saved history, skipping rounds already saved. */
  importJson(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new HistoryImportError("invalid-file");
    }
    if (!isUltimateHistoryDocument(parsed)) throw new HistoryImportError("invalid-file");
    if (parsed.version !== UX_RECORD_VERSION) throw new HistoryImportError("unsupported-version");

    const existing = this.list();
    const knownIds = new Set(existing.map((record) => record.id));
    const incoming = [];
    let duplicates = 0;
    let invalid = 0;

    for (const item of parsed.games) {
      if (!isUltimateRecord(item)) invalid += 1;
      else if (knownIds.has(item.id)) duplicates += 1;
      else {
        knownIds.add(item.id);
        incoming.push(item);
      }
    }

    if (incoming.length > 0 && !this.write([...existing, ...incoming])) {
      throw new HistoryImportError("save-failed");
    }
    return { added: incoming.length, duplicates, invalid };
  }

  write(records) {
    if (!this.storage) return false;

    const chronological = [...records].sort((first, second) => Date.parse(first.playedAt) - Date.parse(second.playedAt));
    const document = { version: UX_RECORD_VERSION, games: chronological.slice(-MAX_STORED_ULTIMATE_ROUNDS) };

    try {
      this.storage.setItem(ULTIMATE_HISTORY_STORAGE_KEY, JSON.stringify(document));
      return true;
    } catch {
      return false;
    }
  }
}
