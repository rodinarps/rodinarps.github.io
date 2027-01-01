import { t } from "../i18n/index.js";

/** 605 seconds -> "10m 05s" (English) or "10:05" (Arabic) */
export function formatTimeLeft(totalSeconds) {
  return t("progress.timeValue", {
    m: Math.floor(totalSeconds / 60),
    s: String(totalSeconds % 60).padStart(2, "0"),
  });
}

/** 65 -> "01:05", 3725 -> "1:02:05": a time played, which is shown the same in both languages. */
export function formatClock(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
}

/** 3, 8 -> "38%". Shows a dash when there is nothing to divide by. */
export function formatPercent(part, total) {
  if (total === 0) return "—";
  return `${Math.round((part / total) * 100)}%`;
}

/** "18 Nov 2026 · 14:05" in the visitor's own time zone. Spelled out here so it never depends on system locale fonts. */
export function formatMatchDate(isoDate) {
  const date = new Date(isoDate);
  const months = t("date.months").split(",");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()} · ${hours}:${minutes}`;
}

/** "18 Nov 2026": a date without its time, in the visitor's own time zone. */
export function formatDay(isoDate) {
  const date = new Date(isoDate);
  return `${date.getDate()} ${t("date.months").split(",")[date.getMonth()]} ${date.getFullYear()}`;
}

/** "Time · 10 min", "Rounds · 20" or "Free play" */
export function describeMatchSetup(mode, setting) {
  if (mode === "free") return t("history.setupFree");
  return t(mode === "time" ? "history.setupTime" : "history.setupRounds", { n: setting });
}

/** "rodinarps-history-2026-11-18.json": the name of a backup, with the date it was made (the local date). */
function backupFileName(prefix, date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${prefix}-${date.getFullYear()}-${month}-${day}.json`;
}

/** "rodinarps-history-2026-11-18.json" */
export function formatBackupFileName(date = new Date()) {
  return backupFileName("rodinarps-history", date);
}

/** "rodinarps-xo-history-2026-11-18.json" */
export function formatXoBackupFileName(date = new Date()) {
  return backupFileName("rodinarps-xo-history", date);
}

/** "rodinarps-ultimate-history-2026-11-18.json" */
export function formatUltimateBackupFileName(date = new Date()) {
  return backupFileName("rodinarps-ultimate-history", date);
}

/** "rodinarps-sudoku-history-2026-11-18.json" */
export function formatSudokuBackupFileName(date = new Date()) {
  return backupFileName("rodinarps-sudoku-history", date);
}
