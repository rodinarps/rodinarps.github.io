import { requireElement } from "./dom.js";
import { createIcon } from "./icons.js";

/**
 * A speaker button. It is the control for all sound (WCAG 1.4.2: a way to turn audio off that does not depend on
 * the device volume). It stays labelled "Sound" and says on or off through `aria-pressed`. The top bar has one,
 * and the X-O screen, which covers the top bar, has its own.
 */
export class SoundToggle {
  button;
  icon;

  constructor(selector = "#sound-toggle") {
    this.button = requireElement(selector);
    this.icon = requireElement(`${selector} [data-icon]`);
  }

  bind(onToggle) {
    this.button.addEventListener("click", onToggle);
  }

  render(enabled) {
    this.button.setAttribute("aria-pressed", String(enabled));
    this.button.dataset.state = enabled ? "on" : "off";
    this.icon.replaceChildren(createIcon(enabled ? "volume-2" : "volume-x"));
  }
}
