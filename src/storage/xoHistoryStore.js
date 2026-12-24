import { XO_RECORD_VERSION, isXoRecord } from "../core/xoRecord.js";
import { HistoryImportError } from "./historyStore.js";

/** Prefixed like the other keys, and different from the history of the other game: the two never mix. */
export const XO_HISTORY_STORAGE_KEY = "rodinarps:xo-history";
/** Oldest rounds are dropped beyond this, so the history can't grow forever. */
export const MAX_STORED_XO_ROUNDS = 500;
const EXPORT_APP_NAME = "RodinaRPS X-O";

/** A backup of the rock-paper-scissors game has `matches`, not `games`, and one of another X-O game names its game: neither is accepted here. */
function isXoHistoryDocument(value) {
  if (typeof value !== "object" || value === null) return false;
  const document = value;
  // A file that says which game it belongs to must say this one: the three histories never mix.
  if (document.app !== undefined && document.app !== EXPORT_APP_NAME) return false;
  return typeof document.version === "number" && Array.isArray(document.games);
}

/**
 * Saves finished rounds of X-O in the browser. Everything stays on this device; nothing is sent anywhere.
 * Every method copes with storage being blocked or full. It works like HistoryStore, for the other game.
 */
export class XoHistoryStore {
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
      const raw = this.storage.getItem(XO_HISTORY_STORAGE_KEY);
      if (raw === null) return [];
      const parsed = JSON.parse(raw);
      if (!isXoHistoryDocument(parsed) || parsed.version !== XO_RECORD_VERSION) return [];
      return parsed.games.filter(isXoRecord);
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
      this.storage.removeItem(XO_HISTORY_STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  /** A backup file's text. It can be imported again later, here or in another browser. */
  exportJson() {
    return JSON.stringify({ app: EXPORT_APP_NAME, version: XO_RECORD_VERSION, games: this.list() }, null, 2);
  }

  /** Merges a backup into the saved history, skipping rounds already saved. */
  importJson(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new HistoryImportError("invalid-file");
    }
    if (!isXoHistoryDocument(parsed)) throw new HistoryImportError("invalid-file");
    if (parsed.version !== XO_RECORD_VERSION) throw new HistoryImportError("unsupported-version");

    const existing = this.list();
    const knownIds = new Set(existing.map((record) => record.id));
    const incoming = [];
    let duplicates = 0;
    let invalid = 0;

    for (const item of parsed.games) {
      if (!isXoRecord(item)) invalid += 1;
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
    const document = { version: XO_RECORD_VERSION, games: chronological.slice(-MAX_STORED_XO_ROUNDS) };

    try {
      this.storage.setItem(XO_HISTORY_STORAGE_KEY, JSON.stringify(document));
      return true;
    } catch {
      return false;
    }
  }
}
