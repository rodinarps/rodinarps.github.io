import { DEFAULT_DIFFICULTY, isDifficulty } from "../core/difficulty.js";
import { DEFAULT_LANGUAGE, isLanguage } from "../i18n/index.js";

export const PREFERENCES_STORAGE_KEY = "rodinarps:preferences";

export const DEFAULT_PREFERENCES = {
  language: DEFAULT_LANGUAGE,
  difficulty: DEFAULT_DIFFICULTY,
  sound: true,
};

/** Remembers the language, difficulty and sound setting you last chose, in this browser only. */
export class PreferencesStore {
  storage;

  constructor(storage) {
    this.storage = storage;
  }

  /** Anything missing, unreadable or unknown falls back to the defaults. */
  load() {
    if (!this.storage) return DEFAULT_PREFERENCES;
    try {
      const raw = this.storage.getItem(PREFERENCES_STORAGE_KEY);
      const saved = raw === null ? null : JSON.parse(raw);
      const values = typeof saved === "object" && saved !== null ? saved : {};
      return {
        language: isLanguage(values.language) ? values.language : DEFAULT_PREFERENCES.language,
        difficulty: isDifficulty(values.difficulty) ? values.difficulty : DEFAULT_PREFERENCES.difficulty,
        sound: typeof values.sound === "boolean" ? values.sound : DEFAULT_PREFERENCES.sound,
      };
    } catch {
      return DEFAULT_PREFERENCES;
    }
  }

  /** Returns `false` if the choice could not be saved (the page still uses it until it is closed). */
  save(change) {
    if (!this.storage) return false;
    try {
      this.storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ ...this.load(), ...change }));
      return true;
    } catch {
      return false;
    }
  }
}
