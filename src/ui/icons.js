import { ICON_SVG } from "./iconSvg.js";

/**
 * Every icon the game uses. Each one has an entry in iconSvg.js.
 * The three choices (rock, paper, scissors) share their names with their icons.
 */
const ICON_NAMES = [
  // Twemoji art
  "rock",
  "paper",
  "scissors",
  "party",
  "skull",
  "handshake",
  "trophy",
  // Lucide UI icons
  "clock",
  "rows-3",
  "arrow-up-right",
  "arrow-right",
  "pause",
  "play",
  "rotate-cw",
  "house",
  "sparkle",
  "history",
  "download",
  "upload",
  "trash-2",
  "arrow-left",
  "undo-2",
  "eraser",
  "pencil",
  "zap",
  "lightbulb",
  "infinity",
  "flag",
  "smartphone",
  "volume-2",
  "volume-x",
];

export const MODE_ICON = {
  time: "clock",
  rounds: "rows-3",
  free: "infinity",
};

/** Prepares an icon's SVG text for inlining: no comments, no size or namespace, hidden from screen readers. */
function prepare(svg) {
  return svg
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim()
    .replace(/<svg\b[^>]*>/, (rootTag) =>
      rootTag
        .replace(/\s(?:xmlns|width|height|class)="[^"]*"/g, "")
        .replace("<svg", '<svg class="icon" aria-hidden="true" focusable="false"'),
    );
}

const markupByName = new Map(Object.entries(ICON_SVG).map(([name, svg]) => [name, prepare(svg)]));

export function isIconName(value) {
  return ICON_NAMES.includes(value);
}

export function iconMarkup(name) {
  const markup = markupByName.get(name);
  if (!markup) throw new Error(`Missing icon art: ${name} (add it to src/ui/iconSvg.js)`);
  return markup;
}

export function createIcon(name) {
  const template = document.createElement("template");
  template.innerHTML = iconMarkup(name);
  const icon = template.content.firstElementChild;
  if (!(icon instanceof SVGElement)) throw new Error(`Icon is not valid SVG: ${name}`);
  return icon;
}

/** Fills every `<span data-icon="name">` in the page with its inline SVG. */
export function hydrateIcons(root = document) {
  for (const element of root.querySelectorAll("[data-icon]")) {
    const name = element.dataset.icon;
    if (!isIconName(name)) throw new Error(`Unknown icon name in HTML: ${name}`);
    element.replaceChildren(createIcon(name));
  }
}
