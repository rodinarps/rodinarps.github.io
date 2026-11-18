import { requireElement } from "./dom.js";
import { createIcon } from "./icons.js";

/**
 * The speaker button in the top bar. It is the one control for all sound (WCAG 1.4.2: a way to turn audio off that
 * does not depend on the device volume). It stays labelled "Sound" and says on or off through `aria-pressed`.
 */
export class SoundToggle {
  button = requireElement("#sound-toggle");
  icon = requireElement("#sound-toggle [data-icon]");

  bind(onToggle) {
    this.button.addEventListener("click", onToggle);
  }

  render(enabled) {
    this.button.setAttribute("aria-pressed", String(enabled));
    this.button.dataset.state = enabled ? "on" : "off";
    this.icon.replaceChildren(createIcon(enabled ? "volume-2" : "volume-x"));
  }
}
