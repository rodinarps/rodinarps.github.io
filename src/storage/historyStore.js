import { LEGACY_RECORD_VERSION, RECORD_VERSION, upgradeRecord } from "../core/record.js";
import { RecordStore } from "./recordStore.js";

/** Prefixed so other sites under the same github.io address never collide with these keys. */
export const HISTORY_STORAGE_KEY = "rodinarps:history";
/** Oldest matches are dropped beyond this, so the history can't grow forever. */
export const MAX_STORED_MATCHES = 500;

/** The history of rock-paper-scissors: finished matches, saved in the browser (see RecordStore). */
export class HistoryStore extends RecordStore {
  constructor(storage) {
    super(storage, {
      storageKey: HISTORY_STORAGE_KEY,
      appName: "RodinaRPS",
      // A backup of the X-O games has `games`, not `matches`, so it is refused anyway; the name is not checked.
      strictAppName: false,
      collection: "matches",
      timestampField: "startedAt",
      maxRecords: MAX_STORED_MATCHES,
      exportVersion: RECORD_VERSION,
      // Data in these versions can be read. Older ones are upgraded to the current shape.
      readableVersions: [RECORD_VERSION, LEGACY_RECORD_VERSION],
      toRecord: upgradeRecord,
    });
  }
}
