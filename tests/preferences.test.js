import { describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES, PREFERENCES_STORAGE_KEY, PreferencesStore } from "../src/storage/preferences.js";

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

describe("PreferencesStore", () => {
  it("defaults to Arabic, medium and sound on", () => {
    expect(DEFAULT_PREFERENCES).toEqual({ language: "ar", difficulty: "medium", sound: true });
    expect(new PreferencesStore(new FakeStorage()).load()).toEqual(DEFAULT_PREFERENCES);
  });

  it("remembers what was chosen, one setting at a time", () => {
    const store = new PreferencesStore(new FakeStorage());
    expect(store.save({ language: "en" })).toBe(true);
    expect(store.save({ difficulty: "extreme" })).toBe(true);
    expect(store.save({ sound: false })).toBe(true);
    expect(store.load()).toEqual({ language: "en", difficulty: "extreme", sound: false });
  });

  it("keeps sound off across visits, and treats anything but true or false as the default", () => {
    const storage = new FakeStorage();
    const store = new PreferencesStore(storage);
    store.save({ sound: false });
    expect(new PreferencesStore(storage).load().sound).toBe(false);

    for (const damaged of ["off", 0, null, "false"]) {
      storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ sound: damaged }));
      expect(store.load().sound, String(damaged)).toBe(true);
    }
  });

  it("falls back to the defaults for anything unknown or damaged", () => {
    const storage = new FakeStorage();
    const store = new PreferencesStore(storage);

    storage.setItem(PREFERENCES_STORAGE_KEY, "{ not json");
    expect(store.load()).toEqual(DEFAULT_PREFERENCES);

    storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ language: "fr", difficulty: "hard" }));
    expect(store.load()).toEqual({ language: "ar", difficulty: "hard", sound: true });

    storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify([1, 2]));
    expect(store.load()).toEqual(DEFAULT_PREFERENCES);
  });

  it("copes with storage that is blocked or full", () => {
    expect(new PreferencesStore(null).load()).toEqual(DEFAULT_PREFERENCES);
    expect(new PreferencesStore(null).save({ language: "en" })).toBe(false);

    const full = new FakeStorage();
    full.failWrites = true;
    expect(new PreferencesStore(full).save({ language: "en" })).toBe(false);
  });
});
