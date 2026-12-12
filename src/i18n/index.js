import { ar } from "./ar.js";
import { en } from "./en.js";

export const LANGUAGES = ["ar", "en"];
export const DEFAULT_LANGUAGE = "ar";

export const DIRECTION = { ar: "rtl", en: "ltr" };

const DICTIONARIES = { ar, en };

export function isMessageKey(value) {
  return typeof value === "string" && Object.hasOwn(en, value);
}

export function isLanguage(value) {
  return LANGUAGES.includes(value);
}

export function otherLanguage(language) {
  return language === "ar" ? "en" : "ar";
}

/** Looks up a text in one language and fills in its `{placeholders}`. */
export function translate(language, key, params = {}) {
  return DICTIONARIES[language][key].replace(/\{(\w+)\}/g, (_match, name) => String(params[name] ?? ""));
}

let currentLanguage = DEFAULT_LANGUAGE;

export function getLanguage() {
  return currentLanguage;
}

export function setLanguage(language) {
  currentLanguage = language;
}

/** A text in the language the page is currently showing. */
export function t(key, params) {
  return translate(currentLanguage, key, params);
}
