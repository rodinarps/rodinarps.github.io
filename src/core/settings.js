import { MODE_CONFIG } from "./constants.js";

export function isCountedMode(mode) {
  return mode !== "free";
}

/**
 * Arabic keyboards type Arabic-Indic digits (٣٠) and Persian keyboards type Persian ones (۳۰).
 * Both mean the same as 30, so they are turned into ordinary digits before anything is checked.
 */
export function normalizeDigits(text) {
  return text.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.codePointAt(0) & 0xf));
}

/**
 * Checks what was typed for minutes or rounds. Only a whole number inside the mode's limits is
 * accepted; anything else is rejected, never quietly changed into something else.
 */
export function validateSetting(mode, typed) {
  const text = normalizeDigits(typed).trim();
  if (!/^\d+$/.test(text)) return { ok: false };

  const value = Number(text);
  const { min, max } = MODE_CONFIG[mode];
  return value >= min && value <= max ? { ok: true, value } : { ok: false };
}

/** The mode that a dialog offers beside its numbers as "unlimited", or `null` if it offers none. */
export function unlimitedModeOf(mode) {
  return MODE_CONFIG[mode]?.unlimitedMode ?? null;
}

/**
 * What a dialog gives back for what the player chose: the mode to play and its setting. Choosing "unlimited" (where the
 * dialog offers it) is the mode that goes with it and no setting; otherwise the typed number must be allowed.
 */
export function resolveChoice(mode, { unlimited, typed }) {
  const unlimitedMode = unlimitedModeOf(mode);
  if (unlimited && unlimitedMode !== null) return { ok: true, mode: unlimitedMode, setting: 0 };

  const check = validateSetting(mode, typed);
  return check.ok ? { ok: true, mode, setting: check.value } : { ok: false };
}
