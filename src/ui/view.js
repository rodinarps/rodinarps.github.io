import { LOW_TIME_THRESHOLD_SECONDS, TOAST_DURATION_MS } from "../core/constants.js";
import { isChoice } from "../core/rules.js";
import { t } from "../i18n/index.js";
import { DelayedAction } from "../utils/timers.js";
import { make, requireElement, requireElements } from "./dom.js";
import { formatTimeLeft } from "./format.js";
import { createIcon } from "./icons.js";

const COLOR = {
  win: "var(--win)",
  lose: "var(--lose)",
  tie: "var(--tie)",
  muted: "var(--muted)",
  accent: "var(--orange-light)",
  calm: "var(--purple)",
};

const MODE_BUTTON_SELECTOR = {
  time: "#choose-time",
  rounds: "#choose-rounds",
  free: "#choose-free",
};

/** Everything that touches the main game page lives here. */
export class GameView {
  homeScreen = requireElement("#home-screen");
  gameScreen = requireElement("#game-screen");
  historyScreen = requireElement("#history-screen");
  resultBanner = requireElement("#result-banner");
  resultText = requireElement("#result-text");

  playerScore = requireElement("#player-score");
  aiScore = requireElement("#ai-score");

  playerChoice = requireElement("#player-choice-display");
  aiChoice = requireElement("#ai-choice-display");
  aiName = requireElement("#ai-name");
  choiceButtons = requireElements(".choice-button");

  progressLabel = requireElement("#progress-label");
  progressValue = requireElement("#progress-value");
  progressFill = requireElement("#progress-fill");
  progressTrack = requireElement("#progress-track");

  pauseButton = requireElement("#pause-button");
  finishButton = requireElement("#finish-button");
  toast = requireElement("#toast");
  toastTimer = new DelayedAction();

  paused = false;
  difficulty = null;
  shown = { player: null, ai: null };

  bind(handlers) {
    for (const mode of Object.keys(MODE_BUTTON_SELECTOR)) {
      requireElement(MODE_BUTTON_SELECTOR[mode]).addEventListener("click", () => handlers.onModeSelected(mode));
    }

    for (const button of this.choiceButtons) {
      button.addEventListener("click", () => {
        const choice = button.dataset.choice;
        if (isChoice(choice)) handlers.onChoice(choice);
      });
    }

    this.pauseButton.addEventListener("click", handlers.onTogglePause);
    this.finishButton.addEventListener("click", handlers.onFinish);
    requireElement("#restart-button").addEventListener("click", handlers.onRestart);
    requireElement("#home-button").addEventListener("click", handlers.onHome);
    requireElement("#language-toggle").addEventListener("click", handlers.onToggleLanguage);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) handlers.onPageHidden();
    });
  }

  // Screens

  showHome() {
    this.show("home");
  }

  showGame() {
    this.show("game");
  }

  showHistory() {
    this.show("history");
  }

  // Banner and toast

  setBanner({ message, tone, icon }) {
    this.resultText.replaceChildren(...(icon ? [createIcon(icon), " "] : []), message);
    this.resultBanner.dataset.tone = tone;
  }

  showToast(message) {
    this.toast.textContent = message;
    this.toast.classList.add("visible");
    this.toastTimer.schedule(() => this.toast.classList.remove("visible"), TOAST_DURATION_MS);
  }

  confirm(question) {
    return window.confirm(question);
  }

  // Scores and choices

  renderScores(player, ai) {
    this.playerScore.textContent = String(player);
    this.aiScore.textContent = String(ai);

    this.playerScore.style.color = scoreColor(player, ai, COLOR.win);
    this.aiScore.style.color = scoreColor(ai, player, COLOR.lose);
  }

  resetChoices() {
    this.shown = { player: null, ai: null };
    for (const element of [this.playerChoice, this.aiChoice]) {
      element.textContent = "?";
      element.dataset.state = "empty";
      delete element.dataset.result;
    }
    this.relabelChoices();
  }

  /** `result` is the round as the player sees it ("win", "tie" or "lose"); the AI's hand gets the opposite. */
  showChoices(player, ai, result) {
    this.shown = { player, ai };
    this.animateChoice(this.playerChoice, player, result);
    this.animateChoice(this.aiChoice, ai, OPPOSITE_RESULT[result]);
    this.relabelChoices();
  }

  /** Shows which level the AI is playing at, next to its name. `null` on the menu. */
  setDifficulty(difficulty) {
    this.difficulty = difficulty;
    this.renderAiName();
  }

  /** Writes the text this view draws itself again, after the language changed. */
  refreshLanguage(match) {
    this.renderAiName();
    this.renderPauseLabel();
    this.relabelChoices();
    if (match) this.renderProgress(match);
  }

  setChoicesEnabled(enabled) {
    for (const button of this.choiceButtons) button.disabled = !enabled;
  }

  // Progress and pause

  renderProgress(match) {
    const percent = Math.min(100, Math.max(0, match.progressPercent));

    // Free play has no limit, so instead of a bar it just counts the rounds played.
    this.progressTrack.hidden = match.mode === "free";

    switch (match.mode) {
      case "time":
        this.progressLabel.textContent = t("progress.time");
        this.progressValue.textContent = formatTimeLeft(match.remaining);
        this.progressValue.style.color = match.remaining > LOW_TIME_THRESHOLD_SECONDS ? COLOR.win : COLOR.lose;
        break;
      case "rounds":
        this.progressLabel.textContent = t("progress.rounds");
        this.progressValue.textContent = t("progress.roundsValue", { left: match.remaining, total: match.total });
        this.progressValue.style.color = COLOR.accent;
        break;
      case "free":
        this.progressLabel.textContent = t("progress.played");
        this.progressValue.textContent = String(match.rounds.length);
        this.progressValue.style.color = COLOR.win;
        break;
    }

    this.progressFill.style.width = `${percent}%`;
    this.progressFill.style.background = progressFillColor(percent);
    this.progressTrack.setAttribute("aria-valuenow", String(Math.round(percent)));
  }

  /** The Finish button only exists in free play, which has no end of its own. */
  setFinishVisible(visible) {
    this.finishButton.hidden = !visible;
  }

  setPauseVisible(visible) {
    this.pauseButton.hidden = !visible;
  }

  setPaused(paused) {
    this.paused = paused;
    this.renderPauseLabel();
  }

  // Helpers

  show(screen) {
    this.homeScreen.hidden = screen !== "home";
    this.gameScreen.hidden = screen !== "game";
    this.historyScreen.hidden = screen !== "history";
    document.body.dataset.screen = screen;
    // Screens have different heights; always start at the top instead of wherever the old scroll position lands.
    window.scrollTo(0, 0);
  }

  renderPauseLabel() {
    setIconLabel(this.pauseButton, this.paused ? "play" : "pause", t(this.paused ? "game.resume" : "game.pause"));
  }

  renderAiName() {
    const level = this.difficulty ? [make("span", "fighter-level", t(`difficulty.${this.difficulty}`))] : [];
    this.aiName.replaceChildren(t("arena.ai"), ...level);
  }

  relabelChoices() {
    const { player, ai } = this.shown;
    this.playerChoice.setAttribute("aria-label", player ? t(`choice.${player}`) : t("arena.playerNone"));
    this.aiChoice.setAttribute("aria-label", ai ? t(`choice.${ai}`) : t("arena.aiNone"));
  }

  animateChoice(element, choice, result) {
    element.replaceChildren(createIcon(choice));
    element.dataset.state = "filled";
    if (result) element.dataset.result = result;
    element.classList.remove("animate");
    // Force a reflow so identical consecutive choices replay the animation.
    void element.offsetWidth;
    element.classList.add("animate");
  }
}

const OPPOSITE_RESULT = { win: "lose", lose: "win", tie: "tie" };

function scoreColor(own, other, leadingColor) {
  if (own > other) return leadingColor;
  if (own < other) return COLOR.muted;
  return COLOR.tie;
}

function progressFillColor(percent) {
  if (percent > 70) return COLOR.lose;
  if (percent > 30) return COLOR.win;
  return COLOR.calm;
}

function setIconLabel(button, icon, text) {
  const iconWrapper = document.createElement("span");
  iconWrapper.className = "btn-icon";
  iconWrapper.setAttribute("aria-hidden", "true");
  iconWrapper.append(createIcon(icon));
  button.replaceChildren(iconWrapper, ` ${text}`);
}
