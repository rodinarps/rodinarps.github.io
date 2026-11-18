/** Fields where selecting text is part of typing: the number in the settings dialog. */
const EDITABLE_SELECTOR = "input, textarea, [contenteditable]";

function isEditable(target) {
  // Selecting text starts on a text node; look at the element that holds it.
  const element = target && target.nodeType === 3 ? target.parentElement : target;
  return Boolean(element && typeof element.closest === "function" && element.closest(EDITABLE_SELECTOR));
}

/**
 * Stops text, images and buttons from being selected or dragged by accident (double tap, long press, drag, Ctrl+A).
 * The CSS rule `user-select: none` in main.css does the work; this is the same rule in code,
 * for browsers that only half follow the CSS. Fields where the player types are left alone.
 */
export function blockSelection(root = document) {
  root.addEventListener("selectstart", (event) => {
    if (!isEditable(event.target)) event.preventDefault();
  });
  root.addEventListener("dragstart", (event) => event.preventDefault());
}
