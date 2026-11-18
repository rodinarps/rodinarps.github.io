import { MODE_CONFIG } from "../core/constants.js";
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from "../core/difficulty.js";
import { isCountedMode, validateSetting } from "../core/settings.js";
import { t } from "../i18n/index.js";
import { make, requireElement } from "./dom.js";
import { createIcon, MODE_ICON } from "./icons.js";

/** The "how long / how many rounds, and how hard?" dialog. Free play only asks for the difficulty. */
export class SettingsDialog {
  dialog = requireElement("#settings-dialog");
  form = requireElement("#settings-form");
  icon = requireElement("#dialog-icon");
  title = requireElement("#dialog-title");
  subtitle = requireElement("#dialog-subtitle");
  countSettings = requireElement("#count-settings");
  presetGrid = requireElement("#preset-grid");
  input = requireElement("#custom-value");
  unit = requireElement("#custom-unit");
  hint = requireElement("#input-hint");
  difficultyGrid = requireElement("#difficulty-grid");
  difficultyHint = requireElement("#difficulty-hint");
  startButton = requireElement("#start-game");

  mode = "time";
  difficulty = DEFAULT_DIFFICULTY;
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
    this.input.addEventListener("input", () => this.refreshValidity());
    this.input.addEventListener("change", () => this.refreshValidity());
  }

  /** Resolves with the chosen settings, or `null` if the dialog was cancelled. */
  open(mode, initialValue, initialDifficulty) {
    this.settle(null);
    this.mode = mode;
    this.submitted = null;

    this.dialog.dataset.mode = mode;
    this.icon.replaceChildren(createIcon(MODE_ICON[mode]));
    this.title.textContent = t(`mode.${mode}.title`);
    this.subtitle.textContent = t(`mode.${mode}.subtitle`);

    this.countSettings.hidden = !isCountedMode(mode);
    if (isCountedMode(mode)) {
      this.unit.textContent = t(`mode.${mode}.unit`);
      this.renderPresets(mode);
      this.setValue(initialValue);
    } else {
      this.startButton.disabled = false;
    }
    this.renderDifficulties(initialDifficulty);

    return new Promise((resolve) => {
      this.pendingResolve = resolve;
      if (!this.dialog.open) this.dialog.showModal();
    });
  }

  get countedMode() {
    return isCountedMode(this.mode) ? this.mode : null;
  }

  submit() {
    const mode = this.countedMode;
    if (mode === null) {
      this.submitted = { setting: 0, difficulty: this.difficulty };
      this.dialog.close();
      return;
    }

    const check = validateSetting(mode, this.input.value);
    if (!check.ok) {
      this.refreshValidity();
      this.input.focus();
      this.onRejectedSubmit();
      return;
    }
    this.submitted = { setting: check.value, difficulty: this.difficulty };
    this.dialog.close();
  }

  /** The + and - buttons stay inside the limits. */
  step(delta) {
    const mode = this.countedMode;
    if (mode === null) return;

    const { min, max } = MODE_CONFIG[mode];
    const typed = validateSetting(mode, this.input.value);
    const current = typed.ok ? typed.value : min;
    const next = Math.min(max, Math.max(min, current + delta));
    this.setValue(next);
    this.onStep(!typed.ok || next !== current);
  }

  setValue(value) {
    this.input.value = String(value);
    this.refreshValidity();
  }

  /** Shows whether the typed number is allowed: the hint turns into an error and Start is switched off. */
  refreshValidity() {
    const mode = this.countedMode;
    if (mode === null) return;

    const { min, max } = MODE_CONFIG[mode];
    const check = validateSetting(mode, this.input.value);
    this.input.setAttribute("aria-invalid", String(!check.ok));
    this.hint.classList.toggle("error", !check.ok);
    this.hint.textContent = check.ok ? t(`mode.${mode}.hint`, { min, max }) : t("dialog.error.range", { min, max });
    this.startButton.disabled = !check.ok;
    this.highlightMatchingPreset();
  }

  renderPresets(mode) {
    const unit = t(`mode.${mode}.unit`);
    this.presetGrid.replaceChildren(
      ...MODE_CONFIG[mode].presets.map((preset) => {
        const button = make("button", "preset-button");
        button.type = "button";
        button.dataset.value = String(preset);
        button.append(make("strong", "", String(preset)), make("span", "", unit));
        button.addEventListener("click", () => this.setValue(preset));
        return button;
      }),
    );
  }

  highlightMatchingPreset() {
    const mode = this.countedMode;
    const typed = mode === null ? null : validateSetting(mode, this.input.value);
    const current = typed?.ok ? typed.value : Number.NaN;
    for (const button of this.presetGrid.querySelectorAll(".preset-button")) {
      button.classList.toggle("selected", Number(button.dataset.value) === current);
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
