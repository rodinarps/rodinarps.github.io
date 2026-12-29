import { UX_RECORD_VERSION, isUltimateRecord } from "../core/ultimateRecord.js";
import { RecordStore } from "./recordStore.js";

/** Prefixed like the other keys, and different from the history of the other games: the histories never mix. */
export const ULTIMATE_HISTORY_STORAGE_KEY = "rodinarps:ultimate-history";
/** Oldest rounds are dropped beyond this, so the history can't grow forever. */
export const MAX_STORED_ULTIMATE_ROUNDS = 500;

/** The history of Ultimate X-O: finished rounds, saved in the browser (see RecordStore). */
export class UltimateHistoryStore extends RecordStore {
  constructor(storage) {
    super(storage, {
      storageKey: ULTIMATE_HISTORY_STORAGE_KEY,
      appName: "RodinaRPS Ultimate X-O",
      strictAppName: true,
      collection: "games",
      timestampField: "playedAt",
      maxRecords: MAX_STORED_ULTIMATE_ROUNDS,
      exportVersion: UX_RECORD_VERSION,
      readableVersions: [UX_RECORD_VERSION],
      toRecord: (item) => (isUltimateRecord(item) ? item : null),
    });
  }
}
