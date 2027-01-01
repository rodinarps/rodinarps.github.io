/** The chosen file isn't a backup of this game's history, or it couldn't be saved. The page words the message. */
export class HistoryImportError extends Error {
  code;

  constructor(code) {
    super(code);
    this.code = code;
    this.name = "HistoryImportError";
  }
}

/**
 * What tells one history from another. A store keeps the finished matches or rounds of one game; the three games of
 * the app keep theirs under different keys and in files of different shapes, so they never mix.
 *
 * @typedef {object} RecordStoreSpec
 * @property {string} storageKey Where the history is kept in the browser. Prefixed, so other sites under the same address never collide.
 * @property {string} appName Written in a backup file, and checked when one is imported.
 * @property {boolean} strictAppName True if a backup that names another app is refused (a backup without a name is always accepted).
 * @property {string} collection The name of the list of records in the saved data and in a backup (`matches`, `games`).
 * @property {string} timestampField The field of a record that says when it was played; records are kept in that order.
 * @property {number} maxRecords The oldest records are dropped beyond this, so the history can't grow forever.
 * @property {number} exportVersion The version written in the saved data and in a backup.
 * @property {number[]} readableVersions The versions that can be read (older ones are upgraded by `toRecord`).
 * @property {(item: unknown) => object | null} toRecord The record in the current shape, or `null` if the item is damaged.
 */

/**
 * Saves finished records in the browser. Everything stays on this device; nothing is sent anywhere. Every method
 * copes with storage being blocked or full.
 */
export class RecordStore {
  /**
   * @param {Storage | null} storage The browser's storage, or `null` when it is not available.
   * @param {RecordStoreSpec} spec
   */
  constructor(storage, spec) {
    this.storage = storage;
    this.spec = spec;
  }

  get isAvailable() {
    return this.storage !== null;
  }

  /** Saved records, oldest first. Damaged entries are skipped; older formats are upgraded. */
  list() {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(this.spec.storageKey);
      if (raw === null) return [];
      const saved = JSON.parse(raw);
      if (!this.isDocument(saved) || !this.spec.readableVersions.includes(saved.version)) return [];
      return this.toRecords(saved[this.spec.collection]);
    } catch {
      return [];
    }
  }

  /** Returns `false` if the record could not be saved. Adding the same record twice is harmless. */
  add(record) {
    const records = this.list();
    if (records.some((saved) => saved.id === record.id)) return true;
    return this.write([...records, record]);
  }

  /** Saves a record in place of the one with the same id, or adds it. For a record that changes while it is kept. Returns `false` if it could not be saved. */
  save(record) {
    return this.write([...this.list().filter((saved) => saved.id !== record.id), record]);
  }

  /** Returns `false` if the history could not be deleted. */
  clear() {
    if (!this.storage) return false;
    try {
      this.storage.removeItem(this.spec.storageKey);
      return true;
    } catch {
      return false;
    }
  }

  /** A backup file's text. It can be imported again later, here or in another browser. */
  exportJson() {
    const { appName, exportVersion, collection } = this.spec;
    return JSON.stringify({ app: appName, version: exportVersion, [collection]: this.list() }, null, 2);
  }

  /** Merges a backup (current or older format) into the saved history, skipping records already saved. */
  importJson(text) {
    let backup;
    try {
      backup = JSON.parse(text);
    } catch {
      throw new HistoryImportError("invalid-file");
    }
    if (!this.isDocument(backup)) throw new HistoryImportError("invalid-file");
    if (!this.spec.readableVersions.includes(backup.version)) throw new HistoryImportError("unsupported-version");

    const existing = this.list();
    const knownIds = new Set(existing.map((record) => record.id));
    const incoming = [];
    let duplicates = 0;
    let invalid = 0;

    for (const item of backup[this.spec.collection]) {
      const record = this.spec.toRecord(item);
      if (record === null) invalid += 1;
      else if (knownIds.has(record.id)) duplicates += 1;
      else {
        knownIds.add(record.id);
        incoming.push(record);
      }
    }

    if (incoming.length > 0 && !this.write([...existing, ...incoming])) {
      throw new HistoryImportError("save-failed");
    }
    return { added: incoming.length, duplicates, invalid };
  }

  /** Keeps the newest records, in the order they were played. Returns `false` if they could not be saved. */
  write(records) {
    if (!this.storage) return false;

    const { storageKey, collection, timestampField, maxRecords, exportVersion } = this.spec;
    const chronological = [...records].sort((first, second) => Date.parse(first[timestampField]) - Date.parse(second[timestampField]));
    const saved = { version: exportVersion, [collection]: chronological.slice(-maxRecords) };

    try {
      this.storage.setItem(storageKey, JSON.stringify(saved));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Whether a value has the shape of this history: a version and a list of records. A file that says which app it
   * belongs to must say this one (if the store is strict), so the histories of the three games never mix.
   */
  isDocument(value) {
    if (typeof value !== "object" || value === null) return false;
    const { strictAppName, appName, collection } = this.spec;
    if (strictAppName && value.app !== undefined && value.app !== appName) return false;
    return typeof value.version === "number" && Array.isArray(value[collection]);
  }

  toRecords(items) {
    return items.map((item) => this.spec.toRecord(item)).filter((record) => record !== null);
  }
}
