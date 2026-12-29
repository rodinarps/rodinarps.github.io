import { XO_RECORD_VERSION, isXoRecord } from "../core/xoRecord.js";
import { RecordStore } from "./recordStore.js";

/** Prefixed like the other keys, and different from the history of the other games: the histories never mix. */
export const XO_HISTORY_STORAGE_KEY = "rodinarps:xo-history";
/** Oldest rounds are dropped beyond this, so the history can't grow forever. */
export const MAX_STORED_XO_ROUNDS = 500;

/** The history of X-O: finished rounds, saved in the browser (see RecordStore). */
export class XoHistoryStore extends RecordStore {
  constructor(storage) {
    super(storage, {
      storageKey: XO_HISTORY_STORAGE_KEY,
      appName: "RodinaRPS X-O",
      strictAppName: true,
      collection: "games",
      timestampField: "playedAt",
      maxRecords: MAX_STORED_XO_ROUNDS,
      exportVersion: XO_RECORD_VERSION,
      readableVersions: [XO_RECORD_VERSION],
      toRecord: (item) => (isXoRecord(item) ? item : null),
    });
  }
}
