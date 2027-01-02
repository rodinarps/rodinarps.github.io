import { CLOCK_TICK_MS, MAX_IMPORT_BYTES, MODE_CONFIG, RESULT_DISPLAY_DURATION_MS } from "./core/constants.js";
import { Match } from "./core/match.js";
import { createMatchRecord } from "./core/record.js";
import { computeStats } from "./core/stats.js";
import { otherLanguage, t } from "./i18n/index.js";
import { downloadTextFile } from "./ui/download.js";
import { countdownCue, finishCues, matchEndCues, pauseCue, roundCue, stepCue } from "./core/sounds.js";
import { formatBackupFileName } from "./ui/format.js";
import { applyLanguage } from "./ui/language.js";
import { buildBanner, importErrorMessage, importMessage } from "./ui/messages.js";
import { DelayedAction, RepeatingTimer } from "./utils/timers.js";

/** Connects the game rules (Match) to the page (GameView, dialogs, history, language). */
export class App {
  match = null;
  screen = "home";
  banner = { kind: "welcome" };
  language;
  difficulty;
  lastSetting = {
    time: MODE_CONFIG.time.defaultValue,
    rounds: MODE_CONFIG.rounds.defaultValue,
  };
  /** Whether the last game of the rounds dialog was "unlimited", so the dialog opens with it chosen again. */
  lastUnlimited = false;

  clock = new RepeatingTimer();
  autoReturnHome = new DelayedAction();
  warnedAboutStorage = false;

  view;
  settingsDialog;
  historyView;
  history;
  preferencesStore;
  sound;
  soundToggle;
  /** The games with a page of notebook paper (X-O, Ultimate X-O, Sudoku). */
  notebooks;

  constructor(view, settingsDialog, historyView, history, preferencesStore, preferences, sound, soundToggle, notebooks) {
    this.view = view;
    this.settingsDialog = settingsDialog;
    this.historyView = historyView;
    this.history = history;
    this.preferencesStore = preferencesStore;
    this.language = preferences.language;
    this.difficulty = preferences.difficulty;
    this.sound = sound;
    this.soundToggle = soundToggle;
    this.notebooks = notebooks;
  }

  start() {
    this.view.bind({
      onModeSelected: (mode) => void this.chooseSettings(mode),
      onChoice: (choice) => this.playRound(choice),
      onTogglePause: () => this.togglePause(),
      onFinish: () => this.requestFinish(),
      onRestart: () => this.requestRestart(),
      onHome: () => this.requestHome(),
      onToggleLanguage: () => this.toggleLanguage(),
      onPageHidden: () => this.pauseForHiddenPage(),
    });
    this.soundToggle.bind(() => this.toggleSound());
    this.soundToggle.render(this.sound.enabled);
    for (const notebook of this.notebooks) {
      notebook.bind({ onToggleSound: () => this.toggleSound() });
      notebook.renderSound(this.sound.enabled);
    }
    this.settingsDialog.onRejectedSubmit = () => this.sound.play("error");
    this.settingsDialog.onStep = (changed) => this.sound.play(stepCue(changed));
    this.historyView.bind({
      onOpen: () => this.openHistory(),
      onBack: () => this.returnHome(),
      onExport: () => this.exportHistory(),
      onImportFile: (file) => void this.importHistory(file),
      onClear: () => this.clearHistory(),
    });
    this.returnHome();
  }

  // Language

  toggleLanguage() {
    this.language = otherLanguage(this.language);
    applyLanguage(this.language);
    this.preferencesStore.save({ language: this.language });

    this.view.setBanner(buildBanner(this.banner));
    this.view.refreshLanguage(this.match);
    for (const notebook of this.notebooks) notebook.refreshLanguage();
    if (this.screen === "history") this.renderHistory();
  }

  // Sound

  toggleSound() {
    const enabled = !this.sound.enabled;
    this.sound.setEnabled(enabled);
    this.preferencesStore.save({ sound: enabled });
    this.soundToggle.render(enabled);
    for (const notebook of this.notebooks) notebook.renderSound(enabled);
    // Turning sound on answers with a tap, so the player hears that it works. Turning it off is silent by nature.
    // The X-O screens have their own tap, in the wooden sound of those games.
    if (enabled) this.sound.play(this.notebooks.some((notebook) => notebook.isOpen) ? "xo-tap" : "tap");
  }

  /** A message in the toast, with the sound that says whether it is good news ("success") or not ("error"). */
  notify(message, tone) {
    this.view.showToast(message);
    this.sound.play(tone);
  }

  /** The cues that close a match. `byClock` is true when a timed match ran out of time. */
  playMatchEnd(match, byClock) {
    this.sound.playSequence(matchEndCues({ playerScore: match.playerScore, aiScore: match.aiScore, byClock }));
  }

  showBanner(state) {
    this.banner = state;
    this.view.setBanner(buildBanner(state));
  }

  // Match lifecycle

  async chooseSettings(mode) {
    this.sound.play("open");
    const result = await this.settingsDialog.open(mode, this.lastSetting[mode], this.difficulty, mode === "rounds" && this.lastUnlimited);
    if (result === null) {
      this.sound.play("close");
      return;
    }

    this.difficulty = result.difficulty;
    this.preferencesStore.save({ difficulty: result.difficulty });
    if (mode === "rounds") this.lastUnlimited = result.mode !== mode;
    this.startMatch(result.mode, result.setting, result.difficulty);
  }

  startMatch(mode, setting, difficulty) {
    this.stopTimers();
    this.sound.stopAll();
    if (mode in this.lastSetting) this.lastSetting[mode] = setting;
    const match = new Match(mode, setting, difficulty);
    this.match = match;
    this.screen = "game";

    this.view.resetChoices();
    this.view.renderScores(0, 0);
    this.view.renderProgress(match);
    this.view.setDifficulty(difficulty);
    this.view.setChoicesEnabled(true);
    this.view.setPauseVisible(mode === "time");
    this.view.setFinishVisible(mode === "free");
    this.view.setPaused(false);
    this.view.showGame();
    this.showBanner({ kind: "chooseMove" });

    this.sound.play("match-start");
    if (mode === "time") this.startClock();
  }

  playRound(choice) {
    const match = this.match;
    const outcome = match?.playRound(choice);
    if (!match || !outcome) return;

    this.view.showChoices(outcome.playerChoice, outcome.aiChoice, outcome.result);
    this.view.renderScores(match.playerScore, match.aiScore);
    this.showBanner({ kind: "round", outcome });
    this.view.renderProgress(match);

    // The sound of the round, then (if this round ended the match) the sound of the match, one after the other.
    const finished = match.status === "finished";
    const cues = [roundCue(outcome.result)];
    if (finished) cues.push(...matchEndCues({ playerScore: match.playerScore, aiScore: match.aiScore, byClock: false }));
    this.sound.playSequence(cues);

    if (finished) this.finishMatch(match);
  }

  togglePause() {
    const match = this.match;
    if (!match) return;

    const before = match.status;
    match.togglePause();
    if (match.status !== before) this.sound.play(pauseCue(match.status === "paused"));
    if (match.status === "paused") {
      this.clock.stop();
      this.view.setPaused(true);
      this.view.setChoicesEnabled(false);
      this.showBanner({ kind: "paused" });
    } else if (match.status === "playing") {
      this.view.setPaused(false);
      this.view.setChoicesEnabled(true);
      this.showBanner({ kind: "chooseMove" });
      this.startClock();
    }
  }

  /**
   * A timed match must not run out while nobody is looking: a phone that is locked or a tab that is left in the
   * background would cost the player their time (and the browser slows the clock of a hidden page anyway).
   * So the match is paused, and the player resumes it with the pause button.
   */
  pauseForHiddenPage() {
    if (this.match?.mode === "time" && this.match.status === "playing") this.togglePause();
  }

  finishMatch(match) {
    this.clock.stop();
    this.view.setChoicesEnabled(false);
    this.view.setPauseVisible(false);
    this.view.setFinishVisible(false);

    this.showBanner({ kind: "final", playerScore: match.playerScore, aiScore: match.aiScore });
    this.autoReturnHome.schedule(() => this.returnHome(), RESULT_DISPLAY_DURATION_MS);
    this.saveMatch(match);
  }

  /** Free play has no end of its own: the player ends the session, and it is saved like any other match. */
  requestFinish() {
    const match = this.match;
    if (!match || match.status !== "playing" || !this.view.confirm(t("msg.confirmFinish"))) return;

    match.finish();
    this.sound.playSequence(finishCues(match.playerScore, match.aiScore));
    this.finishMatch(match);
  }

  requestRestart() {
    const match = this.match;
    if (!match || !this.view.confirm(t("msg.confirmRestart"))) return;

    this.startMatch(match.mode, match.setting, match.difficulty);
    this.view.showToast(t("msg.restarted"));
  }

  requestHome() {
    if (!this.view.confirm(t("msg.confirmHome"))) return;
    this.returnHome();
    this.sound.play("tap"); // leaving is a choice of the player, like "back" in the history, so it answers the same way
  }

  returnHome() {
    this.stopTimers();
    this.sound.stopAll();
    this.match = null;
    this.screen = "home";

    this.view.showHome();
    this.view.resetChoices();
    this.view.renderScores(0, 0);
    this.view.setDifficulty(null);
    this.view.setFinishVisible(false);
    this.view.setChoicesEnabled(false);
    this.showBanner({ kind: "welcome" });
    this.historyView.renderCount(this.history.list().length);
  }

  // History

  /** Only finished matches with at least one round are saved; restarting or leaving early saves nothing. */
  saveMatch(match) {
    if (match.rounds.length === 0) return;
    if (this.history.add(createMatchRecord(match))) return;
    if (this.warnedAboutStorage) return;
    this.warnedAboutStorage = true;
    this.notify(t("msg.historyNotSaved"), "error");
  }

  openHistory() {
    this.screen = "history";
    this.renderHistory();
    this.showBanner({ kind: "history" });
    this.view.showHistory();
  }

  renderHistory() {
    const records = this.history.list();
    this.historyView.render(records, computeStats(records), this.history.isAvailable);
  }

  exportHistory() {
    if (this.history.list().length === 0) {
      this.notify(t("msg.nothingToExport"), "error");
      return;
    }
    downloadTextFile(formatBackupFileName(), this.history.exportJson());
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
      this.notify(importMessage(summary), "success");
    } catch (error) {
      this.notify(importErrorMessage(error), "error");
    }
  }

  clearHistory() {
    if (!this.view.confirm(t("msg.confirmClearHistory"))) return;
    const cleared = this.history.clear();
    this.notify(t(cleared ? "msg.historyCleared" : "msg.historyNotCleared"), cleared ? "success" : "error");
    this.renderHistory();
  }

  // Timers

  startClock() {
    this.clock.start(() => {
      const match = this.match;
      if (!match) return;

      match.tick();
      this.view.renderProgress(match);

      if (match.status === "finished") {
        this.playMatchEnd(match, true);
        this.finishMatch(match);
        return;
      }
      const countdown = countdownCue(match.remaining);
      if (countdown) this.sound.play(countdown.cue, { detuneCents: countdown.detuneCents });
    }, CLOCK_TICK_MS);
  }

  stopTimers() {
    this.clock.stop();
    this.autoReturnHome.cancel();
  }
}
