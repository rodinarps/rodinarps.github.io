import { MAX_IMPORT_BYTES, TOAST_DURATION_MS } from "../core/constants.js";
import { DelayedAction } from "../utils/timers.js";
import { t } from "../i18n/index.js";
import { requireElement } from "./dom.js";
import { downloadTextFile } from "./download.js";
import { SoundToggle } from "./soundToggle.js";

/** The sound that goes with each kind of notice on these screens (the wooden family, not the other game's bells). */
const NOTICE_CUE = { success: "xo-saved", error: "xo-blocked" };

/** The ids every page of a notebook game has in the page, after the prefix of its game ("xo" gives "xo-screen"). */
export const PAPER_ID_SUFFIXES = ["screen", "title", "back", "toast", "sound-toggle", "game-view", "history-view", "history-title", "history-open"];

/** The ids of the backup buttons of a history page, after the prefix of the history ("xoh" gives "xoh-export"). */
export const HISTORY_IO_ID_SUFFIXES = ["export", "clear", "import", "import-input", "note"];

/**
 * What tells one game with a paper page from another, as plain data and pure functions.
 *
 * @typedef {object} PaperKind
 * @property {string} prefix The start of the ids of the game page ("xo" for "#xo-screen").
 * @property {string} historyPrefix The start of the ids of the history page ("xoh" for "#xoh-games").
 * @property {string} openerId The id of the button on the home screen that opens the page.
 * @property {string[]} historyIds The ids of the history page the code needs (after the history prefix); it must include `HISTORY_IO_ID_SUFFIXES`.
 * @property {string[]} [views] The views of the page, each with a "#<prefix>-<view>-view" element. "game" and "history" are always there.
 * @property {string} clearConfirmKey The dictionary key of the question asked before the history is cleared.
 * @property {(date: Date) => string} backupFileName The name of the file a backup is saved as.
 * @property {(summary: { added: number, duplicates: number, invalid: number }) => string} importMessage The text for a backup that was imported.
 * @property {(error: unknown) => string} importErrorMessage The text for a backup that could not be read.
 */

/**
 * A page of squared notebook paper that covers the rest of the app while it is open: the games with this look (X-O,
 * Ultimate X-O and Sudoku) are all pages of it. It holds what they do the same way: opening and closing the page, its
 * views, the notes that pop up, the sound button and the backups of the history. What a game does on its page is in
 * the subclass, which must give:
 *
 * - `goBack()`: what the back arrow does.
 * - `render()`: draws the page for what is on it now.
 * - `renderHistory()`: draws the history view.
 * - optionally `onOpening()`, called when the page is about to open (before it is drawn), and `onOpened()`, when it has opened.
 */
export class PaperScreen {
  /** The view that is on screen. */
  view = "game";
  toastTimer = new DelayedAction();

  /**
   * @param {PaperKind} kind
   * @param {object} options
   * @param {object} options.sound The `SoundPlayer`.
   * @param {object} options.history The store of the history (a `RecordStore`).
   * @param {() => Date} [options.now] The clock.
   * @param {(question: string) => boolean} [options.confirm] How a question is asked.
   * @param {(fileName: string, text: string) => void} [options.download] How a backup is handed to the person.
   */
  constructor(kind, { sound, history, now = () => new Date(), confirm = (question) => window.confirm(question), download = downloadTextFile }) {
    this.kind = kind;
    this.sound = sound;
    this.history = history;
    this.now = now;
    this.confirm = confirm;
    this.download = download;

    this.screen = this.element("screen");
    this.opener = requireElement(`#${kind.openerId}`);
    this.shell = requireElement(".app-shell");
    this.title = this.element("title");
    this.backButton = this.element("back");
    this.historyTitle = this.element("history-title");
    this.historyOpener = this.element("history-open");
    this.toast = this.element("toast");
    this.soundToggle = new SoundToggle(`#${kind.prefix}-sound-toggle`);
    this.views = Object.fromEntries(["game", "history", ...(kind.views ?? [])].map((view) => [view, this.element(`${view}-view`)]));
    this.historyElements = Object.fromEntries(kind.historyIds.map((suffix) => [suffix, requireElement(`#${kind.historyPrefix}-${suffix}`)]));
  }

  /** An element of the game page, by its id after the prefix. */
  element(suffix) {
    return requireElement(`#${this.kind.prefix}-${suffix}`);
  }

  get isOpen() {
    return !this.screen.hidden;
  }

  // What the games give

  goBack() {
    throw new Error(`${this.constructor.name} must say what the back arrow does`);
  }

  render() {
    throw new Error(`${this.constructor.name} must draw its page`);
  }

  renderHistory() {
    throw new Error(`${this.constructor.name} must draw its history`);
  }

  onOpening() {}

  onOpened() {}

  /** Connects the page to its buttons: the one on the home screen, the back arrow, the sound button, the Escape key and the backups. */
  bindPaper({ onToggleSound }) {
    this.opener.addEventListener("click", () => this.open());
    this.backButton.addEventListener("click", () => this.goBack());
    this.soundToggle.bind(onToggleSound);
    this.screen.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.goBack();
    });

    const { export: exportButton, clear, import: importButton, "import-input": importInput } = this.historyElements;
    exportButton.addEventListener("click", () => this.exportHistory());
    clear.addEventListener("click", () => this.clearHistory());
    importButton.addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", () => {
      const file = importInput.files?.[0];
      importInput.value = ""; // so choosing the same file again still counts as a change
      if (file) void this.importHistory(file);
    });
  }

  // Opening, closing and turning the page

  open() {
    if (this.isOpen) return;
    this.sound.stopAll();
    this.sound.play("xo-new"); // a page is turned
    this.onOpening();
    this.screen.hidden = false;
    this.shell.inert = true; // nothing behind the page can be reached by keyboard or screen reader while it is open
    document.body.classList.add("xo-open");
    this.setView("game");
    this.title.focus();
    this.onOpened();
  }

  /** Takes the page away and gives the home screen back. The game closes its own business before it calls this. */
  hidePage() {
    this.toastTimer.cancel();
    this.toast.classList.remove("visible");
    this.screen.hidden = true;
    this.shell.inert = false;
    document.body.classList.remove("xo-open");
    this.sound.stopAll();
    this.sound.play("xo-tap");
    this.opener.focus({ preventScroll: true });
  }

  setView(view) {
    this.view = view;
    this.screen.dataset.view = view; // the stylesheet lets only the history scroll
    for (const [name, element] of Object.entries(this.views)) element.hidden = name !== view;
    this.screen.scrollTop = 0;
    this.render();
    if (view === "history") this.renderHistory();
  }

  refreshLanguage() {
    this.render();
    if (this.view === "history") this.renderHistory();
  }

  renderSound(enabled) {
    this.soundToggle.render(enabled);
  }

  // The backups of the history

  exportHistory() {
    if (this.history.list().length === 0) {
      this.notify(t("msg.nothingToExport"), "error");
      return;
    }
    this.download(this.kind.backupFileName(this.now()), this.history.exportJson());
    this.notify(t("msg.backupDownloaded"), "success");
  }

  async importHistory(file) {
    if (file.size > MAX_IMPORT_BYTES) {
      this.notify(t("msg.fileTooLarge"), "error");
      return;
    }
    try {
      const summary = this.history.importJson(await file.text());
      this.renderHistory();
      this.notify(this.kind.importMessage(summary), "success");
    } catch (error) {
      this.notify(this.kind.importErrorMessage(error), "error");
    }
  }

  clearHistory() {
    if (!this.confirm(t(this.kind.clearConfirmKey))) return;
    const cleared = this.history.clear();
    this.renderHistory();
    this.notify(t(cleared ? "msg.historyCleared" : "msg.historyNotCleared"), cleared ? "success" : "error");
  }

  /** A note on the page, with the sound that says whether it is good news or not. */
  notify(message, tone, afterSeconds = 0) {
    this.toast.textContent = message;
    this.toast.classList.add("visible");
    this.toastTimer.schedule(() => this.toast.classList.remove("visible"), TOAST_DURATION_MS);
    this.sound.play(NOTICE_CUE[tone], { delay: afterSeconds });
  }
}
