import { MODE_CONFIG } from "../core/constants.js";
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from "../core/difficulty.js";
import { resolveChoice, unlimitedModeOf, validateSetting } from "../core/settings.js";
import { t } from "../i18n/index.js";
import { make, requireElement } from "./dom.js";
import { createIcon, MODE_ICON } from "./icons.js";

/**
 * The "how long / how many rounds, and how hard?" dialog. The rounds dialog also has an "unlimited" button beside its
 * numbers: choosing it plays free play, which has no number at all.
 */
export class SettingsDialog {
  dialog = requireElement("#settings-dialog");
  form = requireElement("#settings-form");
  icon = requireElement("#dialog-icon");
  title = requireElement("#dialog-title");
  subtitle = requireElement("#dialog-subtitle");
  presetGrid = requireElement("#preset-grid");
  input = requireElement("#custom-value");
  unit = requireElement("#custom-unit");
  hint = requireElement("#input-hint");
  difficultyGrid = requireElement("#difficulty-grid");
  difficultyHint = requireElement("#difficulty-hint");
  startButton = requireElement("#start-game");

  mode = "time";
  difficulty = DEFAULT_DIFFICULTY;
  /** True while "unlimited" is the choice: a number typed, stepped or pressed takes it back. */
  unlimited = false;
  submitted = null;
  pendingResolve = null;
  /** Called when Enter is pressed on a number that is not allowed (the Start button is switched off for it). */
  onRejectedSubmit = () => {};
  /** Called after every press of + or -, with whether the number moved (it does not at the limits). */
  onStep = () => {};

  constructor() {
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.submit();
    });
    this.dialog.addEventListener("close", () => this.settle(this.submitted));

    requireElement("#cancel-settings").addEventListener("click", () => this.dialog.close());
    requireElement("#minus-value").addEventListener("click", () => this.step(-1));
    requireElement("#plus-value").addEventListener("click", () => this.step(1));

    // What is typed is checked as it is typed and is never changed behind the player's back.
    for (const event of ["input", "change"]) {
      this.input.addEventListener(event, () => {
        this.unlimited = false;
        this.refreshValidity();
      });
    }
  }

  /**
   * Resolves with the chosen `{ mode, setting, difficulty }`, or `null` if the dialog was cancelled. The mode is the
   * one that was opened, unless "unlimited" was chosen (then it is the mode that goes with it: free play).
   * `initialUnlimited` opens the dialog with "unlimited" chosen, where the mode offers it.
   */
  open(mode, initialValue, initialDifficulty, initialUnlimited = false) {
    this.settle(null);
    this.mode = mode;
    this.submitted = null;

    this.dialog.dataset.mode = mode;
    this.icon.replaceChildren(createIcon(MODE_ICON[mode]));
    this.title.textContent = t(`mode.${mode}.title`);
    this.subtitle.textContent = t(`mode.${mode}.subtitle`);
    this.unit.textContent = t(`mode.${mode}.unit`);
    this.renderPresets(mode);
    this.setValue(initialValue);
    if (initialUnlimited && unlimitedModeOf(mode) !== null) this.setUnlimited();
    this.renderDifficulties(initialDifficulty);

    return new Promise((resolve) => {
      this.pendingResolve = resolve;
      if (!this.dialog.open) this.dialog.showModal();
    });
  }

  submit() {
    const choice = resolveChoice(this.mode, { unlimited: this.unlimited, typed: this.input.value });
    if (!choice.ok) {
      this.refreshValidity();
      this.input.focus();
      this.onRejectedSubmit();
      return;
    }
    this.submitted = { mode: choice.mode, setting: choice.setting, difficulty: this.difficulty };
    this.dialog.close();
  }

  /** The + and - buttons stay inside the limits. */
  step(delta) {
    const { min, max } = MODE_CONFIG[this.mode];
    const typed = validateSetting(this.mode, this.input.value);
    const current = typed.ok ? typed.value : min;
    const next = Math.min(max, Math.max(min, current + delta));
    this.setValue(next);
    this.onStep(!typed.ok || next !== current);
  }

  /** Puts a number in the box. It takes "unlimited" back, as any number does. */
  setValue(value) {
    this.unlimited = false;
    this.input.value = String(value);
    this.refreshValidity();
  }

  setUnlimited() {
    this.unlimited = true;
    this.refreshValidity();
  }

  /**
   * Shows whether the choice is allowed: a typed number that is not turns the hint into an error and switches Start
   * off. "Unlimited" needs no number, so it is always allowed and the hint says what it means.
   */
  refreshValidity() {
    const { min, max } = MODE_CONFIG[this.mode];
    const check = validateSetting(this.mode, this.input.value);
    const allowed = this.unlimited || check.ok;
    this.input.setAttribute("aria-invalid", String(!this.unlimited && !check.ok));
    this.hint.classList.toggle("error", !allowed);
    if (this.unlimited) this.hint.textContent = t("dialog.unlimited.hint");
    else this.hint.textContent = check.ok ? t(`mode.${this.mode}.hint`, { min, max }) : t("dialog.error.range", { min, max });
    this.startButton.disabled = !allowed;
    this.highlightMatchingPreset(check);
  }

  renderPresets(mode) {
    const unit = t(`mode.${mode}.unit`);
    const buttons = MODE_CONFIG[mode].presets.map((preset) => {
      const button = make("button", "preset-button");
      button.type = "button";
      button.dataset.value = String(preset);
      button.append(make("strong", "", String(preset)), make("span", "", unit));
      button.addEventListener("click", () => this.setValue(preset));
      return button;
    });

    if (unlimitedModeOf(mode) !== null) {
      const button = make("button", "preset-button preset-unlimited");
      button.type = "button";
      button.dataset.unlimited = "true";
      const symbol = make("strong");
      symbol.append(createIcon("infinity"));
      button.append(symbol, make("span", "", t("preset.unlimited")));
      button.addEventListener("click", () => this.setUnlimited());
      buttons.push(button);
    }
    this.presetGrid.replaceChildren(...buttons);
  }

  highlightMatchingPreset(check) {
    const current = check.ok ? check.value : Number.NaN;
    for (const button of this.presetGrid.querySelectorAll(".preset-button")) {
      const selected = button.dataset.unlimited ? this.unlimited : !this.unlimited && Number(button.dataset.value) === current;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
  }

  renderDifficulties(selected) {
    this.difficulty = selected;
    this.difficultyGrid.replaceChildren(
      ...DIFFICULTIES.map((difficulty) => {
        const button = make("button", "difficulty-button", t(`difficulty.${difficulty}`));
        button.type = "button";
        button.dataset.difficulty = difficulty;
        button.addEventListener("click", () => this.selectDifficulty(difficulty));
        return button;
      }),
    );
    this.highlightDifficulty();
  }

  selectDifficulty(difficulty) {
    this.difficulty = difficulty;
    this.highlightDifficulty();
  }

  highlightDifficulty() {
    for (const button of this.difficultyGrid.querySelectorAll(".difficulty-button")) {
      const isSelected = button.dataset.difficulty === this.difficulty;
      button.classList.toggle("selected", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
    }
    this.difficultyHint.textContent = t(`difficulty.${this.difficulty}.description`);
  }

  settle(result) {
    this.pendingResolve?.(result);
    this.pendingResolve = null;
  }
}
